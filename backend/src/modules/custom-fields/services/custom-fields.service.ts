import { Injectable, OnModuleInit, Optional } from '@nestjs/common';
import { CacheInvalidationService } from '@packages/cache/index.js';
import { createPaginatedResult } from '@packages/http/index.js';
import {
  CustomFieldRegistryService,
  NotFoundAppException,
  defaultCustomFieldRegistry,
  defaultSettingRegistry,
  resolvePagination,
  SettingRegistryService,
  type CustomFieldActorContext,
  type CustomFieldDefinitionRecord,
  type CustomFieldFilterCondition,
  type CustomFieldHistoryRecord,
  type CustomFieldOptionItem,
  type CustomFieldValueRecord,
  type PaginatedResult,
  type RegisteredExtensibleEntity,
} from '@packages/kernel/index.js';
import { DatabaseConnectionService } from '@packages/database/index.js';
import {
  AuditLogService,
  defaultFieldEncryptionService,
  FieldEncryptionService,
} from '@packages/security/index.js';
import type { ICustomFieldsPublicService } from '../contracts/index.js';
import {
  mapDefinitionEntityToRecord,
  mapDefinitionRecordToEntityPayload,
  mapHistoryEntityToRecord,
  mapValueEntityToRecord,
  mapValueRecordToEntityPayload,
} from '../helpers/custom-field-persistence.helper.js';
import { CustomFieldDefinitionRepository } from '../repositories/custom-field-definition.repository.js';
import { CustomFieldHistoryRepository } from '../repositories/custom-field-history.repository.js';
import { CustomFieldOptionRepository } from '../repositories/custom-field-option.repository.js';
import { CustomFieldValueRepository } from '../repositories/custom-field-value.repository.js';
import type {
  CreateCustomFieldDefinitionRequest,
  FilterRecordsByCustomFieldsRequest,
  ListCustomFieldDefinitionsQuery,
  ListCustomFieldHistoriesQuery,
  UpdateCustomFieldDefinitionRequest,
} from '../requests/custom-fields.requests.js';
import {
  CustomFieldResponseMapper,
  type CustomFieldDefinitionResponse,
  type CustomFieldHistoryResponse,
  type CustomFieldRecordValuesResponse,
  type ExtensibleEntityResponse,
} from '../responses/custom-fields.response.js';

/** Tin báo các máy chủ khác xóa giá trị trong RAM của một bản ghi, khóa có dạng `loại:mã bản ghi` */
const RECORD_VALUES_DELETED_TOPIC = 'custom-fields.record-values-deleted';

@Injectable()
export class CustomFieldsService implements ICustomFieldsPublicService, OnModuleInit {
  private readonly registry: CustomFieldRegistryService;
  private readonly settingRegistry: SettingRegistryService;
  private readonly encryptionService: FieldEncryptionService;

  /** Lịch sử chỉ nạp một lần, để lúc nối lại database không bị cộng trùng. */
  private historiesLoaded = false;

  constructor(
    @Optional() registry?: CustomFieldRegistryService,
    @Optional() settingRegistry?: SettingRegistryService,
    @Optional() encryptionService?: FieldEncryptionService,
    @Optional() private readonly definitionRepo?: CustomFieldDefinitionRepository,
    @Optional() private readonly optionRepo?: CustomFieldOptionRepository,
    @Optional() private readonly valueRepo?: CustomFieldValueRepository,
    @Optional() private readonly historyRepo?: CustomFieldHistoryRepository,
    @Optional() private readonly auditLogService?: AuditLogService,
    @Optional() private readonly database?: DatabaseConnectionService,
    @Optional() private readonly cacheInvalidation?: CacheInvalidationService,
  ) {
    this.registry = registry ?? defaultCustomFieldRegistry;
    this.settingRegistry = settingRegistry ?? defaultSettingRegistry;
    this.encryptionService = encryptionService ?? defaultFieldEncryptionService;
    this.registerRegistryDatabaseHooks();
  }

  /** Khi khởi động: nối kho trường tùy chỉnh với DB rồi nạp định nghĩa, giá trị và lịch sử lên RAM */
  public async onModuleInit(): Promise<void> {
    this.registerRegistryDatabaseHooks();
    this.cacheInvalidation?.subscribe(RECORD_VALUES_DELETED_TOPIC, ({ key = '' }) => {
      const [entityCode = '', ...recordIdParts] = key.split(':');
      this.clearRecordValuesInMemory(entityCode, recordIdParts.join(':'));
    });
    this.database?.onConnected('custom fields', () => this.syncFromDatabaseToRegistry());
    await this.syncFromDatabaseToRegistry();
  }

  /** Đăng ký cho kho trường tùy chỉnh trong RAM cách lưu giá trị xuống DB và cách lọc bản ghi bằng SQL */
  private registerRegistryDatabaseHooks(): void {
    if (!this.valueRepo) return;

    const persistHook = async (records: readonly CustomFieldValueRecord[]): Promise<void> => {
      await this.persistRecordValuesToDb(records);
    };
    const sqlFilterDelegate = async (
      entityCode: string,
      conditions: Parameters<CustomFieldValueRepository['filterRecordIdsByIndexedConditions']>[1],
    ): Promise<string[] | null> => {
      if (
        !this.valueRepo ||
        typeof this.valueRepo.filterRecordIdsByIndexedConditions !== 'function'
      ) {
        return null;
      }
      return this.valueRepo.filterRecordIdsByIndexedConditions(entityCode, conditions);
    };

    this.registry.registerValuesPersistenceHook(persistHook);
    this.registry.registerSqlFilterDelegate(sqlFilterDelegate);
    if (this.registry !== defaultCustomFieldRegistry) {
      defaultCustomFieldRegistry.registerValuesPersistenceHook(persistHook);
      defaultCustomFieldRegistry.registerSqlFilterDelegate(sqlFilterDelegate);
    }
  }

  /** Lưu các giá trị trường tùy chỉnh xuống DB, mã hóa những giá trị thuộc trường cần bảo mật */
  private async persistRecordValuesToDb(records: readonly CustomFieldValueRecord[]): Promise<void> {
    if (!this.valueRepo || records.length === 0) return;
    for (const item of records) {
      const def =
        this.registry.getFieldDefinition(item.entityCode, item.fieldKey) ??
        defaultCustomFieldRegistry.getFieldDefinition(item.entityCode, item.fieldKey);
      const payload = mapValueRecordToEntityPayload(
        item,
        def?.isIndexed ?? false,
        this.encryptionService,
      );
      await this.valueRepo.upsertValue(payload);
    }
  }

  /** Nạp giá trị trường tùy chỉnh của các bản ghi từ DB lên RAM trước khi đọc; DB lỗi thì bỏ qua */
  private async hydrateRecordValuesFromDbIfNeeded(
    entityCode: string,
    recordIds: readonly (string | number)[],
  ): Promise<void> {
    if (!this.valueRepo || typeof this.valueRepo.isDbAvailable !== 'function') return;
    if (!this.valueRepo.isDbAvailable() || recordIds.length === 0) return;
    const normalizedIds = recordIds.map((id) => String(id).trim()).filter(Boolean);
    if (normalizedIds.length === 0) return;

    const entities =
      normalizedIds.length === 1
        ? await this.valueRepo.findByEntityAndRecord(entityCode, normalizedIds[0]!).catch(() => [])
        : typeof this.valueRepo.findByEntityAndRecords === 'function'
          ? await this.valueRepo.findByEntityAndRecords(entityCode, normalizedIds).catch(() => [])
          : [];
    for (const entity of entities) {
      const valueRecord = mapValueEntityToRecord(entity, this.encryptionService);
      this.registry.hydrateFieldValue(valueRecord);
    }
  }

  /** Nạp định nghĩa, lựa chọn, giá trị và 500 dòng lịch sử trường tùy chỉnh từ DB lên RAM */
  public async syncFromDatabaseToRegistry(): Promise<void> {
    this.registry.syncFromManifests();
    if (!this.definitionRepo) return;

    const [dbDefs, dbOptions, dbValues, dbHistories] = await Promise.all([
      this.definitionRepo.findAllOrdered(),
      this.optionRepo ? this.optionRepo.findAllOrdered() : Promise.resolve([]),
      this.valueRepo ? this.valueRepo.findAllValues() : Promise.resolve([]),
      this.historyRepo && !this.historiesLoaded
        ? this.historyRepo.findAllOrdered(500)
        : Promise.resolve([]),
    ]);

    if (dbDefs.length > 0) {
      const optionsByFieldId = new Map<string, typeof dbOptions>();
      for (const opt of dbOptions) {
        const list = optionsByFieldId.get(String(opt.fieldId)) ?? [];
        list.push(opt);
        optionsByFieldId.set(String(opt.fieldId), list);
      }

      for (const def of dbDefs) {
        const record = mapDefinitionEntityToRecord(def, optionsByFieldId.get(String(def.id)) ?? []);
        this.registry.hydrateFieldDefinition(record);
      }
    }

    if (dbValues.length > 0) {
      for (const val of dbValues) {
        const valueRecord = mapValueEntityToRecord(val, this.encryptionService);
        this.registry.hydrateFieldValue(valueRecord);
      }
    }

    if (dbHistories.length > 0) {
      this.historiesLoaded = true;
      for (const hist of dbHistories) {
        const histRecord = mapHistoryEntityToRecord(hist);
        this.registry.recordHistory({
          fieldId: histRecord.fieldId,
          entityCode: histRecord.entityCode,
          fieldKey: histRecord.fieldKey,
          actionType: histRecord.actionType,
          changedFields: histRecord.changedFields,
          beforeSnapshot: histRecord.beforeSnapshot,
          afterSnapshot: histRecord.afterSnapshot,
          reason: histRecord.reason,
          actorUserId: histRecord.actorUserId,
        });
      }
    }
  }

  /** 9.8.1: Danh sách loại đối tượng được đăng ký mở rộng kèm thống kê trường */
  public getRegisteredEntities(): RegisteredExtensibleEntity[] {
    return this.registry.listExtensibleEntities();
  }

  /** Liệt kê các loại đối tượng cho phép thêm trường tùy chỉnh, kèm số trường của từng loại */
  public listRegisteredEntitiesWithSummary(): ExtensibleEntityResponse[] {
    const entities = this.registry.listExtensibleEntities();
    const allDefinitions = this.registry.listFieldDefinitions();
    return entities.map((e) => CustomFieldResponseMapper.toEntityResponse(e, allDefinitions));
  }

  /** 9.8.2: Truy vấn danh sách cấu hình trường tùy chỉnh */
  public async listDefinitionsByEntity(
    entityCode: string,
    includeInactive = false,
  ): Promise<CustomFieldDefinitionRecord[]> {
    return this.registry.listFieldDefinitions({
      entityCode,
      ...(includeInactive ? {} : { status: 1 }),
    });
  }

  /** Tìm định nghĩa trường tùy chỉnh theo bộ lọc và từ khóa, có phân trang; đọc từ RAM */
  public async listDefinitionsPaginated(
    query: ListCustomFieldDefinitionsQuery,
  ): Promise<PaginatedResult<CustomFieldDefinitionResponse>> {
    const { page, limit, skip } = resolvePagination(query);
    let items = this.registry.listFieldDefinitions({
      entityCode: query.entityCode,
      module: query.module,
      dataType: query.dataType,
      isIndexed: query.isIndexed,
      status: query.status ?? (query.includeInactive === false ? 1 : undefined),
    });

    if (query.isSensitive !== undefined) {
      items = items.filter((d) => d.isSensitive === query.isSensitive);
    }
    if (query.showInApi !== undefined) {
      items = items.filter((d) => d.showInApi === query.showInApi);
    }
    if (query.search?.trim()) {
      const kw = query.search.trim().toLowerCase();
      items = items.filter(
        (d) =>
          d.fieldKey.toLowerCase().includes(kw) ||
          d.name.toLowerCase().includes(kw) ||
          (d.description ?? '').toLowerCase().includes(kw) ||
          d.entityCode.toLowerCase().includes(kw),
      );
    }

    const total = items.length;
    const paged = items
      .slice(skip, skip + limit)
      .map(CustomFieldResponseMapper.toDefinitionResponse);
    return createPaginatedResult(paged, total, page, limit);
  }

  /** Lấy định nghĩa một trường tùy chỉnh theo id; không có thì báo lỗi không tìm thấy */
  public async getDefinitionById(id: number | string): Promise<CustomFieldDefinitionResponse> {
    const record = this.registry.getFieldDefinitionById(Number(id));
    if (!record) {
      throw new NotFoundAppException('customFields.definitionNotFound', { id });
    }
    return CustomFieldResponseMapper.toDefinitionResponse(record);
  }

  /** 9.8.2, 9.8.3, 9.8.4, 9.8.5, 9.8.6, 9.8.7, 9.8.8: Tạo mới trường tùy chỉnh */
  public async createDefinition(
    payload: CreateCustomFieldDefinitionRequest,
    actorUserId?: number | null,
  ): Promise<CustomFieldDefinitionResponse> {
    const { definition, history } = this.registry.createFieldDefinition(payload, actorUserId);
    await this.persistDefinitionAndOptions(definition);
    await this.persistHistoryRecord(history);

    await this.auditLogService?.record({
      actorUserId: actorUserId ?? null,
      module: 'custom-fields',
      feature: 'definition',
      action: 'custom-fields.definition.create',
      resourceType: 'custom_field_definition',
      resourceId: definition.id,
      beforeData: null,
      afterData: {
        entityCode: definition.entityCode,
        fieldKey: definition.fieldKey,
        dataType: definition.dataType,
        isIndexed: definition.isIndexed,
        isSensitive: definition.isSensitive,
      },
      reason: payload.reason ?? 'Created custom field definition',
    });

    return CustomFieldResponseMapper.toDefinitionResponse(definition);
  }

  /** 9.8.3, 9.8.4, 9.8.6, 9.8.7, 9.8.8: Cập nhật cấu hình trường (Chặn đổi dataType tùy tiện) */
  public async updateDefinition(
    id: number | string,
    payload: UpdateCustomFieldDefinitionRequest,
    actorUserId?: number | null,
  ): Promise<CustomFieldDefinitionResponse> {
    const numericId = Number(id);
    try {
      const { definition, history } = this.registry.updateFieldDefinition(
        numericId,
        payload,
        actorUserId,
      );
      await this.persistDefinitionAndOptions(definition);
      await this.persistHistoryRecord(history);

      await this.auditLogService?.record({
        actorUserId: actorUserId ?? null,
        module: 'custom-fields',
        feature: 'definition',
        action: 'custom-fields.definition.update',
        resourceType: 'custom_field_definition',
        resourceId: definition.id,
        beforeData: history.beforeSnapshot,
        afterData: history.afterSnapshot,
        reason: payload.reason ?? 'Updated custom field definition',
      });

      return CustomFieldResponseMapper.toDefinitionResponse(definition);
    } catch (error) {
      const latestBlocked = this.registry.listFieldHistories({ fieldId: numericId, limit: 1 })[0];
      if (latestBlocked && latestBlocked.actionType === 'DATA_TYPE_CHANGE_BLOCKED') {
        await this.persistHistoryRecord(latestBlocked);
      }
      throw error;
    }
  }

  /** 9.8.5: Cập nhật danh sách lựa chọn có thứ tự (sortOrder) và trạng thái (status) */
  public async updateFieldOptions(
    definitionId: number | string,
    options: readonly CustomFieldOptionItem[],
    actorUserId?: number | null,
    reason?: string | null,
  ): Promise<CustomFieldDefinitionRecord> {
    const { definition, history } = this.registry.setFieldOptions(
      Number(definitionId),
      options,
      actorUserId,
      reason,
    );
    await this.persistDefinitionAndOptions(definition);
    await this.persistHistoryRecord(history);
    return definition;
  }

  /** 9.8.3 & 9.8.4: Kiểm tra bắt buộc, validation, quyền sửa từng trường và lưu giá trị */
  public async validateAndSaveRecordValues(params: {
    entityCode: string;
    recordId: string | number;
    values: Record<string, unknown>;
    mode?: 'create' | 'update';
    actor?: CustomFieldActorContext;
  }): Promise<CustomFieldValueRecord[]> {
    return this.registry.setRecordCustomFieldsAndPersist({
      ...params,
      mode: params.mode ?? 'update',
    });
  }

  /** Xóa mọi giá trị trường tùy chỉnh của một bản ghi, trả về số giá trị đã xóa */
  public async deleteRecordValues(entityCode: string, recordId: string | number): Promise<number> {
    const id = String(recordId).trim();

    // Bước 1: xóa trong database trước; database từ chối thì báo lỗi, bản trong RAM giữ nguyên
    const deletedInDb = (await this.valueRepo?.deleteByEntityAndRecord(entityCode, id)) ?? 0;

    // Bước 2: xóa bản trong RAM ở máy này và báo các máy chủ khác xóa theo
    const deletedInMemory = this.clearRecordValuesInMemory(entityCode, id);
    await this.cacheInvalidation?.publish(RECORD_VALUES_DELETED_TOPIC, {
      key: `${entityCode}:${id}`,
    });
    return Math.max(deletedInDb, deletedInMemory);
  }

  /** Làm trống các giá trị đang giữ trong RAM của một bản ghi, trả về số giá trị đã làm trống */
  private clearRecordValuesInMemory(entityCode: string, recordId: string): number {
    const storedValues = this.listStoredValues(entityCode, recordId);
    for (const stored of storedValues) {
      this.registry.hydrateFieldValue({
        ...stored,
        value: null,
        textValue: null,
        numberValue: null,
        dateValue: null,
        booleanValue: null,
        optionCode: null,
        optionLabel: null,
      });
    }
    return storedValues.length;
  }

  /** Liệt kê các giá trị đã lưu của một bản ghi, bỏ trường trống */
  private listStoredValues(
    entityCode: string,
    recordId: string | number,
  ): CustomFieldValueRecord[] {
    return this.registry
      .listRecordValues(entityCode, recordId)
      .filter((stored) => stored.value !== null && stored.value !== undefined);
  }

  /** 9.8.4 & 9.8.6: Lấy giá trị trường tùy chỉnh hiển thị trong API theo cấu hình & quyền xem */
  public async getRecordValuesForApi(
    entityCode: string,
    recordId: string | number,
    options?: {
      viewMode?: 'list' | 'detail';
      actor?: CustomFieldActorContext;
      storedOnly?: boolean;
    },
  ): Promise<Record<string, unknown>> {
    await this.hydrateRecordValuesFromDbIfNeeded(entityCode, [recordId]);
    const values = this.registry.resolveRecordCustomFieldsForApi({
      entityCode,
      recordId,
      viewMode: options?.viewMode ?? 'detail',
      actor: options?.actor,
    });
    if (!options?.storedOnly) return values;

    const storedKeys = this.listStoredValues(entityCode, recordId).map((stored) => stored.fieldKey);
    return Object.fromEntries(
      Object.entries(values).filter(([fieldKey]) => storedKeys.includes(fieldKey)),
    );
  }

  /** Lấy giá trị trường tùy chỉnh của nhiều bản ghi cùng lúc, chỉ gồm trường người gọi được xem */
  public async getBatchRecordValuesForApi(
    entityCode: string,
    recordIds: readonly (string | number)[],
    options?: {
      viewMode?: 'list' | 'detail';
      actor?: CustomFieldActorContext;
    },
  ): Promise<Map<string, Record<string, unknown>>> {
    await this.hydrateRecordValuesFromDbIfNeeded(entityCode, recordIds);
    return this.registry.resolveBatchRecordsCustomFieldsForApi({
      entityCode,
      recordIds,
      viewMode: options?.viewMode ?? 'list',
      actor: options?.actor,
    });
  }

  /** Lấy giá trị trường tùy chỉnh của một bản ghi cho màn hình chi tiết, chỉ gồm trường người gọi được xem */
  public async getRecordValuesResponse(
    entityCode: string,
    recordId: string | number,
    actor?: CustomFieldActorContext,
  ): Promise<CustomFieldRecordValuesResponse> {
    await this.hydrateRecordValuesFromDbIfNeeded(entityCode, [recordId]);
    const values = this.registry.resolveRecordCustomFieldsForApi({
      entityCode,
      recordId,
      viewMode: 'detail',
      actor,
    });
    return {
      entityCode: entityCode.trim().toLowerCase(),
      recordId: String(recordId).trim(),
      values,
    };
  }

  /** 9.8.7: Lọc danh sách recordId theo trường tùy chỉnh (Chỉ cho phép trường có isIndexed = true; ưu tiên SQL indexed query trên DB) */
  public async filterRecordIdsByCustomFields(params: {
    entityCode: string;
    filters: readonly CustomFieldFilterCondition[];
    actor?: CustomFieldActorContext | undefined;
  }): Promise<string[]> {
    return this.registry.filterRecordIdsByCustomFieldsAsync(params);
  }

  /** Tìm id các bản ghi khớp điều kiện lọc theo trường tùy chỉnh, kèm tổng số và bộ lọc đã dùng */
  public async filterRecordsEndpoint(
    payload: FilterRecordsByCustomFieldsRequest,
    actor?: CustomFieldActorContext,
  ): Promise<{
    entityCode: string;
    matchedRecordIds: string[];
    totalMatched: number;
    appliedFilters: readonly CustomFieldFilterCondition[];
  }> {
    const matchedRecordIds = await this.filterRecordIdsByCustomFields({
      entityCode: payload.entityCode,
      filters: payload.filters,
      actor,
    });
    return {
      entityCode: payload.entityCode.trim().toLowerCase(),
      matchedRecordIds,
      totalMatched: matchedRecordIds.length,
      appliedFilters: payload.filters,
    };
  }

  /** 9.8.8: Truy vấn lịch sử thay đổi cấu hình trường tùy chỉnh */
  public async listHistories(params?: {
    fieldId?: number;
    entityCode?: string;
    fieldKey?: string;
    limit?: number;
  }): Promise<CustomFieldHistoryRecord[]> {
    return this.registry.listFieldHistories(params);
  }

  /** Xem lịch sử sửa trường tùy chỉnh theo bộ lọc, có phân trang; chỉ xét tối đa 200 dòng đang giữ trong RAM */
  public async listHistoriesPaginated(
    query: ListCustomFieldHistoriesQuery,
  ): Promise<PaginatedResult<CustomFieldHistoryResponse>> {
    const { page, limit, skip } = resolvePagination(query);
    let items = this.registry.listFieldHistories({
      fieldId: query.fieldId,
      entityCode: query.entityCode,
      fieldKey: query.fieldKey,
      limit: 200,
    });
    if (query.actionType?.trim()) {
      const ct = query.actionType.trim().toUpperCase();
      items = items.filter((h) => h.actionType.toUpperCase() === ct);
    }
    const total = items.length;
    const paged = items.slice(skip, skip + limit).map(CustomFieldResponseMapper.toHistoryResponse);
    return createPaginatedResult(paged, total, page, limit);
  }

  /** Lưu định nghĩa trường tùy chỉnh và danh sách lựa chọn xuống DB; danh sách rỗng thì giữ lựa chọn cũ */
  private async persistDefinitionAndOptions(record: CustomFieldDefinitionRecord): Promise<void> {
    if (!this.definitionRepo) return;
    const savedDef = await this.definitionRepo.upsertDefinition(
      mapDefinitionRecordToEntityPayload(record),
    );
    if (savedDef && this.optionRepo && record.options.length > 0) {
      await this.optionRepo.replaceOptionsForField(
        String(savedDef.id),
        record.options.map((opt) => ({
          optionCode: opt.optionCode,
          optionLabel: opt.label,
          labelsJson: opt.labels ? JSON.stringify(opt.labels) : null,
          color: opt.color ?? null,
          sortOrder: opt.sortOrder,
          isDefault: Boolean(opt.isDefault),
          status: opt.status,
        })),
      );
    }
  }

  /** Lưu một dòng lịch sử sửa trường tùy chỉnh xuống DB, gồm dữ liệu trước và sau khi sửa */
  private async persistHistoryRecord(history: CustomFieldHistoryRecord): Promise<void> {
    if (!this.historyRepo) return;
    await this.historyRepo.recordHistory({
      fieldId: String(history.fieldId),
      entityCode: history.entityCode,
      fieldKey: history.fieldKey,
      actionType: history.actionType,
      changedFieldsJson: JSON.stringify(history.changedFields),
      beforeSnapshotJson: history.beforeSnapshot ? JSON.stringify(history.beforeSnapshot) : null,
      afterSnapshotJson: history.afterSnapshot ? JSON.stringify(history.afterSnapshot) : null,
      reason: history.reason,
      actorUserId: history.actorUserId !== null ? String(history.actorUserId) : null,
    });
  }
}

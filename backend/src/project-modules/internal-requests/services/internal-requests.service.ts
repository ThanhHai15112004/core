import { Inject, Injectable, Logger, type OnModuleInit, Optional } from '@nestjs/common';
import {
  BadRequestAppException,
  ConflictAppException,
  ExportRegistryService,
  ForbiddenAppException,
  IMPORT_DUPLICATE_STRATEGY,
  ImportRegistryService,
  NotFoundAppException,
  SequenceRegistryService,
  SettingRegistryService,
  buildImportPreviewResult,
  defaultDomainEventBus,
  defaultExportRegistry,
  defaultImportRegistry,
  defaultModuleStateRegistry,
  defaultOutboxPublisher,
  defaultSequenceRegistry,
  defaultSettingRegistry,
  pickQueuedImportActor,
  resolveImportDuplicateStrategy,
  type ImportCellIssue,
  type ImportPreviewResult,
  type ImportTemplateFileResult,
} from '@packages/kernel/index.js';
import { createPaginatedResult } from '@packages/http/index.js';
import { BaseMessagePublisherProvider, QUEUES } from '@packages/messaging/index.js';
import { AuditLogService, DataScopeService, type UserIdentity } from '@packages/security/index.js';
import {
  FILES_PUBLIC_SERVICE,
  type IFilesPublicService,
  ensureAttachedFilesExist,
} from '@modules/files/contracts/index.js';
import {
  NOTIFICATION_CHANNEL,
  NOTIFICATION_TARGET_TYPE,
  NOTIFICATIONS_PUBLIC_SERVICE,
  type INotificationsPublicService,
} from '@modules/notifications/contracts/index.js';
import {
  INTERNAL_REQUESTS_EXPORT_MAX_ROWS_SETTING,
  INTERNAL_REQUESTS_NOTIFY_SETTING,
  INTERNAL_REQUESTS_SEQUENCE_KEY,
  INTERNAL_REQUEST_ALLOWED_TRANSITIONS,
  INTERNAL_REQUEST_STATUS,
  normalizeCategoryCode,
  normalizePriorityCode,
  type InternalRequestStatusCode,
} from '../constants/internal-requests.constants.js';
import type {
  IInternalRequestsPublicService,
  InternalRequestSummaryView,
} from '../contracts/index.js';
import type { InternalRequestEntity } from '../entities/internal-request.entity.js';
import {
  buildInternalRequestsExportPayload,
  buildInternalRequestsImportTemplate,
  extractNormalizedImportRows,
  registerInternalRequestsImportExportAdapters,
} from '../helpers/internal-requests-import-export.helper.js';
import { InternalRequestMapper } from '../mappers/internal-request.mapper.js';
import { InternalRequestRepository } from '../repositories/internal-request.repository.js';
import type {
  BulkImportInternalRequestRowInput,
  BulkImportInternalRequestsInput,
  CreateInternalRequestInput,
  DecideInternalRequestInput,
  ExportInternalRequestsQuery,
  ListInternalRequestsQuery,
  PreviewImportInternalRequestsInput,
  UpdateInternalRequestInput,
} from '../requests/internal-requests.requests.js';
import type {
  BulkImportInternalRequestsResultResponse,
  ExportInternalRequestsResponse,
  InternalRequestResponse,
  InternalRequestStatsResponse,
} from '../responses/internal-requests.response.js';

@Injectable()
export class InternalRequestsService implements IInternalRequestsPublicService, OnModuleInit {
  private readonly logger = new Logger(InternalRequestsService.name);
  private readonly sequenceRegistry: SequenceRegistryService;
  private readonly settingRegistry: SettingRegistryService;
  private readonly importRegistry: ImportRegistryService;
  private readonly exportRegistry: ExportRegistryService;

  constructor(
    private readonly repository: InternalRequestRepository,
    private readonly mapper: InternalRequestMapper,
    @Optional() private readonly dataScopeService?: DataScopeService,
    @Optional() private readonly auditLogService?: AuditLogService,
    @Optional() @Inject(FILES_PUBLIC_SERVICE) private readonly filesService?: IFilesPublicService,
    @Optional()
    @Inject(NOTIFICATIONS_PUBLIC_SERVICE)
    private readonly notificationsService?: INotificationsPublicService,
    @Optional() private readonly publisher?: BaseMessagePublisherProvider,
    @Optional() sequenceRegistry?: SequenceRegistryService,
    @Optional() settingRegistry?: SettingRegistryService,
    @Optional() importRegistry?: ImportRegistryService,
    @Optional() exportRegistry?: ExportRegistryService,
  ) {
    this.sequenceRegistry = sequenceRegistry ?? defaultSequenceRegistry;
    this.settingRegistry = settingRegistry ?? defaultSettingRegistry;
    this.importRegistry = importRegistry ?? defaultImportRegistry;
    this.exportRegistry = exportRegistry ?? defaultExportRegistry;
  }

  /** Khi khởi động, đăng ký cách nhập và xuất yêu cầu nội bộ với hệ thống nhập xuất chung */
  public onModuleInit(): void {
    registerInternalRequestsImportExportAdapters({
      importRegistry: this.importRegistry,
      exportRegistry: this.exportRegistry,
      exportTemplate: (format) => this.exportImportTemplate(format),
      bulkImport: (dto, actor, options) => this.bulkImport(dto, actor, options),
      exportItems: (query, actor, options) => this.exportRequests(query, actor, options),
    });
  }

  /** Kiểm tra yêu cầu nội bộ có tồn tại không, để module khác dùng */
  public async exists(id: number): Promise<boolean> {
    const found = await this.repository.findById(id);
    return found !== null;
  }

  /** Lấy thông tin tóm tắt một yêu cầu nội bộ cho module khác; không có thì trả null */
  public async getSummaryById(id: number): Promise<InternalRequestSummaryView | null> {
    const entity = await this.repository.findById(id);
    if (!entity) return null;
    return {
      id: entity.id,
      code: entity.code,
      title: entity.title,
      categoryCode: entity.categoryCode,
      priorityCode: entity.priorityCode,
      statusCode: entity.statusCode,
      requesterId: entity.requesterId,
      organizationUnitId: entity.organizationUnitId ?? null,
    };
  }

  /** Lấy danh sách yêu cầu nội bộ có phân trang, chỉ trong phạm vi dữ liệu của người gọi */
  public async list(
    query: ListInternalRequestsQuery,
    actor?: UserIdentity,
  ): Promise<ReturnType<typeof createPaginatedResult<InternalRequestResponse>>> {
    const scopeFilter = this.dataScopeService
      ? await this.dataScopeService.resolveScopeFilter(actor, 'internal-requests', 'read')
      : undefined;

    const paged = await this.repository.findPaginated(query, scopeFilter);
    return createPaginatedResult(
      this.mapper.toResponseList(paged.items),
      paged.nullableTotal,
      paged.page,
      paged.limit,
    );
  }

  /** Thống kê yêu cầu nội bộ theo trạng thái và tổng tiền dự kiến, trong phạm vi của người gọi */
  public async getStats(actor?: UserIdentity): Promise<InternalRequestStatsResponse> {
    const scopeFilter = this.dataScopeService
      ? await this.dataScopeService.resolveScopeFilter(actor, 'internal-requests', 'read')
      : undefined;

    const stats = await this.repository.countStats(scopeFilter);
    return {
      total: stats.total,
      draftCount: stats.byStatus[INTERNAL_REQUEST_STATUS.DRAFT] ?? 0,
      pendingApprovalCount: stats.byStatus[INTERNAL_REQUEST_STATUS.PENDING_APPROVAL] ?? 0,
      approvedCount: stats.byStatus[INTERNAL_REQUEST_STATUS.APPROVED] ?? 0,
      rejectedCount: stats.byStatus[INTERNAL_REQUEST_STATUS.REJECTED] ?? 0,
      cancelledCount: stats.byStatus[INTERNAL_REQUEST_STATUS.CANCELLED] ?? 0,
      totalEstimatedAmount: stats.totalEstimatedAmount,
    };
  }

  /** Xem chi tiết một yêu cầu nội bộ; không có hoặc ngoài phạm vi dữ liệu thì báo lỗi */
  public async findById(id: number, actor?: UserIdentity): Promise<InternalRequestResponse> {
    const entity = await this.findEntityOrThrow(id, actor, 'read');
    return this.mapper.toResponse(entity);
  }

  /** Tạo yêu cầu nội bộ với mã tự sinh, lưu nháp hoặc gửi duyệt luôn rồi báo người xử lý */
  public async create(
    dto: CreateInternalRequestInput,
    actor?: UserIdentity,
  ): Promise<InternalRequestResponse> {
    const attachmentIds = this.sanitizeFileIds(dto.attachmentFileIds);
    await ensureAttachedFilesExist(this.filesService, attachmentIds);

    const orgUnitId = dto.organizationUnitId ?? actor?.organizationUnitIds?.[0] ?? null;
    const generated = await this.sequenceRegistry.nextCode(INTERNAL_REQUESTS_SEQUENCE_KEY, {
      organizationUnitId: orgUnitId,
    });

    const isSubmitting = Boolean(dto.submitImmediately);
    const now = new Date();
    const saved = await this.repository.saveEntity({
      code: generated.code,
      title: dto.title.trim(),
      description: dto.description ?? null,
      categoryCode: dto.categoryCode,
      priorityCode: dto.priorityCode,
      statusCode: isSubmitting
        ? INTERNAL_REQUEST_STATUS.PENDING_APPROVAL
        : INTERNAL_REQUEST_STATUS.DRAFT,
      estimatedAmount: dto.estimatedAmount ?? null,
      requesterId: actor?.id ?? 0,
      organizationUnitId: orgUnitId,
      assigneeId: dto.assigneeId ?? null,
      approverId: null,
      attachmentFileIdsJson: attachmentIds.length > 0 ? JSON.stringify(attachmentIds) : null,
      decisionNote: null,
      submittedAt: isSubmitting ? now : null,
      decidedAt: null,
      dueDate: dto.dueDate ? new Date(dto.dueDate) : null,
    });

    if (attachmentIds.length > 0 && this.filesService) {
      await this.filesService.syncEntityFileUsages({
        moduleName: 'internal-requests',
        entityType: 'internal_request',
        entityId: saved.id,
        fieldName: 'attachments',
        fileIds: attachmentIds,
        actorId: actor?.id ?? null,
      });
    }

    const response = this.mapper.toResponse(saved);
    await this.recordAudit('INTERNAL_REQUEST_CREATE', saved.id, null, response, actor);
    await this.publishDomainEvent(
      isSubmitting ? 'internal-requests.submitted' : 'internal-requests.created',
      response,
    );

    if (isSubmitting) {
      await this.notifyStatusChange(saved, 'SUBMITTED', actor);
    }

    return response;
  }

  /** Sửa yêu cầu nội bộ; chỉ sửa được bản nháp hoặc bản bị từ chối, còn lại báo lỗi */
  public async update(
    id: number,
    dto: UpdateInternalRequestInput,
    actor?: UserIdentity,
  ): Promise<InternalRequestResponse> {
    const entity = await this.findEntityOrThrow(id, actor, 'update');
    if (
      entity.statusCode !== INTERNAL_REQUEST_STATUS.DRAFT &&
      entity.statusCode !== INTERNAL_REQUEST_STATUS.REJECTED
    ) {
      throw new BadRequestAppException('internal-requests.cannotEditNonDraft');
    }

    const before = this.mapper.toResponse(entity);
    const attachmentIds =
      dto.attachmentFileIds !== undefined ? this.sanitizeFileIds(dto.attachmentFileIds) : undefined;
    await ensureAttachedFilesExist(this.filesService, attachmentIds ?? []);

    if (dto.title !== undefined) entity.title = dto.title.trim();
    if (dto.description !== undefined) entity.description = dto.description;
    if (dto.categoryCode !== undefined) entity.categoryCode = dto.categoryCode;
    if (dto.priorityCode !== undefined) entity.priorityCode = dto.priorityCode;
    if (dto.estimatedAmount !== undefined) entity.estimatedAmount = dto.estimatedAmount;
    if (dto.organizationUnitId !== undefined) entity.organizationUnitId = dto.organizationUnitId;
    if (dto.assigneeId !== undefined) entity.assigneeId = dto.assigneeId;
    if (dto.dueDate !== undefined) entity.dueDate = dto.dueDate ? new Date(dto.dueDate) : null;
    if (attachmentIds !== undefined) {
      entity.attachmentFileIdsJson =
        attachmentIds.length > 0 ? JSON.stringify(attachmentIds) : null;
    }

    const updated = await this.repository.saveEntity(entity);

    if (attachmentIds !== undefined && this.filesService) {
      await this.filesService.syncEntityFileUsages({
        moduleName: 'internal-requests',
        entityType: 'internal_request',
        entityId: updated.id,
        fieldName: 'attachments',
        fileIds: attachmentIds,
        actorId: actor?.id ?? null,
      });
    }

    const after = this.mapper.toResponse(updated);
    await this.recordAudit('INTERNAL_REQUEST_UPDATE', updated.id, before, after, actor);
    await this.publishDomainEvent('internal-requests.updated', after);
    return after;
  }

  /** Gửi yêu cầu đi duyệt và báo người xử lý; chỉ gửi được bản nháp hoặc bản bị từ chối */
  public async submit(id: number, actor?: UserIdentity): Promise<InternalRequestResponse> {
    const entity = await this.findEntityOrThrow(id, actor, 'update');
    this.assertTransitionAllowed(entity.statusCode, INTERNAL_REQUEST_STATUS.PENDING_APPROVAL);

    const before = this.mapper.toResponse(entity);
    entity.statusCode = INTERNAL_REQUEST_STATUS.PENDING_APPROVAL;
    entity.submittedAt = new Date();
    entity.decisionNote = null;

    const saved = await this.repository.saveEntity(entity);
    const after = this.mapper.toResponse(saved);

    await this.recordAudit('INTERNAL_REQUEST_SUBMIT', saved.id, before, after, actor);
    await this.publishDomainEvent('internal-requests.submitted', after);
    await this.notifyStatusChange(saved, 'SUBMITTED', actor);
    return after;
  }

  /** Duyệt yêu cầu đang chờ duyệt, lưu người duyệt và báo cho người tạo yêu cầu */
  public async approve(
    id: number,
    dto: DecideInternalRequestInput,
    actor?: UserIdentity,
  ): Promise<InternalRequestResponse> {
    const entity = await this.findEntityOrThrow(id, actor, 'approve');
    this.assertTransitionAllowed(entity.statusCode, INTERNAL_REQUEST_STATUS.APPROVED);

    const before = this.mapper.toResponse(entity);
    entity.statusCode = INTERNAL_REQUEST_STATUS.APPROVED;
    entity.approverId = actor?.id ?? null;
    entity.decidedAt = new Date();
    entity.decisionNote = dto.note ?? null;

    const saved = await this.repository.saveEntity(entity);
    const after = this.mapper.toResponse(saved);

    await this.recordAudit('INTERNAL_REQUEST_APPROVE', saved.id, before, after, actor);
    await this.publishDomainEvent('internal-requests.approved', after);
    await this.notifyStatusChange(saved, 'APPROVED', actor);
    return after;
  }

  /** Từ chối yêu cầu đang chờ duyệt và báo cho người tạo; không ghi lý do thì báo lỗi */
  public async reject(
    id: number,
    dto: DecideInternalRequestInput,
    actor?: UserIdentity,
  ): Promise<InternalRequestResponse> {
    const note = dto.note?.trim() ?? '';
    if (!note) {
      throw new BadRequestAppException('internal-requests.rejectReasonRequired');
    }

    const entity = await this.findEntityOrThrow(id, actor, 'approve');
    this.assertTransitionAllowed(entity.statusCode, INTERNAL_REQUEST_STATUS.REJECTED);

    const before = this.mapper.toResponse(entity);
    entity.statusCode = INTERNAL_REQUEST_STATUS.REJECTED;
    entity.approverId = actor?.id ?? null;
    entity.decidedAt = new Date();
    entity.decisionNote = note;

    const saved = await this.repository.saveEntity(entity);
    const after = this.mapper.toResponse(saved);

    await this.recordAudit('INTERNAL_REQUEST_REJECT', saved.id, before, after, actor);
    await this.publishDomainEvent('internal-requests.rejected', after);
    await this.notifyStatusChange(saved, 'REJECTED', actor);
    return after;
  }

  /** Xóa mềm yêu cầu nội bộ và gỡ liên kết tệp đính kèm; yêu cầu đã duyệt thì báo lỗi */
  public async remove(id: number, actor?: UserIdentity): Promise<{ deleted: true; id: number }> {
    const entity = await this.findEntityOrThrow(id, actor, 'delete');
    if (entity.statusCode === INTERNAL_REQUEST_STATUS.APPROVED) {
      throw new BadRequestAppException('internal-requests.cannotDeleteApproved');
    }

    const before = this.mapper.toResponse(entity);
    await this.repository.softDeleteById(entity.id);

    if (this.filesService) {
      await this.filesService.syncEntityFileUsages({
        moduleName: 'internal-requests',
        entityType: 'internal_request',
        entityId: entity.id,
        fieldName: 'attachments',
        fileIds: [],
        actorId: actor?.id ?? null,
      });
    }

    await this.recordAudit('INTERNAL_REQUEST_DELETE', entity.id, before, null, actor);
    await this.publishDomainEvent('internal-requests.deleted', {
      id: entity.id,
      code: entity.code,
    });
    return { deleted: true, id: entity.id };
  }

  /** Tạo tệp mẫu Excel hoặc CSV để nhập yêu cầu nội bộ hàng loạt */
  public exportImportTemplate(format: 'csv' | 'xlsx' = 'xlsx'): ImportTemplateFileResult {
    return buildInternalRequestsImportTemplate(format);
  }

  /** Xem trước tệp nhập: chỉ ra ô sai và mã đã có trong hệ thống, chưa lưu gì */
  public async previewImport(
    dto: PreviewImportInternalRequestsInput,
  ): Promise<ImportPreviewResult<BulkImportInternalRequestRowInput>> {
    this.assertImportPayloadPresent(dto);
    const strategy = resolveImportDuplicateStrategy(dto.duplicateStrategy, dto.skipDuplicates);
    const { mapping, extractedRows, validated } = extractNormalizedImportRows(dto);

    const existingDuplicates = new Map<
      number,
      { readonly matchedField: string; readonly matchedValue: string; readonly existingId: number }
    >();

    for (const valid of validated.validRows) {
      if (!valid.data.code) continue;
      const found = await this.repository.findByCode(valid.data.code);
      if (found) {
        existingDuplicates.set(valid.row, {
          matchedField: 'code',
          matchedValue: valid.data.code,
          existingId: found.id,
        });
      }
    }

    return buildImportPreviewResult<BulkImportInternalRequestRowInput>({
      profileCode: 'internal-requests',
      mapping,
      extractedRows,
      validRows: validated.validRows,
      validationIssues: validated.issues,
      existingDuplicates,
      duplicateStrategy: strategy,
      previewLimit: dto.previewLimit,
    });
  }

  /** Nhập yêu cầu hàng loạt; mã đã có thì bỏ qua, cập nhật hoặc báo lỗi tùy chọn; có thể chạy nền */
  public async bulkImport(
    dto: BulkImportInternalRequestsInput,
    actor?: UserIdentity,
    options: { readonly skipQueuePublish?: boolean; readonly skipHistoryRecord?: boolean } = {},
  ): Promise<BulkImportInternalRequestsResultResponse> {
    this.assertImportPayloadPresent(dto);
    const strategy = resolveImportDuplicateStrategy(dto.duplicateStrategy, dto.skipDuplicates);

    if (
      dto.async &&
      !options.skipQueuePublish &&
      this.publisher &&
      defaultModuleStateRegistry.isInfraEnabled('queue')
    ) {
      const envelope = await this.publisher.publish(
        'internal-requests.import',
        {
          operation: 'import',
          profileCode: 'internal-requests',
          module: 'internal-requests',
          executeInWorker: true,
          fileName: dto.fileName,
          items: dto.items,
          csvContent: dto.csvContent,
          xlsxBase64: dto.xlsxBase64,
          columnMapping: dto.columnMapping,
          duplicateStrategy: strategy,
          skipDuplicates: strategy === IMPORT_DUPLICATE_STRATEGY.SKIP,
          actorId: actor?.id,
          ...(actor ? { actor: pickQueuedImportActor(actor) } : {}),
        },
        QUEUES.SYSTEM_HEAVY,
      );

      return {
        totalSubmitted: dto.items?.length ?? 0,
        importedCount: 0,
        updatedCount: 0,
        skippedCount: 0,
        failedCount: 0,
        errors: [],
        queued: true,
        jobId: envelope.id,
      };
    }

    const { validated, extractedRows } = extractNormalizedImportRows(dto);
    const errors: ImportCellIssue[] = [...validated.issues];
    let importedCount = 0;
    let updatedCount = 0;
    let skippedCount = 0;
    let failedCount =
      validated.issues.length > 0 ? extractedRows.length - validated.validRows.length : 0;

    for (const valid of validated.validRows) {
      const row = valid.data;
      const existing = row.code ? await this.repository.findByCode(row.code) : null;

      if (existing) {
        if (strategy === IMPORT_DUPLICATE_STRATEGY.SKIP) {
          skippedCount++;
          continue;
        }
        if (strategy === IMPORT_DUPLICATE_STRATEGY.REJECT) {
          failedCount++;
          errors.push({
            row: valid.row,
            sheetRowNumber: valid.sheetRowNumber,
            column: 'code',
            columnLetter: 'A',
            field: 'code',
            code: 'DUPLICATE_IN_DB',
            value: row.code,
            message: `Mã yêu cầu "${row.code}" đã tồn tại (#${existing.id})`,
          });
          continue;
        }
        const refusal = await this.findImportUpdateRefusal(existing, actor);
        if (refusal) {
          failedCount++;
          errors.push({
            row: valid.row,
            sheetRowNumber: valid.sheetRowNumber,
            column: 'code',
            columnLetter: 'A',
            field: 'code',
            code: 'UPDATE_NOT_ALLOWED',
            value: row.code,
            message: refusal,
          });
          continue;
        }
        existing.title = row.title.trim();
        existing.description = row.description ?? existing.description;
        existing.categoryCode = normalizeCategoryCode(row.categoryCode ?? existing.categoryCode);
        existing.priorityCode = normalizePriorityCode(row.priorityCode ?? existing.priorityCode);
        if (row.estimatedAmount !== undefined) existing.estimatedAmount = row.estimatedAmount;
        if (row.organizationUnitId !== undefined) {
          existing.organizationUnitId = row.organizationUnitId;
        }
        await this.repository.saveEntity(existing);
        updatedCount++;
        continue;
      }

      const orgUnitId = row.organizationUnitId ?? actor?.organizationUnitIds?.[0] ?? null;
      const finalCode =
        row.code?.trim() ||
        (
          await this.sequenceRegistry.nextCode(INTERNAL_REQUESTS_SEQUENCE_KEY, {
            organizationUnitId: orgUnitId,
          })
        ).code;

      try {
        await this.repository.saveEntity({
          code: finalCode,
          title: row.title.trim(),
          description: row.description ?? null,
          categoryCode: normalizeCategoryCode(row.categoryCode),
          priorityCode: normalizePriorityCode(row.priorityCode),
          statusCode: INTERNAL_REQUEST_STATUS.DRAFT,
          estimatedAmount: row.estimatedAmount ?? null,
          requesterId: actor?.id ?? 0,
          organizationUnitId: orgUnitId,
          assigneeId: null,
          approverId: null,
          attachmentFileIdsJson: null,
          decisionNote: null,
          submittedAt: null,
          decidedAt: null,
          dueDate: null,
        });
        importedCount++;
      } catch (err) {
        failedCount++;
        errors.push({
          row: valid.row,
          sheetRowNumber: valid.sheetRowNumber,
          column: 'code',
          columnLetter: 'A',
          field: 'code',
          code: 'CREATE_FAILED',
          value: finalCode,
          message: err instanceof Error ? err.message : String(err),
        });
      }
    }

    await this.recordAudit(
      'INTERNAL_REQUEST_BULK_IMPORT',
      0,
      null,
      { importedCount, updatedCount, skippedCount, failedCount },
      actor,
    );

    return {
      totalSubmitted: extractedRows.length,
      importedCount,
      updatedCount,
      skippedCount,
      failedCount,
      errors,
    };
  }

  /** Xuất yêu cầu nội bộ trong phạm vi của người gọi ra Excel hoặc CSV; có thể chạy nền */
  public async exportRequests(
    query: ExportInternalRequestsQuery,
    actor?: UserIdentity,
    options: { readonly skipQueuePublish?: boolean; readonly skipHistoryRecord?: boolean } = {},
  ): Promise<ExportInternalRequestsResponse> {
    const format: 'csv' | 'xlsx' = query.format === 'csv' ? 'csv' : 'xlsx';
    const maxRows = this.settingRegistry.getNumber(
      INTERNAL_REQUESTS_EXPORT_MAX_ROWS_SETTING,
      undefined,
      5000,
    );
    const effectiveLimit = Math.min(maxRows, Math.max(1, query.limit ?? maxRows));

    if (
      query.async &&
      !options.skipQueuePublish &&
      this.publisher &&
      defaultModuleStateRegistry.isInfraEnabled('queue')
    ) {
      const envelope = await this.publisher.publish(
        'internal-requests.export',
        {
          operation: 'export',
          profileCode: 'internal-requests',
          module: 'internal-requests',
          executeInWorker: true,
          format,
          query: { ...query, limit: effectiveLimit, async: false },
          actorId: actor?.id,
          ...(actor ? { actor: pickQueuedImportActor(actor) } : {}),
        },
        QUEUES.SYSTEM_HEAVY,
      );

      return {
        fileName: `danh_sach_yeu_cau_noi_bo.${format}`,
        contentType:
          format === 'csv'
            ? 'text/csv; charset=utf-8'
            : 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        format,
        totalExported: 0,
        queued: true,
        jobId: envelope.id,
      };
    }

    const scopeFilter = this.dataScopeService
      ? await this.dataScopeService.resolveScopeFilter(actor, 'internal-requests', 'read')
      : undefined;

    const entities = await this.repository.findForExport(
      {
        search: query.search,
        statusCode: query.statusCode,
        categoryCode: query.categoryCode,
        priorityCode: query.priorityCode,
        organizationUnitId: query.organizationUnitId,
        limit: effectiveLimit,
      },
      scopeFilter,
    );

    const payload = buildInternalRequestsExportPayload({
      items: this.mapper.toResponseList(entities),
      format,
      title: query.title,
    });

    await this.recordAudit(
      'INTERNAL_REQUEST_EXPORT',
      0,
      null,
      { format, totalExported: payload.totalExported },
      actor,
    );

    return payload;
  }

  /** Tìm yêu cầu nội bộ theo id; không có hoặc người gọi không có phạm vi dữ liệu thì báo lỗi */
  private async findEntityOrThrow(
    id: number,
    actor: UserIdentity | undefined,
    action: string,
  ): Promise<InternalRequestEntity> {
    const entity = await this.repository.findById(id);
    if (!entity) {
      throw new NotFoundAppException('internal-requests.notFound', { id });
    }

    if (actor && this.dataScopeService) {
      const access = await this.dataScopeService.canAccessRecord(
        actor,
        'internal-requests',
        {
          id: entity.id,
          ownerId: entity.requesterId,
          primaryOrganizationUnitId: entity.organizationUnitId,
        },
        action,
      );
      if (!access.allowed) {
        throw new ForbiddenAppException('internal-requests.forbiddenScope');
      }
    }

    return entity;
  }

  /** Lý do file nhập không được ghi đè yêu cầu đã có, theo đúng luật như khi sửa tay; được phép thì trả null */
  private async findImportUpdateRefusal(
    existing: InternalRequestEntity,
    actor: UserIdentity | undefined,
  ): Promise<string | null> {
    if (
      existing.statusCode !== INTERNAL_REQUEST_STATUS.DRAFT &&
      existing.statusCode !== INTERNAL_REQUEST_STATUS.REJECTED
    ) {
      return `Yêu cầu "${existing.code}" không còn ở trạng thái Nháp hoặc Từ chối nên không được ghi đè`;
    }
    try {
      await this.findEntityOrThrow(existing.id, actor, 'update');
    } catch (error) {
      if (!(error instanceof ForbiddenAppException)) throw error;
      return `Bạn không có phạm vi dữ liệu để sửa yêu cầu "${existing.code}"`;
    }
    return null;
  }

  /** Báo lỗi nếu không được đổi từ trạng thái này sang trạng thái kia (vd đã duyệt thì không đổi nữa) */
  private assertTransitionAllowed(
    fromStatus: InternalRequestStatusCode,
    toStatus: InternalRequestStatusCode,
  ): void {
    const allowed = INTERNAL_REQUEST_ALLOWED_TRANSITIONS[fromStatus] ?? [];
    if (!allowed.includes(toStatus)) {
      throw new ConflictAppException('internal-requests.invalidTransition', undefined, {
        fromStatus,
        toStatus,
      });
    }
  }

  /** Báo lỗi nếu yêu cầu nhập không kèm dữ liệu nào: danh sách, tệp CSV hay tệp Excel */
  private assertImportPayloadPresent(dto: PreviewImportInternalRequestsInput): void {
    const hasItems = Array.isArray(dto.items) && dto.items.length > 0;
    const hasCsv = Boolean(dto.csvContent?.trim());
    const hasXlsx = Boolean(dto.xlsxBase64?.trim());
    if (!hasItems && !hasCsv && !hasXlsx) {
      throw new BadRequestAppException('internal-requests.importPayloadRequired');
    }
  }

  /** Làm sạch danh sách id tệp đính kèm: bỏ số sai và số trùng */
  private sanitizeFileIds(ids?: readonly number[]): number[] {
    if (!Array.isArray(ids)) return [];
    return [...new Set(ids.map(Number).filter((n) => Number.isInteger(n) && n > 0))];
  }

  /** Ghi nhật ký kiểm toán cho yêu cầu nội bộ; ghi hỏng thì chỉ cảnh báo, không ném lỗi */
  private async recordAudit(
    action: string,
    entityId: number,
    beforeData: unknown,
    afterData: unknown,
    actor?: UserIdentity,
  ): Promise<void> {
    if (!this.auditLogService) return;
    try {
      await this.auditLogService.record({
        module: 'internal-requests',
        feature: 'internal_requests',
        action,
        resourceType: 'internal_request',
        resourceId: String(entityId),
        actor,
        beforeData: beforeData as Record<string, unknown> | null,
        afterData: afterData as Record<string, unknown> | null,
      });
    } catch (error) {
      this.logger.warn(`Audit log failed for ${action}: ${String(error)}`);
    }
  }

  /** Phát sự kiện cho webhook và module khác: ghi vào outbox, chưa có outbox thì phát ngay; hỏng thì bỏ qua */
  private async publishDomainEvent(topic: string, payload: object): Promise<void> {
    try {
      const event = defaultDomainEventBus.resolveEvent({
        type: topic,
        dotName: topic,
        sourceModule: 'internal-requests',
        payload: { ...payload },
      });
      const { persisted } = await defaultOutboxPublisher.enqueue(event);
      if (!persisted) await defaultDomainEventBus.publish(event);
    } catch (error) {
      this.logger.warn(`Domain event publish skipped for ${topic}: ${String(error)}`);
    }
  }

  /** Gửi thông báo trong app khi yêu cầu được gửi duyệt, duyệt hoặc từ chối; gửi hỏng thì bỏ qua */
  private async notifyStatusChange(
    entity: InternalRequestEntity,
    eventKind: 'SUBMITTED' | 'APPROVED' | 'REJECTED',
    actor?: UserIdentity,
  ): Promise<void> {
    const shouldNotify = this.settingRegistry.getBoolean(
      INTERNAL_REQUESTS_NOTIFY_SETTING,
      undefined,
      true,
    );
    if (!shouldNotify || !this.notificationsService) return;

    const targetUserId =
      eventKind === 'SUBMITTED' ? (entity.assigneeId ?? entity.requesterId) : entity.requesterId;
    if (!targetUserId || targetUserId <= 0) return;

    const titleMap = {
      SUBMITTED: `Yêu cầu ${entity.code} đang chờ phê duyệt`,
      APPROVED: `Yêu cầu ${entity.code} đã được phê duyệt`,
      REJECTED: `Yêu cầu ${entity.code} bị từ chối`,
    };

    try {
      await this.notificationsService.dispatch({
        title: titleMap[eventKind],
        content: `${entity.title}${entity.decisionNote ? ` — Ghi chú: ${entity.decisionNote}` : ''}`,
        targetType: NOTIFICATION_TARGET_TYPE.SINGLE_USER,
        userId: targetUserId,
        channels: [NOTIFICATION_CHANNEL.IN_APP],
        referenceModule: 'internal-requests',
        referenceType: 'internal_request',
        referenceId: String(entity.id),
        actionUrl: `/internal-requests?id=${entity.id}`,
        senderUserId: actor?.id ?? null,
        organizationUnitId: entity.organizationUnitId ?? null,
      });
    } catch (error) {
      this.logger.warn(`Notification dispatch skipped for ${entity.code}: ${String(error)}`);
    }
  }
}

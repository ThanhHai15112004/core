import { Inject, Injectable, Optional } from '@nestjs/common';
import {
  ConflictAppException,
  NotFoundAppException,
  SEQUENCE_STATUS,
  type SequenceGenerateContext,
  type SequenceGeneratedResult,
  type SequenceManifestItem,
  type SequencePreviewInput,
  type SequencePreviewResult,
  SequenceRegistryService,
  type SequenceStatusCode,
  UnprocessableEntityAppException,
  defaultSequenceRegistry,
  parseNumericUserId,
  validateSequenceRule,
} from '@packages/kernel/index.js';
import { TransactionManager } from '@packages/database/index.js';
import { AuditLogService, type UserIdentity } from '@packages/security/index.js';
import type {
  ISequencesPublicService,
  SequenceRuleHistoryRecord,
  SequenceRuleSummary,
  SyncSequencesResult,
} from '../contracts/index.js';
import {
  mapSequenceEntityToDefinition,
  mapSequenceEntityToSummary,
  mapSequenceHistoryEntityToRecord,
  recordSequenceAudit,
  saveSequenceHistory,
  serializeSequenceRuleState,
  syncManifestSequencesToDatabaseAndRegistry,
  syncSequenceEntityToRegistry,
} from '../helpers/sequences.helper.js';
import type { SequenceRuleEntity } from '../entities/sequence-rule.entity.js';
import { SequenceCounterRepository } from '../repositories/sequence-counter.repository.js';
import { SequenceRuleHistoryRepository } from '../repositories/sequence-rule-history.repository.js';
import { SequenceRuleRepository } from '../repositories/sequence-rule.repository.js';
import type {
  CreateSequenceRuleRequest,
  ListSequenceHistoryQuery,
  ListSequenceRulesQuery,
  PreviewSequenceRequest,
  UpdateSequenceRuleRequest,
} from '../requests/sequences.requests.js';
import type { SequenceRuleChange } from '../types/sequences.types.js';

@Injectable()
export class SequencesService implements ISequencesPublicService {
  private readonly registry: SequenceRegistryService;
  private rulesLoadedFromDatabase = false;

  constructor(
    private readonly ruleRepository: SequenceRuleRepository,
    private readonly counterRepository: SequenceCounterRepository,
    private readonly historyRepository: SequenceRuleHistoryRepository,
    private readonly transactionManager: TransactionManager,
    @Optional()
    @Inject(SequenceRegistryService)
    sequenceRegistry?: SequenceRegistryService | null,
    @Optional()
    @Inject(AuditLogService)
    private readonly auditLogService?: AuditLogService | null,
  ) {
    this.registry = sequenceRegistry ?? defaultSequenceRegistry;
    this.bindPersistentBackendToRegistry();
  }

  /** Quy tắc và số thứ tự đều lấy từ database, để nhiều tiến trình không bao giờ cấp trùng mã. */
  private bindPersistentBackendToRegistry(): void {
    this.registry.setPersistentBackend({
      ruleLoader: async (key) => mapSequenceEntityToDefinition(await this.getSavedRule(key)),
      allocator: async ({ rule, periodKey, organizationUnitId, unitScopeKey, count }) => {
        // Bản cũ lưu bộ đếm theo id tạm, nên tìm theo khóa quy tắc để đếm tiếp thay vì đếm lại từ 1
        const counter = await this.counterRepository.findCurrentCounter(
          rule.key,
          periodKey,
          unitScopeKey,
        );
        return this.counterRepository.allocateRange({
          sequenceId: counter?.sequenceId ?? rule.id!,
          sequenceKey: rule.key,
          periodKey,
          organizationUnitId,
          unitScopeKey,
          startValue: rule.startValue,
          step: rule.step,
          count,
        });
      },
      existenceChecker: async (params) => this.counterRepository.isCodeAlreadyUsed(params),
    });
  }

  /** Đồng bộ quy tắc sinh mã do các module khai báo vào database và RAM, trả về số quy tắc đang có */
  public async syncManifests(
    customSequences?: readonly SequenceManifestItem[],
  ): Promise<SyncSequencesResult> {
    return syncManifestSequencesToDatabaseAndRegistry({
      customSequences,
      registry: this.registry,
      ruleRepository: this.ruleRepository,
    });
  }

  /** Lấy danh sách quy tắc sinh mã theo bộ lọc, kèm số đếm hiện tại của từng quy tắc */
  public async listSequences(query?: ListSequenceRulesQuery): Promise<SequenceRuleSummary[]> {
    await this.ensureRulesLoaded();
    const rules = await this.ruleRepository.findFiltered(query);
    const counters = await this.counterRepository.findAllCounters();
    return rules.map((rule) => mapSequenceEntityToSummary(rule, counters));
  }

  /** Xem chi tiết một quy tắc sinh mã kèm số đếm hiện tại */
  public async getSequenceByKey(key: string): Promise<SequenceRuleSummary> {
    return this.addCurrentCounters(await this.getSavedRule(key));
  }

  /** Xem trước mã theo quy tắc đang lưu trong DB, để giống với mã sẽ cấp thật. */
  public async preview(
    input: PreviewSequenceRequest | SequencePreviewInput,
  ): Promise<SequencePreviewResult> {
    await this.ensureRulesLoaded();
    const savedRule = input.key ? await this.ruleRepository.findByKey(input.key) : null;
    if (savedRule) syncSequenceEntityToRegistry(savedRule, this.registry);
    return this.registry.preview(input);
  }

  /** Tạo quy tắc sinh mã mới và ghi lịch sử; khóa đã tồn tại thì báo lỗi trùng */
  public async createSequenceRule(
    dto: CreateSequenceRuleRequest,
    actor?: UserIdentity,
  ): Promise<SequenceRuleSummary> {
    await this.ensureRulesLoaded();
    const normalizedKey = dto.key.trim().toLowerCase();
    const moduleName = (dto.module ?? normalizedKey.split('.')[0] ?? 'sequences')
      .trim()
      .toLowerCase();

    if (await this.ruleRepository.findByKey(normalizedKey)) {
      throw new ConflictAppException(`Sequence rule '${normalizedKey}' already exists`);
    }

    const validated = validateSequenceRule({
      key: normalizedKey,
      name: dto.name,
      prefix: dto.prefix,
      suffix: dto.suffix,
      separator: dto.separator,
      dateFormat: dto.dateFormat,
      templatePattern: dto.templatePattern,
      paddingLength: dto.paddingLength,
      startValue: dto.startValue,
      step: dto.step,
      resetPolicy: dto.resetPolicy,
      scopeByUnit: dto.scopeByUnit,
      timezone: dto.timezone,
    });

    const actorUserId = parseNumericUserId(actor?.id);

    return this.saveRuleWithHistory(
      {
        sequenceKey: normalizedKey,
        module: moduleName,
        name: validated.name,
        description: dto.description?.trim() ?? null,
        prefix: validated.prefix,
        suffix: validated.suffix,
        separator: validated.separator,
        dateFormat: validated.dateFormat,
        templatePattern: validated.templatePattern,
        paddingLength: validated.paddingLength,
        startValue: validated.startValue,
        step: validated.step,
        resetPolicy: validated.resetPolicy,
        scopeByUnit: validated.scopeByUnit,
        timezone: validated.timezone,
        isSystem: dto.isSystem ?? false,
        status: SEQUENCE_STATUS.ACTIVE,
        updatedBy: actorUserId,
      },
      {
        action: 'CREATE',
        oldState: null,
        actor,
        reason: dto.reason ?? 'Tạo mới quy tắc sinh mã nghiệp vụ',
      },
    );
  }

  /** Sửa hoặc ngừng dùng một quy tắc sinh mã và ghi lịch sử; trường không gửi lên thì giữ như cũ */
  public async updateSequenceRule(
    key: string,
    dto: UpdateSequenceRuleRequest,
    actor?: UserIdentity,
  ): Promise<SequenceRuleSummary> {
    const currentRule = await this.getSavedRule(key);
    const existing = mapSequenceEntityToDefinition(currentRule);
    const oldState = serializeSequenceRuleState(existing);

    const validated = validateSequenceRule({
      key: existing.key,
      name: dto.name ?? existing.name,
      prefix: dto.prefix !== undefined ? dto.prefix : existing.prefix,
      suffix: dto.suffix !== undefined ? dto.suffix : existing.suffix,
      separator: dto.separator !== undefined ? dto.separator : existing.separator,
      dateFormat: dto.dateFormat !== undefined ? dto.dateFormat : existing.dateFormat,
      templatePattern:
        dto.templatePattern !== undefined ? dto.templatePattern : existing.templatePattern,
      paddingLength: dto.paddingLength ?? existing.paddingLength,
      startValue: dto.startValue ?? existing.startValue,
      step: dto.step ?? existing.step,
      resetPolicy: dto.resetPolicy !== undefined ? dto.resetPolicy : existing.resetPolicy,
      scopeByUnit: dto.scopeByUnit !== undefined ? dto.scopeByUnit : existing.scopeByUnit,
      timezone: dto.timezone ?? existing.timezone,
    });

    if (
      dto.status !== undefined &&
      dto.status !== SEQUENCE_STATUS.ACTIVE &&
      dto.status !== SEQUENCE_STATUS.ARCHIVED
    ) {
      throw new UnprocessableEntityAppException('sequences.invalidSequenceStatus');
    }

    const actorUserId = parseNumericUserId(actor?.id);
    const nextStatus = (dto.status as SequenceStatusCode | undefined) ?? existing.status;

    return this.saveRuleWithHistory(
      {
        ...currentRule,
        name: validated.name,
        description:
          dto.description !== undefined ? (dto.description?.trim() ?? null) : existing.description,
        prefix: validated.prefix,
        suffix: validated.suffix,
        separator: validated.separator,
        dateFormat: validated.dateFormat,
        templatePattern: validated.templatePattern,
        paddingLength: validated.paddingLength,
        startValue: validated.startValue,
        step: validated.step,
        resetPolicy: validated.resetPolicy,
        scopeByUnit: validated.scopeByUnit,
        timezone: validated.timezone,
        status: nextStatus,
        updatedBy: actorUserId,
      },
      {
        action: nextStatus === SEQUENCE_STATUS.ARCHIVED ? 'ARCHIVE' : 'UPDATE',
        oldState,
        actor,
        reason: dto.reason ?? 'Cập nhật cấu hình quy tắc sinh mã nghiệp vụ',
      },
    );
  }

  /** Cấp một mã mới theo quy tắc; quy tắc đã ngừng dùng thì báo lỗi */
  public async nextCode(
    key: string,
    context?: SequenceGenerateContext,
  ): Promise<SequenceGeneratedResult> {
    const batch = await this.nextBatch(key, 1, context);
    return batch[0]!;
  }

  /** Cấp liền một lúc nhiều mã nối tiếp nhau theo quy tắc; quy tắc đã ngừng dùng thì báo lỗi */
  public async nextBatch(
    key: string,
    count = 1,
    context?: SequenceGenerateContext,
  ): Promise<SequenceGeneratedResult[]> {
    const rule = await this.getSavedRule(key);
    if (rule.status !== SEQUENCE_STATUS.ACTIVE) {
      throw new UnprocessableEntityAppException(
        `Sequence rule '${rule.sequenceKey}' is archived and cannot generate new codes`,
      );
    }

    return this.registry.nextBatch(rule.sequenceKey, count, context);
  }

  /** Xem lịch sử thay đổi quy tắc sinh mã, lọc theo quy tắc, thao tác và người sửa */
  public async listHistory(query?: ListSequenceHistoryQuery): Promise<SequenceRuleHistoryRecord[]> {
    const rows = await this.historyRepository.findFiltered({
      sequenceKey: query?.sequenceKey,
      action: query?.action,
      actorUserId: query?.actorUserId,
      limit: query?.limit,
    });
    return rows.map((r) => mapSequenceHistoryEntityToRecord(r));
  }

  /** Lưu quy tắc module khai báo trong manifest vào database, ở lần dùng đầu tiên. */
  private async ensureRulesLoaded(): Promise<void> {
    if (!this.rulesLoadedFromDatabase) {
      await this.syncManifests();
      this.rulesLoadedFromDatabase = true;
    }
  }

  /** Đọc quy tắc mới nhất từ database, vì tiến trình khác có thể vừa sửa nó. */
  private async getSavedRule(key: string): Promise<SequenceRuleEntity> {
    await this.ensureRulesLoaded();
    const rule =
      (await this.ruleRepository.findByKey(key)) ?? (await this.saveRuleDeclaredInCode(key));
    if (!rule) {
      throw new NotFoundAppException(`Sequence rule '${key.trim().toLowerCase()}' not found`);
    }
    return rule;
  }

  /** Module cũng có thể khai báo quy tắc ngay trong code: lưu vào database rồi mới dùng. */
  private async saveRuleDeclaredInCode(key: string): Promise<SequenceRuleEntity | null> {
    const declaredRule = this.registry.getRule(key);
    if (!declaredRule) {
      return null;
    }
    await this.syncManifests([declaredRule]);
    return this.ruleRepository.findByKey(key);
  }

  /** Lưu quy tắc cùng lịch sử trong một transaction; lưu xong mới đưa quy tắc vào sử dụng. */
  private async saveRuleWithHistory(
    rule: Partial<SequenceRuleEntity>,
    changeInfo: Pick<SequenceRuleChange, 'action' | 'oldState' | 'actor' | 'reason'>,
  ): Promise<SequenceRuleSummary> {
    const { savedRule, change } = await this.transactionManager.runInTransaction(async () => {
      const savedRule = await this.ruleRepository.saveEntity(rule);
      const change: SequenceRuleChange = {
        ...changeInfo,
        sequenceId: savedRule.id,
        sequenceKey: savedRule.sequenceKey,
        newState: serializeSequenceRuleState(mapSequenceEntityToDefinition(savedRule)),
      };
      await saveSequenceHistory(change, this.historyRepository);
      return { savedRule, change };
    });

    syncSequenceEntityToRegistry(savedRule, this.registry);
    await recordSequenceAudit(change, this.auditLogService);
    return this.addCurrentCounters(savedRule);
  }

  /** Thêm số hiện tại vào quy tắc; đọc từ database vì tiến trình khác cũng đang cấp mã. */
  private async addCurrentCounters(rule: SequenceRuleEntity): Promise<SequenceRuleSummary> {
    const counters = await this.counterRepository.findBySequenceKey(rule.sequenceKey);
    return mapSequenceEntityToSummary(rule, counters);
  }
}

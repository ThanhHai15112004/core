import {
  type RegisteredSequenceRuleDefinition,
  type SequenceCounterSnapshot,
  SEQUENCE_DATE_FORMAT_NAME_BY_CODE,
  SEQUENCE_RESET_POLICY_NAME_BY_CODE,
  SEQUENCE_STATUS,
  type SequenceDateFormatCode,
  type SequenceManifestItem,
  type SequenceRegistryService,
  type SequenceResetPolicyCode,
  type SequenceStatusCode,
  computeSequencePeriodKey,
  discoverManifestSequences,
  formatSequenceCode,
  parseNumericUserId,
  resolveSequenceDateParts,
  safeJsonParseObject,
  validateSequenceRule,
} from '@packages/kernel/index.js';
import { RequestContextService } from '@packages/logging/index.js';
import type { AuditLogService, UserIdentity } from '@packages/security/index.js';
import type {
  SequenceRuleHistoryRecord,
  SequenceRuleSummary,
  SyncSequencesResult,
} from '../contracts/index.js';
import type { SequenceCounterEntity } from '../entities/sequence-counter.entity.js';
import type { SequenceRuleHistoryEntity } from '../entities/sequence-rule-history.entity.js';
import type { SequenceRuleEntity } from '../entities/sequence-rule.entity.js';
import { SEQUENCES_AUDIT_META, type SequenceHistoryActionType } from '../enum/sequences.enum.js';
import type { SequenceRuleHistoryRepository } from '../repositories/sequence-rule-history.repository.js';
import type { SequenceRuleChange, SyncManifestSequencesParams } from '../types/sequences.types.js';

/** Đổi một dòng sequence_rules trong database thành quy tắc mà registry dùng để sinh mã. */
export function mapSequenceEntityToDefinition(
  entity: SequenceRuleEntity,
): RegisteredSequenceRuleDefinition {
  const dateFormat = (entity.dateFormat ?? 1) as SequenceDateFormatCode;
  const resetPolicy = (entity.resetPolicy ?? 2) as SequenceResetPolicyCode;
  return {
    id: entity.id,
    key: entity.sequenceKey.trim().toLowerCase(),
    module: entity.module.trim().toLowerCase(),
    name: entity.name,
    description: entity.description ?? null,
    prefix: entity.prefix ?? '',
    suffix: entity.suffix ?? '',
    separator: entity.separator ?? '-',
    dateFormat,
    dateFormatName: SEQUENCE_DATE_FORMAT_NAME_BY_CODE[dateFormat] ?? 'YYYY',
    templatePattern: entity.templatePattern ?? null,
    paddingLength: Number(entity.paddingLength ?? 6),
    startValue: Number(entity.startValue ?? 1),
    step: Number(entity.step ?? 1),
    resetPolicy,
    resetPolicyName: SEQUENCE_RESET_POLICY_NAME_BY_CODE[resetPolicy] ?? 'YEARLY',
    scopeByUnit: Boolean(entity.scopeByUnit),
    timezone: entity.timezone || 'Asia/Ho_Chi_Minh',
    isSystem: Boolean(entity.isSystem),
    status: (entity.status as SequenceStatusCode | undefined) ?? SEQUENCE_STATUS.ACTIVE,
    updatedBy: entity.updatedBy ?? null,
    updatedAt: entity.updatedAt ? entity.updatedAt.toISOString() : new Date().toISOString(),
  };
}

/** Nạp một quy tắc sinh mã từ database vào RAM để dùng khi cấp mã */
export function syncSequenceEntityToRegistry(
  entity: SequenceRuleEntity,
  registry: SequenceRegistryService,
): RegisteredSequenceRuleDefinition {
  return registry.registerRule(mapSequenceEntityToDefinition(entity), { silent: true });
}

/** Đổi dòng bộ đếm sinh mã trong database sang dạng gọn: số hiện tại, kỳ và đơn vị áp dụng */
function mapSequenceCounterEntityToSnapshot(
  entity: SequenceCounterEntity,
): SequenceCounterSnapshot {
  return {
    sequenceKey: entity.sequenceKey,
    periodKey: entity.periodKey,
    organizationUnitId: entity.organizationUnitId ?? null,
    unitScopeKey: entity.unitScopeKey,
    currentValue: Number(entity.currentValue),
    updatedAt: entity.updatedAt ? entity.updatedAt.toISOString() : new Date().toISOString(),
  };
}

/** Ghép quy tắc với số hiện tại của các bộ đếm thành dữ liệu cho trang quản trị. */
export function mapSequenceEntityToSummary(
  entity: SequenceRuleEntity,
  allCounters: readonly SequenceCounterEntity[],
): SequenceRuleSummary {
  const def = mapSequenceEntityToDefinition(entity);
  const dateParts = resolveSequenceDateParts(undefined, def.timezone);
  const currentPeriodKey = computeSequencePeriodKey(def.resetPolicy, dateParts);
  const counters = allCounters
    .filter((c) => c.sequenceKey === entity.sequenceKey)
    .map(mapSequenceCounterEntityToSnapshot);
  const activePeriodCounters = counters.filter((c) => c.periodKey === currentPeriodKey);
  const currentCounterValue = activePeriodCounters.reduce(
    (max, c) => Math.max(max, c.currentValue),
    0,
  );

  const previewSeq =
    currentCounterValue > 0
      ? Math.max(currentCounterValue + def.step, def.startValue)
      : def.startValue;
  const formatted = formatSequenceCode(def, previewSeq, {
    unitCode: def.scopeByUnit ? 'HCM' : undefined,
    timezone: def.timezone,
  });

  return {
    id: def.id ?? 0,
    key: def.key,
    module: def.module,
    name: def.name,
    description: def.description,
    prefix: def.prefix,
    suffix: def.suffix,
    separator: def.separator,
    dateFormat: def.dateFormat,
    dateFormatName: def.dateFormatName,
    templatePattern: def.templatePattern,
    resolvedTemplate: formatted.resolvedTemplate,
    paddingLength: def.paddingLength,
    startValue: def.startValue,
    step: def.step,
    resetPolicy: def.resetPolicy,
    resetPolicyName: def.resetPolicyName,
    scopeByUnit: def.scopeByUnit,
    timezone: def.timezone,
    samplePreview: formatted.code,
    currentPeriodKey,
    currentCounterValue,
    counters,
    isSystem: def.isSystem,
    status: def.status,
    statusName: def.status === SEQUENCE_STATUS.ARCHIVED ? 'ARCHIVED' : 'ACTIVE',
    updatedBy: def.updatedBy ?? null,
    updatedAt: def.updatedAt ?? new Date().toISOString(),
  };
}

/** Chụp lại toàn bộ cấu hình của quy tắc sinh mã để lưu vào lịch sử thay đổi */
export function serializeSequenceRuleState(
  def: RegisteredSequenceRuleDefinition,
): Record<string, unknown> {
  return {
    key: def.key,
    module: def.module,
    name: def.name,
    description: def.description,
    prefix: def.prefix,
    suffix: def.suffix,
    separator: def.separator,
    dateFormat: def.dateFormat,
    dateFormatName: def.dateFormatName,
    templatePattern: def.templatePattern,
    paddingLength: def.paddingLength,
    startValue: def.startValue,
    step: def.step,
    resetPolicy: def.resetPolicy,
    resetPolicyName: def.resetPolicyName,
    scopeByUnit: def.scopeByUnit,
    timezone: def.timezone,
    status: def.status,
  };
}

/** Đổi dòng lịch sử quy tắc sinh mã trong database sang dạng trả về, đọc lại cấu hình cũ và mới từ JSON */
export function mapSequenceHistoryEntityToRecord(
  entity: SequenceRuleHistoryEntity,
): SequenceRuleHistoryRecord {
  const actionUpper = entity.action.toUpperCase();
  const action: SequenceHistoryActionType =
    actionUpper === 'CREATE' || actionUpper === 'RESET_COUNTER' || actionUpper === 'ARCHIVE'
      ? actionUpper
      : 'UPDATE';

  return {
    id: entity.id,
    sequenceId: entity.sequenceId,
    sequenceKey: entity.sequenceKey,
    action,
    oldState: safeJsonParseObject(entity.oldStateJson, null),
    newState: safeJsonParseObject(entity.newStateJson, null) ?? {},
    actorUserId: entity.actorUserId ?? null,
    actorIdentifier: entity.actorIdentifier ?? null,
    reason: entity.reason ?? null,
    ipAddress: entity.ipAddress ?? null,
    userAgent: entity.userAgent ?? null,
    requestId: entity.requestId ?? null,
    correlationId: entity.correlationId ?? null,
    createdAt: entity.createdAt ? entity.createdAt.toISOString() : new Date().toISOString(),
  };
}

/** Lấy thông tin người thao tác và request hiện tại để ghi lịch sử và audit. */
function resolveChangeContext(change: SequenceRuleChange) {
  const reqCtx = RequestContextService.current();
  const actor = change.actor ?? (reqCtx?.actor as UserIdentity | undefined);
  const actorUserId = parseNumericUserId(actor?.id ?? reqCtx?.userId);
  const actorName =
    actor?.email ?? actor?.username ?? (actorUserId ? `user:${actorUserId}` : 'system');
  // Email và thông tin trình duyệt có thể rất dài, nên cắt cho vừa cột trong bảng
  return {
    actorUserId,
    actorIdentifier: actorName.slice(0, 150),
    reason: change.reason,
    ipAddress: reqCtx?.ipAddress ?? '127.0.0.1',
    userAgent: reqCtx?.userAgent?.slice(0, 255) ?? null,
    requestId: (reqCtx?.requestId ?? reqCtx?.correlationId)?.slice(0, 128) ?? null,
    correlationId: reqCtx?.correlationId?.slice(0, 128) ?? null,
  };
}

/** Lưu lịch sử thay đổi quy tắc; gọi trong cùng transaction với lúc lưu quy tắc. */
export async function saveSequenceHistory(
  change: SequenceRuleChange,
  historyRepository: SequenceRuleHistoryRepository,
): Promise<void> {
  await historyRepository.saveEntity({
    sequenceId: change.sequenceId,
    sequenceKey: change.sequenceKey,
    action: change.action,
    oldStateJson: change.oldState ? JSON.stringify(change.oldState) : null,
    newStateJson: JSON.stringify(change.newState),
    ...resolveChangeContext(change),
  });
}

/** Ghi audit log sau khi quy tắc đã lưu; audit lỗi không làm hỏng thao tác. */
export async function recordSequenceAudit(
  change: SequenceRuleChange,
  auditLogService: AuditLogService | null | undefined,
): Promise<void> {
  try {
    await auditLogService?.record({
      actor: change.actor,
      module: SEQUENCES_AUDIT_META.MODULE,
      feature: SEQUENCES_AUDIT_META.FEATURES.SEQUENCES,
      action: `sequence.${change.action.toLowerCase()}`,
      resourceType: 'sequence_rule',
      resourceId: change.sequenceKey,
      beforeData: change.oldState,
      afterData: change.newState,
      ...resolveChangeContext(change),
    });
  } catch {
    // Ignore audit log error
  }
}

/** Thêm vào database các quy tắc sinh mã module khai báo mà chưa có, giữ nguyên phần admin đã sửa, rồi nạp vào RAM */
export async function syncManifestSequencesToDatabaseAndRegistry(
  params: SyncManifestSequencesParams,
): Promise<SyncSequencesResult> {
  const { customSequences, registry, ruleRepository } = params;

  const manifestSequences = customSequences ?? discoverManifestSequences();
  const syncedModules = new Set<string>();

  const merged = new Map<string, SequenceManifestItem>();
  for (const item of manifestSequences) {
    const normalizedKey = item.key.trim().toLowerCase();
    merged.set(normalizedKey, item);
    syncedModules.add((item.module ?? normalizedKey.split('.')[0] ?? 'sequences').toLowerCase());
  }

  for (const item of merged.values()) {
    const key = item.key.trim().toLowerCase();
    const moduleName = (item.module ?? key.split('.')[0] ?? 'sequences').trim().toLowerCase();
    const validated = validateSequenceRule({
      key,
      name: item.name,
      prefix: item.prefix,
      suffix: item.suffix,
      separator: item.separator,
      dateFormat: item.dateFormat,
      templatePattern: item.templatePattern,
      paddingLength: item.paddingLength,
      startValue: item.startValue,
      step: item.step,
      resetPolicy: item.resetPolicy,
      scopeByUnit: item.scopeByUnit,
      timezone: item.timezone,
    });

    const existing = await ruleRepository.findByKey(key);
    if (!existing) {
      await ruleRepository.insertIfMissing({
        sequenceKey: key,
        module: moduleName,
        name: validated.name,
        description: item.description?.trim() ?? null,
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
        isSystem: item.isSystem ?? true,
        status: (item.status as SequenceStatusCode | undefined) ?? SEQUENCE_STATUS.ACTIVE,
      });
    } else {
      // Chỉ gửi các cột lấy từ manifest, để không ghi đè cấu hình mà quản trị viên vừa sửa
      await ruleRepository.saveEntity({
        id: existing.id,
        sequenceKey: key,
        module: moduleName,
        name: existing.name || validated.name,
        description: existing.description ?? item.description?.trim() ?? null,
        isSystem: item.isSystem ?? existing.isSystem,
      });
    }
  }

  const allDbRules = await ruleRepository.findFiltered();
  for (const dbRule of allDbRules) {
    syncSequenceEntityToRegistry(dbRule, registry);
    syncedModules.add(dbRule.module.toLowerCase());
  }

  return {
    syncedModules: Array.from(syncedModules).sort(),
    totalSequences: allDbRules.length,
  };
}

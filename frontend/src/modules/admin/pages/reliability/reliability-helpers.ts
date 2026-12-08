import type {
  IdempotencyScope,
  IdempotencyStatusName,
  OutboxEventStatusName,
} from '../../services/admin-reliability.api';

export type BadgeTone = 'ok' | 'warn' | 'crit' | 'info' | 'unknown';
export type TranslateFn = (key: string, params?: Record<string, string | number>) => string;

export const ALL_FILTER = '__all__';

export const OUTBOX_STATUSES: readonly OutboxEventStatusName[] = [
  'PENDING',
  'PROCESSING',
  'PUBLISHED',
  'FAILED',
  'DEAD_LETTER',
];

export const IDEMPOTENCY_SCOPES: readonly IdempotencyScope[] = ['API', 'JOB', 'WEBHOOK', 'EVENT'];

export const IDEMPOTENCY_STATUSES: readonly IdempotencyStatusName[] = [
  'IN_PROGRESS',
  'COMPLETED',
  'FAILED',
];

export const SEVERITY_OPTIONS = ['LOW', 'MEDIUM', 'HIGH', 'CRITICAL'] as const;

export const DISCREPANCY_STATUS_OPTIONS = [
  'OPEN',
  'ASSIGNED',
  'IN_REPAIR',
  'RESOLVED',
  'COMPENSATED',
  'IGNORED',
] as const;

export const REPAIR_STATUS_OPTIONS = [
  'DRAFT',
  'PENDING_APPROVAL',
  'APPROVED',
  'REJECTED',
  'APPLIED',
  'FAILED',
  'COMPENSATED',
] as const;

const KNOWN_OUTBOX = new Set<string>(OUTBOX_STATUSES);
const KNOWN_ALERT = new Set<string>(['HEALTHY', 'WARNING', 'CRITICAL']);
const KNOWN_SCOPES = new Set<string>(IDEMPOTENCY_SCOPES);
const KNOWN_IDEM_STATUS = new Set<string>(IDEMPOTENCY_STATUSES);
const KNOWN_RUN_STATUS = new Set<string>([
  'PENDING',
  'RUNNING',
  'COMPLETED',
  'COMPLETED_WITH_DISCREPANCIES',
  'FAILED',
]);
const KNOWN_TRIGGER_MODE = new Set<string>(['SCHEDULED', 'MANUAL']);
const KNOWN_DISC_TYPE = new Set<string>([
  'MISSING_INTERNAL',
  'MISSING_EXTERNAL',
  'DUPLICATE',
  'STATUS_MISMATCH',
  'AMOUNT_MISMATCH',
  'DATA_MISMATCH',
]);
const KNOWN_SEVERITY = new Set<string>(SEVERITY_OPTIONS);
const KNOWN_DISC_STATUS = new Set<string>(DISCREPANCY_STATUS_OPTIONS);
const KNOWN_REPAIR_STATUS = new Set<string>(REPAIR_STATUS_OPTIONS);
const KNOWN_ACTION_MODE = new Set<string>(['DIRECT_REPAIR', 'COMPENSATING_ACTION']);

function safeLabel(t: TranslateFn, prefix: string, value: string | null | undefined, known: Set<string>): string {
  const clean = (value ?? '').trim().toUpperCase();
  if (!clean) return t('admin.reliability.common.none');
  return known.has(clean) ? t(`${prefix}.${clean}`) : clean;
}

export const getOutboxStatusLabel = (t: TranslateFn, val: string) =>
  safeLabel(t, 'admin.reliability.outboxStatuses', val, KNOWN_OUTBOX);

export const getAlertStatusLabel = (t: TranslateFn, val: string) =>
  safeLabel(t, 'admin.reliability.alertStatuses', val, KNOWN_ALERT);

export const getIdempotencyScopeLabel = (t: TranslateFn, val: string) =>
  safeLabel(t, 'admin.reliability.idempotencyScopes', val, KNOWN_SCOPES);

export const getIdempotencyStatusLabel = (t: TranslateFn, val: string) =>
  safeLabel(t, 'admin.reliability.idempotencyStatuses', val, KNOWN_IDEM_STATUS);

export const getRunStatusLabel = (t: TranslateFn, val: string) =>
  safeLabel(t, 'admin.reliability.reconciliationRunStatuses', val, KNOWN_RUN_STATUS);

export const getTriggerModeLabel = (t: TranslateFn, val: string) =>
  safeLabel(t, 'admin.reliability.triggerModes', val, KNOWN_TRIGGER_MODE);

export const getDiscrepancyTypeLabel = (t: TranslateFn, val: string) =>
  safeLabel(t, 'admin.reliability.discrepancyTypes', val, KNOWN_DISC_TYPE);

export const getSeverityLabel = (t: TranslateFn, val: string) =>
  safeLabel(t, 'admin.reliability.severities', val, KNOWN_SEVERITY);

export const getDiscrepancyStatusLabel = (t: TranslateFn, val: string) =>
  safeLabel(t, 'admin.reliability.discrepancyStatuses', val, KNOWN_DISC_STATUS);

export const getRepairStatusLabel = (t: TranslateFn, val: string) =>
  safeLabel(t, 'admin.reliability.repairStatuses', val, KNOWN_REPAIR_STATUS);

export const getRepairModeLabel = (t: TranslateFn, val: string) =>
  safeLabel(t, 'admin.reliability.repairActionModes', val, KNOWN_ACTION_MODE);

export function outboxStatusTone(status: string): BadgeTone {
  const s = status.toUpperCase();
  if (s === 'PUBLISHED') return 'ok';
  if (s === 'PENDING' || s === 'PROCESSING') return 'info';
  if (s === 'FAILED') return 'warn';
  if (s === 'DEAD_LETTER') return 'crit';
  return 'unknown';
}

export function alertStatusTone(status: string): BadgeTone {
  const s = status.toUpperCase();
  if (s === 'HEALTHY') return 'ok';
  if (s === 'WARNING') return 'warn';
  if (s === 'CRITICAL') return 'crit';
  return 'unknown';
}

export function idempotencyStatusTone(status: string): BadgeTone {
  const s = status.toUpperCase();
  if (s === 'COMPLETED') return 'ok';
  if (s === 'IN_PROGRESS') return 'info';
  if (s === 'FAILED') return 'crit';
  return 'unknown';
}

export function runStatusTone(status: string): BadgeTone {
  const s = status.toUpperCase();
  if (s === 'COMPLETED') return 'ok';
  if (s === 'COMPLETED_WITH_DISCREPANCIES') return 'warn';
  if (s === 'PENDING' || s === 'RUNNING') return 'info';
  if (s === 'FAILED') return 'crit';
  return 'unknown';
}

export function severityTone(sev: string): BadgeTone {
  const s = sev.toUpperCase();
  if (s === 'CRITICAL' || s === 'HIGH') return 'crit';
  if (s === 'MEDIUM') return 'warn';
  if (s === 'LOW') return 'info';
  return 'unknown';
}

export function discrepancyStatusTone(status: string): BadgeTone {
  const s = status.toUpperCase();
  if (s === 'RESOLVED' || s === 'COMPENSATED') return 'ok';
  if (s === 'OPEN') return 'crit';
  if (s === 'ASSIGNED' || s === 'IN_REPAIR') return 'warn';
  return 'unknown';
}

export function repairStatusTone(status: string): BadgeTone {
  const s = status.toUpperCase();
  if (s === 'APPLIED' || s === 'COMPENSATED') return 'ok';
  if (s === 'APPROVED') return 'info';
  if (s === 'PENDING_APPROVAL' || s === 'DRAFT') return 'warn';
  if (s === 'REJECTED' || s === 'FAILED') return 'crit';
  return 'unknown';
}

export function parseJsonObject(raw: string): Record<string, unknown> | null {
  const clean = raw.trim();
  if (!clean) return {};
  try {
    const parsed: unknown = JSON.parse(clean);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return null;
    return parsed as Record<string, unknown>;
  } catch {
    return null;
  }
}

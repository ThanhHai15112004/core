import {
  formatMinorMoney,
  type PaymentDriverCode,
  type PaymentEnvironment,
  type PaymentReconciliationResolveAction,
  type PaymentReconciliationSource,
  type ProviderHealthStatusName,
  type ProviderRoleName,
  type ProviderStatusName,
  type ProviderTypeName,
} from '../../services/admin-providers-payments.api';

export { formatMinorMoney };

export type BadgeTone = 'ok' | 'warn' | 'crit' | 'info' | 'unknown';

export const ALL_FILTER = '__all__';

export const PROVIDER_TYPES: readonly ProviderTypeName[] = [
  'EMAIL',
  'SMS',
  'PAYMENT',
  'STORAGE',
  'IDENTITY',
];

export const PROVIDER_ROLES: readonly ProviderRoleName[] = ['PRIMARY', 'FALLBACK', 'STANDBY'];

export const PROVIDER_STATUSES: readonly ProviderStatusName[] = ['ACTIVE', 'PAUSED', 'DISABLED'];

export const HEALTH_STATUSES: readonly ProviderHealthStatusName[] = [
  'HEALTHY',
  'DEGRADED',
  'DOWN',
  'UNKNOWN',
];

export const HISTORY_ACTIONS = [
  'CREATE',
  'UPDATE',
  'SET_PRIMARY',
  'PAUSE',
  'RESUME',
  'DELETE',
  'UNIT_ASSIGN',
  'UNIT_UNASSIGN',
] as const;

export const PAYMENT_DRIVERS: readonly PaymentDriverCode[] = [
  'sandbox',
  'vnpay',
  'momo',
  'stripe',
];

export const PAYMENT_ENVIRONMENTS: readonly PaymentEnvironment[] = ['SANDBOX', 'PRODUCTION'];

export const TRANSACTION_STATUS_OPTIONS = [
  { code: 1, key: 'PENDING' },
  { code: 2, key: 'PROCESSING' },
  { code: 3, key: 'SUCCEEDED' },
  { code: 4, key: 'FAILED' },
  { code: 5, key: 'CANCELLED' },
  { code: 6, key: 'EXPIRED' },
  { code: 7, key: 'PARTIALLY_REFUNDED' },
  { code: 8, key: 'REFUNDED' },
] as const;

export const RECONCILIATION_SOURCES: readonly PaymentReconciliationSource[] = [
  'LIVE_QUERY',
  'STATEMENT',
];

export const DISCREPANCY_OPTIONS = [
  { code: 1, key: 'MATCHED' },
  { code: 2, key: 'STATUS_MISMATCH' },
  { code: 3, key: 'AMOUNT_MISMATCH' },
  { code: 4, key: 'REFUND_MISMATCH' },
  { code: 5, key: 'MISSING_AT_PROVIDER' },
  { code: 6, key: 'MISSING_INTERNALLY' },
] as const;

export const RESOLUTION_STATUS_OPTIONS = [
  { code: 1, key: 'OPEN' },
  { code: 2, key: 'RESOLVED' },
  { code: 3, key: 'IGNORED' },
] as const;

export const RESOLVE_ACTIONS: readonly PaymentReconciliationResolveAction[] = [
  'SYNC_FROM_PROVIDER',
  'MARK_RESOLVED',
  'IGNORE',
];

const KNOWN_PROVIDER_TYPES = new Set<string>(PROVIDER_TYPES);
const KNOWN_PROVIDER_ROLES = new Set<string>(PROVIDER_ROLES);
const KNOWN_PROVIDER_STATUSES = new Set<string>(PROVIDER_STATUSES);
const KNOWN_HEALTH_STATUSES = new Set<string>(HEALTH_STATUSES);
const KNOWN_HISTORY_ACTIONS = new Set<string>(HISTORY_ACTIONS);
const KNOWN_RESOLUTION_SOURCES = new Set<string>([
  'UNIT_PRIMARY',
  'UNIT_FALLBACK',
  'GLOBAL_PRIMARY',
  'GLOBAL_FALLBACK',
  'NONE',
]);
const KNOWN_TXN_STATUSES = new Set<string>(TRANSACTION_STATUS_OPTIONS.map((item) => item.key));
const KNOWN_REFUND_STATUSES = new Set<string>(['PENDING', 'PROCESSING', 'SUCCEEDED', 'FAILED', 'CANCELLED']);
const KNOWN_CALLBACK_STATUSES = new Set<string>([
  'VERIFIED',
  'DUPLICATE',
  'INVALID_SIGNATURE',
  'AMOUNT_MISMATCH',
  'CURRENCY_MISMATCH',
  'TRANSACTION_NOT_FOUND',
  'REJECTED',
  'ERROR',
]);
const KNOWN_RECONCILIATION_STATUSES = new Set<string>(['RUNNING', 'COMPLETED', 'FAILED']);
const KNOWN_DISCREPANCY_STATUSES = new Set<string>(DISCREPANCY_OPTIONS.map((item) => item.key));
const KNOWN_RESOLUTION_STATUSES = new Set<string>(RESOLUTION_STATUS_OPTIONS.map((item) => item.key));

export type TranslateFn = (key: string, params?: Record<string, string | number>) => string;

export function safeLabel(
  t: TranslateFn,
  prefix: string,
  code: string | null | undefined,
  knownSet: Set<string>,
): string {
  const clean = (code ?? '').trim().toUpperCase();
  if (!clean) return t('admin.providersPayments.common.none');
  if (knownSet.has(clean)) {
    return t(`${prefix}.${clean}`);
  }
  return clean;
}

export const getProviderTypeLabel = (t: TranslateFn, code: string) =>
  safeLabel(t, 'admin.providersPayments.providerTypes', code, KNOWN_PROVIDER_TYPES);

export const getProviderRoleLabel = (t: TranslateFn, code: string) =>
  safeLabel(t, 'admin.providersPayments.providerRoles', code, KNOWN_PROVIDER_ROLES);

export const getProviderStatusLabel = (t: TranslateFn, code: string) =>
  safeLabel(t, 'admin.providersPayments.providerStatuses', code, KNOWN_PROVIDER_STATUSES);

export const getHealthStatusLabel = (t: TranslateFn, code: string) =>
  safeLabel(t, 'admin.providersPayments.healthStatuses', code, KNOWN_HEALTH_STATUSES);

export const getHistoryActionLabel = (t: TranslateFn, code: string) =>
  safeLabel(t, 'admin.providersPayments.historyActions', code, KNOWN_HISTORY_ACTIONS);

export const getResolutionSourceLabel = (t: TranslateFn, code: string) =>
  safeLabel(t, 'admin.providersPayments.resolutionSources', code, KNOWN_RESOLUTION_SOURCES);

export const getTransactionStatusLabel = (t: TranslateFn, code: string) =>
  safeLabel(t, 'admin.providersPayments.transactionStatuses', code, KNOWN_TXN_STATUSES);

export const getRefundStatusLabel = (t: TranslateFn, code: string) =>
  safeLabel(t, 'admin.providersPayments.refundStatuses', code, KNOWN_REFUND_STATUSES);

export const getCallbackStatusLabel = (t: TranslateFn, code: string) =>
  safeLabel(t, 'admin.providersPayments.callbackStatuses', code, KNOWN_CALLBACK_STATUSES);

export const getReconciliationStatusLabel = (t: TranslateFn, code: string) =>
  safeLabel(t, 'admin.providersPayments.reconciliationStatuses', code, KNOWN_RECONCILIATION_STATUSES);

export const getDiscrepancyLabel = (t: TranslateFn, code: string) =>
  safeLabel(t, 'admin.providersPayments.discrepancyStatuses', code, KNOWN_DISCREPANCY_STATUSES);

export const getResolutionStatusLabel = (t: TranslateFn, code: string) =>
  safeLabel(t, 'admin.providersPayments.resolutionStatuses', code, KNOWN_RESOLUTION_STATUSES);

export function providerStatusTone(status: string): BadgeTone {
  const s = status.toUpperCase();
  if (s === 'ACTIVE') return 'ok';
  if (s === 'PAUSED') return 'warn';
  return 'unknown';
}

export function healthStatusTone(status: string): BadgeTone {
  const s = status.toUpperCase();
  if (s === 'HEALTHY') return 'ok';
  if (s === 'DEGRADED') return 'warn';
  if (s === 'DOWN') return 'crit';
  return 'unknown';
}

export function transactionStatusTone(status: string): BadgeTone {
  const s = status.toUpperCase();
  if (s === 'SUCCEEDED') return 'ok';
  if (s === 'PENDING' || s === 'PROCESSING') return 'info';
  if (s === 'PARTIALLY_REFUNDED') return 'warn';
  if (s === 'FAILED') return 'crit';
  return 'unknown';
}

export function refundStatusTone(status: string): BadgeTone {
  const s = status.toUpperCase();
  if (s === 'SUCCEEDED') return 'ok';
  if (s === 'PENDING' || s === 'PROCESSING') return 'info';
  if (s === 'FAILED') return 'crit';
  return 'unknown';
}

export function callbackStatusTone(status: string): BadgeTone {
  const s = status.toUpperCase();
  if (s === 'VERIFIED') return 'ok';
  if (s === 'DUPLICATE') return 'info';
  if (s === 'INVALID_SIGNATURE' || s === 'AMOUNT_MISMATCH' || s === 'CURRENCY_MISMATCH' || s === 'ERROR') {
    return 'crit';
  }
  return 'warn';
}

export function reconciliationRunTone(status: string): BadgeTone {
  const s = status.toUpperCase();
  if (s === 'COMPLETED') return 'ok';
  if (s === 'RUNNING') return 'info';
  if (s === 'FAILED') return 'crit';
  return 'unknown';
}

export function discrepancyTone(status: string): BadgeTone {
  const s = status.toUpperCase();
  if (s === 'MATCHED') return 'ok';
  if (s === 'STATUS_MISMATCH') return 'warn';
  return 'crit';
}

export function resolutionStatusTone(status: string): BadgeTone {
  const s = status.toUpperCase();
  if (s === 'RESOLVED') return 'ok';
  if (s === 'OPEN') return 'warn';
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

export function parseStringRecord(raw: string): Record<string, string> | null {
  const obj = parseJsonObject(raw);
  if (!obj) return null;
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(obj)) {
    if (v === undefined || v === null) continue;
    out[k] = typeof v === 'string' ? v : JSON.stringify(v);
  }
  return out;
}

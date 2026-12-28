export const INFRA_CAPABILITY_KEYS = [
  'redis',
  'queue',
  'metrics',
  'tracing',
  'cache',
  'storage',
  'runtime-agent',
  'log-stream',
] as const;

export type InfraCapabilityKey = (typeof INFRA_CAPABILITY_KEYS)[number];

export type ModuleTargetType = 'module' | 'infra';

/** Các module lõi bắt buộc, không cho phép tắt để tránh tự khóa quản trị hoặc sập hệ thống. */
export const LOCKED_CORE_MODULES = [
  'health',
  'auth',
  'users',
  'roles',
  'permissions',
  'settings',
  'sessions',
  'credentials',
  'mfa',
] as const;

/**
 * Module có thể không cài, nhưng đã cài thì không được tắt khi đang chạy:
 * tắt `outbox` làm mất sự kiện, tắt `idempotency` làm bảng chống gửi trùng đầy lên mãi.
 */
export const LOCKED_WHEN_INSTALLED_MODULES = ['outbox', 'idempotency'] as const;

/** Xác định hạ tầng nào yêu cầu khởi động lại process khi thay đổi trạng thái bật/tắt. */
export const INFRA_REQUIRES_RESTART: Readonly<Record<InfraCapabilityKey, boolean>> = {
  redis: true,
  queue: false,
  metrics: false,
  tracing: false,
  cache: false,
  storage: false,
  'runtime-agent': false,
  'log-stream': false,
};

/** Hạ tầng mà mỗi capability phụ thuộc (vd: `queue` cần `redis`). */
export const INFRA_CAPABILITY_DEPENDENCIES: Readonly<
  Record<InfraCapabilityKey, readonly InfraCapabilityKey[]>
> = {
  redis: [],
  queue: ['redis'],
  metrics: [],
  tracing: [],
  cache: [],
  storage: [],
  'runtime-agent': ['redis'],
  'log-stream': ['redis'],
};

/** Hạ tầng cần có để một số module vận hành/hạ tầng hoạt động đầy đủ. */
export const MODULE_INFRA_REQUIREMENTS: Readonly<Record<string, readonly InfraCapabilityKey[]>> = {
  'cache-ops': ['redis'],
  'storage-ops': ['storage'],
  files: ['storage'],
  'worker-ops': ['redis', 'queue'],
  'messaging-ops': ['redis', 'queue'],
  'jobs-ops': ['redis', 'queue'],
  'scheduler-ops': ['redis', 'queue'],
  'metrics-ops': ['metrics'],
  'logs-ops': ['redis', 'log-stream'],
  runtimes: ['redis', 'runtime-agent'],
  webhooks: ['queue'],
  'inbound-webhooks': ['queue'],
};

export interface ModuleStateOverride {
  readonly targetType: ModuleTargetType;
  readonly targetKey: string;
  readonly isEnabled: boolean;
  readonly disabledReason?: string | null;
}

export interface InfraCapabilityStateView {
  readonly key: InfraCapabilityKey;
  readonly bootEnabled: boolean;
  readonly runtimeEnabled: boolean;
  readonly effectiveEnabled: boolean;
  readonly requiresRestart: boolean;
  readonly disabledReason: string | null;
}

export interface ModuleStateChangeEvent {
  readonly targetType: ModuleTargetType;
  readonly targetKey: string;
  readonly isEnabled: boolean;
  readonly action: 'TOGGLE' | 'BULK' | 'HYDRATE' | 'BOOT_SYNC';
}

export interface ModuleStateSnapshot {
  readonly enabledModules: readonly string[];
  readonly capabilities: Readonly<Record<InfraCapabilityKey, boolean>>;
}

/** Bảng ánh xạ prefix route HTTP sang tên module sở hữu. */
const API_PREFIX_TO_MODULE: ReadonlyArray<readonly [prefix: string, moduleName: string]> = [
  ['ops/versioning', 'system-ops'],
  ['ops/database', 'database-ops'],
  ['ops/cache', 'cache-ops'],
  ['ops/storage', 'storage-ops'],
  ['ops/messaging', 'messaging-ops'],
  ['ops/http-client', 'http-client-ops'],
  ['ops/workers', 'worker-ops'],
  ['ops/queues', 'worker-ops'],
  ['ops/scheduler', 'scheduler-ops'],
  ['ops/jobs', 'jobs-ops'],
  ['ops/logs', 'logs-ops'],
  ['ops/metrics', 'metrics-ops'],
  ['ops/incidents', 'incidents-ops'],
  ['ops/backups', 'backup-ops'],
  ['ops/dr', 'dr-ops'],
  ['ops/runtimes', 'runtimes'],
  ['ops/traffic', 'traffic'],
  ['ops/performance', 'performance'],
  ['ops/packages', 'system-ops'],
  ['ops/overview', 'system-ops'],
  ['ops/system-info', 'system-ops'],
  ['ops/modules', 'system-ops'],
  ['ops/ownership', 'system-ops'],
  ['ops/secrets', 'system-ops'],
  ['ops/configuration', 'system-ops'],
  ['ops/sidebar-summary', 'system-ops'],
  ['identity-provisioning', 'identity-provisioning'],
  ['scim/v2', 'identity-provisioning'],
  ['federated-identity', 'federated-identity'],
  ['privileged-access', 'privileged-access'],
  ['data-governance', 'data-governance'],
  ['inbound-webhooks', 'inbound-webhooks'],
  ['notification-delivery', 'notification-delivery'],
  ['organization-members', 'organization-members'],
  ['machine-identities', 'machine-identities'],
  ['provider-registry', 'provider-registry'],
  ['internal-requests', 'internal-requests'],
  ['feature-flags', 'feature-flags'],
  ['custom-fields', 'custom-fields'],
  ['reconciliation', 'reconciliation'],
  ['notifications', 'notifications'],
  ['organizations', 'organizations'],
  ['navigation', 'navigation'],
  ['localization', 'localization'],
  ['credentials', 'credentials'],
  ['idempotency', 'idempotency'],
  ['compliance', 'compliance'],
  ['permissions', 'permissions'],
  ['approvals', 'approvals'],
  ['sequences', 'sequences'],
  ['templates', 'templates'],
  ['workflows', 'workflows'],
  ['webhooks', 'webhooks'],
  ['calendar', 'calendar'],
  ['comments', 'comments'],
  ['payments', 'payments'],
  ['sessions', 'sessions'],
  ['settings', 'settings'],
  ['reports', 'reports'],
  ['imports', 'imports'],
  ['exports', 'exports'],
  ['search', 'search'],
  ['health', 'health'],
  ['audit', 'audit'],
  ['codes', 'codes'],
  ['files', 'files'],
  ['outbox', 'outbox'],
  ['roles', 'roles'],
  ['users', 'users'],
  ['auth', 'auth'],
  ['mfa', 'mfa'],
];

/**
 * Chuẩn hóa đường dẫn HTTP (bỏ query string và `apiPrefix` như `/api/v1`) và ánh xạ sang tên module.
 * Trả về `null` cho các route không thuộc danh mục module đã đăng ký (vd: route mock trong test).
 */
export function resolveModuleFromApiPath(
  rawUrl: string,
  apiPrefix: string = 'api/v1',
): string | null {
  const pathOnly = (rawUrl.split('?')[0] ?? '').trim();
  if (!pathOnly) return null;

  let trimmed = pathOnly.replace(/^\/+/, '');
  const cleanPrefix = apiPrefix.trim().replace(/^\/+|\/+$/g, '');
  // Lặp tối đa 2 lần để xử lý an toàn trường hợp route tự gắn `api/v1/...` dưới global prefix (vd: custom-fields).
  for (let i = 0; i < 2; i++) {
    if (cleanPrefix && (trimmed === cleanPrefix || trimmed.startsWith(`${cleanPrefix}/`))) {
      trimmed = trimmed.slice(cleanPrefix.length).replace(/^\/+/, '');
    } else if (trimmed.startsWith('api/v1/')) {
      trimmed = trimmed.slice('api/v1/'.length);
    } else {
      break;
    }
  }
  if (!trimmed) return null;

  const lower = trimmed.toLowerCase();
  for (const [prefix, moduleName] of API_PREFIX_TO_MODULE) {
    if (lower === prefix || lower.startsWith(`${prefix}/`)) {
      return moduleName;
    }
  }
  return null;
}

/** Kiểm tra chuỗi có phải là khóa hạ tầng hợp lệ không. */
export function isInfraCapabilityKey(value: string): value is InfraCapabilityKey {
  return (INFRA_CAPABILITY_KEYS as readonly string[]).includes(value.trim().toLowerCase());
}

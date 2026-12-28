import { readFileSync } from 'node:fs';
import { Logger, type DynamicModule, type Type } from '@nestjs/common';
import { appConfig } from '@packages/config/index.js';
import {
  ProjectManifestSchema,
  addRequiredModules,
  findProjectManifestPath,
  normalizeModuleNames,
  safeJsonParse,
  scanModuleManifests,
  type ProjectModuleChoice,
} from '@packages/kernel/index.js';

export type FeatureModuleLoader = (
  enabledModuleNames?: readonly string[] | null,
) => Promise<Type<unknown> | DynamicModule>;

/**
 * Bản đồ lazy loader (`await import(...)`) cho các Feature Modules của API runtime.
 * Không import tĩnh các feature module để giữ thời gian parse ESM và RSS nền tối thiểu khi chạy chọn lọc.
 */
export const API_FEATURE_MODULE_LOADERS: Readonly<Record<string, FeatureModuleLoader>> = {
  health: () => import('@modules/health/index.js').then((m) => m.HealthModule),
  'system-ops': (enabledModuleNames) =>
    import('@modules/system-ops/index.js').then((m) =>
      m.SystemOpsModule.forEnabledModules(enabledModuleNames),
    ),
  runtimes: () => import('@modules/runtimes/index.js').then((m) => m.RuntimesModule),
  traffic: () => import('@modules/traffic/index.js').then((m) => m.TrafficModule),
  performance: () => import('@modules/performance/index.js').then((m) => m.PerformanceModule),
  'database-ops': () => import('@modules/database-ops/index.js').then((m) => m.DatabaseOpsModule),
  'cache-ops': () => import('@modules/cache-ops/index.js').then((m) => m.CacheOpsModule),
  'storage-ops': () => import('@modules/storage-ops/index.js').then((m) => m.StorageOpsModule),
  'messaging-ops': () =>
    import('@modules/messaging-ops/index.js').then((m) => m.MessagingOpsModule),
  'http-client-ops': () =>
    import('@modules/http-client-ops/index.js').then((m) => m.HttpClientOpsModule),
  'worker-ops': () => import('@modules/worker-ops/index.js').then((m) => m.WorkerOpsModule),
  'scheduler-ops': () =>
    import('@modules/scheduler-ops/index.js').then((m) => m.SchedulerOpsModule),
  'jobs-ops': () => import('@modules/jobs-ops/index.js').then((m) => m.JobsOpsModule),
  'logs-ops': () => import('@modules/logs-ops/index.js').then((m) => m.LogsOpsModule),
  'metrics-ops': () => import('@modules/metrics-ops/index.js').then((m) => m.MetricsOpsModule),
  'incidents-ops': () =>
    import('@modules/incidents-ops/index.js').then((m) => m.IncidentsOpsModule),
  'backup-ops': () => import('@modules/backup-ops/index.js').then((m) => m.BackupOpsModule),
  'dr-ops': () => import('@modules/dr-ops/index.js').then((m) => m.DrOpsModule),
  codes: () => import('@modules/codes/index.js').then((m) => m.CodesModule),
  settings: () => import('@modules/settings/index.js').then((m) => m.SettingsModule),
  'feature-flags': () =>
    import('@modules/feature-flags/index.js').then((m) => m.FeatureFlagsModule),
  localization: () => import('@modules/localization/index.js').then((m) => m.LocalizationModule),
  sequences: () => import('@modules/sequences/index.js').then((m) => m.SequencesModule),
  navigation: () => import('@modules/navigation/index.js').then((m) => m.NavigationModule),
  organizations: () => import('@modules/organizations/index.js').then((m) => m.OrganizationsModule),
  'organization-members': () =>
    import('@modules/organization-members/index.js').then((m) => m.OrganizationMembersModule),
  permissions: () => import('@modules/permissions/index.js').then((m) => m.PermissionsModule),
  audit: () => import('@modules/audit/index.js').then((m) => m.AuditModule),
  roles: () => import('@modules/roles/index.js').then((m) => m.RolesModule),
  users: () => import('@modules/users/index.js').then((m) => m.UsersModule),
  sessions: () => import('@modules/sessions/index.js').then((m) => m.SessionsModule),
  credentials: () => import('@modules/credentials/index.js').then((m) => m.CredentialsModule),
  mfa: () => import('@modules/mfa/index.js').then((m) => m.MfaModule),
  'machine-identities': () =>
    import('@modules/machine-identities/index.js').then((m) => m.MachineIdentitiesModule),
  auth: () => import('@modules/auth/index.js').then((m) => m.AuthModule),
  files: () => import('@modules/files/index.js').then((m) => m.FilesModule),
  notifications: () => import('@modules/notifications/index.js').then((m) => m.NotificationsModule),
  'notification-delivery': () =>
    import('@modules/notification-delivery/index.js').then((m) => m.NotificationDeliveryModule),
  templates: () => import('@modules/templates/index.js').then((m) => m.TemplatesModule),
  workflows: () => import('@modules/workflows/index.js').then((m) => m.WorkflowsModule),
  approvals: () => import('@modules/approvals/index.js').then((m) => m.ApprovalsModule),
  comments: () => import('@modules/comments/index.js').then((m) => m.CommentsModule),
  calendar: () => import('@modules/calendar/index.js').then((m) => m.CalendarModule),
  imports: () => import('@modules/imports/index.js').then((m) => m.ImportsModule),
  exports: () => import('@modules/exports/index.js').then((m) => m.ExportsModule),
  reports: () => import('@modules/reports/index.js').then((m) => m.ReportsModule),
  search: () => import('@modules/search/index.js').then((m) => m.SearchModule),
  'custom-fields': () =>
    import('@modules/custom-fields/index.js').then((m) => m.CustomFieldsModule),
  webhooks: () => import('@modules/webhooks/index.js').then((m) => m.WebhooksModule),
  'inbound-webhooks': () =>
    import('@modules/inbound-webhooks/index.js').then((m) => m.InboundWebhooksModule),
  'federated-identity': () =>
    import('@modules/federated-identity/index.js').then((m) => m.FederatedIdentityModule),
  'identity-provisioning': () =>
    import('@modules/identity-provisioning/index.js').then((m) => m.IdentityProvisioningModule),
  'privileged-access': () =>
    import('@modules/privileged-access/index.js').then((m) => m.PrivilegedAccessModule),
  'data-governance': () =>
    import('@modules/data-governance/index.js').then((m) => m.DataGovernanceModule),
  compliance: () => import('@modules/compliance/index.js').then((m) => m.ComplianceModule),
  payments: () => import('@modules/payments/index.js').then((m) => m.PaymentsModule),
  'provider-registry': () =>
    import('@modules/provider-registry/index.js').then((m) => m.ProviderRegistryModule),
  outbox: () => import('@modules/outbox/index.js').then((m) => m.OutboxModule),
  idempotency: () => import('@modules/idempotency/index.js').then((m) => m.IdempotencyModule),
  reconciliation: () =>
    import('@modules/reconciliation/index.js').then((m) => m.ReconciliationModule),
  'internal-requests': () =>
    import('@project-modules/internal-requests/index.js').then((m) => m.InternalRequestsModule),
};

/**
 * Bản đồ lazy loader (`await import(...)`) cho các Feature Modules của Worker runtime.
 */
export const WORKER_FEATURE_MODULE_LOADERS: Readonly<Record<string, FeatureModuleLoader>> = {
  audit: () => import('@modules/audit/index.js').then((m) => m.AuditModule),
  users: () => import('@modules/users/index.js').then((m) => m.UsersModule),
  sessions: () => import('@modules/sessions/index.js').then((m) => m.SessionsModule),
  credentials: () => import('@modules/credentials/index.js').then((m) => m.CredentialsModule),
  // Cần để worker thấy mã và cờ tính năng admin vừa sửa, thay vì giá trị mặc định trong source
  codes: () => import('@modules/codes/index.js').then((m) => m.CodesModule),
  'feature-flags': () =>
    import('@modules/feature-flags/index.js').then((m) => m.FeatureFlagsModule),
  sequences: () => import('@modules/sequences/index.js').then((m) => m.SequencesModule),
  files: () => import('@modules/files/index.js').then((m) => m.FilesModule),
  notifications: () => import('@modules/notifications/index.js').then((m) => m.NotificationsModule),
  'notification-delivery': () =>
    import('@modules/notification-delivery/index.js').then((m) => m.NotificationDeliveryModule),
  templates: () => import('@modules/templates/index.js').then((m) => m.TemplatesModule),
  workflows: () => import('@modules/workflows/index.js').then((m) => m.WorkflowsModule),
  calendar: () => import('@modules/calendar/index.js').then((m) => m.CalendarModule),
  imports: () => import('@modules/imports/index.js').then((m) => m.ImportsModule),
  exports: () => import('@modules/exports/index.js').then((m) => m.ExportsModule),
  reports: () => import('@modules/reports/index.js').then((m) => m.ReportsModule),
  search: () => import('@modules/search/index.js').then((m) => m.SearchModule),
  'custom-fields': () =>
    import('@modules/custom-fields/index.js').then((m) => m.CustomFieldsModule),
  webhooks: () => import('@modules/webhooks/index.js').then((m) => m.WebhooksModule),
  'inbound-webhooks': () =>
    import('@modules/inbound-webhooks/index.js').then((m) => m.InboundWebhooksModule),
  outbox: () => import('@modules/outbox/index.js').then((m) => m.OutboxModule),
  idempotency: () => import('@modules/idempotency/index.js').then((m) => m.IdempotencyModule),
  payments: () => import('@modules/payments/index.js').then((m) => m.PaymentsModule),
  'provider-registry': () =>
    import('@modules/provider-registry/index.js').then((m) => m.ProviderRegistryModule),
  reconciliation: () =>
    import('@modules/reconciliation/index.js').then((m) => m.ReconciliationModule),
  'backup-ops': () => import('@modules/backup-ops/index.js').then((m) => m.BackupOpsModule),
  'database-ops': () =>
    import('@modules/database-ops/index.js').then((m) => m.DatabaseDeployModule),
  'dr-ops': () => import('@modules/dr-ops/index.js').then((m) => m.DrOpsModule),
  // Sao lưu lỗi trong worker thì mở sự cố ở đây
  'incidents-ops': () =>
    import('@modules/incidents-ops/index.js').then((m) => m.IncidentsOpsModule),
  'federated-identity': () =>
    import('@modules/federated-identity/index.js').then((m) => m.FederatedIdentityModule),
  // Đối soát SCIM chạy trong worker
  'identity-provisioning': () =>
    import('@modules/identity-provisioning/index.js').then((m) => m.IdentityProvisioningModule),
  'privileged-access': () =>
    import('@modules/privileged-access/index.js').then((m) => m.PrivilegedAccessModule),
  'data-governance': () =>
    import('@modules/data-governance/index.js').then((m) => m.DataGovernanceModule),
  compliance: () => import('@modules/compliance/index.js').then((m) => m.ComplianceModule),
  'internal-requests': () =>
    import('@project-modules/internal-requests/index.js').then((m) => m.InternalRequestsModule),
};

export interface ResolvedSelectiveModules {
  readonly active: boolean;
  readonly source: 'default' | 'env-override' | 'project-manifest';
  readonly manifestPath: string | null;
  readonly enabledModuleNames: readonly string[];
}

/** Danh sách module dự án đã chọn và nơi ghi danh sách đó. */
interface ChosenModules {
  readonly names: readonly string[];
  readonly source: 'env-override' | 'project-manifest';
  readonly manifestPath: string | null;
  readonly writtenIn: string;
}

/**
 * Quyết định API, worker và scheduler sẽ nạp những module nào.
 * Danh sách ghi sai thì dừng khởi động kèm lý do, thiếu module bắt buộc thì tự thêm.
 */
export function resolveSelectiveModuleConfig(
  choice: ProjectModuleChoice = readChoiceFromEnv(),
): ResolvedSelectiveModules {
  const loadEverything: ResolvedSelectiveModules = {
    active: false,
    source: 'default',
    manifestPath: null,
    enabledModuleNames: Object.keys(API_FEATURE_MODULE_LOADERS),
  };

  // Bước 1: đọc danh sách dự án chọn; không chọn gì thì nạp đủ
  const chosen = readChosenModules(choice);
  if (!chosen) return loadEverything;

  // Bước 2: tên không có thật thì dừng, thiếu module bắt buộc thì thêm vào
  const knownModules = listKnownModules();
  stopWhenModulesAreUnknown(chosen, knownModules);
  const enabledModuleNames = addRequiredModules(chosen.names);
  logAddedModules(chosen, enabledModuleNames);

  // Bước 3: file mặc định đã bật đủ mọi module thì không cần nạp chọn lọc.
  // Module mới tạo chỉ khai báo ở api.module.ts nên không tính là bị bỏ bớt.
  const isDefaultFile = !choice.enabledModules && !choice.manifestPath;
  const nothingLeftOut = Object.keys(API_FEATURE_MODULE_LOADERS).every((name) =>
    enabledModuleNames.includes(name),
  );
  if (isDefaultFile && nothingLeftOut) return loadEverything;

  stopWhenLoadersAreMissing(enabledModuleNames);
  return {
    active: true,
    source: chosen.source,
    manifestPath: chosen.manifestPath,
    enabledModuleNames,
  };
}

/** Đọc hai biến môi trường cho phép dự án tự chọn module */
function readChoiceFromEnv(): ProjectModuleChoice {
  const { enabledModulesOverride, projectManifestPath } = appConfig();
  return { enabledModules: enabledModulesOverride, manifestPath: projectManifestPath };
}

/** Lấy danh sách module theo thứ tự: biến môi trường, file manifest riêng, file manifest mặc định */
function readChosenModules(choice: ProjectModuleChoice): ChosenModules | null {
  const namesFromEnv = normalizeModuleNames((choice.enabledModules ?? '').split(','));
  if (namesFromEnv.length > 0) {
    return {
      names: namesFromEnv,
      source: 'env-override',
      manifestPath: null,
      writtenIn: 'biến CORE_ENABLED_MODULES',
    };
  }

  if (choice.manifestPath) {
    const filePath = findProjectManifestPath(choice.manifestPath);
    if (!filePath) {
      throw new Error(
        `[ConfigError] Không tìm thấy file manifest "${choice.manifestPath}" (biến CORE_PROJECT_MANIFEST_PATH). Hãy sửa lại đường dẫn; nếu chạy bằng Docker thì kiểm tra file đã được mount vào container chưa.`,
      );
    }
    return readManifestFile(filePath);
  }

  // Khi chạy test thì luôn nạp đủ, không theo file mặc định
  if (appConfig().env === 'test') return null;
  const defaultFilePath = findProjectManifestPath();
  return defaultFilePath ? readManifestFile(defaultFilePath) : null;
}

/** Đọc danh sách module trong file manifest; nội dung sai thì dừng và chỉ ra chỗ sai */
function readManifestFile(filePath: string): ChosenModules {
  const content = safeJsonParse<unknown>(readFileSync(filePath, 'utf8'));
  const checked = ProjectManifestSchema.safeParse(content);
  if (!checked.success) {
    const problems = checked.error.issues.map(
      (issue) => `${issue.path.join('.') || 'cả file'}: ${issue.message}`,
    );
    throw new Error(
      `[ConfigError] File manifest "${filePath}" không hợp lệ: ${content === null ? 'nội dung không phải JSON' : problems.join('; ')}`,
    );
  }
  const names = normalizeModuleNames(checked.data.enabledModules);
  if (names.length === 0) {
    throw new Error(
      `[ConfigError] File manifest "${filePath}" không hợp lệ: enabledModules đang trống, hãy ghi ít nhất một module`,
    );
  }
  return {
    names,
    source: 'project-manifest',
    manifestPath: filePath,
    writtenIn: `file "${filePath}"`,
  };
}

/** Mọi module có trong source: có file manifest hoặc có trong bảng loader */
function listKnownModules(): string[] {
  const namesInSource = scanModuleManifests().map((entry) => entry.moduleName);
  return [...new Set([...Object.keys(API_FEATURE_MODULE_LOADERS), ...namesInSource])].sort();
}

/** Dừng khởi động khi danh sách có tên module không tồn tại */
function stopWhenModulesAreUnknown(chosen: ChosenModules, knownModules: readonly string[]): void {
  const unknown = chosen.names.filter((name) => !knownModules.includes(name));
  if (unknown.length === 0) return;
  throw new Error(
    `[ConfigError] Không có module nào tên: ${unknown.join(', ')} (ghi trong ${chosen.writtenIn}). Các tên dùng được: ${knownModules.join(', ')}`,
  );
}

/** Dừng khởi động khi module có trong source nhưng chưa được khai báo cách nạp */
function stopWhenLoadersAreMissing(moduleNames: readonly string[]): void {
  const missing = moduleNames.filter((name) => !(name in API_FEATURE_MODULE_LOADERS));
  if (missing.length === 0) return;
  throw new Error(
    `[ConfigError] Chưa nạp được module: ${missing.join(', ')}. Hãy thêm vào API_FEATURE_MODULE_LOADERS trong apps/runtime-module.loaders.ts`,
  );
}

/** Báo một dòng cho biết module nào được tự thêm vì module khác cần hoặc vì là module lõi */
function logAddedModules(chosen: ChosenModules, enabledModuleNames: readonly string[]): void {
  const added = enabledModuleNames.filter((name) => !chosen.names.includes(name));
  if (added.length === 0) return;
  new Logger('ModuleList').log(
    `Tự thêm ${added.length} module bắt buộc chưa có trong ${chosen.writtenIn}: ${added.join(', ')}`,
  );
}

/**
 * Nạp bất đồng bộ các Feature Module được chọn bằng dynamic `await import(...)`.
 * Chỉ những module nằm trong `enabledModuleNames` mới bị parse ESM và chiếm bộ nhớ.
 */
export async function loadRuntimeFeatureModulesAsync(
  runtime: 'api' | 'worker',
  enabledModuleNames?: readonly string[] | null,
): Promise<{
  readonly modules: Array<Type<unknown> | DynamicModule>;
  readonly loadedNames: string[];
}> {
  const loaders = runtime === 'api' ? API_FEATURE_MODULE_LOADERS : WORKER_FEATURE_MODULE_LOADERS;

  const entries =
    !enabledModuleNames || enabledModuleNames.length === 0
      ? Object.entries(loaders)
      : (() => {
          const normalizedSet = new Set(enabledModuleNames.map((n) => n.trim().toLowerCase()));
          return Object.entries(loaders).filter(([name]) => normalizedSet.has(name));
        })();

  const loaded = await Promise.all(
    entries.map(async ([name, loader]) => ({ name, mod: await loader(enabledModuleNames) })),
  );

  return {
    modules: loaded.map((item) => item.mod),
    loadedNames: loaded.map((item) => item.name),
  };
}

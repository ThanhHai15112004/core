import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import type { DynamicModule, Type } from '@nestjs/common';
import { appConfig } from '@packages/config/index.js';
import { ProjectManifestSchema } from '@packages/kernel/index.js';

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

function resolveExistingManifestPath(rawPath: string): string | null {
  const candidates = [
    path.isAbsolute(rawPath) ? rawPath : path.resolve(process.cwd(), rawPath),
    path.resolve(process.cwd(), '..', rawPath),
  ];
  for (const candidate of candidates) {
    if (existsSync(candidate)) {
      return candidate;
    }
  }
  return null;
}

/**
 * Đọc cấu hình nạp chọn lọc module từ `CORE_ENABLED_MODULES` hoặc `CORE_PROJECT_MANIFEST_PATH`.
 * Nếu không cấu hình, trả về `active: false` để runtime khởi chạy chế độ mặc định đầy đủ.
 */
export function resolveSelectiveModuleConfig(options?: {
  readonly enabledModules?: readonly string[] | null | undefined;
  readonly manifestPath?: string | null | undefined;
}): ResolvedSelectiveModules {
  if (options?.enabledModules && options.enabledModules.length > 0) {
    const names = [
      ...new Set(options.enabledModules.map((m) => m.trim().toLowerCase()).filter(Boolean)),
    ];
    return {
      active: true,
      source: 'env-override',
      manifestPath: null,
      enabledModuleNames: names,
    };
  }

  const cfg = appConfig();
  if (cfg.enabledModulesOverride) {
    const names = [
      ...new Set(
        cfg.enabledModulesOverride
          .split(',')
          .map((m) => m.trim().toLowerCase())
          .filter(Boolean),
      ),
    ];
    if (names.length > 0) {
      return {
        active: true,
        source: 'env-override',
        manifestPath: null,
        enabledModuleNames: names,
      };
    }
  }

  const manifestCandidate = options?.manifestPath ?? cfg.projectManifestPath;
  if (manifestCandidate) {
    const resolvedPath = resolveExistingManifestPath(manifestCandidate);
    if (resolvedPath) {
      const raw = JSON.parse(readFileSync(resolvedPath, 'utf8')) as unknown;
      const parsed = ProjectManifestSchema.parse(raw);
      const names = [
        ...new Set(parsed.enabledModules.map((m) => m.trim().toLowerCase()).filter(Boolean)),
      ];
      return {
        active: true,
        source: 'project-manifest',
        manifestPath: resolvedPath,
        enabledModuleNames: names,
      };
    }
  }

  if (cfg.env !== 'test') {
    const defaultManifestPath =
      resolveExistingManifestPath('project.manifest.json') ??
      resolveExistingManifestPath('backend/project.manifest.json');
    if (defaultManifestPath) {
      try {
        const raw = JSON.parse(readFileSync(defaultManifestPath, 'utf8')) as unknown;
        const parsed = ProjectManifestSchema.parse(raw);
        const names = [
          ...new Set(parsed.enabledModules.map((m) => m.trim().toLowerCase()).filter(Boolean)),
        ];
        const enabledSet = new Set(names);
        const hasDisabledApiModule = Object.keys(API_FEATURE_MODULE_LOADERS).some(
          (modName) => !enabledSet.has(modName),
        );
        if (names.length > 0 && hasDisabledApiModule) {
          return {
            active: true,
            source: 'project-manifest',
            manifestPath: defaultManifestPath,
            enabledModuleNames: names,
          };
        }
      } catch {
        // Bỏ qua nếu project.manifest.json mặc định không hợp lệ
      }
    }
  }

  return {
    active: false,
    source: 'default',
    manifestPath: null,
    enabledModuleNames: Object.keys(API_FEATURE_MODULE_LOADERS),
  };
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

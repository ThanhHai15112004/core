import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import type { Type } from '@nestjs/common';
import { appConfig } from '@packages/config/index.js';
import { ProjectManifestSchema } from '@packages/kernel/index.js';
import { HealthModule } from '@modules/health/index.js';
import { SystemOpsModule } from '@modules/system-ops/index.js';
import { OrganizationsModule } from '@modules/organizations/index.js';
import { OrganizationMembersModule } from '@modules/organization-members/index.js';
import { PermissionsModule } from '@modules/permissions/index.js';
import { AuditModule } from '@modules/audit/index.js';
import { RolesModule } from '@modules/roles/index.js';
import { UsersModule } from '@modules/users/index.js';
import { SessionsModule } from '@modules/sessions/index.js';
import { CredentialsModule } from '@modules/credentials/index.js';
import { MfaModule } from '@modules/mfa/index.js';
import { MachineIdentitiesModule } from '@modules/machine-identities/index.js';
import { AuthModule } from '@modules/auth/index.js';
import { CodesModule } from '@modules/codes/index.js';
import { SettingsModule } from '@modules/settings/index.js';
import { FeatureFlagsModule } from '@modules/feature-flags/index.js';
import { LocalizationModule } from '@modules/localization/index.js';
import { SequencesModule } from '@modules/sequences/index.js';
import { NavigationModule } from '@modules/navigation/index.js';
import { FilesModule } from '@modules/files/index.js';
import { NotificationsModule } from '@modules/notifications/index.js';
import { NotificationDeliveryModule } from '@modules/notification-delivery/index.js';
import { TemplatesModule } from '@modules/templates/index.js';
import { WorkflowsModule } from '@modules/workflows/index.js';
import { ApprovalsModule } from '@modules/approvals/index.js';
import { CommentsModule } from '@modules/comments/index.js';
import { CalendarModule } from '@modules/calendar/index.js';
import { ImportsModule } from '@modules/imports/index.js';
import { ExportsModule } from '@modules/exports/index.js';
import { ReportsModule } from '@modules/reports/index.js';
import { SearchModule } from '@modules/search/index.js';
import { CustomFieldsModule } from '@modules/custom-fields/index.js';
import { WebhooksModule } from '@modules/webhooks/index.js';
import { InboundWebhooksModule } from '@modules/inbound-webhooks/index.js';
import { FederatedIdentityModule } from '@modules/federated-identity/index.js';
import { IdentityProvisioningModule } from '@modules/identity-provisioning/index.js';
import { PrivilegedAccessModule } from '@modules/privileged-access/index.js';
import { DataGovernanceModule } from '@modules/data-governance/index.js';
import { ComplianceModule } from '@modules/compliance/index.js';
import { PaymentsModule } from '@modules/payments/index.js';
import { ProviderRegistryModule } from '@modules/provider-registry/index.js';
import { OutboxModule } from '@modules/outbox/index.js';
import { IdempotencyModule } from '@modules/idempotency/index.js';
import { ReconciliationModule } from '@modules/reconciliation/index.js';
import { BackupOpsModule } from '@modules/backup-ops/index.js';
import { DatabaseDeployModule } from '@modules/database-ops/index.js';
import { DrOpsModule } from '@modules/dr-ops/index.js';
import { InternalRequestsModule } from '@project-modules/internal-requests/index.js';

/**
 * Bản đồ đăng ký các Feature Modules của API runtime theo tên trong `project.manifest.json`.
 * Các sub-ops module (database-ops, logs-ops, metrics-ops, ...) được nạp tự động thông qua `system-ops`.
 */
export const API_FEATURE_MODULE_REGISTRY: Readonly<Record<string, Type<unknown>>> = {
  health: HealthModule,
  'system-ops': SystemOpsModule,
  codes: CodesModule,
  settings: SettingsModule,
  'feature-flags': FeatureFlagsModule,
  localization: LocalizationModule,
  sequences: SequencesModule,
  navigation: NavigationModule,
  organizations: OrganizationsModule,
  'organization-members': OrganizationMembersModule,
  permissions: PermissionsModule,
  audit: AuditModule,
  roles: RolesModule,
  users: UsersModule,
  sessions: SessionsModule,
  credentials: CredentialsModule,
  mfa: MfaModule,
  'machine-identities': MachineIdentitiesModule,
  auth: AuthModule,
  files: FilesModule,
  notifications: NotificationsModule,
  'notification-delivery': NotificationDeliveryModule,
  templates: TemplatesModule,
  workflows: WorkflowsModule,
  approvals: ApprovalsModule,
  comments: CommentsModule,
  calendar: CalendarModule,
  imports: ImportsModule,
  exports: ExportsModule,
  reports: ReportsModule,
  search: SearchModule,
  'custom-fields': CustomFieldsModule,
  webhooks: WebhooksModule,
  'inbound-webhooks': InboundWebhooksModule,
  'federated-identity': FederatedIdentityModule,
  'identity-provisioning': IdentityProvisioningModule,
  'privileged-access': PrivilegedAccessModule,
  'data-governance': DataGovernanceModule,
  compliance: ComplianceModule,
  payments: PaymentsModule,
  'provider-registry': ProviderRegistryModule,
  outbox: OutboxModule,
  idempotency: IdempotencyModule,
  reconciliation: ReconciliationModule,
  'internal-requests': InternalRequestsModule,
};

/**
 * Bản đồ đăng ký các Feature Modules của Worker runtime theo tên trong `project.manifest.json`.
 */
export const WORKER_FEATURE_MODULE_REGISTRY: Readonly<Record<string, Type<unknown>>> = {
  audit: AuditModule,
  users: UsersModule,
  sessions: SessionsModule,
  credentials: CredentialsModule,
  files: FilesModule,
  notifications: NotificationsModule,
  'notification-delivery': NotificationDeliveryModule,
  templates: TemplatesModule,
  workflows: WorkflowsModule,
  calendar: CalendarModule,
  imports: ImportsModule,
  exports: ExportsModule,
  reports: ReportsModule,
  search: SearchModule,
  'custom-fields': CustomFieldsModule,
  webhooks: WebhooksModule,
  'inbound-webhooks': InboundWebhooksModule,
  outbox: OutboxModule,
  idempotency: IdempotencyModule,
  payments: PaymentsModule,
  'provider-registry': ProviderRegistryModule,
  reconciliation: ReconciliationModule,
  'backup-ops': BackupOpsModule,
  'database-ops': DatabaseDeployModule,
  'dr-ops': DrOpsModule,
  'privileged-access': PrivilegedAccessModule,
  'data-governance': DataGovernanceModule,
  compliance: ComplianceModule,
  'internal-requests': InternalRequestsModule,
};

export interface ResolvedSelectiveModules {
  readonly active: boolean;
  readonly source: 'default' | 'env-override' | 'project-manifest';
  readonly manifestPath: string | null;
  readonly enabledModuleNames: readonly string[];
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

  return {
    active: false,
    source: 'default',
    manifestPath: null,
    enabledModuleNames: Object.keys(API_FEATURE_MODULE_REGISTRY),
  };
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

/** Chuyển danh sách tên module sang mảng NestJS Module classes (loại trùng) cho API hoặc Worker. */
export function selectRuntimeFeatureModules(
  runtime: 'api' | 'worker',
  enabledModuleNames?: readonly string[] | null,
): {
  readonly modules: Type<unknown>[];
  readonly loadedNames: string[];
} {
  const registry = runtime === 'api' ? API_FEATURE_MODULE_REGISTRY : WORKER_FEATURE_MODULE_REGISTRY;

  if (!enabledModuleNames || enabledModuleNames.length === 0) {
    return {
      modules: Object.values(registry),
      loadedNames: Object.keys(registry),
    };
  }

  const normalizedSet = new Set(enabledModuleNames.map((n) => n.trim().toLowerCase()));
  const modules: Type<unknown>[] = [];
  const loadedNames: string[] = [];

  for (const [name, modClass] of Object.entries(registry)) {
    if (normalizedSet.has(name)) {
      modules.push(modClass);
      loadedNames.push(name);
    }
  }

  return { modules, loadedNames };
}

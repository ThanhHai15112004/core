import { type DynamicModule, Module } from '@nestjs/common';
import { APP_FILTER, APP_GUARD, APP_INTERCEPTOR } from '@nestjs/core';
import { KernelModule } from '@packages/kernel/index.js';
import { ConfigModule } from '@packages/config/index.js';
import {
  DeprecationHeaderInterceptor,
  GlobalExceptionFilter,
  HttpModule,
  IdempotencyInterceptor,
  RequestTimeoutInterceptor,
  TransformResponseInterceptor,
} from '@packages/http/index.js';
import { DatabaseModule } from '@packages/database/index.js';
import { HttpLoggingContextInterceptor, LoggingModule } from '@packages/logging/index.js';
import { AuthGuard, SecurityModule } from '@packages/security/index.js';
import { MessagingModule } from '@packages/messaging/index.js';
import { QueueModule } from '@packages/queue/index.js';
import { CacheModule } from '@packages/cache/index.js';
import { StorageModule } from '@packages/storage/index.js';
import { HttpClientModule } from '@packages/http-client/index.js';
import { I18nModule } from '@packages/i18n/index.js';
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
import { RedisModule } from '@packages/redis/index.js';
import { RuntimeAgentModule } from '@packages/runtime/index.js';
import { ApiRuntimeContributor } from './runtime/api-runtime.contributor.js';
import { MetricsModule } from '@packages/metrics/index.js';
import { TracingModule } from '@packages/tracing/index.js';
import { InternalRequestsModule } from '@project-modules/internal-requests/index.js';
import { selectRuntimeFeatureModules } from '../runtime-module.registry.js';

const API_INFRASTRUCTURE_IMPORTS = [
  KernelModule,
  ConfigModule,
  RedisModule,
  RuntimeAgentModule.forRuntime({ id: 'api', kind: 'long-running' }),
  MetricsModule.forRuntime({ runtime: 'api' }),
  HttpModule,
  DatabaseModule,
  TracingModule.forRuntime({ runtime: 'api' }),
  LoggingModule.forRoot({ runtime: 'api' }),
  SecurityModule,
  MessagingModule,
  QueueModule,
  CacheModule,
  StorageModule,
  HttpClientModule,
  I18nModule,
];

const API_GLOBAL_PROVIDERS = [
  ApiRuntimeContributor,
  {
    provide: APP_FILTER,
    useClass: GlobalExceptionFilter,
  },
  {
    provide: APP_INTERCEPTOR,
    useExisting: RequestTimeoutInterceptor,
  },
  {
    provide: APP_INTERCEPTOR,
    useExisting: HttpLoggingContextInterceptor,
  },
  {
    provide: APP_INTERCEPTOR,
    useClass: TransformResponseInterceptor,
  },
  {
    provide: APP_INTERCEPTOR,
    useClass: IdempotencyInterceptor,
  },
  {
    provide: APP_INTERCEPTOR,
    useExisting: DeprecationHeaderInterceptor,
  },
  {
    provide: APP_GUARD,
    useClass: AuthGuard,
  },
];

@Module({
  imports: [
    KernelModule,
    ConfigModule,
    RedisModule,
    RuntimeAgentModule.forRuntime({ id: 'api', kind: 'long-running' }),
    MetricsModule.forRuntime({ runtime: 'api' }),
    HttpModule,
    DatabaseModule,
    TracingModule.forRuntime({ runtime: 'api' }),
    LoggingModule.forRoot({ runtime: 'api' }),
    SecurityModule,
    MessagingModule,
    QueueModule,
    CacheModule,
    StorageModule,
    HttpClientModule,
    I18nModule,
    HealthModule,
    SystemOpsModule,
    CodesModule,
    SettingsModule,
    FeatureFlagsModule,
    LocalizationModule,
    SequencesModule,
    NavigationModule,
    OrganizationsModule,
    OrganizationMembersModule,
    PermissionsModule,
    AuditModule,
    RolesModule,
    UsersModule,
    SessionsModule,
    CredentialsModule,
    MfaModule,
    MachineIdentitiesModule,
    AuthModule,
    FilesModule,
    NotificationsModule,
    NotificationDeliveryModule,
    TemplatesModule,
    WorkflowsModule,
    ApprovalsModule,
    CommentsModule,
    CalendarModule,
    ImportsModule,
    ExportsModule,
    ReportsModule,
    SearchModule,
    CustomFieldsModule,
    WebhooksModule,
    InboundWebhooksModule,
    FederatedIdentityModule,
    IdentityProvisioningModule,
    PrivilegedAccessModule,
    DataGovernanceModule,
    ComplianceModule,
    PaymentsModule,
    ProviderRegistryModule,
    OutboxModule,
    IdempotencyModule,
    ReconciliationModule,
    InternalRequestsModule,
  ],
  providers: API_GLOBAL_PROVIDERS,
})
export class ApiModule {}

/**
 * Host module động cho phép khởi chạy API runtime chỉ với các module được khai báo trong
 * `project.manifest.json` hoặc `CORE_ENABLED_MODULES` (dự án nhỏ, Pilot, hoặc benchmark).
 */
@Module({})
export class SelectiveApiModule {
  public static register(enabledModules?: readonly string[] | null): DynamicModule {
    const { modules } = selectRuntimeFeatureModules('api', enabledModules);
    return {
      module: SelectiveApiModule,
      imports: [...API_INFRASTRUCTURE_IMPORTS, ...modules],
      providers: API_GLOBAL_PROVIDERS,
    };
  }
}

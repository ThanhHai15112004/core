import { Module } from '@nestjs/common';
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
import { InternalRequestsModule } from '@project-modules/internal-requests/index.js';
import { API_GLOBAL_PROVIDERS, API_INFRASTRUCTURE_IMPORTS } from './api-infra.constants.js';

@Module({
  imports: [
    ...API_INFRASTRUCTURE_IMPORTS,
    HealthModule,
    SystemOpsModule.forEnabledModules(),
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

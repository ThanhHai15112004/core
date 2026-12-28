import { Module } from '@nestjs/common';
import { AuditModule } from '@modules/audit/index.js';
import { UsersModule } from '@modules/users/index.js';
import { SessionsModule } from '@modules/sessions/index.js';
import { CredentialsModule } from '@modules/credentials/index.js';
import { CodesModule } from '@modules/codes/index.js';
import { FeatureFlagsModule } from '@modules/feature-flags/index.js';
import { SequencesModule } from '@modules/sequences/index.js';
import { FilesModule } from '@modules/files/index.js';
import { NotificationsModule } from '@modules/notifications/index.js';
import { NotificationDeliveryModule } from '@modules/notification-delivery/index.js';
import { TemplatesModule } from '@modules/templates/index.js';
import { WorkflowsModule } from '@modules/workflows/index.js';
import { CalendarModule } from '@modules/calendar/index.js';
import { ImportsModule } from '@modules/imports/index.js';
import { ExportsModule } from '@modules/exports/index.js';
import { ReportsModule } from '@modules/reports/index.js';
import { SearchModule } from '@modules/search/index.js';
import { CustomFieldsModule } from '@modules/custom-fields/index.js';
import { WebhooksModule } from '@modules/webhooks/index.js';
import { InboundWebhooksModule } from '@modules/inbound-webhooks/index.js';
import { OutboxModule } from '@modules/outbox/index.js';
import { IdempotencyModule } from '@modules/idempotency/index.js';
import { PaymentsModule } from '@modules/payments/index.js';
import { ProviderRegistryModule } from '@modules/provider-registry/index.js';
import { ReconciliationModule } from '@modules/reconciliation/index.js';
import { BackupOpsModule } from '@modules/backup-ops/index.js';
import { DatabaseDeployModule } from '@modules/database-ops/index.js';
import { DrOpsModule } from '@modules/dr-ops/index.js';
import { IncidentsOpsModule } from '@modules/incidents-ops/index.js';
import { FederatedIdentityModule } from '@modules/federated-identity/index.js';
import { IdentityProvisioningModule } from '@modules/identity-provisioning/index.js';
import { PrivilegedAccessModule } from '@modules/privileged-access/index.js';
import { DataGovernanceModule } from '@modules/data-governance/index.js';
import { ComplianceModule } from '@modules/compliance/index.js';
import { InternalRequestsModule } from '@project-modules/internal-requests/index.js';
import {
  WORKER_INFRASTRUCTURE_IMPORTS,
  WORKER_PROCESSORS,
  WORKER_PROVIDERS,
} from './worker-infra.constants.js';

@Module({
  imports: [
    ...WORKER_INFRASTRUCTURE_IMPORTS,
    AuditModule,
    UsersModule,
    SessionsModule,
    CredentialsModule,
    CodesModule,
    FeatureFlagsModule,
    SequencesModule,
    FilesModule,
    NotificationsModule,
    NotificationDeliveryModule,
    TemplatesModule,
    WorkflowsModule,
    CalendarModule,
    ImportsModule,
    ExportsModule,
    ReportsModule,
    SearchModule,
    CustomFieldsModule,
    WebhooksModule,
    InboundWebhooksModule,
    OutboxModule,
    IdempotencyModule,
    PaymentsModule,
    ProviderRegistryModule,
    ReconciliationModule,
    BackupOpsModule,
    DatabaseDeployModule,
    DrOpsModule,
    IncidentsOpsModule,
    FederatedIdentityModule,
    IdentityProvisioningModule,
    PrivilegedAccessModule,
    DataGovernanceModule,
    ComplianceModule,
    InternalRequestsModule,
  ],
  providers: WORKER_PROVIDERS,
  exports: [...WORKER_PROCESSORS],
})
export class WorkerModule {}

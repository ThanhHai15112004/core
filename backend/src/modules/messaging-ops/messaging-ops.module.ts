import { Module } from '@nestjs/common';
import { WorkerOpsModule } from '@modules/worker-ops/index.js';
import { MessagingOpsController } from './controllers/messaging-ops.controller.js';
import { MessagingOpsService } from './services/messaging-ops.service.js';
import { MessagingAlertsService } from './services/messaging-alerts.service.js';
import { MessagingBrokerService } from './services/messaging-broker.service.js';
import { MessagingChannelsService } from './services/messaging-channels.service.js';
import { MessagingConsumersService } from './services/messaging-consumers.service.js';
import { MessagingDomainEventsService } from './services/messaging-domain-events.service.js';
import { MessagingErrorsService } from './services/messaging-errors.service.js';
import { MessagingEventsService } from './services/messaging-events.service.js';
import { MessagingLiveService } from './services/messaging-live.service.js';
import { MessagingMessagesService } from './services/messaging-messages.service.js';
import { MessagingOverviewService } from './services/messaging-overview.service.js';
import { MessagingRetriesService } from './services/messaging-retries.service.js';
import { MessagingMetricsService } from './services/messaging-metrics.service.js';
import { MessagingStoreService } from './services/messaging-store.service.js';
import { MessagingMonitorService } from './services/messaging-monitor.service.js';

/** API Messaging Monitor cho System Console (`/ops/messaging/*`) + monitor nền (lag & cảnh báo). */
@Module({
  imports: [WorkerOpsModule],
  controllers: [MessagingOpsController],
  providers: [
    MessagingOpsService,
    MessagingMetricsService,
    MessagingStoreService,
    MessagingMonitorService,
    MessagingAlertsService,
    MessagingBrokerService,
    MessagingChannelsService,
    MessagingConsumersService,
    MessagingDomainEventsService,
    MessagingErrorsService,
    MessagingEventsService,
    MessagingLiveService,
    MessagingMessagesService,
    MessagingOverviewService,
    MessagingRetriesService,
  ],
  exports: [MessagingOpsService],
})
export class MessagingOpsModule {}

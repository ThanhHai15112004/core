import { Module } from '@nestjs/common';
import { RuntimesModule } from '@modules/runtimes/index.js';
import { WorkerOpsController } from './controllers/worker-ops.controller.js';
import { QueueOpsController } from './controllers/queue-ops.controller.js';
import { WorkerOpsService } from './services/worker-ops.service.js';
import { WorkerAlertsService } from './services/worker-alerts.service.js';
import { WorkerConfigService } from './services/worker-config.service.js';
import { WorkerEventsService } from './services/worker-events.service.js';
import { WorkerFailuresService } from './services/worker-failures.service.js';
import { WorkerInstancesService } from './services/worker-instances.service.js';
import { WorkerLiveService } from './services/worker-live.service.js';
import { WorkerOverviewService } from './services/worker-overview.service.js';
import { WorkerQueuesService } from './services/worker-queues.service.js';
import { WorkerMetricsService } from './services/worker-metrics.service.js';
import { WorkerStoreService } from './services/worker-store.service.js';
import { WorkerMonitorService } from './services/worker-monitor.service.js';

/** API Worker & Queue cho System Console (`/ops/workers/*`, `/ops/queues/*`) + monitor nền (độ sâu & cảnh báo). */
@Module({
  imports: [RuntimesModule],
  controllers: [WorkerOpsController, QueueOpsController],
  providers: [
    WorkerOpsService,
    WorkerMetricsService,
    WorkerStoreService,
    WorkerMonitorService,
    WorkerAlertsService,
    WorkerConfigService,
    WorkerEventsService,
    WorkerFailuresService,
    WorkerInstancesService,
    WorkerLiveService,
    WorkerOverviewService,
    WorkerQueuesService,
  ],
  exports: [WorkerOpsService, WorkerMetricsService],
})
export class WorkerOpsModule {}

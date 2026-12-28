import { Injectable } from '@nestjs/common';
import { CoreConfigService } from '@packages/config/index.js';
import {
  MessagingMonitoringService,
  type ConsumerRegistration,
} from '@packages/messaging/index.js';
import { QueueMonitoringService } from '@packages/queue/index.js';
import type { WorkerConfigDto } from '../responses/worker-ops.response.js';

/** Màn hình Cấu hình của Worker & Queue. */
@Injectable()
export class WorkerConfigService {
  constructor(
    private readonly monitoring: QueueMonitoringService,
    private readonly messaging: MessagingMonitoringService,
    private readonly config: CoreConfigService,
  ) {}

  /** Lấy thông tin cấu hình hoạt động của dịch vụ */
  public async getConfig(): Promise<WorkerConfigDto> {
    const info = this.monitoring.provider.info();
    const d = this.monitoring.provider.defaults();
    const r = this.config.queue.rules;
    const consumers = await this.messaging.consumers().catch(() => [] as ConsumerRegistration[]);
    return {
      items: [
        { group: 'provider', key: 'driver', value: info.driver },
        { group: 'provider', key: 'product', value: info.product },
        { group: 'provider', key: 'backend', value: info.backend },
        { group: 'provider', key: 'endpoint', value: info.endpoint },
        { group: 'provider', key: 'prefix', value: info.prefix },
        {
          group: 'worker',
          key: 'instances',
          value: new Set(consumers.map((c) => c.instance)).size,
        },
        { group: 'worker', key: 'concurrency', value: this.config.runtime.worker.concurrency },
        {
          group: 'worker',
          key: 'queues',
          value: consumers.length
            ? [...new Set(consumers.map((c) => c.queue))].sort().join(', ')
            : null,
        },
        { group: 'jobs', key: 'attempts', value: d.attempts },
        { group: 'jobs', key: 'backoff', value: d.backoff?.type ?? 'none' },
        { group: 'jobs', key: 'backoffDelayMs', value: d.backoff?.delayMs ?? null },
        { group: 'jobs', key: 'removeOnComplete', value: d.removeOnComplete },
        { group: 'jobs', key: 'removeOnFail', value: d.removeOnFail },
        { group: 'thresholds', key: 'backlogWarn', value: r.backlogWarn },
        { group: 'thresholds', key: 'backlogCrit', value: r.backlogCrit },
        { group: 'thresholds', key: 'oldestWaitingMin', value: r.oldestWaitingMin },
        { group: 'thresholds', key: 'failureRatePercent', value: r.failureRatePercent },
        { group: 'thresholds', key: 'processingP95Ms', value: r.processingP95Ms },
        { group: 'thresholds', key: 'stalledMin', value: r.stalledMin },
        { group: 'thresholds', key: 'retryStormPerMin', value: r.retryStormPerMin },
        { group: 'thresholds', key: 'concurrencyPercent', value: r.concurrencyPercent },
        { group: 'actions', key: 'pause', value: this.config.queue.pause },
        { group: 'actions', key: 'retryFailed', value: this.config.queue.retryFailed },
        { group: 'actions', key: 'retryFailedMax', value: this.config.queue.retryFailedMax },
        { group: 'actions', key: 'drain', value: this.config.queue.drain },
      ],
    };
  }
}

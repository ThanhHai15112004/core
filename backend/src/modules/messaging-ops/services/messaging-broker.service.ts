import { Injectable } from '@nestjs/common';
import { CoreConfigService } from '@packages/config/index.js';
import { MessagingMonitoringService } from '@packages/messaging/index.js';
import type {
  MessagingBrokerDto,
  MessagingConfigDto,
} from '../responses/messaging-ops.response.js';

/** Màn hình Broker và Cấu hình. */
@Injectable()
export class MessagingBrokerService {
  constructor(
    private readonly monitoring: MessagingMonitoringService,
    private readonly config: CoreConfigService,
  ) {}

  /** Lấy thông tin trạng thái kết nối và hoạt động của broker */
  public async getBroker(): Promise<MessagingBrokerDto> {
    return {
      broker: await this.monitoring.section('brokerInfo', () => this.monitoring.broker()),
    };
  }

  /** Lấy thông tin cấu hình hoạt động của dịch vụ */
  public getConfig(): MessagingConfigDto {
    const c = this.config.messaging;
    const info = this.monitoring.info();
    const redis = this.config.cache.redis;
    return {
      items: [
        { group: 'provider', key: 'driver', value: info.driver },
        { group: 'provider', key: 'product', value: info.product },
        { group: 'provider', key: 'broker', value: info.broker },
        { group: 'provider', key: 'endpoint', value: info.endpoint },
        { group: 'provider', key: 'prefix', value: info.prefix },
        { group: 'provider', key: 'credentials', value: Boolean(redis.password), sensitive: true },
        { group: 'provider', key: 'credentialsSource', value: 'REDIS_PASSWORD' },
        { group: 'delivery', key: 'mode', value: 'at-least-once' },
        { group: 'delivery', key: 'acknowledgement', value: 'auto' },
        { group: 'delivery', key: 'ordering', value: 'fifo' },
        { group: 'delivery', key: 'concurrency', value: this.config.runtime.worker.concurrency },
        { group: 'delivery', key: 'timeoutMs', value: c.timeoutMs },
        { group: 'retry', key: 'maxAttempts', value: c.maxAttempts },
        { group: 'retry', key: 'backoff', value: c.backoff },
        { group: 'retry', key: 'backoffDelayMs', value: c.backoffDelayMs },
        { group: 'retention', key: 'keepCompleted', value: c.keepCompleted },
        { group: 'retention', key: 'keepDeadLetter', value: c.keepDeadLetter },
        { group: 'retention', key: 'keepLifecycle', value: c.keepLifecycle },
        { group: 'thresholds', key: 'lagWarn', value: c.rules.lagWarn },
        { group: 'thresholds', key: 'lagCrit', value: c.rules.lagCrit },
        { group: 'thresholds', key: 'failureRatePercent', value: c.rules.failureRatePercent },
        { group: 'thresholds', key: 'processingP95Ms', value: c.rules.processingP95Ms },
        { group: 'thresholds', key: 'deadLetterWarn', value: c.rules.deadLetterWarn },
        { group: 'thresholds', key: 'oldestWaitingMin', value: c.rules.oldestWaitingMin },
        { group: 'thresholds', key: 'largeMessageKb', value: c.largeMessageKb },
        { group: 'actions', key: 'retry', value: c.retry },
        { group: 'actions', key: 'replay', value: c.replay },
        { group: 'actions', key: 'discard', value: c.discard },
        { group: 'actions', key: 'payload', value: c.payload },
      ],
    };
  }
}

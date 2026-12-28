import { Injectable } from '@nestjs/common';
import { CoreI18nService } from '@packages/i18n/index.js';
import type { MessagingEventRecord, MessagingOperationRecord } from '@packages/messaging/index.js';
import { MessagingAlertsService } from './messaging-alerts.service.js';
import { MessagingStoreService } from './messaging-store.service.js';
import { RULE_TAB, ruleOf, type MessagingRule } from './messaging-rules.js';
import { MESSAGING_RANGES } from '../helpers/messaging-ranges.js';
import { MINUTE } from '../helpers/messaging-time.js';
import type {
  MessagingEventDto,
  MessagingOperationDto,
  MessagingRange,
} from '../responses/messaging-ops.response.js';

/** Màn hình Sự kiện và lịch sử thao tác trên message. */
@Injectable()
export class MessagingEventsService {
  constructor(
    private readonly store: MessagingStoreService,
    private readonly i18n: CoreI18nService,
    private readonly alerts: MessagingAlertsService,
  ) {}

  /** Truy vấn danh sách các sự kiện vận hành gần đây */
  public async getEvents(range: MessagingRange): Promise<MessagingEventDto[]> {
    return (await this.eventsSince(Date.now() - MESSAGING_RANGES[range] * MINUTE)).map((e) =>
      this.eventDto(e),
    );
  }

  /** Lấy danh sách các sự kiện ghi nhận từ mốc thời gian chỉ định */
  private async eventsSince(from: number): Promise<MessagingEventRecord[]> {
    return (await this.store.events().catch(() => [] as MessagingEventRecord[])).filter(
      (e) => e.at >= from,
    );
  }

  /** Chuyển đổi dữ liệu sự kiện nội bộ sang đối tượng Event DTO */
  private eventDto(e: MessagingEventRecord): MessagingEventDto {
    const alertId = typeof e.params['rule'] === 'string' ? e.params['rule'] : null;
    const rule = alertId ? ruleOf(alertId) : null;
    const title = rule ? this.i18n.t(`messaging.alert.${rule}.title`) : '';
    const target =
      typeof e.params['target'] === 'string'
        ? e.params['target']
        : typeof e.params['messageId'] === 'string'
          ? e.params['messageId']
          : typeof e.params['consumer'] === 'string'
            ? e.params['consumer']
            : null;
    const message =
      e.type === 'alert_started' && rule
        ? `${title}: ${this.alerts.alertMessage(rule, e.params)}`
        : this.i18n.t(`messaging.event.${e.type}`, {
            ...e.params,
            alert: target && rule ? `${title} (${target})` : title,
          });
    const tab = rule
      ? (RULE_TAB[rule as MessagingRule] ?? null)
      : e.type.startsWith('connection')
        ? 'overview'
        : e.type.startsWith('consumer')
          ? 'consumers'
          : e.type === 'message_retried'
            ? 'retries'
            : e.type === 'dead_lettered' ||
                e.type === 'message_replayed' ||
                e.type === 'message_discarded'
              ? 'dead-letter'
              : null;
    return {
      id: e.id,
      at: new Date(e.at).toISOString(),
      type: e.type,
      severity: e.severity,
      message,
      runtime: e.runtime,
      tab,
      target,
    };
  }

  /** Lịch sử thao tác quản trị trên message (thử lại, phát lại, hủy) */
  public async getOperations(): Promise<MessagingOperationDto[]> {
    const ops = await this.store.operations().catch(() => [] as MessagingOperationRecord[]);
    return ops.map((o) => ({ ...o, at: new Date(o.at).toISOString() }));
  }
}

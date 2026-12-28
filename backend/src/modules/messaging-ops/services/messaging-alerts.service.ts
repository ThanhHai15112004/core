import { Injectable } from '@nestjs/common';
import { CoreI18nService } from '@packages/i18n/index.js';
import {
  MessagingConnectionService,
  MessagingMonitoringService,
} from '@packages/messaging/index.js';
import { MessagingStoreService } from './messaging-store.service.js';
import { RULE_TAB, ruleOf, type StoredMessagingAlert } from './messaging-rules.js';
import type { MessagingAlertDto, MessagingHealthDto } from '../responses/messaging-ops.response.js';

/** Cảnh báo đang bật và kết luận sức khỏe của broker. */
@Injectable()
export class MessagingAlertsService {
  constructor(
    private readonly connection: MessagingConnectionService,
    private readonly monitoring: MessagingMonitoringService,
    private readonly store: MessagingStoreService,
    private readonly i18n: CoreI18nService,
  ) {}

  /** Kiểm tra và đánh giá tình trạng sức khỏe của dịch vụ */
  public health(alerts: MessagingAlertDto[]): MessagingHealthDto {
    const s = this.connection.getStatus();
    const problems = alerts.filter((a) => a.severity !== 'info');
    const status =
      s.state === 'connected'
        ? problems.length
          ? 'degraded'
          : 'healthy'
        : s.state === 'unavailable'
          ? 'unavailable'
          : s.state === 'reconnecting'
            ? 'reconnecting'
            : 'unknown';
    const info = this.monitoring.info();
    const reasons =
      s.state !== 'connected'
        ? [
            {
              code: s.state,
              message: this.i18n.t(`messaging.health.${s.state}`, {
                product: `${info.product} (${info.broker})`,
              }),
            },
            ...(s.lastError ? [{ code: 'ERROR', message: s.lastError }] : []),
          ]
        : problems.map((a) => ({ code: a.rule, message: `${a.title}: ${a.message}` }));
    return {
      status,
      reasons,
      state: s.state,
      lastSuccessAt: s.lastSuccessAt,
      lastPublishAt: s.lastPublishAt,
      pingMs: s.lastPingMs,
      failures: s.failures,
    };
  }

  /** Thu thập danh sách các cảnh báo đang hoạt động trong hệ thống */
  public async alerts(): Promise<MessagingAlertDto[]> {
    const active = await this.store
      .activeAlerts()
      .catch(() => new Map<string, StoredMessagingAlert>());
    const rank = { critical: 0, warning: 1, info: 2 } as const;
    return [...active.entries()]
      .map(([id, s]) => {
        const rule = ruleOf(id);
        return {
          id,
          rule,
          severity: s.severity,
          title: this.i18n.t(`messaging.alert.${rule}.title`),
          message: this.alertMessage(rule, { ...s.extra, value: s.value, threshold: s.threshold }),
          since: new Date(s.since).toISOString(),
          tab: RULE_TAB[rule] ?? 'overview',
          target: typeof s.extra['target'] === 'string' ? s.extra['target'] : null,
        };
      })
      .sort((a, b) => rank[a.severity] - rank[b.severity]);
  }

  /** Tạo chuỗi thông điệp cảnh báo hiển thị cho người dùng */
  public alertMessage(rule: string, p: Record<string, unknown>): string {
    return this.i18n.t(`messaging.alert.${rule}.message`, {
      value: Number(p['value'] ?? 0),
      threshold: Number(p['threshold'] ?? 0),
      target: String(p['target'] ?? ''),
      oldestMin: String(p['oldestMin'] ?? 0),
      ago: String(p['ago'] ?? 0),
      failures: String(p['failures'] ?? 0),
    });
  }
}

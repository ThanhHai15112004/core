import { Injectable } from '@nestjs/common';
import { CoreI18nService } from '@packages/i18n/index.js';
import { QueueMonitoringService } from '@packages/queue/index.js';
import { WorkerStoreService } from './worker-store.service.js';
import { QUEUE_RULES, RULE_TAB, ruleOf, type StoredWorkerAlert } from './worker-rules.js';
import { MINUTE, waitingOf } from './worker-utils.js';
import type { LiveState } from '../helpers/queue-rows.js';
import type {
  BackgroundHealthDto,
  BackgroundStatus,
  WorkerAlertDto,
  WorkerEventDto,
} from '../responses/worker-ops.response.js';

/** Trong khoảng này sau khi một cảnh báo hết → "đang hồi phục". */
const RECOVERING_MS = 5 * MINUTE;

/** Cảnh báo đang bật và kết luận sức khỏe của xử lý nền. */
@Injectable()
export class WorkerAlertsService {
  constructor(
    private readonly monitoring: QueueMonitoringService,
    private readonly store: WorkerStoreService,
    private readonly i18n: CoreI18nService,
  ) {}

  /** Kiểm tra và đánh giá tình trạng sức khỏe của dịch vụ */
  public health(
    liveState: LiveState,
    alerts: WorkerAlertDto[],
    events: WorkerEventDto[],
    instances: number,
  ): BackgroundHealthDto {
    const s = this.monitoring.status();
    const base = {
      state: s.state,
      pingMs: s.lastPingMs,
      lastWorkerSeenAt: liveState.hb?.at ?? null,
    };
    // Bước 1: chưa nối được backend thì dừng ở đó
    if (s.state !== 'connected') {
      return {
        ...base,
        status: s.state === 'connecting' ? 'unknown' : 'down',
        reasons: [this.disconnectedReason(s.state)],
      };
    }
    // Bước 2: có job chờ mà không có worker nào
    const queues = liveState.queues.available ? liveState.queues.data : [];
    const waiting = queues.reduce((sum, q) => sum + waitingOf(q), 0);
    const connections = queues.reduce((sum, q) => sum + (q.workers?.length ?? 0), 0);
    if (liveState.queues.available && waiting > 0 && connections === 0 && instances === 0) {
      return {
        ...base,
        status: 'down',
        reasons: [
          {
            code: 'NO_WORKERS',
            message: this.i18n.t('worker.health.noWorkers', { waiting }),
            queue: null,
          },
        ],
      };
    }
    // Bước 3: còn lại thì xét theo cảnh báo và việc tạm dừng
    const problems = alerts.filter((a) => a.severity !== 'info');
    const reasons = problems.map((a) => ({
      code: a.rule,
      message: `${a.title}: ${a.message}`,
      queue: a.queue,
    }));
    let status: BackgroundStatus = 'healthy';
    if (queues.length > 0 && queues.every((q) => q.paused)) {
      status = 'paused';
      reasons.unshift({
        code: 'PAUSED',
        message: this.i18n.t('worker.health.allPaused'),
        queue: null,
      });
    } else if (problems.length) status = 'degraded';
    else if (
      events.some(
        (e) => e.type === 'alert_recovered' && Date.now() - Date.parse(e.at) < RECOVERING_MS,
      )
    )
      status = 'recovering';
    return { ...base, status, reasons };
  }

  /** Lý do hiển thị khi chưa nối được backend queue */
  private disconnectedReason(state: string) {
    const info = this.monitoring.provider.info();
    return {
      code: state,
      message: this.i18n.t(`worker.health.${state}`, {
        product: `${info.product} (${info.backend})`,
      }),
      queue: null,
    };
  }

  /** Thu thập danh sách các cảnh báo đang hoạt động trong hệ thống */
  public async alerts(): Promise<WorkerAlertDto[]> {
    const active = await this.store
      .activeAlerts()
      .catch(() => new Map<string, StoredWorkerAlert>());
    const rank = { critical: 0, warning: 1, info: 2 } as const;
    return [...active.entries()]
      .map(([id, s]) => {
        const rule = ruleOf(id);
        const target = typeof s.extra['target'] === 'string' ? s.extra['target'] : null;
        return {
          id,
          rule,
          severity: s.severity,
          title: this.i18n.t(`worker.alert.${rule}.title`),
          message: this.alertMessage(rule, { ...s.extra, value: s.value, threshold: s.threshold }),
          since: new Date(s.since).toISOString(),
          tab: RULE_TAB[rule] ?? 'overview',
          queue: QUEUE_RULES.has(rule)
            ? target
            : typeof s.extra['queue'] === 'string' && s.extra['queue']
              ? s.extra['queue']
              : null,
        };
      })
      .sort((a, b) => rank[a.severity] - rank[b.severity]);
  }

  /** Tạo chuỗi thông điệp cảnh báo hiển thị cho người dùng */
  public alertMessage(rule: string, p: Record<string, unknown>): string {
    const metric = String(p['metric'] ?? '');
    return this.i18n.t(`worker.alert.${rule}.message`, {
      value: Number(p['value'] ?? 0),
      threshold: Number(p['threshold'] ?? 0),
      target: String(p['target'] ?? ''),
      oldestMin: String(p['oldestMin'] ?? 0),
      queue: String(p['queue'] ?? '') || '—',
      error: String(p['error'] ?? '') || '—',
      active: String(p['active'] ?? 0),
      concurrency: String(p['concurrency'] ?? 0),
      metric: metric ? this.i18n.t(`worker.metricName.${metric}`) : '',
    });
  }
}

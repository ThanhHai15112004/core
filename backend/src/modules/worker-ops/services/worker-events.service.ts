import { Injectable } from '@nestjs/common';
import { CoreI18nService } from '@packages/i18n/index.js';
import type { QueueEventRecord, QueueOperationRecord } from '@packages/queue/index.js';
import { RuntimesService } from '@modules/runtimes/index.js';
import { WorkerAlertsService } from './worker-alerts.service.js';
import { WorkerStoreService } from './worker-store.service.js';
import { QUEUE_RULES, RULE_TAB, ruleOf, type WorkerRule } from './worker-rules.js';
import { MINUTE } from './worker-utils.js';
import { operationDto } from '../helpers/job-rows.js';
import { WORKER_RANGES } from '../helpers/worker-ranges.js';
import type {
  WorkerEventDto,
  WorkerOperationDto,
  WorkerRange,
} from '../responses/worker-ops.response.js';

const RUNTIME_EVENT_TYPES: Record<string, WorkerEventDto['type']> = {
  started: 'worker_started',
  stopped: 'worker_stopped',
  crashed: 'worker_crashed',
};

/** Màn hình Sự kiện và lịch sử thao tác trên queue. */
@Injectable()
export class WorkerEventsService {
  constructor(
    private readonly store: WorkerStoreService,
    private readonly runtimes: RuntimesService,
    private readonly i18n: CoreI18nService,
    private readonly alerts: WorkerAlertsService,
  ) {}

  /** Sự kiện trong khoảng thời gian đang chọn */
  public async getEvents(range: WorkerRange): Promise<WorkerEventDto[]> {
    return this.eventsSince(Date.now() - WORKER_RANGES[range] * MINUTE);
  }

  /** Lấy danh sách các sự kiện ghi nhận từ mốc thời gian chỉ định */
  public async eventsSince(from: number): Promise<WorkerEventDto[]> {
    const [records, runtimeEvents] = await Promise.all([
      this.store.events().catch(() => [] as QueueEventRecord[]),
      this.runtimes.getEvents('worker', 200).catch(() => []),
    ]);
    const own = records.filter((e) => e.at >= from).map((e) => this.eventDto(e));
    const rt: WorkerEventDto[] = runtimeEvents
      .filter((e) => RUNTIME_EVENT_TYPES[e.type] && Date.parse(e.at) >= from)
      .map((e) => ({
        id: `rt_${e.id}`,
        at: e.at,
        type: RUNTIME_EVENT_TYPES[e.type]!,
        severity: e.type === 'crashed' ? 'critical' : e.type === 'stopped' ? 'warning' : 'info',
        message: e.message,
        tab: 'workers',
        queue: null,
      }));
    return [...own, ...rt].sort((a, b) => Date.parse(b.at) - Date.parse(a.at));
  }

  /** Chuyển đổi dữ liệu sự kiện nội bộ sang đối tượng Event DTO */
  private eventDto(e: QueueEventRecord): WorkerEventDto {
    const alertId = typeof e.params['rule'] === 'string' ? e.params['rule'] : null;
    const rule = alertId ? ruleOf(alertId) : null;
    const title = rule ? this.i18n.t(`worker.alert.${rule}.title`) : '';
    const target = typeof e.params['target'] === 'string' ? e.params['target'] : null;
    const queue =
      typeof e.params['queue'] === 'string' && e.params['queue']
        ? e.params['queue']
        : rule && QUEUE_RULES.has(rule)
          ? target
          : null;
    const message =
      e.type === 'alert_started' && rule
        ? `${title}: ${this.alerts.alertMessage(rule, e.params)}`
        : this.i18n.t(`worker.event.${e.type}`, {
            ...e.params,
            alert: queue && rule ? `${title} (${queue})` : title,
            actor: String(e.params['actor'] ?? this.i18n.t('worker.event.anonymous')),
          });
    return {
      id: e.id,
      at: new Date(e.at).toISOString(),
      type: e.type,
      severity: e.severity,
      message,
      tab: rule ? (RULE_TAB[rule as WorkerRule] ?? null) : 'queues',
      queue,
    };
  }

  /** Lịch sử thao tác quản trị trên queue (tạm dừng, chạy lại, dọn sạch) */
  public async getOperations(): Promise<WorkerOperationDto[]> {
    const ops = await this.store.operations().catch(() => [] as QueueOperationRecord[]);
    return ops.map((o) => operationDto(o));
  }
}

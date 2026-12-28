import type { CoreConfigService } from '@packages/config/index.js';
import type { ConsumerRegistration, QueueSnapshot } from '@packages/messaging/index.js';
import type {
  MessagingMetricsService,
  MetricWindow,
} from '../services/messaging-metrics.service.js';
import { waitingOf } from '../services/messaging-monitor.service.js';
import type { LiveState } from './message-rows.js';
import type { ConsumerRowDto, ConsumerStatus } from '../responses/messaging-ops.response.js';

type MessagingRules = CoreConfigService['messaging']['rules'];

/** Chuyển đổi danh sách consumer thành các dòng hiển thị bảng */
export function consumerRows(
  metrics: MessagingMetricsService,
  r: MessagingRules,
  win: MetricWindow | null,
  liveState: LiveState,
): ConsumerRowDto[] {
  const groups = new Map<string, ConsumerRegistration[]>();
  for (const c of liveState.consumers) {
    const key = `${c.consumer}\u0000${c.queue}`;
    groups.set(key, [...(groups.get(key) ?? []), c]);
  }
  const queues = liveState.queues.available ? liveState.queues.data : null;
  return [...groups.values()].map((regs) => consumerRow(metrics, r, regs, win, queues));
}

/** Một dòng consumer: gộp các instance cùng consumer trên cùng queue */
function consumerRow(
  metrics: MessagingMetricsService,
  r: MessagingRules,
  regs: ConsumerRegistration[],
  win: MetricWindow | null,
  queues: QueueSnapshot[] | null,
): ConsumerRowDto {
  const first = regs[0]!;
  // Số đo theo queue: mỗi queue chỉ có một loại consumer (processor) tiêu thụ.
  const m = metrics.queue(win, first.queue);
  const failureRate = metrics.failureRate(m);
  const q = queues?.find((x) => x.name === first.queue) ?? null;
  const lag = q ? waitingOf(q) : null;
  const brokerWorkers = q?.workers?.length ?? null;
  const ops = m ? m.consumed + m.failed : 0;
  const status: ConsumerStatus =
    brokerWorkers === 0
      ? 'offline'
      : regs.every((x) => x.paused)
        ? 'paused'
        : ops >= r.minOps && (failureRate ?? 0) >= r.failureRatePercent
          ? 'high_failure'
          : ops >= r.minOps && (m?.processing.p95Ms ?? 0) >= r.processingP95Ms
            ? 'slow'
            : (lag ?? 0) >= r.lagWarn
              ? 'lagging'
              : 'healthy';
  return {
    consumer: first.consumer,
    queue: first.queue,
    runtime: first.runtime,
    instances: regs.map((x) => ({
      instance: x.instance,
      concurrency: x.concurrency,
      paused: x.paused,
      startedAt: new Date(x.startedAt).toISOString(),
    })),
    brokerWorkers,
    failed: m?.failed ?? null,
    perSec: metrics.perSec(win, m?.consumed ?? null),
    failureRatePercent: failureRate,
    avgMs: m?.processing.avgMs ?? null,
    p95Ms: m?.processing.p95Ms ?? null,
    p99Ms: m?.processing.p99Ms ?? null,
    lag,
    idempotent: regs.some((x) => x.idempotent === false)
      ? false
      : regs.every((x) => x.idempotent === true)
        ? true
        : null,
    status,
  };
}

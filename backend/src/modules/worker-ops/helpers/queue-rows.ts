import type { CoreConfigService } from '@packages/config/index.js';
import type { ConsumerRegistration } from '@packages/messaging/index.js';
import { round } from '@packages/metrics/index.js';
import type { QueueInfo } from '@packages/queue/index.js';
import type { RuntimeHeartbeat } from '@packages/runtime/index.js';
import type { MetricWindow, WorkerMetricsService } from '../services/worker-metrics.service.js';
import { concurrencyOf } from '../services/worker-monitor.service.js';
import { secondsSince, waitingOf } from '../services/worker-utils.js';
import type {
  ConcurrencyDto,
  QueueRowDto,
  QueueStatus,
  RateBalanceDto,
  SectionDto,
} from '../responses/worker-ops.response.js';

/** Chênh lệch incoming − processing nhỏ hơn mức này (job/phút) coi là cân bằng. */
const BALANCE_EPSILON = 0.5;

type QueueRules = CoreConfigService['queue']['rules'];

export interface LiveState {
  queues: SectionDto<QueueInfo[]>;
  consumers: ConsumerRegistration[];
  hb: RuntimeHeartbeat | null;
}

/** Tính toán các tỷ lệ vận hành và thông lượng trung bình */
export function rates(
  metrics: WorkerMetricsService,
  w: MetricWindow | null,
  queue: string | null,
  waiting: number | null,
): RateBalanceDto {
  const c = metrics.counts(w, queue);
  const incoming = metrics.perMin(w, c.incoming);
  const processing = metrics.perMin(w, c.completed + c.failed);
  const diff = incoming !== null && processing !== null ? round(incoming - processing, 2) : null;
  const state =
    diff === null || c.incoming + c.completed + c.failed === 0
      ? null
      : diff > BALANCE_EPSILON && (waiting ?? 0) > 0
        ? 'growing'
        : diff < -BALANCE_EPSILON && (waiting ?? 0) > 0
          ? 'draining'
          : 'stable';
  return { incomingPerMin: incoming, processingPerMin: processing, diffPerMin: diff, state };
}

/** Chuyển đổi thông tin hàng đợi thành dòng hiển thị bảng */
export function queueRow(
  metrics: WorkerMetricsService,
  rules: QueueRules,
  q: QueueInfo,
  w: MetricWindow | null,
  liveState: LiveState,
  now: number,
): QueueRowDto {
  const c = metrics.counts(w, q.name);
  const p = metrics.processing(w, q.name);
  const waiting = waitingOf(q);
  const rate = rates(metrics, w, q.name, waiting);
  const row: Omit<QueueRowDto, 'status'> = {
    name: q.name,
    waiting,
    active: q.counts.active,
    delayed: q.counts.delayed,
    failed: q.counts.failed,
    paused: q.paused,
    workers: q.workers?.length ?? null,
    concurrency: concurrencyOf(liveState.consumers, q.name),
    incomingPerMin: rate.incomingPerMin,
    processingPerMin: metrics.perMin(w, c.completed),
    growthPerMin: rate.diffPerMin,
    failureRatePercent: c.failureRatePercent,
    avgMs: p.avgMs,
    p95Ms: p.p95Ms,
    oldestWaitingSec: secondsSince(q.oldestWaitingAt, now),
    oldestWaitingId: q.oldestWaitingId,
  };
  return { ...row, status: queueStatus(rules, row, c.completed + c.failed + c.incoming) };
}

/** Xác định trạng thái hoạt động của hàng đợi */
function queueStatus(
  r: QueueRules,
  row: Omit<QueueRowDto, 'status'>,
  activity: number,
): QueueStatus {
  const ops = activity;
  if (row.waiting > 0 && row.workers === 0) return 'no_consumer';
  if (row.paused) return 'paused';
  if (ops >= r.minOps && (row.failureRatePercent ?? 0) >= r.failureRatePercent)
    return 'high_failure';
  if (row.waiting >= r.backlogWarn) return 'backlog';
  if (ops >= r.minOps && (row.p95Ms ?? 0) >= r.processingP95Ms) return 'slow';
  if (ops === 0 && row.waiting === 0 && row.active === 0 && row.delayed === 0) return 'idle';
  return 'healthy';
}

/** Chuyển đổi danh sách hàng đợi thành các dòng hiển thị bảng */
export function queueRows(
  metrics: WorkerMetricsService,
  rules: QueueRules,
  liveState: LiveState,
  w: MetricWindow | null,
  now: number,
): SectionDto<QueueRowDto[]> {
  if (!liveState.queues.available) return liveState.queues;
  const rank: Record<QueueStatus, number> = {
    no_consumer: 0,
    high_failure: 1,
    backlog: 2,
    slow: 3,
    paused: 4,
    healthy: 5,
    idle: 6,
  };
  return {
    available: true,
    data: liveState.queues.data
      .map((q) => queueRow(metrics, rules, q, w, liveState, now))
      .sort(
        (a, b) =>
          rank[a.status] - rank[b.status] || b.waiting - a.waiting || a.name.localeCompare(b.name),
      ),
  };
}

/** Lấy mức độ đồng thời (concurrency) được cấu hình cho worker */
export function concurrency(liveState: LiveState, queue: string | null): ConcurrencyDto | null {
  const regs = liveState.consumers.filter((c) => (!queue || c.queue === queue) && !c.paused);
  const configured = regs.reduce((s, c) => s + c.concurrency, 0);
  if (configured === 0) return null;
  if (!liveState.queues.available) return null;
  const active = liveState.queues.data
    .filter((q) => !queue || q.name === queue)
    .reduce((s, q) => s + q.counts.active, 0);
  return {
    configured,
    active,
    available: Math.max(0, configured - active),
    utilizationPercent: round((active / configured) * 100, 1),
  };
}

import { round } from '@packages/metrics/index.js';
import type { QueueInfo } from '@packages/queue/index.js';
import type { MetricWindow, WorkerMetricsService } from '../services/worker-metrics.service.js';
import type { QueueRowDto, SectionDto, WorkerReportDto } from '../responses/worker-ops.response.js';

/** Đếm số worker mà broker đang thấy trên tất cả queue */
export function brokerWorkerCount(queues: QueueInfo[]): number {
  return new Set(queues.flatMap((q) => (q.workers ?? []).map((w) => `${w.name}|${w.addr}`))).size;
}

/** Tìm queue có job chờ lâu nhất */
export function oldestWaitingQueue(queues: QueueInfo[]): QueueInfo | null {
  return queues.reduce<QueueInfo | null>(
    (min, q) =>
      q.oldestWaitingAt !== null && (!min || q.oldestWaitingAt < min.oldestWaitingAt!) ? q : min,
    null,
  );
}

/** Tỷ trọng job đã xong của từng queue */
export function completedDistribution(
  metrics: WorkerMetricsService,
  win: MetricWindow | null,
  queues: SectionDto<QueueRowDto[]>,
) {
  const perQueueDone = queues.available
    ? queues.data.map((q) => ({
        queue: q.name,
        completed: metrics.counts(win, q.name).completed,
      }))
    : [];
  const totalDone = perQueueDone.reduce((s, q) => s + q.completed, 0);
  return totalDone > 0
    ? perQueueDone
        .filter((q) => q.completed > 0)
        .map((q) => ({ ...q, percent: round((q.completed / totalDone) * 100, 1) }))
        .sort((a, b) => b.completed - a.completed)
    : [];
}

/** Tạo báo cáo chi tiết về tình trạng hoạt động của dịch vụ */
export function dayReport(metrics: WorkerMetricsService, w: MetricWindow | null): WorkerReportDto {
  const c = metrics.counts(w);
  const p = metrics.processing(w);
  return {
    received: c.incoming,
    completed: c.completed,
    failed: c.failed,
    retried: c.retried,
    successRatePercent:
      c.completed + c.failed > 0 ? round((c.completed / (c.completed + c.failed)) * 100, 2) : null,
    avgProcessingMs: p.avgMs,
    p95ProcessingMs: p.p95Ms,
    peakBacklog: metrics.waiting(w).peak,
  };
}

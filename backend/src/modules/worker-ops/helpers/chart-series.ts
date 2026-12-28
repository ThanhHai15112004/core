import { QUEUE_JOBS_METRIC } from '../services/worker-metrics.service.js';
import type { WorkerMetric } from '../responses/worker-ops.response.js';

type SeriesDef = { id: string; unit: string; expr: string };

/** Câu truy vấn PromQL cho từng loại biểu đồ, lọc theo queue nếu có */
export function workerChartSeries(q: string | null): Record<WorkerMetric, SeriesDef[]> {
  const sel = q ? `{queue="${q}"}` : '';
  /** Kết hợp nhiều điều kiện logic với toán tử AND */
  const and = (extra: string) => (q ? `{queue="${q}",${extra}}` : `{${extra}}`);
  /** Tính toán tần suất trung bình của tác vụ theo mỗi phút */
  const perMin = (m: string) => `sum(rate(${m}[$w])) * 60`;
  /** Câu truy vấn phân vị (vd. P95) của một số đo thời gian, đổi ra mili giây */
  const pct = (h: string, p: number) =>
    `histogram_quantile(${p}, sum by (le) (rate(${h}_bucket${sel}[$w]))) * 1000`;
  /** Câu truy vấn số job đang ở một trạng thái */
  const gauge = (state: string) => `sum(${QUEUE_JOBS_METRIC}${and(`state="${state}"`)})`;
  return {
    throughput: [
      {
        id: 'incoming',
        unit: '/min',
        expr: perMin(`messages_published_total${and('result="success"')}`),
      },
      {
        id: 'completed',
        unit: '/min',
        expr: perMin(`messages_consumed_total${and('result="success"')}`),
      },
      {
        id: 'failed',
        unit: '/min',
        expr: perMin(`messages_consumed_total${and('result="failed"')}`),
      },
    ],
    waiting: [
      { id: 'waiting', unit: 'jobs', expr: gauge('waiting') },
      { id: 'active', unit: 'jobs', expr: gauge('active') },
      { id: 'delayed', unit: 'jobs', expr: gauge('delayed') },
    ],
    duration: [
      {
        id: 'processingAvg',
        unit: 'ms',
        expr: `sum(rate(job_duration_seconds_sum${sel}[$w])) / sum(rate(job_duration_seconds_count${sel}[$w])) * 1000`,
      },
      { id: 'processingP95', unit: 'ms', expr: pct('job_duration_seconds', 0.95) },
      { id: 'processingP99', unit: 'ms', expr: pct('job_duration_seconds', 0.99) },
      { id: 'waitP95', unit: 'ms', expr: pct('job_wait_seconds', 0.95) },
    ],
    failures: [
      {
        id: 'failed',
        unit: '/min',
        expr: perMin(`messages_consumed_total${and('result="failed"')}`),
      },
      {
        id: 'exhausted',
        unit: '/min',
        expr: perMin(`job_attempt_failures_total${and('final="true"')}`),
      },
    ],
    retries: [
      {
        id: 'retried',
        unit: '/min',
        expr: perMin(`job_attempt_failures_total${and('final="false"')}`),
      },
      { id: 'recovered', unit: '/min', expr: perMin(`job_recovered_total${sel}`) },
    ],
  };
}

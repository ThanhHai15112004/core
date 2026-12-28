import type { WorkerMetric, WorkerRange } from '../responses/worker-ops.response.js';

export const WORKER_RANGES: Record<WorkerRange, number> = {
  '15m': 15,
  '1h': 60,
  '6h': 360,
  '24h': 1440,
};
export const WORKER_METRICS: WorkerMetric[] = [
  'throughput',
  'waiting',
  'duration',
  'failures',
  'retries',
];

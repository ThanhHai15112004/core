import { MONITORING_API_PATHS } from '../constants/monitoring.constants';
import { monitoringFetchApi } from './monitoring-http';
import type {
  DelayedDto,
  FailuresDto,
  JobState,
  QueueDetailDto,
  QueueJobsDto,
  QueueRetryDto,
  QueuesListDto,
  WorkerConfigDto,
  WorkerDetailDto,
  WorkerEventDto,
  WorkerMetric,
  WorkerMetricsDto,
  WorkerOperationDto,
  WorkerOverviewDto,
  WorkerRange,
  WorkersListDto,
} from '../types/worker-ops.types';

export const WORKER_OPS_KEYS = {
  all: ['monitoring', 'workers'] as const,
  overview: (range: WorkerRange) => ['monitoring', 'workers', 'overview', range] as const,
  metrics: (range: WorkerRange, metric: WorkerMetric) =>
    ['monitoring', 'workers', 'metrics', range, metric] as const,
  workers: ['monitoring', 'workers', 'list'] as const,
  workerDetail: (id: string) => ['monitoring', 'workers', 'detail', id] as const,
  failures: (range: WorkerRange) => ['monitoring', 'workers', 'failures', range] as const,
  delayed: ['monitoring', 'workers', 'delayed'] as const,
  events: (range: WorkerRange) => ['monitoring', 'workers', 'events', range] as const,
  operations: ['monitoring', 'workers', 'operations'] as const,
  config: ['monitoring', 'workers', 'config'] as const,
  queues: (range: WorkerRange) => ['monitoring', 'queues', 'list', range] as const,
  queueDetail: (name: string, range: WorkerRange) =>
    ['monitoring', 'queues', 'detail', name, range] as const,
  queueMetrics: (name: string, range: WorkerRange, metric: WorkerMetric) =>
    ['monitoring', 'queues', 'metrics', name, range, metric] as const,
  queueJobs: (name: string, states: readonly JobState[], limit: number) =>
    ['monitoring', 'queues', 'jobs', name, states.join(','), limit] as const,
  queueFailures: (name: string, range: WorkerRange) =>
    ['monitoring', 'queues', 'failures', name, range] as const,
};

export const workerOpsApi = {
  getOverview: (range: WorkerRange) =>
    monitoringFetchApi<WorkerOverviewDto>(
      MONITORING_API_PATHS.OPS.WORKERS.OVERVIEW(`range=${encodeURIComponent(range)}`),
    ),

  getMetrics: (range: WorkerRange, metric: WorkerMetric) =>
    monitoringFetchApi<WorkerMetricsDto>(
      MONITORING_API_PATHS.OPS.WORKERS.METRICS(
        `range=${encodeURIComponent(range)}&metric=${encodeURIComponent(metric)}`,
      ),
    ),

  getWorkers: () =>
    monitoringFetchApi<WorkersListDto>(MONITORING_API_PATHS.OPS.WORKERS.LIST),

  getWorkerDetail: (id: string) =>
    monitoringFetchApi<WorkerDetailDto>(MONITORING_API_PATHS.OPS.WORKERS.DETAIL(id)),

  getFailures: (range: WorkerRange) =>
    monitoringFetchApi<FailuresDto>(
      MONITORING_API_PATHS.OPS.WORKERS.FAILURES(`range=${encodeURIComponent(range)}`),
    ),

  getDelayed: () =>
    monitoringFetchApi<DelayedDto>(MONITORING_API_PATHS.OPS.WORKERS.DELAYED),

  getEvents: (range: WorkerRange) =>
    monitoringFetchApi<WorkerEventDto[]>(
      MONITORING_API_PATHS.OPS.WORKERS.EVENTS(`range=${encodeURIComponent(range)}`),
    ),

  getOperations: () =>
    monitoringFetchApi<WorkerOperationDto[]>(MONITORING_API_PATHS.OPS.WORKERS.OPERATIONS),

  getConfig: () =>
    monitoringFetchApi<WorkerConfigDto>(MONITORING_API_PATHS.OPS.WORKERS.CONFIG),

  getQueues: (range: WorkerRange) =>
    monitoringFetchApi<QueuesListDto>(
      MONITORING_API_PATHS.OPS.QUEUES.LIST(`range=${encodeURIComponent(range)}`),
    ),

  getQueueDetail: (name: string, range: WorkerRange) =>
    monitoringFetchApi<QueueDetailDto>(
      MONITORING_API_PATHS.OPS.QUEUES.DETAIL(name, `range=${encodeURIComponent(range)}`),
    ),

  getQueueMetrics: (name: string, range: WorkerRange, metric: WorkerMetric) =>
    monitoringFetchApi<WorkerMetricsDto>(
      MONITORING_API_PATHS.OPS.QUEUES.METRICS(
        name,
        `range=${encodeURIComponent(range)}&metric=${encodeURIComponent(metric)}`,
      ),
    ),

  getQueueJobs: (name: string, states: readonly JobState[], limit = 50) => {
    const qs = new URLSearchParams({ limit: String(limit) });
    if (states.length > 0) qs.set('state', states.join(','));
    return monitoringFetchApi<QueueJobsDto>(
      MONITORING_API_PATHS.OPS.QUEUES.JOBS(name, qs.toString()),
    );
  },

  getQueueFailures: (name: string, range: WorkerRange) =>
    monitoringFetchApi<FailuresDto>(
      MONITORING_API_PATHS.OPS.QUEUES.FAILURES(name, `range=${encodeURIComponent(range)}`),
    ),

  pauseQueue: (name: string) =>
    monitoringFetchApi<WorkerOperationDto>(MONITORING_API_PATHS.OPS.QUEUES.PAUSE(name), {
      method: 'POST',
    }),

  resumeQueue: (name: string) =>
    monitoringFetchApi<WorkerOperationDto>(MONITORING_API_PATHS.OPS.QUEUES.RESUME(name), {
      method: 'POST',
    }),

  retryFailedJobs: (name: string, count: number) =>
    monitoringFetchApi<QueueRetryDto>(MONITORING_API_PATHS.OPS.QUEUES.RETRY_FAILED(name), {
      method: 'POST',
      body: JSON.stringify({ count }),
    }),

  drainQueue: (name: string, includeDelayed: boolean) =>
    monitoringFetchApi<WorkerOperationDto>(MONITORING_API_PATHS.OPS.QUEUES.DRAIN(name), {
      method: 'POST',
      body: JSON.stringify({ confirm: 'DRAIN', includeDelayed }),
    }),
};

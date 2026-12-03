import { MONITORING_API_PATHS } from '../constants/monitoring.constants';
import { monitoringFetchApi } from './monitoring-http';
import type {
  JobBulkRetryDto,
  JobCancelDto,
  JobDetailDto,
  JobEventDto,
  JobOperationDto,
  JobPayloadDto,
  JobSearchDto,
  JobSearchParams,
  JobsConfigDto,
  JobsFailuresDto,
  JobsOverviewDto,
  JobsRange,
  JobsReportResponseDto,
} from '../types/jobs-ops.types';

export const JOBS_OPS_KEYS = {
  all: ['monitoring', 'jobs'] as const,
  overview: (range: JobsRange) => ['monitoring', 'jobs', 'overview', range] as const,
  search: (params: JobSearchParams) => ['monitoring', 'jobs', 'search', params] as const,
  failures: (range: JobsRange, queue?: string | null) =>
    ['monitoring', 'jobs', 'failures', range, queue ?? ''] as const,
  report: (range: JobsRange) => ['monitoring', 'jobs', 'report', range] as const,
  events: (range: JobsRange) => ['monitoring', 'jobs', 'events', range] as const,
  operations: ['monitoring', 'jobs', 'operations'] as const,
  config: ['monitoring', 'jobs', 'config'] as const,
  detail: (id: string, queue?: string | null) =>
    ['monitoring', 'jobs', 'detail', id, queue ?? ''] as const,
};

function buildQueueQs(queue?: string | null): string {
  return queue ? `queue=${encodeURIComponent(queue)}` : '';
}

function buildSearchQs(params: JobSearchParams): string {
  const qs = new URLSearchParams();
  if (params.status) qs.set('status', params.status);
  if (params.queue) qs.set('queue', params.queue);
  if (params.type) qs.set('type', params.type);
  if (params.search) qs.set('search', params.search);
  if (params.window) qs.set('window', params.window);
  if (params.worker) qs.set('worker', params.worker);
  if (params.source) qs.set('source', params.source);
  if (params.minAttempts !== null && params.minAttempts !== undefined) {
    qs.set('minAttempts', String(params.minAttempts));
  }
  if (params.minDurationMs !== null && params.minDurationMs !== undefined) {
    qs.set('minDurationMs', String(params.minDurationMs));
  }
  if (params.errorType) qs.set('errorType', params.errorType);
  if (params.priority) qs.set('priority', params.priority);
  if (params.cursor) qs.set('cursor', params.cursor);
  if (params.limit) qs.set('limit', String(params.limit));
  return qs.toString();
}

export const jobsOpsApi = {
  getOverview: (range: JobsRange) =>
    monitoringFetchApi<JobsOverviewDto>(
      MONITORING_API_PATHS.OPS.JOBS.OVERVIEW(`range=${encodeURIComponent(range)}`),
    ),

  search: (params: JobSearchParams = {}) =>
    monitoringFetchApi<JobSearchDto>(
      MONITORING_API_PATHS.OPS.JOBS.SEARCH(buildSearchQs(params)),
    ),

  getFailures: (range: JobsRange, queue?: string | null) => {
    const qs = new URLSearchParams({ range });
    if (queue) qs.set('queue', queue);
    return monitoringFetchApi<JobsFailuresDto>(
      MONITORING_API_PATHS.OPS.JOBS.FAILURES(qs.toString()),
    );
  },

  getReport: (range: JobsRange) =>
    monitoringFetchApi<JobsReportResponseDto>(
      MONITORING_API_PATHS.OPS.JOBS.REPORT(`range=${encodeURIComponent(range)}`),
    ),

  getEvents: (range: JobsRange) =>
    monitoringFetchApi<JobEventDto[]>(
      MONITORING_API_PATHS.OPS.JOBS.EVENTS(`range=${encodeURIComponent(range)}`),
    ),

  getOperations: () =>
    monitoringFetchApi<JobOperationDto[]>(MONITORING_API_PATHS.OPS.JOBS.OPERATIONS),

  getConfig: () => monitoringFetchApi<JobsConfigDto>(MONITORING_API_PATHS.OPS.JOBS.CONFIG),

  getDetail: (id: string, queue?: string | null) =>
    monitoringFetchApi<JobDetailDto>(
      MONITORING_API_PATHS.OPS.JOBS.DETAIL(id, buildQueueQs(queue)),
    ),

  getPayload: (id: string, queue?: string | null) =>
    monitoringFetchApi<JobPayloadDto>(
      MONITORING_API_PATHS.OPS.JOBS.PAYLOAD(id, buildQueueQs(queue)),
    ),

  retryJob: (id: string, queue?: string | null) =>
    monitoringFetchApi<JobOperationDto>(MONITORING_API_PATHS.OPS.JOBS.RETRY(id), {
      method: 'POST',
      body: JSON.stringify(queue ? { queue } : {}),
    }),

  bulkRetry: (jobs: { queue: string; id: string }[]) =>
    monitoringFetchApi<JobBulkRetryDto>(MONITORING_API_PATHS.OPS.JOBS.BULK_RETRY, {
      method: 'POST',
      body: JSON.stringify({ jobs }),
    }),

  cancelJob: (id: string, payload: { queue?: string | null; reason?: string | null }) =>
    monitoringFetchApi<JobCancelDto>(MONITORING_API_PATHS.OPS.JOBS.CANCEL(id), {
      method: 'POST',
      body: JSON.stringify({
        ...(payload.queue ? { queue: payload.queue } : {}),
        ...(payload.reason ? { reason: payload.reason } : {}),
      }),
    }),

  removeJob: (id: string, queue?: string | null) =>
    monitoringFetchApi<JobOperationDto>(
      MONITORING_API_PATHS.OPS.JOBS.REMOVE(id, buildQueueQs(queue)),
      {
        method: 'DELETE',
      },
    ),
};

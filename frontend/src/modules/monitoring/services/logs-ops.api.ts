import { getActiveLocale, getActiveTimezone } from '@core/i18n/index';
import { ApiError } from '@core/services/api';
import { frontendConfig } from '../../../config/index';
import { MONITORING_API_PATHS } from '../constants/monitoring.constants';
import { getMonitoringAccessToken, monitoringFetchApi } from './monitoring-http';
import type {
  AuditListDto,
  AuditListParams,
  ErrorGroupDetailDto,
  ErrorGroupsDto,
  ExportFormat,
  LevelStateDto,
  LogDetailDto,
  LogSearchDto,
  LogSearchParams,
  LogTailDto,
  LogTailParams,
  LogsConfigDto,
  LogsOverviewDto,
  LogsRange,
  LogsReportDto,
  LogsSeriesDto,
  RecentTraceSummaryDto,
  SetLogLevelInput,
  SlowRequestsDto,
  TraceDto,
} from '../types/logs-ops.types';

export const LOGS_OPS_KEYS = {
  all: ['monitoring', 'logs'] as const,
  overview: (range: LogsRange) => ['monitoring', 'logs', 'overview', range] as const,
  metrics: (range: LogsRange) => ['monitoring', 'logs', 'metrics', range] as const,
  search: (params: LogSearchParams) => ['monitoring', 'logs', 'search', params] as const,
  entry: (id: string) => ['monitoring', 'logs', 'entry', id] as const,
  errors: (range: LogsRange, q?: string | null) =>
    ['monitoring', 'logs', 'errors', range, q ?? ''] as const,
  errorGroup: (fingerprint: string, range: LogsRange) =>
    ['monitoring', 'logs', 'error-group', fingerprint, range] as const,
  recentTraces: (limit: number) => ['monitoring', 'logs', 'traces', 'recent', limit] as const,
  trace: (id: string) => ['monitoring', 'logs', 'trace', id] as const,
  slowRequests: (range: LogsRange, limit: number) =>
    ['monitoring', 'logs', 'slow-requests', range, limit] as const,
  audit: (params: AuditListParams) => ['monitoring', 'logs', 'audit', params] as const,
  report: ['monitoring', 'logs', 'report'] as const,
  config: ['monitoring', 'logs', 'config'] as const,
};

function appendFilterParams(qs: URLSearchParams, params: LogSearchParams): void {
  if (params.q) qs.set('q', params.q);
  if (params.level) qs.set('level', params.level);
  if (params.runtime) qs.set('runtime', params.runtime);
  if (params.service) qs.set('service', params.service);
  if (params.module) qs.set('module', params.module);
  if (params.action) qs.set('action', params.action);
  if (params.correlationId) qs.set('correlationId', params.correlationId);
  if (params.requestId) qs.set('requestId', params.requestId);
  if (params.traceId) qs.set('traceId', params.traceId);
  if (params.jobId) qs.set('jobId', params.jobId);
  if (params.messageId) qs.set('messageId', params.messageId);
  if (params.executionId) qs.set('executionId', params.executionId);
  if (params.userId) qs.set('userId', params.userId);
  if (params.id) qs.set('id', params.id);
  if (params.status) qs.set('status', params.status);
  if (params.endpoint) qs.set('endpoint', params.endpoint);
  if (params.errorType) qs.set('errorType', params.errorType);
  if (params.instance) qs.set('instance', params.instance);
  if (params.fingerprint) qs.set('fingerprint', params.fingerprint);
  if (params.slowOnly) qs.set('slowOnly', 'true');
  if (params.window) qs.set('window', params.window);
  if (params.from) qs.set('from', params.from);
  if (params.to) qs.set('to', params.to);
}

function buildSearchQs(params: LogSearchParams): string {
  const qs = new URLSearchParams();
  appendFilterParams(qs, params);
  if (params.cursor) qs.set('cursor', params.cursor);
  if (params.limit) qs.set('limit', String(params.limit));
  return qs.toString();
}

function buildTailQs(params: LogTailParams): string {
  const qs = new URLSearchParams();
  appendFilterParams(qs, params);
  if (params.after) qs.set('after', params.after);
  if (params.limit) qs.set('limit', String(params.limit));
  return qs.toString();
}

function parseFilename(disposition: string | null, fallback: string): string {
  if (!disposition) return fallback;
  const match = /filename="?([^"]+)"?/i.exec(disposition);
  return match?.[1] || fallback;
}

export const logsOpsApi = {
  getOverview: (range: LogsRange) =>
    monitoringFetchApi<LogsOverviewDto>(
      MONITORING_API_PATHS.OPS.LOGS.OVERVIEW(`range=${encodeURIComponent(range)}`),
    ),

  getMetrics: (range: LogsRange) =>
    monitoringFetchApi<LogsSeriesDto>(
      MONITORING_API_PATHS.OPS.LOGS.METRICS(`range=${encodeURIComponent(range)}`),
    ),

  search: (params: LogSearchParams = {}) =>
    monitoringFetchApi<LogSearchDto>(
      MONITORING_API_PATHS.OPS.LOGS.SEARCH(buildSearchQs(params)),
    ),

  tail: (params: LogTailParams = {}) =>
    monitoringFetchApi<LogTailDto>(MONITORING_API_PATHS.OPS.LOGS.TAIL(buildTailQs(params))),

  getEntry: (id: string) =>
    monitoringFetchApi<LogDetailDto>(MONITORING_API_PATHS.OPS.LOGS.ENTRY(id)),

  getErrors: (range: LogsRange, q?: string | null) => {
    const qs = new URLSearchParams({ range });
    if (q) qs.set('q', q);
    return monitoringFetchApi<ErrorGroupsDto>(
      MONITORING_API_PATHS.OPS.LOGS.ERRORS(qs.toString()),
    );
  },

  getErrorGroup: (fingerprint: string, range: LogsRange) =>
    monitoringFetchApi<ErrorGroupDetailDto>(
      MONITORING_API_PATHS.OPS.LOGS.ERROR_GROUP(
        fingerprint,
        `range=${encodeURIComponent(range)}`,
      ),
    ),

  getRecentTraces: (limit = 50) =>
    monitoringFetchApi<RecentTraceSummaryDto[]>(
      MONITORING_API_PATHS.OPS.LOGS.TRACES_RECENT(`limit=${encodeURIComponent(String(limit))}`),
    ),

  getTrace: (id: string) =>
    monitoringFetchApi<TraceDto>(MONITORING_API_PATHS.OPS.LOGS.TRACE(id)),

  getSlowRequests: (range: LogsRange, limit = 100) =>
    monitoringFetchApi<SlowRequestsDto>(
      MONITORING_API_PATHS.OPS.LOGS.SLOW_REQUESTS(
        `range=${encodeURIComponent(range)}&limit=${encodeURIComponent(String(limit))}`,
      ),
    ),

  getAudit: (params: AuditListParams = {}) => {
    const qs = new URLSearchParams();
    if (params.window) qs.set('window', params.window);
    if (params.domain) qs.set('domain', params.domain);
    if (params.result) qs.set('result', params.result);
    if (params.q) qs.set('q', params.q);
    if (params.cursor) qs.set('cursor', params.cursor);
    if (params.limit) qs.set('limit', String(params.limit));
    return monitoringFetchApi<AuditListDto>(
      MONITORING_API_PATHS.OPS.LOGS.AUDIT(qs.toString()),
    );
  },

  getReport: () =>
    monitoringFetchApi<LogsReportDto>(MONITORING_API_PATHS.OPS.LOGS.REPORT),

  getConfig: () =>
    monitoringFetchApi<LogsConfigDto>(MONITORING_API_PATHS.OPS.LOGS.CONFIG),

  setLevel: (input: SetLogLevelInput) =>
    monitoringFetchApi<LevelStateDto>(MONITORING_API_PATHS.OPS.LOGS.LEVEL, {
      method: 'PUT',
      body: JSON.stringify(input),
    }),

  revertLevel: (runtime: string) =>
    monitoringFetchApi<LevelStateDto>(MONITORING_API_PATHS.OPS.LOGS.LEVEL_REVERT(runtime), {
      method: 'DELETE',
    }),

  exportLogs: async (
    params: LogSearchParams,
    format: ExportFormat,
    limit: number,
  ): Promise<{ count: number; fileName: string }> => {
    const qs = new URLSearchParams();
    appendFilterParams(qs, params);
    qs.set('format', format);
    qs.set('limit', String(limit));

    const token = getMonitoringAccessToken();
    const res = await fetch(
      `${frontendConfig.apiBaseUrl}${MONITORING_API_PATHS.OPS.LOGS.EXPORT(qs.toString())}`,
      {
        headers: {
          'Accept-Language': getActiveLocale(),
          'X-Timezone': getActiveTimezone(),
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
      },
    );

    if (!res.ok) {
      let msg = res.statusText || 'Export failed';
      let code: string | undefined;
      const errBody: unknown = await res.json().catch(() => null);
      if (errBody && typeof errBody === 'object' && 'error' in errBody) {
        const errObj = (errBody as { error?: { message?: string; code?: string } }).error;
        if (errObj?.message) msg = errObj.message;
        if (errObj?.code) code = errObj.code;
      }
      throw new ApiError(msg, res.status, code);
    }

    const countHeader = Number(res.headers.get('x-export-count') ?? '0');
    const fileName = parseFilename(
      res.headers.get('content-disposition'),
      `logs.${format}`,
    );
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = fileName;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    URL.revokeObjectURL(url);
    return { count: Number.isFinite(countHeader) ? countHeader : 0, fileName };
  },
};

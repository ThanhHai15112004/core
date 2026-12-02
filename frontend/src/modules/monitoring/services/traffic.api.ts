import { MONITORING_API_PATHS } from '../constants/monitoring.constants';
import { monitoringFetchApi } from './monitoring-http';
import type {
  EndpointDetailDto,
  EndpointRowDto,
  EndpointSort,
  ErrorAnalysisDto,
  TimeseriesMetric,
  TrafficFilterParams,
  TrafficGatewayConfigDto,
  TrafficInsightsDto,
  TrafficSummaryDto,
  TrafficTimeseriesDto,
} from '../types/traffic.types';

function buildTrafficQuery(
  params: TrafficFilterParams,
  extra?: Record<string, string | undefined>,
): string {
  const qs = new URLSearchParams({
    range: params.range,
    internal: String(params.includeInternal ?? false),
  });
  if (params.method) qs.set('method', params.method);
  if (params.routeId) qs.set('routeId', params.routeId);
  if (extra) {
    for (const [k, v] of Object.entries(extra)) {
      if (v) qs.set(k, v);
    }
  }
  return qs.toString();
}

export function buildTrafficLogsQuery(route?: string, statusFilter?: string): string {
  const parts: string[] = [];
  if (route) parts.push(`endpoint:${route}`);
  if (statusFilter) parts.push(`status:${statusFilter}`);
  return parts.join(' ');
}

export const TRAFFIC_KEYS = {
  all: ['monitoring', 'traffic-module'] as const,
  summary: (range: string, includeInternal: boolean, method = '', routeId = '') =>
    ['monitoring', 'traffic-module', 'summary', range, includeInternal, method, routeId] as const,
  timeseries: (
    range: string,
    metric: TimeseriesMetric,
    includeInternal: boolean,
    method = '',
    routeId = '',
  ) =>
    [
      'monitoring',
      'traffic-module',
      'timeseries',
      range,
      metric,
      includeInternal,
      method,
      routeId,
    ] as const,
  endpoints: (range: string, sort: EndpointSort, includeInternal: boolean, method = '') =>
    ['monitoring', 'traffic-module', 'endpoints', range, sort, includeInternal, method] as const,
  endpointDetail: (routeId: string, range: string) =>
    ['monitoring', 'traffic-module', 'endpoint-detail', routeId, range] as const,
  errors: (range: string, includeInternal: boolean, method = '') =>
    ['monitoring', 'traffic-module', 'errors', range, includeInternal, method] as const,
  insights: (range: string, includeInternal: boolean, method = '') =>
    ['monitoring', 'traffic-module', 'insights', range, includeInternal, method] as const,
  gateway: ['monitoring', 'traffic-module', 'gateway'] as const,
};

export const trafficApi = {
  getSummary: (params: TrafficFilterParams) =>
    monitoringFetchApi<TrafficSummaryDto>(
      MONITORING_API_PATHS.OPS.TRAFFIC.SUMMARY(buildTrafficQuery(params)),
    ),

  getTimeseries: (params: TrafficFilterParams & { metric: TimeseriesMetric }) =>
    monitoringFetchApi<TrafficTimeseriesDto>(
      MONITORING_API_PATHS.OPS.TRAFFIC.TIMESERIES(
        buildTrafficQuery(params, { metric: params.metric }),
      ),
    ),

  getEndpoints: (params: TrafficFilterParams & { sort: EndpointSort }) =>
    monitoringFetchApi<EndpointRowDto[]>(
      MONITORING_API_PATHS.OPS.TRAFFIC.ENDPOINTS(
        buildTrafficQuery(params, { sort: params.sort }),
      ),
    ),

  getEndpointDetail: (routeId: string, range: string) => {
    const qs = new URLSearchParams({ range }).toString();
    return monitoringFetchApi<EndpointDetailDto>(
      MONITORING_API_PATHS.OPS.TRAFFIC.ENDPOINT_DETAIL(routeId, qs),
    );
  },

  getErrors: (params: TrafficFilterParams) =>
    monitoringFetchApi<ErrorAnalysisDto>(
      MONITORING_API_PATHS.OPS.TRAFFIC.ERRORS(buildTrafficQuery(params)),
    ),

  getInsights: (params: TrafficFilterParams) =>
    monitoringFetchApi<TrafficInsightsDto>(
      MONITORING_API_PATHS.OPS.TRAFFIC.INSIGHTS(buildTrafficQuery(params)),
    ),

  getGatewayConfig: () =>
    monitoringFetchApi<TrafficGatewayConfigDto>(MONITORING_API_PATHS.OPS.TRAFFIC.GATEWAY),
};

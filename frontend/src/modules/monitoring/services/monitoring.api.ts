import { MONITORING_API_PATHS } from '../constants/monitoring.constants';
import { monitoringFetchApi } from './monitoring-http';
import type { LivenessCheckResult } from '../types/health.types';
import type {
  CreateIncidentInput,
  HealthProbeDto,
  OverviewChartMetric,
  PerfChartMetric,
  PerfTimeseriesDto,
  PerformanceOverviewDto,
  RuntimeSeriesDto,
  RuntimesOverviewDto,
  SidebarSummaryDto,
  SlowEndpointDto,
  SystemOverviewDto,
  TrafficSummaryDto,
  TrafficTimeseriesDto,
} from '../types/monitoring.types';

export const monitoringApi = {
  getOverview: () => monitoringFetchApi<SystemOverviewDto>(MONITORING_API_PATHS.OPS.OVERVIEW),

  getSidebarSummary: () =>
    monitoringFetchApi<SidebarSummaryDto>(MONITORING_API_PATHS.OPS.SIDEBAR_SUMMARY),

  getRuntimes: () => monitoringFetchApi<RuntimesOverviewDto>(MONITORING_API_PATHS.OPS.RUNTIMES.LIST),

  getRuntimeMetrics: (range: string) =>
    monitoringFetchApi<RuntimeSeriesDto>(MONITORING_API_PATHS.OPS.RUNTIMES.METRICS_ALL(range)),

  getTrafficSummary: (range: string, includeInternal = true) => {
    const qs = new URLSearchParams({ range, internal: String(includeInternal) }).toString();
    return monitoringFetchApi<TrafficSummaryDto>(MONITORING_API_PATHS.OPS.TRAFFIC.SUMMARY(qs));
  },

  getTrafficTimeseries: (range: string, metric: OverviewChartMetric, includeInternal = true) => {
    const qs = new URLSearchParams({ range, metric, internal: String(includeInternal) }).toString();
    return monitoringFetchApi<TrafficTimeseriesDto>(MONITORING_API_PATHS.OPS.TRAFFIC.TIMESERIES(qs));
  },

  getSlowEndpoints: (range: string, includeInternal = true) => {
    const qs = new URLSearchParams({ range, sort: 'p95', internal: String(includeInternal) }).toString();
    return monitoringFetchApi<SlowEndpointDto[]>(MONITORING_API_PATHS.OPS.TRAFFIC.ENDPOINTS(qs));
  },

  getPerformanceOverview: (range: string) => {
    const qs = new URLSearchParams({ range }).toString();
    return monitoringFetchApi<PerformanceOverviewDto>(MONITORING_API_PATHS.OPS.PERFORMANCE.OVERVIEW(qs));
  },

  getPerformanceTimeseries: (range: string, metric: PerfChartMetric) => {
    const qs = new URLSearchParams({ range, metric }).toString();
    return monitoringFetchApi<PerfTimeseriesDto>(MONITORING_API_PATHS.OPS.PERFORMANCE.TIMESERIES(qs));
  },

  pingHealth: async (): Promise<{ result: HealthProbeDto; latencyMs: number }> => {
    const start = performance.now();
    const result = await monitoringFetchApi<HealthProbeDto>(MONITORING_API_PATHS.HEALTH, {
      public: true,
    });
    return { result, latencyMs: Math.round(performance.now() - start) };
  },

  pingLiveness: async (): Promise<{ result: LivenessCheckResult; latencyMs: number }> => {
    const start = performance.now();
    const result = await monitoringFetchApi<LivenessCheckResult>(
      MONITORING_API_PATHS.HEALTH_ENDPOINTS.LIVE,
      { public: true },
    );
    return { result, latencyMs: Math.round(performance.now() - start) };
  },

  createIncident: (payload: CreateIncidentInput) =>
    monitoringFetchApi<unknown>(MONITORING_API_PATHS.OPS.INCIDENTS.path(''), {
      method: 'POST',
      body: JSON.stringify({ ...payload, source: 'MANUAL' }),
    }),
};

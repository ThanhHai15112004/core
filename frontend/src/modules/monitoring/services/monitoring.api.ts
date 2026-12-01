import { fetchApi } from '@core/services/api';
import { API_ROUTES } from '../../../routes/index';
import type {
  CreateIncidentInput,
  HealthProbeDto,
  OverviewChartMetric,
  PerfChartMetric,
  PerfTimeseriesDto,
  PerformanceOverviewDto,
  RuntimeSeriesDto,
  RuntimesOverviewDto,
  SlowEndpointDto,
  SystemOverviewDto,
  TrafficSummaryDto,
  TrafficTimeseriesDto,
} from '../types/monitoring.types';

export const monitoringApi = {
  getOverview: () => fetchApi<SystemOverviewDto>(API_ROUTES.OPS.OVERVIEW),

  getRuntimes: () => fetchApi<RuntimesOverviewDto>(API_ROUTES.OPS.RUNTIMES.LIST),

  getRuntimeMetrics: (range: string) => fetchApi<RuntimeSeriesDto>(API_ROUTES.OPS.RUNTIMES.METRICS_ALL(range)),

  getTrafficSummary: (range: string, includeInternal = true) => {
    const qs = new URLSearchParams({ range, internal: String(includeInternal) }).toString();
    return fetchApi<TrafficSummaryDto>(API_ROUTES.OPS.TRAFFIC.SUMMARY(qs));
  },

  getTrafficTimeseries: (range: string, metric: OverviewChartMetric, includeInternal = true) => {
    const qs = new URLSearchParams({ range, metric, internal: String(includeInternal) }).toString();
    return fetchApi<TrafficTimeseriesDto>(API_ROUTES.OPS.TRAFFIC.TIMESERIES(qs));
  },

  getSlowEndpoints: (range: string, includeInternal = true) => {
    const qs = new URLSearchParams({ range, sort: 'p95', internal: String(includeInternal) }).toString();
    return fetchApi<SlowEndpointDto[]>(API_ROUTES.OPS.TRAFFIC.ENDPOINTS(qs));
  },

  getPerformanceOverview: (range: string) => {
    const qs = new URLSearchParams({ range }).toString();
    return fetchApi<PerformanceOverviewDto>(API_ROUTES.OPS.PERFORMANCE.OVERVIEW(qs));
  },

  getPerformanceTimeseries: (range: string, metric: PerfChartMetric) => {
    const qs = new URLSearchParams({ range, metric }).toString();
    return fetchApi<PerfTimeseriesDto>(API_ROUTES.OPS.PERFORMANCE.TIMESERIES(qs));
  },

  pingHealth: async (): Promise<{ result: HealthProbeDto; latencyMs: number }> => {
    const start = performance.now();
    const result = await fetchApi<HealthProbeDto>(API_ROUTES.HEALTH_ENDPOINTS.CHECK);
    return { result, latencyMs: Math.round(performance.now() - start) };
  },

  createIncident: (payload: CreateIncidentInput) =>
    fetchApi<unknown>(API_ROUTES.OPS.INCIDENTS.path(''), {
      method: 'POST',
      body: JSON.stringify({ ...payload, source: 'MANUAL' }),
    }),
};

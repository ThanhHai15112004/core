import { MONITORING_API_PATHS } from '../constants/monitoring.constants';
import { monitoringFetchApi } from './monitoring-http';
import type {
  BaselineMode,
  ComponentDetailDto,
  ComponentId,
  PerfEventDto,
  PerfTimeseriesDto,
  PerformanceOverviewDto,
  TimeseriesMetric,
} from '../types/performance.types';

export interface PerfTimeseriesParams {
  range: string;
  metric: TimeseriesMetric;
  compare?: TimeseriesMetric | null;
  baseline?: BaselineMode | null;
}

export const PERFORMANCE_KEYS = {
  all: ['monitoring', 'performance-module'] as const,
  overview: (range: string) => ['monitoring', 'performance-module', 'overview', range] as const,
  timeseries: (
    range: string,
    metric: TimeseriesMetric,
    compare: TimeseriesMetric | null,
    baseline: BaselineMode | null,
  ) =>
    [
      'monitoring',
      'performance-module',
      'timeseries',
      range,
      metric,
      compare ?? 'none',
      baseline ?? 'none',
    ] as const,
  events: (range: string) => ['monitoring', 'performance-module', 'events', range] as const,
  componentDetail: (componentId: string, range: string) =>
    ['monitoring', 'performance-module', 'component-detail', componentId, range] as const,
};

export const performanceApi = {
  getOverview: (range: string) => {
    const qs = new URLSearchParams({ range }).toString();
    return monitoringFetchApi<PerformanceOverviewDto>(
      MONITORING_API_PATHS.OPS.PERFORMANCE.OVERVIEW(qs),
    );
  },

  getTimeseries: (params: PerfTimeseriesParams) => {
    const qs = new URLSearchParams({
      range: params.range,
      metric: params.metric,
    });
    if (params.compare) qs.set('compare', params.compare);
    if (params.baseline) qs.set('baseline', params.baseline);
    return monitoringFetchApi<PerfTimeseriesDto>(
      MONITORING_API_PATHS.OPS.PERFORMANCE.TIMESERIES(qs.toString()),
    );
  },

  getEvents: (range: string) => {
    const qs = new URLSearchParams({ range }).toString();
    return monitoringFetchApi<PerfEventDto[]>(MONITORING_API_PATHS.OPS.PERFORMANCE.EVENTS(qs));
  },

  getComponentDetail: (componentId: ComponentId, range: string) => {
    const qs = new URLSearchParams({ range }).toString();
    return monitoringFetchApi<ComponentDetailDto>(
      MONITORING_API_PATHS.OPS.PERFORMANCE.COMPONENT_DETAIL(componentId, qs),
    );
  },
};

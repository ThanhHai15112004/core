import { useLiveQuery, useTimeRange } from '@core/data';
import { OVERVIEW_RANGES } from '../constants/navigation';
import { MONITORING_KEYS } from '../context/monitoring-context';
import { monitoringApi } from '../services/monitoring.api';

/** Tập trung dữ liệu live cho trang Tổng quan (tự chia sẻ cache React Query, không gọi trùng). */
export function useOverviewTelemetry(includeInternal: boolean) {
  const range = useTimeRange(OVERVIEW_RANGES);

  const trafficSummary = useLiveQuery(
    MONITORING_KEYS.trafficSummary(range, includeInternal),
    () => monitoringApi.getTrafficSummary(range, includeInternal),
  );

  const runtimeMetrics = useLiveQuery(
    MONITORING_KEYS.runtimeMetrics(range),
    () => monitoringApi.getRuntimeMetrics(range),
  );

  const perfOverview = useLiveQuery(
    MONITORING_KEYS.perfOverview(range),
    () => monitoringApi.getPerformanceOverview(range),
  );

  const slowEndpoints = useLiveQuery(
    MONITORING_KEYS.slowEndpoints(range, includeInternal),
    () => monitoringApi.getSlowEndpoints(range, includeInternal),
    { tier: 'slow' },
  );

  return {
    range,
    trafficSummary,
    runtimeMetrics,
    perfOverview,
    slowEndpoints,
  };
}

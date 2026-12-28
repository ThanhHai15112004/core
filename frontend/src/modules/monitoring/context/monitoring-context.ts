import { createContext, useContext } from 'react';
import type { Tone } from '@core/theme';
import type { MonitoringPageId } from '../constants/navigation';
import { PERFORMANCE_KEYS } from '../services/performance.api';
import { TRAFFIC_KEYS } from '../services/traffic.api';
import type { OverviewChartMetric, RuntimesOverviewDto, SystemOverviewDto } from '../types/monitoring.types';

export const MONITORING_KEYS = {
  overview: ['monitoring', 'overview'] as const,
  sidebarSummary: ['monitoring', 'sidebar-summary'] as const,
  runtimes: ['monitoring', 'runtimes'] as const,
  runtimeMetrics: (range: string) => ['monitoring', 'runtime-metrics', range] as const,
  healthPing: ['monitoring', 'health-ping'] as const,
  trafficSummary: (range: string, includeInternal: boolean) =>
    TRAFFIC_KEYS.summary(range, includeInternal),
  trafficSeries: (range: string, metric: OverviewChartMetric, includeInternal: boolean) =>
    TRAFFIC_KEYS.timeseries(range, metric, includeInternal),
  slowEndpoints: (range: string, includeInternal: boolean) =>
    TRAFFIC_KEYS.endpoints(range, 'p95', includeInternal),
  perfOverview: (range: string) => PERFORMANCE_KEYS.overview(range),
  perfSeries: (range: string, metric: string) => ['monitoring', 'perf-series', range, metric] as const,
};

export interface SidebarBadge {
  text?: string;
  tone: Tone;
  tooltip?: string;
}

export interface PlatformSignals {
  totalSecrets: number | null;
  missingSecrets: number | null;
  upgradableCount: number | null;
  securityUpdateCount: number | null;
  errorPackages: number | null;
  warnPackages: number | null;
}

export interface MonitoringContextValue {
  activePage: MonitoringPageId;
  navigate: (
    page: MonitoringPageId | string,
    query?: Record<string, string | null | undefined>,
  ) => void;
  includeInternal: boolean;
  setIncludeInternal: (next: boolean) => void;
  overview: SystemOverviewDto | undefined;
  overviewLoading: boolean;
  overviewError: unknown;
  refetchOverview: () => void;
  runtimes: RuntimesOverviewDto | undefined;
  /** Máy chủ không trả lời (mất mạng hoặc hết thời gian chờ), khác với module đang tắt. */
  isOffline: boolean;
  /** Module tổng quan (system-ops) đang tắt nên không có số liệu chung. */
  isOverviewOff: boolean;
  /** Có ít nhất một module đang bật; danh sách rỗng là luôn dùng được. */
  isAnyActive: (moduleNames: readonly string[]) => boolean;
  badges: Partial<Record<MonitoringPageId, SidebarBadge>>;
  signals: PlatformSignals;
  openDeclareIncident: () => void;
}

export const MonitoringContext = createContext<MonitoringContextValue | null>(null);

export function useMonitoring(): MonitoringContextValue {
  const ctx = useContext(MonitoringContext);
  if (!ctx) throw new Error('useMonitoring must be used within MonitoringProvider');
  return ctx;
}

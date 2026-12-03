import { createContext, useContext } from 'react';
import type { Tone } from '@core/theme';
import type { MonitoringPageId } from '../constants/navigation';
import type { RuntimesOverviewDto, SystemOverviewDto } from '../types/monitoring.types';

export const MONITORING_KEYS = {
  overview: ['monitoring', 'overview'] as const,
  sidebarSummary: ['monitoring', 'sidebar-summary'] as const,
  runtimes: ['monitoring', 'runtimes'] as const,
  runtimeMetrics: (range: string) => ['monitoring', 'runtime-metrics', range] as const,
  healthPing: ['monitoring', 'health-ping'] as const,
  trafficSummary: (range: string, includeInternal: boolean) =>
    ['monitoring', 'traffic-summary', range, includeInternal] as const,
  trafficSeries: (range: string, metric: string, includeInternal: boolean) =>
    ['monitoring', 'traffic-series', range, metric, includeInternal] as const,
  slowEndpoints: (range: string, includeInternal: boolean) =>
    ['monitoring', 'slow-endpoints', range, includeInternal] as const,
  perfOverview: (range: string) => ['monitoring', 'perf-overview', range] as const,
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
  latencyMs: number | null;
  isOffline: boolean;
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

export type SystemHealthStatus = 'healthy' | 'degraded' | 'critical' | 'down';

export interface OverallHealthReportDto {
  status: SystemHealthStatus;
  title: string;
  healthyServices: number;
  totalServices: number;
  uptimeSeconds: number;
  actionLabel?: string;
  actionSection?: string;
}

export interface KeyMetricItemDto {
  id: string;
  label: string;
  value: string | number;
  unit?: string;
  trendText: string;
  status: 'normal' | 'warning' | 'critical';
}

export interface HealthMapItemDto {
  id: string;
  name: string;
  category: 'runtime' | 'infrastructure' | 'governance';
  status: 'healthy' | 'warning' | 'critical' | 'down' | 'unknown';
  subtext: string;
  secondarySubtext?: string;
  metric?: string;
  targetSection: string;
}

export interface ActiveIncidentItemDto {
  id: string;
  severity: 'critical' | 'warning' | 'info';
  title: string;
  description: string;
  startedAt?: string;
  targetSection: string;
}

export interface RecentActivityEventDto {
  id: string;
  time: string;
  level: 'info' | 'warn' | 'error' | 'success';
  source: string;
  message: string;
}

export interface DeploymentInfoDto {
  commit: string | null;
  shortCommit: string | null;
  image: string | null;
  imageDigest?: string | null;
  buildTime: string | null;
  strategy?: string | null;
  slot?: string | null;
  nodeVersion: string;
}

export interface SystemModulesSummaryDto {
  total: number;
  enabled: number;
  disabled: number;
  core: number;
  project: number;
}

export interface SystemInfoDto {
  projectName: string;
  coreVersion: string;
  projectVersion: string;
  environment: 'production' | 'staging' | 'development';
  uptimeSeconds: number;
  deployment: DeploymentInfoDto;
  modules: SystemModulesSummaryDto;
}

export interface OverviewMigrationSummaryDto {
  status: 'up' | 'degraded' | 'down' | 'unknown';
  enabled: boolean;
  upToDate: boolean;
  applied: number;
  pending: number;
  tampered: number;
}

export interface OverviewBackupSummaryDto {
  status: 'healthy' | 'warning' | 'critical' | 'unknown';
  lastBackupAt: string | null;
  lastStatus: 'success' | 'failed' | 'running' | 'unknown';
  sizeBytes: number | null;
  provider: string | null;
  stale: boolean;
}

export interface SystemOverviewDto {
  environment: 'production' | 'staging' | 'development';
  overallHealth: OverallHealthReportDto;
  keyMetrics: KeyMetricItemDto[];
  healthMap: HealthMapItemDto[];
  incidents: ActiveIncidentItemDto[];
  recentActivities: RecentActivityEventDto[];
  systemInfo?: SystemInfoDto;
  migrationStatus?: OverviewMigrationSummaryDto;
  backupStatus?: OverviewBackupSummaryDto;
}

export type {
  RuntimeSampleDto,
  RuntimeSeriesDto,
  RuntimesOverviewDto,
} from './runtimes.types';

export type {
  TimeseriesMetric as OverviewChartMetric,
  EndpointRowDto as SlowEndpointDto,
  TrafficSummaryDto,
  TrafficTimeseriesDto,
} from './traffic.types';

export type PerfChartMetric = 'dbLatency' | 'queueDepth' | 'gc' | 'eventLoop';

export interface PerformanceOverviewDto {
  status: { level: 'normal' | 'degraded' | 'critical' | 'unknown'; reasons: string[] };
  kpis: {
    apiP95Ms: { value: number | null; changePercent: number | null };
    throughputPerSec: { value: number | null; changePercent: number | null };
    cpuPercent: { value: number | null; changePercent: number | null };
    memoryMb: { value: number | null; changePercent: number | null; percent: number | null; limitMb: number | null };
    errorRatePercent: { value: number | null; changePercent: number | null };
    bottlenecks: { count: number; components: string[] };
  };
  bottlenecks: Array<{
    id: string;
    component: string;
    severity: 'warning' | 'critical';
    title: string;
    message: string;
    value: number;
    threshold: number;
    unit: string;
    target: string;
  }>;
  budgets: Array<{
    key: 'apiP95Ms' | 'apiP99Ms' | 'errorRatePercent' | 'cpuPercent' | 'memoryPercent';
    target: number;
    current: number | null;
    unit: string;
    met: boolean | null;
  }>;
  capacity: Array<{
    key: 'cpu' | 'memory' | 'dbPool' | 'workerConcurrency';
    used: number | null;
    limit: number | null;
    percent: number | null;
    unit: string;
    runtime: string | null;
  }>;
  throughput: {
    httpPerSec: number | null;
    dbQueriesPerSec: number | null;
    cacheOpsPerSec: number | null;
    jobsPerMin: number | null;
    messagesPerMin: number | null;
    queueWaiting: number | null;
  };
}

export interface PerfTimeseriesDto {
  resolutionSec: number | null;
  unit: string;
  series: Array<{
    id: string;
    label: string;
    unit: string;
    axis: 'left' | 'right';
    kind: 'main' | 'compare' | 'baseline';
    points: Array<{ t: number; value: number }>;
  }>;
  stats: {
    current: number | null;
    avg: number | null;
    peak: number | null;
    peakAt: string | null;
  };
}

export interface HealthProbeDto {
  status: 'ok' | 'degraded' | 'down';
  ready: boolean;
  live: boolean;
  uptime: number;
  timestamp: string;
}

export interface CreateIncidentInput {
  title: string;
  description?: string;
  severity: 'P1' | 'P2' | 'P3' | 'P4';
  alertCode: string;
  source?: 'MANUAL';
}

export interface SidebarSummaryDto {
  generatedAt: string;
  secrets: { total: number; missing: number } | null;
  updates: { upgradableCount: number; securityUpdateCount: number } | null;
  packages: { errorCount: number; warnCount: number } | null;
  traffic: {
    errorRatePercent: number | null;
    errorRateWarnPercent: number;
    errorRateCritPercent: number;
    problemsCount: number;
    hasCriticalProblem: boolean;
  } | null;
  alerts: {
    total: number;
    critical: number;
    warning: number;
    info: number;
  } | null;
  incidents: {
    openTotal: number;
    openP1P2: number;
    slaBreachedCount: number;
  } | null;
  backups: {
    healthStatus: 'healthy' | 'warning' | 'critical' | 'unknown';
    failedRecords24h: number;
    latestDatabaseFailed: boolean;
    latestStorageFailed: boolean;
    stalePoliciesCount: number;
  } | null;
  dr: {
    effectiveEnabled: boolean;
    activeSwitchMode: string | null;
    activeSite: string;
    healthStatus: string;
    rpoBreached: boolean;
    rtoBreached: boolean;
    drillOverdue: boolean;
  } | null;
  messaging: {
    healthStatus: string;
    deadLetter: number;
    balanceState: string;
    requiredFailures: number;
  } | null;
  resilience: {
    status: string;
    serviceCount: number;
    openCircuits: number;
    halfOpenCircuits: number;
    activeRetryStorms: number;
    hasCriticalStorm: boolean;
    errorRatePercent: number;
  } | null;
  workers: {
    healthStatus: string;
    noConsumerCount: number;
    stalled: number;
    failed: number;
    ratesState: string | null;
  } | null;
  scheduler: {
    healthStatus: string;
    missedCount: number;
    failedToday: number;
    concentrationCount: number;
  } | null;
  jobs: {
    status: string;
    stalled: number;
    failedNow: number;
    problemsCount: number;
  } | null;
  logs: {
    status: string;
    fatal: number;
    errors: number;
    hasDebugOverride: boolean;
  } | null;
}

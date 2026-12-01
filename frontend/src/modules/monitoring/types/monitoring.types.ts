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

export interface RuntimesOverviewDto {
  thresholds?: {
    memoryPercent: number;
    cpuPercent: number;
    eventLoopMs: number;
  };
  summary: {
    running: number;
    total: number;
    warnings: number;
    down: number;
    restartsToday: number;
    totalCpuPercent: number | null;
    totalMemoryMb: number | null;
    totalMemoryLimitMb: number | null;
  };
  runtimes: Array<{
    id: string;
    name: string;
    status: string;
    pid: number | null;
    uptimeSec: number | null;
    restartCount: number;
    resources: {
      cpuPercent: number | null;
      memoryPercent: number | null;
      rssMb: number | null;
      heapUsedMb: number | null;
      memoryLimitMb: number | null;
      eventLoopP99Ms?: number | null;
    } | null;
  }>;
}

export interface RuntimeSampleDto {
  t: number;
  cpu: number | null;
  mem: number | null;
  heap: number | null;
  elp99: number | null;
  restarts: number | null;
}

export type RuntimeSeriesDto = Record<string, RuntimeSampleDto[]>;

export type OverviewChartMetric = 'requests' | 'latency' | 'errors' | 'status';

export interface TrafficTimeseriesDto {
  metric: OverviewChartMetric;
  stepSec: number;
  unit: 'rps' | 'ms' | 'percent';
  series: Array<{
    id: string;
    points: Array<{ t: number; value: number }>;
  }>;
  current: number | null;
  average: number | null;
  peak: number | null;
  peakAt: number | null;
}

export interface TrafficSummaryDto {
  stats: {
    requests: number;
    requestsPerSecond: number;
    avgLatencyMs: number | null;
    p50LatencyMs: number | null;
    p95LatencyMs: number | null;
    p99LatencyMs: number | null;
    clientErrors: number;
    serverErrors: number;
    errorRatePercent: number;
    clientErrorRatePercent: number;
  };
  comparison: {
    requestsPercent: number | null;
    p95Percent: number | null;
    errorRateDelta: number | null;
  };
  requestsToday: number | null;
  hasTraffic: boolean;
  statusClasses: Array<{
    class: '2xx' | '3xx' | '4xx' | '5xx';
    count: number;
    percent: number;
  }>;
}

export interface SlowEndpointDto {
  id: string;
  method: string;
  route: string;
  module: string;
  internal: boolean;
  status: 'healthy' | 'slow' | 'high_error' | 'failing' | 'idle' | 'low_traffic';
  stats: {
    requests: number;
    requestsPerSecond: number;
    p95LatencyMs: number | null;
    errorRatePercent: number;
  };
}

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

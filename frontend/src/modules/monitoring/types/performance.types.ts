import type { RuntimeStatus } from './runtimes.types';

export type PerfRange = '5m' | '15m' | '1h' | '6h' | '24h' | '7d';
export type PerfLevel = 'normal' | 'degraded' | 'critical' | 'unknown';
export type PerfSeverity = 'warning' | 'critical';
export type ComponentId = 'api' | 'database' | 'cache' | 'worker' | 'messaging';
export type ComponentStatus = 'normal' | 'degraded' | 'critical' | 'idle' | 'unavailable';
export type BaselineMode = 'previous' | 'yesterday' | 'lastWeek';

export type RuleKey =
  | 'API_LATENCY_P95'
  | 'API_LATENCY_P99'
  | 'API_ERROR_RATE'
  | 'CPU_HIGH'
  | 'MEMORY_HIGH'
  | 'MEMORY_GROWTH'
  | 'EVENT_LOOP_LAG'
  | 'GC_PRESSURE'
  | 'DB_LATENCY'
  | 'DB_POOL'
  | 'QUEUE_BACKLOG'
  | 'WORKER_FAILURES';

export interface PerfKpiDto {
  value: number | null;
  changePercent: number | null;
}

export interface BottleneckImpactDto {
  routeId: string;
  method: string;
  route: string;
  valueMs: number;
}

export interface BottleneckResponseDto {
  id: string;
  rule: RuleKey;
  component: ComponentId | 'runtime';
  severity: PerfSeverity;
  title: string;
  message: string;
  value: number;
  threshold: number;
  unit: string;
  baseline: number | null;
  since: string | null;
  impact: BottleneckImpactDto[];
  target: string;
}

export interface RuntimeResourceDto {
  id: string;
  name: string;
  status: RuntimeStatus;
  instances: number;
  cpuPercent: number | null;
  cpuAvgPercent: number | null;
  cpuPeakPercent: number | null;
  rssMb: number | null;
  heapUsedMb: number | null;
  externalMb: number | null;
  memoryLimitMb: number | null;
  memoryLimitSource: 'cgroup' | 'v8-heap' | null;
  memoryPercent: number | null;
  eventLoopP99Ms: number | null;
  eventLoopPeakMs: number | null;
  gcPerMin: number | null;
  gcPauseMsPerMin: number | null;
  gcMaxPauseMs: number | null;
  memoryTrend: { windowMin: number; changeMb: number; growing: boolean } | null;
}

export interface ComponentRowDto {
  id: ComponentId;
  status: ComponentStatus;
  note: string | null;
  load: number | null;
  loadUnit: string;
  latencyMs: number | null;
  latencyKind: 'p95' | 'avg';
  errorPercent: number | null;
}

export interface BreakdownDto {
  requests: number;
  avgTotalMs: number | null;
}

export type BudgetKey = 'apiP95Ms' | 'apiP99Ms' | 'errorRatePercent' | 'cpuPercent' | 'memoryPercent';

export interface BudgetDto {
  key: BudgetKey;
  target: number;
  current: number | null;
  unit: string;
  met: boolean | null;
}

export type CapacityKey = 'cpu' | 'memory' | 'dbPool' | 'workerConcurrency';

export interface CapacityDto {
  key: CapacityKey;
  used: number | null;
  limit: number | null;
  percent: number | null;
  unit: string;
  runtime: string | null;
}

export interface ThroughputDto {
  httpPerSec: number | null;
  dbQueriesPerSec: number | null;
  cacheOpsPerSec: number | null;
  jobsPerMin: number | null;
  messagesPerMin: number | null;
  queueWaiting: number | null;
}

export interface PerformanceOverviewDto {
  range: PerfRange;
  telemetry: { database: 'active' | 'unavailable' };
  status: { level: PerfLevel; reasons: string[] };
  kpis: {
    apiP95Ms: PerfKpiDto;
    throughputPerSec: PerfKpiDto;
    cpuPercent: PerfKpiDto;
    memoryMb: PerfKpiDto & { percent: number | null; limitMb: number | null };
    errorRatePercent: PerfKpiDto;
    bottlenecks: { count: number; components: string[] };
  };
  resources: RuntimeResourceDto[];
  bottlenecks: BottleneckResponseDto[];
  components: ComponentRowDto[];
  breakdown: BreakdownDto;
  budgets: BudgetDto[];
  capacity: CapacityDto[];
  throughput: ThroughputDto;
  settings: {
    evaluateSec: number;
    windowMin: number;
    thresholds: { cpuPercent: number; memoryPercent: number };
  };
}

export type TimeseriesMetric =
  | 'latency'
  | 'throughput'
  | 'errors'
  | 'cpu'
  | 'memory'
  | 'eventLoop'
  | 'gc'
  | 'dbLatency'
  | 'queueDepth';

export interface SeriesPointDto {
  t: number;
  value: number;
}

export interface PerfSeriesDto {
  id: string;
  label: string;
  unit: string;
  axis: 'left' | 'right';
  kind: 'main' | 'compare' | 'baseline';
  points: SeriesPointDto[];
}

export interface PerfMarkerDto {
  t: number;
  label: string;
  severity: 'info' | 'warning' | 'critical' | 'success';
}

export interface PerfTimeseriesDto {
  resolutionSec: number | null;
  unit: string;
  series: PerfSeriesDto[];
  markers: PerfMarkerDto[];
  stats: {
    current: number | null;
    avg: number | null;
    peak: number | null;
    peakAt: string | null;
  };
  baselineUnavailable: boolean;
}

export interface PerfEventDto {
  id: string;
  at: string;
  source: 'performance' | 'runtime';
  severity: 'info' | 'warning' | 'critical' | 'success';
  title: string;
  message: string;
  target: string | null;
}

export interface ComponentMetricDto {
  key: string;
  label: string;
  value: number | null;
  unit: string;
  baseline: number | null;
}

export interface ComponentDetailDto {
  status: ComponentStatus;
  note: string | null;
  metrics: ComponentMetricDto[];
  bottlenecks: BottleneckResponseDto[];
  endpoints: Array<{
    routeId: string;
    method: string;
    route: string;
    p95Ms: number | null;
    requests: number;
  }>;
  target: string;
}

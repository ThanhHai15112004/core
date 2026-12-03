import type { Availability } from '@core/ui/blocks';

export type WorkerRange = '15m' | '1h' | '6h' | '24h';
export type WorkerMetric = 'throughput' | 'waiting' | 'duration' | 'failures' | 'retries';
export type WorkerSeverity = 'warning' | 'critical' | 'info';
export type BackgroundStatus =
  | 'healthy'
  | 'degraded'
  | 'down'
  | 'paused'
  | 'recovering'
  | 'unknown';
export type QueueStatus =
  | 'healthy'
  | 'backlog'
  | 'high_failure'
  | 'slow'
  | 'paused'
  | 'no_consumer'
  | 'idle';
export type WorkerInstanceStatus = 'healthy' | 'high_memory' | 'high_cpu' | 'busy' | 'paused';
export type QueueCapability =
  | 'workers'
  | 'jobs'
  | 'delayed'
  | 'priority'
  | 'stalled'
  | 'pause'
  | 'retryFailed'
  | 'drain';
export type JobState =
  | 'waiting'
  | 'prioritized'
  | 'active'
  | 'delayed'
  | 'retrying'
  | 'completed'
  | 'failed';
export type DelayReason = 'retry' | 'repeat' | 'delay';
export type QueueOperationAction = 'pause' | 'resume' | 'retry_failed' | 'drain';
export type MessagingConnectionState =
  | 'connecting'
  | 'connected'
  | 'reconnecting'
  | 'unavailable';

export type QueueSectionDto<T> = Availability<T>;

export interface WorkerAlertDto {
  id: string;
  rule: string;
  severity: WorkerSeverity;
  title: string;
  message: string;
  since: string;
  tab: string;
  queue: string | null;
}

export interface BackgroundHealthDto {
  status: BackgroundStatus;
  reasons: { code: string; message: string; queue: string | null }[];
  state: MessagingConnectionState;
  pingMs: number | null;
  lastWorkerSeenAt: string | null;
}

export interface RateBalanceDto {
  incomingPerMin: number | null;
  processingPerMin: number | null;
  diffPerMin: number | null;
  state: 'growing' | 'draining' | 'stable' | null;
}

export interface DurationStatsDto {
  avgMs: number | null;
  p50Ms: number | null;
  p95Ms: number | null;
  p99Ms: number | null;
}

export interface WaitStatsDto {
  avgMs: number | null;
  p95Ms: number | null;
  oldestSec: number | null;
  oldestJobId: string | null;
}

export interface ConcurrencyDto {
  configured: number;
  active: number;
  available: number;
  utilizationPercent: number | null;
}

export interface QueueRowDto {
  name: string;
  status: QueueStatus;
  waiting: number;
  active: number;
  delayed: number;
  failed: number;
  paused: boolean;
  workers: number | null;
  concurrency: number;
  incomingPerMin: number | null;
  processingPerMin: number | null;
  growthPerMin: number | null;
  failureRatePercent: number | null;
  avgMs: number | null;
  p95Ms: number | null;
  oldestWaitingSec: number | null;
  oldestWaitingId: string | null;
}

export interface WorkerRowDto {
  id: string;
  runtime: string | null;
  host: string | null;
  pid: number | null;
  status: WorkerInstanceStatus;
  active: number | null;
  concurrency: number;
  utilizationPercent: number | null;
  cpuPercent: number | null;
  memoryMb: number | null;
  memoryLimitMb: number | null;
  uptimeSec: number;
  queues: string[];
  processors: string[];
}

export interface JobRowDto {
  id: string;
  queue: string;
  name: string;
  state: JobState;
  attempts: number;
  maxAttempts: number;
  createdAt: string;
  processedAt: string | null;
  finishedAt: string | null;
  runAt: string | null;
  durationMs: number | null;
  runningMs: number | null;
  error: string | null;
  worker: string | null;
  delayReason: DelayReason | null;
}

export interface FailureReasonDto {
  reason: string;
  count: number;
  queues: string[];
  lastAt: string | null;
  sampleJobId: string | null;
}

export interface WorkerSettingsDto {
  pause: boolean;
  retryFailed: boolean;
  retryFailedMax: number;
  drain: boolean;
}

export interface WorkerReportDto {
  received: number;
  completed: number;
  failed: number;
  retried: number;
  successRatePercent: number | null;
  avgProcessingMs: number | null;
  p95ProcessingMs: number | null;
  peakBacklog: number | null;
}

export interface WorkerEventDto {
  id: string;
  at: string;
  type:
    | 'queue_paused'
    | 'queue_resumed'
    | 'failed_retried'
    | 'queue_drained'
    | 'job_stalled'
    | 'alert_started'
    | 'alert_recovered'
    | 'worker_started'
    | 'worker_stopped'
    | 'worker_crashed';
  severity: 'info' | 'warning' | 'critical' | 'success';
  message: string;
  tab: string | null;
  queue: string | null;
}

export interface WorkerStabilityDto {
  restartsToday: number;
  crashesToday: number;
  history: { at: string; reasonCode: string; reason: string; downtimeMs: number | null }[];
}

export interface QueueJobDefaultsDto {
  attempts: number;
  backoff: { type: string; delayMs: number } | null;
  removeOnComplete: string | null;
  removeOnFail: string | null;
}

export interface WorkerOverviewDto {
  generatedAt: string;
  range: WorkerRange;
  provider: { product: string; backend: string; endpoint: string };
  environment: string;
  capabilities: QueueCapability[];
  health: BackgroundHealthDto;
  kpis: {
    workers: number;
    brokerWorkers: number | null;
    waiting: number | null;
    active: number | null;
    failed: number | null;
    delayed: number | null;
    retrying: number | null;
    throughputPerMin: number | null;
    avgDurationMs: number | null;
    failedInRange: number;
  };
  rates: RateBalanceDto;
  processing: DurationStatsDto;
  wait: WaitStatsDto;
  concurrency: ConcurrencyDto | null;
  queues: QueueSectionDto<QueueRowDto[]>;
  distribution: { queue: string; completed: number; percent: number }[];
  failures: { stalled: number | null };
  alerts: WorkerAlertDto[];
  report: { today: WorkerReportDto; yesterday: WorkerReportDto };
  settings: WorkerSettingsDto;
}

export interface WorkerSeriesDto {
  id: string;
  label: string;
  unit: string;
  points: { t: number; value: number }[];
}

export interface WorkerMetricsDto {
  unit: string;
  series: WorkerSeriesDto[];
}

export interface WorkersListDto {
  workers: WorkerRowDto[];
  brokerWorkers: number | null;
  concurrency: ConcurrencyDto | null;
  stability: WorkerStabilityDto;
  unconsumed: string[];
}

export interface WorkerDetailDto {
  worker: WorkerRowDto;
  distribution: { queue: string; completed: number; failed: number; percent: number }[];
  processing: DurationStatsDto;
  runtimeAlerts: { key: string; value: number; threshold: number }[];
  stability: WorkerStabilityDto;
}

export interface QueuesListDto {
  range: WorkerRange;
  queues: QueueSectionDto<QueueRowDto[]>;
  thresholds: { backlogWarn: number; backlogCrit: number };
}

export interface QueueDetailDto {
  queue: QueueRowDto;
  wait: WaitStatsDto;
  processing: DurationStatsDto;
  rates: RateBalanceDto;
  capacity: { waiting: number; warn: number; crit: number; percentOfWarn: number };
  concurrency: ConcurrencyDto | null;
  workers: WorkerRowDto[];
  brokerWorkers:
    | { name: string | null; addr: string | null; ageSec: number | null; idleSec: number | null }[]
    | null;
  recentJobs: QueueSectionDto<JobRowDto[]>;
  defaults: QueueJobDefaultsDto;
  alerts: WorkerAlertDto[];
  settings: WorkerSettingsDto;
}

export interface QueueJobsDto {
  jobs: QueueSectionDto<JobRowDto[]>;
  limit: number;
}

export interface FailuresDto {
  stats: {
    failed: number;
    failureRatePercent: number | null;
    retryingNow: number | null;
    retried: number;
    recovered: number;
    exhausted: number;
    deadLetter: number | null;
    failedToday: number;
    retriedToday: number;
    recoveredToday: number;
    exhaustedToday: number;
  };
  byQueue: { queue: string; failures: number; failed: number }[];
  reasons: FailureReasonDto[];
  sampled: number;
  retrying: QueueSectionDto<JobRowDto[]>;
  failedJobs: QueueSectionDto<JobRowDto[]>;
  stalled: QueueSectionDto<JobRowDto[]>;
  spike: { recentRatePercent: number; baselineRatePercent: number | null; sinceMin: number } | null;
  alerts: WorkerAlertDto[];
  settings: WorkerSettingsDto;
}

export interface DelayedDto {
  total: number | null;
  nextDueAt: string | null;
  oldestSec: number | null;
  byReason: Record<DelayReason, number>;
  jobs: QueueSectionDto<JobRowDto[]>;
}

export interface WorkerOperationDto {
  id: string;
  at: string;
  action: QueueOperationAction;
  target: string;
  result: 'success' | 'failed';
  detail: string | null;
  durationMs: number;
  actor: string | null;
  ip: string | null;
  error: string | null;
}

export interface QueueRetryDto {
  requested: number;
  retried: number;
}

export interface WorkerConfigDto {
  items: { key: string; value: string | number | boolean | null; group: string }[];
}

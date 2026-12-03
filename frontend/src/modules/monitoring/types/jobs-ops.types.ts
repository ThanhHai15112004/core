import type { QueueSectionDto, RateBalanceDto } from './worker-ops.types';

export type JobsRange = '15m' | '1h' | '6h' | '24h';
export type JobsSearchWindow = '15m' | '1h' | '6h' | '24h' | '7d';

export type JobStatus =
  | 'waiting'
  | 'active'
  | 'completed'
  | 'failed'
  | 'retrying'
  | 'delayed'
  | 'stalled'
  | 'cancelled';

export type JobPriorityLevel = 'critical' | 'high' | 'normal' | 'low';

export type JobSourceKind = 'http' | 'scheduler' | 'job' | 'manual' | 'system';

export type JobCapability =
  | 'progress'
  | 'stalled'
  | 'priority'
  | 'delayed'
  | 'lifecycle'
  | 'stacktrace'
  | 'result'
  | 'retry'
  | 'cancel'
  | 'remove'
  | 'children';

export type JobsStatus = 'processing' | 'idle' | 'degraded' | 'critical' | 'unavailable';

export type JobDelayReason = 'retry' | 'repeat' | 'delay';

export interface JobSource {
  kind: JobSourceKind;
  id: string | null;
  name: string | null;
  detail: string | null;
}

export interface JobProgressPhase {
  name: string;
  state: 'done' | 'active' | 'pending' | 'failed';
}

export interface JobProgressInfo {
  percent: number | null;
  processed: number | null;
  total: number | null;
  remaining?: number | null;
  successCount?: number | null;
  createdCount?: number | null;
  updatedCount?: number | null;
  skippedCount?: number | null;
  failedCount?: number | null;
  step: string | null;
  phases: JobProgressPhase[];
}

export interface JobBackoff {
  type: string;
  delayMs: number;
}

export interface JobRowDto {
  id: string;
  queue: string;
  type: string;
  status: JobStatus;
  priority: number;
  priorityLevel: JobPriorityLevel;
  createdAt: string;
  availableAt: string | null;
  startedAt: string | null;
  finishedAt: string | null;
  worker: string | null;
  attempts: number;
  maxAttempts: number;
  waitMs: number | null;
  durationMs: number | null;
  runningMs: number | null;
  progress: JobProgressInfo | null;
  source: JobSource;
  correlationId: string | null;
  error: string | null;
  errorType: string | null;
  retryable: boolean | null;
  delayReason: JobDelayReason | null;
  stalledCount: number;
  heartbeatAgeSec: number | null;
  longWait: boolean;
  longRunning: boolean;
  typicalMs: number | null;
  cancelledAt: string | null;
  cancelledBy: string | null;
}

export type SearchMatch =
  | 'id'
  | 'correlation'
  | 'request'
  | 'idempotency'
  | 'execution'
  | 'entity'
  | 'parent';

export interface JobSearchDto {
  jobs: JobRowDto[];
  nextCursor: string | null;
  scanned: number;
  truncated: boolean;
  mode: 'scan' | 'lookup';
  matchedBy: SearchMatch | null;
}

export interface JobSearchParams {
  status?: JobStatus | null;
  queue?: string | null;
  type?: string | null;
  search?: string | null;
  window?: JobsSearchWindow | null;
  worker?: string | null;
  source?: JobSourceKind | null;
  minAttempts?: number | null;
  minDurationMs?: number | null;
  errorType?: string | null;
  priority?: JobPriorityLevel | null;
  cursor?: string | null;
  limit?: number;
}

export type JobProblemCode =
  | 'STALLED'
  | 'FAILURES'
  | 'OLDEST_WAITING'
  | 'ERROR_GROUP'
  | 'RETRY_STORM'
  | 'LONG_RUNNING'
  | 'CRITICAL_WAITING'
  | 'BACKLOG_GROWING'
  | 'NO_WORKER';

export interface JobProblemFilter {
  status?: JobStatus;
  queue?: string;
  errorType?: string;
  type?: string;
}

export interface JobProblemDto {
  id: string;
  severity: 'warning' | 'critical';
  code: JobProblemCode;
  message: string;
  filter: JobProblemFilter | null;
  jobId: string | null;
  queue: string | null;
}

export interface FailureGroupDto {
  errorType: string;
  count: number;
  retryable: boolean | null;
  types: string[];
  dependency: string | null;
  lastAt: string | null;
}

export interface JobEventDto {
  id: string;
  at: string;
  type: string;
  severity: 'info' | 'warning' | 'critical' | 'success';
  message: string;
  jobId: string | null;
  queue: string | null;
  jobType: string | null;
}

export type JobOperationAction = 'retry' | 'bulk_retry' | 'cancel' | 'remove' | 'payload';

export interface JobOperationDto {
  id: string;
  at: string;
  action: JobOperationAction;
  target: string;
  jobType: string | null;
  result: 'success' | 'failed';
  detail: string | null;
  reason: string | null;
  actor: string | null;
  ip: string | null;
  error: string | null;
}

export interface JobsSettingsDto {
  retry: boolean;
  bulkRetryMax: number;
  cancel: boolean;
  remove: boolean;
  payload: boolean;
}

export interface JobsKpisDto {
  waiting: number | null;
  active: number | null;
  completedToday: number;
  failedToday: number;
  retrying: number | null;
  delayed: number | null;
  stalled: number | null;
  successRatePercent: number | null;
  failedNow: number | null;
}

export interface JobsOverviewDto {
  environment: string;
  provider: { product: string; backend: string; connection: string };
  capabilities: JobCapability[];
  status: JobsStatus;
  kpis: JobsKpisDto;
  rate: RateBalanceDto;
  problems: JobProblemDto[];
  failureGroups: QueueSectionDto<FailureGroupDto[]>;
  priorities: QueueSectionDto<
    { level: JobPriorityLevel; waiting: number; oldestSec: number | null }[]
  >;
  longRunning: QueueSectionDto<JobRowDto[]>;
  stalled: QueueSectionDto<JobRowDto[]>;
  queues: string[];
  settings: JobsSettingsDto;
}

export interface JobsReportDto {
  created: number;
  completed: number;
  failed: number;
  retried: number;
  successRatePercent: number | null;
  avgWaitMs: number | null;
  avgProcessingMs: number | null;
  p95ProcessingMs: number | null;
}

export interface JobTypeRowDto {
  type: string;
  created: number;
  runs: number;
  failed: number;
  failureRatePercent: number | null;
  avgMs: number | null;
  p95Ms: number | null;
}

export interface JobsReportResponseDto {
  today: JobsReportDto;
  yesterday: JobsReportDto;
  types: JobTypeRowDto[];
}

export interface JobsFailuresDto {
  stats: {
    failedToday: number;
    failureRatePercent: number | null;
    failedNow: number | null;
    retryable: number | null;
    nonRetryable: number | null;
    retryingNow: number | null;
    retriedToday: number;
  };
  groups: QueueSectionDto<FailureGroupDto[]>;
  sampled: number;
  retryStorm: {
    retriesPerMin: number;
    primaryType: string | null;
    primaryError: string | null;
  } | null;
}

export type LifecycleStepKind =
  | 'created'
  | 'enqueued'
  | 'scheduled'
  | 'picked'
  | 'completed'
  | 'failed'
  | 'retry_scheduled'
  | 'exhausted'
  | 'retried_manually'
  | 'replayed'
  | 'cancel_requested'
  | 'cancelled'
  | 'stalled'
  | 'waiting'
  | 'running';

export interface LifecycleStepDto {
  at: string | null;
  kind: LifecycleStepKind;
  attempt: number | null;
  instance: string | null;
  runtime: string | null;
  delayMs: number | null;
  error: string | null;
  errorType: string | null;
  actor: string | null;
  queue: string | null;
  current: boolean;
}

export interface AttemptResponseDto {
  attempt: number;
  result: 'completed' | 'failed' | 'running' | 'cancelled' | 'unknown';
  startedAt: string | null;
  finishedAt: string | null;
  durationMs: number | null;
  error: string | null;
  errorType: string | null;
  retryable: boolean | null;
  instance: string | null;
  runtime: string | null;
  backoffMs: number | null;
  manual: boolean;
  stack: string | null;
}

export interface ActionStateDto {
  allowed: boolean;
  reason: string | null;
}

export interface RelatedLogDto {
  t: string;
  level: string;
  context?: string;
  message: string;
}

export interface JobDetailDto {
  job: JobRowDto;
  timing: {
    waitMs: number | null;
    processingMs: number | null;
    totalMs: number | null;
    queueAvgWaitMs: number | null;
    waitDeviationPercent: number | null;
    typicalMs: number | null;
    diagnosis: 'wait' | 'processing' | null;
  };
  lifecycle: LifecycleStepDto[];
  lifecycleAvailable: boolean;
  attempts: AttemptResponseDto[];
  failure: {
    type: string;
    message: string;
    occurredAt: string | null;
    attempt: number;
    maxAttempts: number;
    dependency: string | null;
    retryable: boolean | null;
    stack: string | null;
  } | null;
  correlation: {
    correlationId: string | null;
    requestId: string | null;
    messageId: string;
    schedulerExecutionId: string | null;
    parentJobId: string | null;
    parentQueue: string | null;
  };
  source: JobSource;
  payload: {
    available: boolean;
    sizeBytes: number;
    contentType: string;
    schema: string | null;
    fields: number | null;
    index: Record<string, string>;
    malformed: boolean;
  };
  result: { sizeBytes: number; summary: unknown; truncated: boolean } | null;
  idempotency: { key: string | null; protection: 'enabled' | 'disabled' | 'unknown' };
  config: {
    maxAttempts: number;
    backoff: JobBackoff | null;
    priority: number;
    priorityLevel: JobPriorityLevel;
    cancellable: boolean;
    removeOnComplete: string | null;
    removeOnFail: string | null;
    lockDurationMs: number;
  };
  handler: { processors: string[]; runtimes: string[]; instances: number };
  children: JobRowDto[];
  logs: RelatedLogDto[];
  logsMatchedBy: 'job' | 'correlation' | null;
  jobLogs: string[];
  stalled: { heartbeatAgeSec: number | null };
  longRunning: { detected: boolean; runningMs: number | null };
  actions: {
    retry: ActionStateDto;
    cancel: ActionStateDto & { mode: 'removed' | 'cooperative' | null };
    remove: ActionStateDto;
    payload: ActionStateDto;
  };
  settings: JobsSettingsDto;
}

export interface JobPayloadDto {
  payload: unknown;
  malformed: boolean;
}

export interface JobsConfigItemDto {
  group: string;
  key: string;
  value: string | number | boolean | null;
}

export interface JobsConfigDto {
  items: JobsConfigItemDto[];
}

export interface JobCancelDto {
  mode: 'removed' | 'cooperative';
  delivered: boolean;
}

export interface JobBulkRetryItemDto {
  queue: string;
  id: string;
  result: 'retried' | 'skipped' | 'failed';
  reason: string | null;
}

export interface JobBulkRetryDto {
  items: JobBulkRetryItemDto[];
}

export interface JobTarget {
  id: string;
  queue?: string | null;
}

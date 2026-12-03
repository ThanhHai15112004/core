export type SchedulerRange = '1h' | '6h' | '24h' | '7d';
export type SchedulerMetric = 'executions' | 'duration' | 'failures';
export type SchedulerSeverity = 'warning' | 'critical' | 'info';
export type SchedulerStatus = 'healthy' | 'degraded' | 'down' | 'paused' | 'unknown';
export type TaskDisplayStatus = 'running' | 'failing' | 'disabled' | 'enabled';
export type TaskHealth = 'healthy' | 'warning' | 'error' | 'unknown';
export type SchedulerTaskType = 'cron' | 'interval';
export type ExecutionTrigger = 'scheduled' | 'manual';
export type ExecutionStatus = 'scheduled' | 'running' | 'success' | 'failed';
export type SchedulerOperationAction = 'run' | 'enable' | 'disable';
export type SchedulerMisfirePolicy = 'skip' | 'run_once';

export interface GeneratedJobRefDto {
  id: string;
  queue: string;
  topic: string;
}

export interface ExecutionErrorDto {
  type: string;
  message: string;
}

export interface ScheduleDto {
  type: SchedulerTaskType;
  expression: string | null;
  intervalMs: number | null;
  timezone: string;
  utcOffset: string;
  description: string;
}

export interface TaskRowDto {
  id: string;
  name: string;
  description: string | null;
  type: SchedulerTaskType;
  schedule: ScheduleDto;
  enabled: boolean;
  running: number;
  status: TaskDisplayStatus;
  health: TaskHealth;
  lastRunAt: string | null;
  lastStatus: ExecutionStatus | null;
  lastDurationMs: number | null;
  lastError: ExecutionErrorDto | null;
  lastExecutionId: string | null;
  nextRunAt: string | null;
  iterations: number | null;
  consecutiveFailures: number;
  executions24h: number;
  successRatePercent: number | null;
  downstreamQueue: string | null;
}

export interface ExecutionDto {
  id: string;
  taskId: string;
  taskName: string;
  trigger: ExecutionTrigger;
  status: ExecutionStatus;
  scheduledAt: string | null;
  startedAt: string | null;
  finishedAt: string | null;
  durationMs: number | null;
  runningMs: number | null;
  slow: boolean;
  attempts: number;
  correlationId: string;
  error: ExecutionErrorDto | null;
  jobs: GeneratedJobRefDto[];
}

export interface SchedulerAlertDto {
  id: string;
  rule: string;
  severity: SchedulerSeverity;
  title: string;
  message: string;
  since: string;
  taskId: string | null;
  executionId: string | null;
  tab: string;
}

export interface SchedulerOperationDto {
  id: string;
  at: string;
  action: SchedulerOperationAction;
  target: string;
  result: 'success' | 'failed';
  detail: string | null;
  durationMs: number;
  actor: string | null;
  ip: string | null;
  error: string | null;
  executionId: string | null;
}

export interface SchedulerInstanceDto {
  instance: string;
  host: string;
  pid: number;
  lastSeenAt: string;
  heartbeatAgeSec: number;
  uptimeSec: number;
  paused: boolean;
}

export interface SchedulerHealthDto {
  status: SchedulerStatus;
  reasons: { code: string; message: string; taskId: string | null }[];
}

export interface UpcomingDto {
  taskId: string;
  taskName: string;
  at: string;
  expression: string | null;
  description: string;
}

export interface ConcentrationDto {
  from: string;
  to: string;
  count: number;
  tasks: string[];
}

export interface TimezoneDto {
  schedule: string;
  scheduleOffset: string;
  runtime: string | null;
}

export interface SchedulerReportDto {
  executions: number;
  successful: number;
  failed: number;
  successRatePercent: number | null;
  avgDurationMs: number | null;
  p95DurationMs: number | null;
  manualRuns: number;
}

export interface SchedulerSettingsDto {
  run: boolean;
  toggle: boolean;
}

export interface SchedulerOverviewDto {
  environment: string;
  timezone: TimezoneDto;
  health: SchedulerHealthDto;
  instance: SchedulerInstanceDto | null;
  kpis: {
    registered: number;
    enabled: number;
    disabled: number;
    running: number;
    failedToday: number;
    executionsToday: number;
    successRatePercent: number | null;
    avgDurationMs: number | null;
    p95DurationMs: number | null;
    nextExecutionAt: string | null;
    nextExecutionTask: string | null;
  };
  alerts: SchedulerAlertDto[];
  upcoming: UpcomingDto[];
  concentration: ConcentrationDto[];
  tasks: TaskRowDto[];
  running: ExecutionDto[];
  recent: ExecutionDto[];
  report: { today: SchedulerReportDto; yesterday: SchedulerReportDto };
  settings: SchedulerSettingsDto;
}

export interface TasksListDto {
  tasks: TaskRowDto[];
  settings: SchedulerSettingsDto;
}

export interface DownstreamDto {
  queue: string;
  state: {
    waiting: number;
    active: number;
    delayed: number;
    failed: number;
    paused: boolean;
    workers: number | null;
  } | null;
  reason: string | null;
}

export interface TaskDetailDto {
  task: TaskRowDto;
  kpis: {
    executions: number;
    successful: number;
    failed: number;
    successRatePercent: number | null;
    avgDurationMs: number | null;
    p95DurationMs: number | null;
    failuresToday: number;
    sampled: number;
  };
  consecutive: { count: number; firstFailedAt: string | null; lastSuccessAt: string | null } | null;
  running: ExecutionDto[];
  next: string[];
  downstream: DownstreamDto | null;
  durations: { t: number; durationMs: number; status: ExecutionStatus }[];
  recent: ExecutionDto[];
  alerts: SchedulerAlertDto[];
  settings: SchedulerSettingsDto;
}

export interface ExecutionsListDto {
  items: ExecutionDto[];
  truncated: boolean;
}

export interface ExecutionDetailDto {
  execution: ExecutionDto;
  task: TaskRowDto | null;
  downstream: DownstreamDto | null;
  settings: SchedulerSettingsDto;
}

export interface FailuresDto {
  failed: number;
  byType: {
    type: string;
    count: number;
    tasks: string[];
    sampleExecutionId: string;
  }[];
  byTask: { taskId: string; taskName: string; failed: number; consecutive: number }[];
}

export interface TimelineDto {
  from: string;
  to: string;
  lanes: { taskId: string; taskName: string; executions: ExecutionDto[] }[];
  upcoming: UpcomingDto[];
  truncated: boolean;
}

export interface UpcomingListDto {
  hours: number;
  items: UpcomingDto[];
  concentration: ConcentrationDto[];
  truncated: boolean;
}

export interface SchedulerSeriesDto {
  id: string;
  label: string;
  points: { t: number; value: number }[];
}

export interface SchedulerMetricsDto {
  unit: string;
  series: SchedulerSeriesDto[];
  stats: { current: number | null; peak: number | null; average: number | null };
}

export interface CronInspectDto {
  timezone: string;
  utcOffset: string;
  valid: boolean;
  error: string | null;
  description: string | null;
  next: string[];
}

export interface SchedulerConfigDto {
  items: { group: string; key: string; value: string | number | boolean | null }[];
  tasks: {
    id: string;
    name: string;
    items: { key: string; value: string | number | boolean | null }[];
  }[];
}

export interface RunNowDto {
  executionId: string;
}

export interface MissedExecutionRecordDto {
  id: string;
  taskId: string;
  taskName: string;
  queue: string;
  pattern: string;
  timezone: string;
  scheduledAt: number;
  detectedAt: number;
  policy: SchedulerMisfirePolicy;
  compensatedExecutionId: string | null;
}

export interface SchedulerFailureAlertRecordDto {
  id: string;
  taskId: string;
  taskName: string;
  queue: string;
  executionId: string;
  error: string;
  attemptsMade: number;
  recipients: string[];
  failedAt: number;
}

export interface ListExecutionsParams {
  range?: SchedulerRange;
  task?: string | null;
  status?: ExecutionStatus[] | null;
  trigger?: ExecutionTrigger[] | null;
  slowOnly?: boolean;
  limit?: number;
}

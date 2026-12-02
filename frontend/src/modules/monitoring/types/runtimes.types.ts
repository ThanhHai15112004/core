export type LongRunningRuntimeId = 'api' | 'worker' | 'scheduler';
export type RuntimeId = LongRunningRuntimeId | 'cli';

export type RuntimeStatus =
  | 'starting'
  | 'healthy'
  | 'degraded'
  | 'stopping'
  | 'stopped'
  | 'restarting'
  | 'crashed'
  | 'unknown';

export type MetricValue = number | string | boolean | null;

export interface RuntimeReasonDto {
  code: string;
  message: string;
}

export interface RuntimeAlertDto {
  key: 'memory' | 'cpu' | 'eventLoop' | string;
  message: string;
  value: number;
  threshold: number;
  since: string;
}

export interface RuntimeActionAvailabilityDto {
  allowed: boolean;
  reason?: string;
}

export interface RuntimeActionsDto {
  stop: RuntimeActionAvailabilityDto;
  start: RuntimeActionAvailabilityDto;
}

export interface RuntimeResourcesDto {
  cpuPercent: number;
  rssMb: number;
  heapUsedMb: number;
  heapTotalMb: number;
  externalMb: number;
  memoryLimitMb: number | null;
  memoryLimitSource: 'cgroup' | 'v8-heap';
  memoryPercent: number | null;
  eventLoopMeanMs: number | null;
  eventLoopP99Ms: number | null;
  gcPauseMs: number;
  gcCount: number;
  gcMaxPauseMs: number;
  activeHandles: number;
}

export interface RuntimeProcessInfoDto {
  pid: number;
  ppid: number;
  user: string;
  hostname: string;
  platform: string;
  arch: string;
  nodeVersion: string;
  execArgv: string[];
}

export interface RuntimeDescriptorDto {
  type: 'http' | 'queue-consumer' | 'scheduler' | 'cli';
  framework: string;
  adapter?: string;
  port?: number;
  entrypoint: string;
  sourcePath: string;
  details?: Record<string, MetricValue>;
}

export interface RuntimeSummaryDto {
  id: string;
  name: string;
  status: RuntimeStatus;
  reasons: RuntimeReasonDto[];
  alerts: RuntimeAlertDto[];
  pid: number | null;
  uptimeSec: number | null;
  startedAt: string | null;
  lastRestartAt: string | null;
  restartCount: number;
  resources: RuntimeResourcesDto | null;
  metrics: Record<string, MetricValue>;
  supervisor: string | null;
  actions: RuntimeActionsDto;
}

export interface RestartHistoryItemDto {
  at: string;
  reason: string;
  reasonCode: string;
  downtimeMs: number | null;
  exitCode: number | null;
}

export interface RuntimeThresholdsDto {
  memoryPercent: number;
  cpuPercent: number;
  eventLoopMs: number;
}

export interface RuntimeDetailDto extends RuntimeSummaryDto {
  environment: string | null;
  process: RuntimeProcessInfoDto | null;
  descriptor: RuntimeDescriptorDto | null;
  details: Record<string, unknown>;
  restartHistory: RestartHistoryItemDto[];
  lastExitCode: number | null;
  thresholds: RuntimeThresholdsDto;
}

export type RuntimeEventType =
  | 'started'
  | 'draining'
  | 'stopping'
  | 'stopped'
  | 'crashed'
  | 'paused'
  | 'resumed'
  | 'restart_requested'
  | 'threshold_exceeded'
  | 'threshold_recovered'
  | 'command_failed';

export interface RuntimeEventDto {
  id: string;
  runtime: string;
  runtimeName: string;
  type: RuntimeEventType;
  level: 'info' | 'warn' | 'error' | 'success';
  at: string;
  message: string;
}

export interface CliExecutionDto {
  id: string;
  command: string;
  args: string[];
  startedAt: string;
  durationMs: number;
  exitCode: number;
  result: 'success' | 'failure';
  error?: string;
}

export interface CliPanelDto {
  lastExecution: CliExecutionDto | null;
  executionsToday: number;
  failuresToday: number;
  recent: CliExecutionDto[];
}

export interface RuntimesOverviewDto {
  telemetry: { available: boolean; reason?: string };
  thresholds: RuntimeThresholdsDto;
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
  runtimes: RuntimeSummaryDto[];
  cli: CliPanelDto;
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

export type RuntimeLogLevel = 'verbose' | 'debug' | 'info' | 'warn' | 'error' | 'fatal';

export interface RuntimeLogDto {
  t: string;
  level: RuntimeLogLevel | string;
  context?: string;
  message: string;
}

export type RuntimeCommandStatus = 'pending' | 'accepted' | 'completed' | 'failed';

export interface RuntimeCommandDto {
  id: string;
  status: RuntimeCommandStatus;
  message?: string;
}

export type AutoscalingTarget = 'api' | 'worker';
export type AutoscalingAction = 'scale_up' | 'scale_down' | 'hold';
export type AutoscalingSignalName = 'cpu' | 'memory' | 'in_flight_requests' | 'queue_backlog';

export interface AutoscalingWorkloadPolicyDto {
  readonly minReplicas: number;
  readonly maxReplicas: number;
  readonly scaleUpCooldownSec: number;
  readonly scaleDownCooldownSec: number;
  readonly scaleUpMaxStep: number;
  readonly scaleDownMaxStep: number;
  readonly targetCpuPercent: number;
  readonly targetMemoryPercent: number;
  readonly targetInFlightPerInstance?: number;
  readonly targetBacklogPerInstance?: number;
}

export interface AutoscalingSignalEvaluationDto {
  readonly signal: AutoscalingSignalName;
  readonly currentValue: number | null;
  readonly targetPerInstance: number;
  readonly utilizationRatio: number | null;
  readonly desiredReplicas: number | null;
}

export interface AutoscalingDecisionDto {
  readonly target: AutoscalingTarget;
  readonly currentReplicas: number;
  readonly rawDesiredReplicas: number;
  readonly clampedDesiredReplicas: number;
  readonly recommendedReplicas: number;
  readonly action: AutoscalingAction;
  readonly clampedBy: 'min' | 'max' | null;
  readonly dominantSignal: AutoscalingSignalName | null;
  readonly cooldownActive: boolean;
  readonly cooldownRemainingSec: number;
  readonly blockedReason: 'scale_up_cooldown' | 'scale_down_cooldown' | 'within_tolerance' | null;
  readonly signals: readonly AutoscalingSignalEvaluationDto[];
}

export interface AutoscalingInstanceSnapshotDto {
  readonly instance: string;
  readonly state: string;
  readonly cpuPercent: number | null;
  readonly memoryPercent: number | null;
  readonly rssMb: number | null;
  readonly inFlightRequests?: number | null;
  readonly uptimeSec: number;
}

export interface AutoscalingQueueBacklogItemDto {
  readonly queue: string;
  readonly waiting: number;
  readonly delayed: number;
  readonly active: number;
  readonly backlog: number;
  readonly workers: number;
}

export interface AutoscalingWorkloadStatusDto {
  readonly target: AutoscalingTarget;
  readonly activeInstances: number;
  readonly instances: readonly AutoscalingInstanceSnapshotDto[];
  readonly metrics: {
    readonly avgCpuPercent: number | null;
    readonly avgMemoryPercent: number | null;
    readonly inFlightRequests?: number | null;
    readonly queueBacklogTotal?: number | null;
  };
  readonly policy: AutoscalingWorkloadPolicyDto;
  readonly decision: AutoscalingDecisionDto;
}

export interface AutoscalingDbImpactDto {
  readonly perInstancePoolLimit: number;
  readonly maxConnectionsBudget: number;
  readonly currentProjectedConnections: number;
  readonly recommendedProjectedConnections: number;
  readonly maxProjectedConnections: number;
  readonly recommendedBudgetPercent: number;
  readonly maxBudgetPercent: number;
  readonly observedPoolUsed: number | null;
  readonly observedPoolWaiting: number | null;
  readonly observedDbSessions: number | null;
  readonly risk: 'ok' | 'warn' | 'crit';
  readonly message: string;
}

export interface AutoscalingMetricCatalogItemDto {
  readonly name: string;
  readonly target: 'api' | 'worker' | 'all' | 'database';
  readonly purpose: string;
}

export interface AutoscalingOverviewDto {
  readonly enabled: boolean;
  readonly tolerancePercent: number;
  readonly collectedAt: string;
  readonly configSource: 'env' | 'settings_override';
  readonly overriddenKeys: readonly string[];
  readonly workloads: {
    readonly api: AutoscalingWorkloadStatusDto;
    readonly worker: AutoscalingWorkloadStatusDto;
  };
  readonly queues: readonly AutoscalingQueueBacklogItemDto[];
  readonly databaseImpact: AutoscalingDbImpactDto;
  readonly publishedMetrics: readonly AutoscalingMetricCatalogItemDto[];
}

export interface AutoscalingSimulateInput {
  target: AutoscalingTarget;
  currentReplicas: number;
  signals: {
    cpuPercent?: number | null;
    memoryPercent?: number | null;
    inFlightRequests?: number | null;
    queueBacklog?: number | null;
  };
  cooldown?: {
    lastScaleUpAtMs?: number | null;
    lastScaleDownAtMs?: number | null;
  };
  policyOverrides?: Partial<AutoscalingWorkloadPolicyDto>;
  tolerancePercent?: number;
}

export interface AutoscalingSimulateResultDto {
  readonly policy: AutoscalingWorkloadPolicyDto;
  readonly decision: AutoscalingDecisionDto;
}

export interface AutoscalingHpaQuery {
  target: AutoscalingTarget;
  namespace?: string;
  deploymentName?: string;
}

export interface AutoscalingHpaDto {
  readonly target: AutoscalingTarget;
  readonly filename: string;
  readonly policy: AutoscalingWorkloadPolicyDto;
  readonly yaml: string;
}

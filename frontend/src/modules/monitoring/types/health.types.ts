export type HealthStatusValue = 'ok' | 'degraded' | 'down';
export type HealthIndicatorStatusValue = 'up' | 'degraded' | 'down';
export type HealthSeverityValue = 'ok' | 'degraded' | 'critical';

export interface HealthRuntimeConfig {
  dbTimeoutMs: number;
  redisTimeoutMs: number;
  redisDegradedLatencyMs: number;
  queueBacklogWarnThreshold: number;
  queueFailedWarnThreshold: number;
  queueRequireActiveWorkers: boolean;
  storageTimeoutMs: number;
  storageWriteProbeEnabled: boolean;
  providersActiveProbeEnabled: boolean;
  providersTimeoutMs: number;
  migrationCheckEnabled: boolean;
  migrationCacheTtlSec: number;
  failOnPendingMigration: boolean;
  eventLoopLagWarnMs: number;
  heapLimitRatio: number;
  hidePublicDetails: boolean;
}

export interface HealthIndicatorDetail {
  status: HealthIndicatorStatusValue;
  severity?: HealthSeverityValue;
  state?: string;
  latencyMs?: number | null;
  timeoutMs?: number;
  error?: string | null;
  warnings?: string[];
  [key: string]: unknown;
}

export interface HealthCheckResult {
  status: HealthStatusValue;
  ready: boolean;
  live: boolean;
  uptime: number;
  timestamp: string;
  checks: Record<string, HealthIndicatorDetail>;
}

export interface PublicHealthCheckResult {
  status: HealthStatusValue;
  ready: boolean;
  live: boolean;
  uptime: number;
  timestamp: string;
  redacted: true;
}

export interface LivenessCheckResult {
  status: 'ok' | 'down';
  live: boolean;
  uptime: number;
  timestamp: string;
  checks?: Record<string, HealthIndicatorDetail>;
}

export interface ReadinessCheckResult {
  status: HealthStatusValue;
  ready: boolean;
  uptime: number;
  timestamp: string;
  redacted?: true;
  checks?: Record<string, HealthIndicatorDetail>;
}

export interface QueueHealthItemSummary {
  name: string;
  waiting: number;
  active: number;
  delayed: number;
  failed: number;
  paused: boolean;
  workers: number;
}

export interface ProviderEntryHealthSummary {
  providerCode: string;
  providerType: string;
  driverCode: string;
  displayName: string;
  isPrimary: boolean;
  operationalStatus: string;
  healthStatus: string;
  latencyMs: number | null;
  errorCode: string | null;
  lastCheckedAt: string | null;
}

export interface ProviderChannelHealthSummary {
  providerType: string;
  status: HealthIndicatorStatusValue;
  configured: boolean;
  total: number;
  activeCount: number;
  healthyCount: number;
  degradedCount: number;
  downCount: number;
  fallbackAvailable: boolean;
  resolvedProviderCode: string | null;
  resolutionReason: string | null;
  adapterReady: boolean | null;
  providers: ProviderEntryHealthSummary[];
}

export interface MigrationHealthSummary {
  status: HealthIndicatorStatusValue;
  enabled: boolean;
  upToDate: boolean;
  total: number;
  applied: number;
  pending: number;
  tampered: number;
  pendingNames: string[];
  tamperedNames: string[];
  lastRunAt: string | null;
  lastRunStatus: string | null;
  cached: boolean;
  error?: string | null;
}

export type StatelessCheckStatus = 'pass' | 'warn' | 'fail';

export type StatelessCheckKey =
  | 'session_store'
  | 'object_storage'
  | 'shared_cache'
  | 'distributed_rate_limit'
  | 'stateless_chunked_upload'
  | 'scheduler_distributed_lock'
  | 'graceful_shutdown_draining';

export interface StatelessCheckItem {
  key: StatelessCheckKey;
  status: StatelessCheckStatus;
  detail: string;
}

export interface StatelessReadinessReport {
  compliant: boolean;
  status: HealthStatusValue;
  environment: string;
  instanceId: string;
  runtimeState: string;
  draining: boolean;
  inFlightRequests: number;
  drainDelayMs: number;
  gracefulTimeoutMs: number;
  checks: StatelessCheckItem[];
}

export interface DetailedHealthCheckResult {
  status: HealthStatusValue;
  live: boolean;
  ready: boolean;
  uptime: number;
  timestamp: string;
  runtimeState: string;
  warnings: string[];
  criticalErrors: string[];
  checks: Record<string, HealthIndicatorDetail>;
  dependencies: {
    process: {
      status: HealthIndicatorStatusValue;
      runtimeState: string;
      draining: boolean;
      inFlightRequests: number;
      eventLoopLagMs: number;
      heapUsedMb: number;
      heapLimitMb: number;
      heapRatio: number;
      rssMb: number;
    };
    database: HealthIndicatorDetail;
    redis: HealthIndicatorDetail;
    queue: HealthIndicatorDetail & {
      queues: QueueHealthItemSummary[];
    };
    storage: HealthIndicatorDetail & {
      driver: string;
      writeProbeEnabled: boolean;
    };
    migration: MigrationHealthSummary;
    providers: {
      status: HealthIndicatorStatusValue;
      email: ProviderChannelHealthSummary;
      sms: ProviderChannelHealthSummary;
      byType: Record<string, ProviderChannelHealthSummary>;
    };
  };
  stateless?: StatelessReadinessReport;
  settings: HealthRuntimeConfig;
}

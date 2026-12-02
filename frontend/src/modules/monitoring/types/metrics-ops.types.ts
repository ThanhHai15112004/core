import type { PaginationMeta } from '@core/services/api';

export const ALL_ALERT_METRIC_KEYS = [
  'http.request_rate',
  'http.error_rate',
  'http.latency_p50',
  'http.latency_p95',
  'http.latency_p99',
  'runtime.cpu_percent',
  'runtime.memory_percent',
  'runtime.event_loop_p99_ms',
  'db.pool_utilization_percent',
  'db.pool_waiting',
  'queue.backlog',
  'queue.oldest_job_age_sec',
  'redis.latency_p95_ms',
  'provider.latency_p95_ms',
] as const;

export type AlertMetricKey = (typeof ALL_ALERT_METRIC_KEYS)[number];

export const ALL_ALERT_OPERATORS = ['gt', 'gte', 'lt', 'lte'] as const;
export type AlertOperator = (typeof ALL_ALERT_OPERATORS)[number];

export const ALL_ALERT_SEVERITIES = ['INFO', 'WARNING', 'CRITICAL'] as const;
export type AlertSeverity = (typeof ALL_ALERT_SEVERITIES)[number];

export const ALL_ALERT_EVENT_STATUSES = ['FIRING', 'ACKNOWLEDGED', 'RESOLVED'] as const;
export type AlertEventStatus = (typeof ALL_ALERT_EVENT_STATUSES)[number];

export const ALL_ALERT_CHANNELS = ['log', 'webhook', 'notification', 'domain_event'] as const;
export type AlertChannel = (typeof ALL_ALERT_CHANNELS)[number];

export type MetricsTelemetrySource = 'prometheus' | 'local';

export interface AlertRuleScope {
  module?: string;
  version?: string;
  route?: string;
  instance?: string;
  runtime?: string;
  queue?: string;
  provider?: string;
}

export interface AlertNotifyTargets {
  userIds?: number[];
  roleCodes?: string[];
}

export interface AlertDeliveryRecord {
  channel: AlertChannel;
  status: 'sent' | 'skipped' | 'failed';
  target?: string;
  error?: string;
  at: string;
}

export interface HttpApiMetricItem {
  method: string;
  route: string;
  module: string;
  requests: number;
  rps: number;
  errors4xx: number;
  errors5xx: number;
  errorRatePercent: number;
  p50Ms: number | null;
  p95Ms: number | null;
  p99Ms: number | null;
}

export interface HttpStatusMetricItem {
  status: number;
  statusClass: string;
  count: number;
}

export interface ModuleErrorMetricItem {
  module: string;
  version: string;
  requests: number;
  errors4xx: number;
  errors5xx: number;
  errorRatePercent: number;
  p50Ms: number | null;
  p95Ms: number | null;
  p99Ms: number | null;
}

export interface InstanceResourceMetricItem {
  runtime: string;
  instance: string;
  version: string;
  cpuPercent: number | null;
  memoryPercent: number | null;
  rssMb: number | null;
  heapUsedMb: number | null;
  eventLoopMeanMs: number | null;
  eventLoopP99Ms: number | null;
  uptimeSec: number | null;
  status: string;
}

export interface DbPoolMetricSummary {
  state: string;
  used: number | null;
  idle: number | null;
  waiting: number | null;
  limit: number | null;
  utilizationPercent: number | null;
  sessions: number | null;
}

export interface QueueMetricItem {
  queue: string;
  waiting: number;
  active: number;
  delayed: number;
  failed: number;
  backlog: number;
  oldestJobAgeSec: number | null;
  paused: boolean;
}

export interface RedisDependencyLatencySummary {
  status: string;
  sampleCount: number;
  pingMs: number | null;
  avgMs: number | null;
  p50Ms: number | null;
  p95Ms: number | null;
  p99Ms: number | null;
}

export interface ProviderLatencyMetricItem {
  provider: string;
  source: 'http-client' | 'provider-registry';
  requests: number;
  failures: number;
  errorRatePercent: number;
  avgMs: number | null;
  p50Ms: number | null;
  p95Ms: number | null;
  p99Ms: number | null;
  circuitState: string | null;
}

export interface MetricsOverviewView {
  source: MetricsTelemetrySource;
  rangeMinutes: number;
  collectedAt: string;
  http: {
    totalRequests: number;
    requestsPerSecond: number;
    errors4xx: number;
    errors5xx: number;
    errorRatePercent: number;
    p50Ms: number | null;
    p95Ms: number | null;
    p99Ms: number | null;
    byStatus: HttpStatusMetricItem[];
    byEndpoint: HttpApiMetricItem[];
  };
  errorsByModule: ModuleErrorMetricItem[];
  instances: InstanceResourceMetricItem[];
  database: DbPoolMetricSummary;
  queues: QueueMetricItem[];
  redis: RedisDependencyLatencySummary;
  providers: ProviderLatencyMetricItem[];
  activeAlerts: {
    total: number;
    critical: number;
    warning: number;
    info: number;
  };
}

export interface MetricsDependenciesView {
  redis: RedisDependencyLatencySummary;
  providers: ProviderLatencyMetricItem[];
}

export interface AlertRuleView {
  id: number;
  code: string;
  name: string;
  description: string | null;
  isEnabled: boolean;
  metricKey: AlertMetricKey;
  scope: AlertRuleScope | null;
  operator: AlertOperator;
  threshold: number;
  windowSeconds: number;
  forSeconds: number;
  cooldownSeconds: number;
  severity: AlertSeverity;
  channels: AlertChannel[];
  webhookUrl: string | null;
  notifyTargets: AlertNotifyTargets | null;
  isSystem: boolean;
  lastEvaluatedAt: string | null;
  lastTriggeredAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface AlertEventView {
  id: number;
  ruleId: number;
  ruleCode: string;
  ruleName: string;
  fingerprint: string;
  severity: AlertSeverity;
  status: AlertEventStatus;
  metricKey: AlertMetricKey;
  metricValue: number;
  threshold: number;
  operator: AlertOperator;
  labels: Record<string, string>;
  summary: string;
  firedAt: string;
  lastEvaluatedAt: string;
  lastNotifiedAt: string | null;
  acknowledgedAt: string | null;
  acknowledgedBy: number | null;
  acknowledgeNote: string | null;
  resolvedAt: string | null;
  resolvedBy: number | null;
  deliveryStatus: AlertDeliveryRecord[];
}

export interface AlertEvaluationSummaryView {
  evaluatedRules: number;
  firingCount: number;
  firedNew: number;
  renotified: number;
  autoResolved: number;
  evaluatedAt: string;
}

export interface AlertRuleTestResultView {
  ruleId: number;
  ruleCode: string;
  metricKey: AlertMetricKey;
  matched: boolean;
  samples: Array<{
    value: number;
    labels: Record<string, string>;
    breached: boolean;
  }>;
  dispatched: AlertDeliveryRecord[];
}

export interface CreateAlertRuleInput {
  code: string;
  name: string;
  description?: string | null;
  isEnabled?: boolean;
  metricKey: AlertMetricKey;
  scope?: AlertRuleScope | null;
  operator: AlertOperator;
  threshold: number;
  windowSeconds: number;
  forSeconds: number;
  cooldownSeconds: number;
  severity: AlertSeverity;
  channels?: AlertChannel[];
  webhookUrl?: string | null;
  notifyTargets?: AlertNotifyTargets | null;
}

export type UpdateAlertRuleInput = Partial<Omit<CreateAlertRuleInput, 'code'>>;

export interface ListAlertRulesParams {
  page?: number;
  limit?: number;
  metricKey?: AlertMetricKey;
  severity?: AlertSeverity;
  isEnabled?: boolean;
  search?: string;
}

export interface ListAlertEventsParams {
  page?: number;
  limit?: number;
  status?: AlertEventStatus;
  severity?: AlertSeverity;
  metricKey?: AlertMetricKey;
  ruleCode?: string;
  search?: string;
}

export interface AlertEventActionInput {
  note?: string;
}

export interface PaginatedList<T> {
  data: T[];
  meta?: PaginationMeta;
}

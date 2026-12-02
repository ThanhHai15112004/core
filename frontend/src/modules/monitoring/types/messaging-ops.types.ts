export type MessagingRange = '15m' | '1h' | '6h' | '24h';
export type MessagingMetric = 'throughput' | 'lag' | 'failures' | 'processing';
export type MessagingSeverity = 'warning' | 'critical' | 'info';
export type MessagingHealthStatus =
  | 'healthy'
  | 'degraded'
  | 'unavailable'
  | 'reconnecting'
  | 'unknown';
export type MessagingConnectionState =
  | 'connecting'
  | 'connected'
  | 'reconnecting'
  | 'unavailable';
export type ChannelStatus = 'healthy' | 'lagging' | 'high_failure' | 'no_consumer' | 'idle';
export type ConsumerStatus =
  | 'healthy'
  | 'lagging'
  | 'high_failure'
  | 'slow'
  | 'paused'
  | 'offline';
export type MessageStatus =
  | 'queued'
  | 'scheduled'
  | 'processing'
  | 'retrying'
  | 'delivered'
  | 'dead_letter'
  | 'unknown';
export type LifecycleType =
  | 'received'
  | 'completed'
  | 'failed'
  | 'retry_scheduled'
  | 'dead_lettered'
  | 'retried_manually'
  | 'replayed'
  | 'cancel_requested'
  | 'cancelled'
  | 'stalled'
  | 'skipped';
export type MessagingErrorKind =
  | 'processing'
  | 'timeout'
  | 'deserialize'
  | 'connection'
  | 'stalled';
export type MessagingEventType =
  | 'connection_lost'
  | 'connection_recovered'
  | 'alert_started'
  | 'alert_recovered'
  | 'dead_lettered'
  | 'consumer_started'
  | 'consumer_stopped'
  | 'message_retried'
  | 'message_replayed'
  | 'message_discarded';
export type MessagingOperationAction = 'retry' | 'replay' | 'discard' | 'payload' | 'test';
export type MessagingCapability =
  | 'queueDepth'
  | 'consumers'
  | 'browse'
  | 'lifecycle'
  | 'retry'
  | 'deadLetter'
  | 'replay'
  | 'discard'
  | 'brokerInfo'
  | 'partitions'
  | 'consumerGroups'
  | 'exchanges';
export type BrokerTestStep = 'connect' | 'publish' | 'consume' | 'ack';

export type SectionDto<T> =
  | { available: true; data: T }
  | { available: false; reason: 'unsupported' | 'disconnected' | 'error'; message: string | null };

export interface MessagingProviderInfo {
  driver: 'bullmq';
  product: string;
  broker: string;
  endpoint: string;
  prefix: string;
  channelTerm: 'topic' | 'queue' | 'subject' | 'stream';
}

export interface BrokerInfo {
  version: string | null;
  uptimeSec: number | null;
  usedMemoryBytes: number | null;
  maxMemoryBytes: number | null;
  connectedClients: number | null;
  connections: { runtime: string; count: number }[];
}

export interface MessagingAlertDto {
  id: string;
  rule: string;
  severity: MessagingSeverity;
  title: string;
  message: string;
  since: string;
  tab: string;
  target: string | null;
}

export interface MessagingHealthDto {
  status: MessagingHealthStatus;
  reasons: { code: string; message: string }[];
  state: MessagingConnectionState;
  lastSuccessAt: string | null;
  lastPublishAt: string | null;
  pingMs: number | null;
  failures: number;
}

export interface QueueRowDto {
  name: string;
  waiting: number;
  active: number;
  delayed: number;
  failed: number;
  paused: boolean;
  workers: number | null;
  consumers: string[];
  oldestWaitingSec: number | null;
}

export interface ChannelRowDto {
  channel: string;
  queue: string | null;
  failed: number | null;
  retried: number | null;
  deadLettered: number | null;
  publishPerSec: number | null;
  consumePerSec: number | null;
  failureRatePercent: number | null;
  lag: number | null;
  oldestWaitingSec: number | null;
  avgMs: number | null;
  p95Ms: number | null;
  status: ChannelStatus;
}

export interface ConsumerInstanceDto {
  instance: string;
  concurrency: number;
  paused: boolean;
  startedAt: string;
}

export interface ConsumerRowDto {
  consumer: string;
  queue: string;
  runtime: string | null;
  instances: ConsumerInstanceDto[];
  brokerWorkers: number | null;
  failed: number | null;
  perSec: number | null;
  failureRatePercent: number | null;
  avgMs: number | null;
  p95Ms: number | null;
  p99Ms: number | null;
  lag: number | null;
  idempotent: boolean | null;
  status: ConsumerStatus;
}

export interface MessageRowDto {
  id: string;
  queue: string;
  channel: string;
  status: MessageStatus;
  producer: string | null;
  correlationId: string | null;
  attempts: number;
  maxAttempts: number;
  publishedAt: string;
  processedAt: string | null;
  finishedAt: string | null;
  nextAttemptAt: string | null;
  durationMs: number | null;
  waitMs: number | null;
  error: string | null;
  size: number;
  large: boolean;
}

export interface LifecycleEntryDto {
  at: string;
  type: LifecycleType | 'published';
  runtime: string | null;
  consumer: string | null;
  attempt: number | null;
  ms: number | null;
  error: string | null;
  delayMs: number | null;
}

export interface MessagingSettingsDto {
  retry: boolean;
  replay: boolean;
  discard: boolean;
  payload: boolean;
}

export interface MessageDetailDto extends MessageRowDto {
  lifecycle: LifecycleEntryDto[];
  stacktrace: string[];
  backoff: { type: string; delayMs: number } | null;
  malformed: boolean;
  consumers: string[];
  idempotent: boolean | null;
  settings: MessagingSettingsDto;
}

export interface RedactedPayloadDto {
  id: string;
  queue: string;
  channel: string;
  payload: unknown;
  redacted: boolean;
  size: number;
}

export interface DeliveryDto {
  published: number;
  consumed: number;
  failed: number;
  retried: number;
  deadLettered: number;
  recovered: number;
  publishFailures: number;
  failureRatePercent: number | null;
}

export interface MessagingReportDto {
  published: number;
  consumed: number;
  failed: number;
  retried: number;
  deadLettered: number;
  avgProcessingMs: number | null;
  avgLag: number | null;
  peakLag: number | null;
}

export interface MessagingOverviewDto {
  provider: MessagingProviderInfo;
  capabilities: MessagingCapability[];
  health: MessagingHealthDto;
  kpis: {
    publishedPerSec: number | null;
    consumedPerSec: number | null;
    lag: number | null;
    failed: number | null;
    retrying: number | null;
    deadLetter: number | null;
    consumers: number | null;
    channels: number;
  };
  balance: {
    publishedPerSec: number | null;
    consumedPerSec: number | null;
    diffPerSec: number | null;
    growthPerHour: number | null;
    state: 'growing' | 'draining' | 'stable' | null;
  };
  lagTrend: {
    current: number | null;
    ago15m: number | null;
    changePercent: number | null;
    direction: 'up' | 'down' | 'flat' | null;
  };
  processing: { avgMs: number | null; p95Ms: number | null; p99Ms: number | null };
  delivery: Omit<DeliveryDto, 'failed' | 'publishFailures'> | null;
  queues: SectionDto<QueueRowDto[]>;
  topChannels: ChannelRowDto[];
  deadLetter: SectionDto<{ total: number; latest: MessageRowDto[] }>;
  alerts: MessagingAlertDto[];
  report: { today: MessagingReportDto | null; yesterday: MessagingReportDto | null };
}

export interface MessagingSeriesDto {
  id: string;
  label: string;
  unit: string;
  points: { t: number; value: number }[];
}

export interface MessagingMetricsDto {
  series: MessagingSeriesDto[];
}

export interface MessagingChannelsDto {
  channels: ChannelRowDto[];
  queues: SectionDto<QueueRowDto[]>;
  backlogSampled: number | null;
  backlogTruncated: boolean;
}

export interface ChannelDetailDto {
  channel: ChannelRowDto;
  throughput: MessagingSeriesDto[];
  processing: MessagingSeriesDto[];
  consumers: ConsumerRowDto[];
  recentErrors: MessagingErrorDto[];
  recentMessages: SectionDto<MessageRowDto[]>;
}

export interface MessagingConsumersDto {
  consumers: ConsumerRowDto[];
  unconsumed: QueueRowDto[];
}

export interface ConsumerDetailDto {
  consumer: ConsumerRowDto;
  processing: MessagingSeriesDto[];
  throughput: MessagingSeriesDto[];
  lag: MessagingSeriesDto[];
  recentErrors: MessagingErrorDto[];
  recentMessages: SectionDto<MessageRowDto[]>;
  retry: { retried: number; recovered: number; deadLettered: number } | null;
}

export interface MessagingMessagesDto {
  messages: SectionDto<MessageRowDto[]>;
  examined: number;
  truncated: boolean;
}

export interface MessagingRetriesDto {
  retrying: SectionDto<MessageRowDto[]>;
  stats: {
    retryingNow: number | null;
    retriedToday: number | null;
    recoveredToday: number | null;
    deadLetteredToday: number | null;
  };
  policy: {
    maxAttempts: number;
    backoff: string;
    initialDelayMs: number;
    maxDelayMs: number;
  };
  retryEnabled: boolean;
}

export interface MessagingDeadLetterDto {
  items: SectionDto<MessageRowDto[]>;
  total: number | null;
  addedToday: number | null;
  oldestSec: number | null;
  bySource: { channel: string; count: number }[];
  settings: MessagingSettingsDto;
}

export interface MessagingErrorDto {
  at: string;
  kind: MessagingErrorKind;
  channel: string;
  queue: string;
  messageId: string;
  attempt: number;
  maxAttempts: number;
  final: boolean;
  code: string | null;
  message: string;
  correlationId: string | null;
}

export interface MessagingErrorsDto {
  counts: Record<MessagingErrorKind, number> | null;
  byStage: { publish: number | null; consume: number | null };
  items: SectionDto<MessagingErrorDto[]>;
}

export interface MessagingEventDto {
  id: string;
  at: string;
  type: MessagingEventType;
  severity: 'info' | 'warning' | 'critical' | 'success';
  message: string;
  runtime: string | null;
  tab: string | null;
  target: string | null;
}

export interface MessagingOperationDto {
  id: string;
  at: string;
  action: MessagingOperationAction;
  target: string;
  result: 'success' | 'failed';
  detail: string | null;
  durationMs: number;
  actor: string | null;
  ip: string | null;
  error: string | null;
}

export interface MessagingBrokerDto {
  broker: SectionDto<BrokerInfo>;
}

export interface MessagingConfigDto {
  items: {
    key: string;
    value: string | number | boolean | null;
    sensitive?: boolean;
    group: string;
  }[];
}

export interface MessagingTestDto {
  ok: boolean;
  steps: { step: BrokerTestStep; ok: boolean; ms: number | null; error: string | null }[];
  totalMs: number;
  roundTripMs: number | null;
  failedStep: BrokerTestStep | null;
}

export interface DomainEventCatalogRowDto {
  type: string;
  dotName: string;
  module: string;
  moduleDisplayName: string;
  subscribedHandlers: number;
}

export interface DomainEventHandlerRowDto {
  id: string;
  module: string;
  eventPattern: string;
  criticality: 'required' | 'optional';
  description: string | null;
  registeredAt: string;
  invokedCount: number;
  succeededCount: number;
  failedCount: number;
  lastInvokedAt: string | null;
  lastErrorAt: string | null;
  lastErrorMessage: string | null;
}

export interface DomainEventRecentDispatchDto {
  id: string;
  type: string;
  dotName: string;
  version: number;
  sourceModule: string;
  occurredAt: string;
  requestId: string | null;
  correlationId: string | null;
  matchedHandlers: number;
  succeededCount: number;
  failedRequiredCount: number;
  failedOptionalCount: number;
}

export interface MessagingDomainEventsDto {
  policy: {
    canonicalFormat: 'PascalCase';
    aliasFormat: 'dot.snake_case';
    examples: readonly string[];
    maxPayloadBytes: number;
    maxPayloadDepth: number;
    blockOrmEntities: true;
    blockSecrets: true;
  };
  stats: {
    catalogCount: number;
    handlerCount: number;
    totalPublished: number;
    totalHandlerInvocations: number;
    totalRequiredFailures: number;
    totalOptionalFailures: number;
  };
  catalog: DomainEventCatalogRowDto[];
  handlers: DomainEventHandlerRowDto[];
  recentDispatches: DomainEventRecentDispatchDto[];
}

export interface ListMessagesParams {
  queue?: string;
  channel?: string;
  status?: MessageStatus;
  producer?: string;
  search?: string;
  count?: number;
}

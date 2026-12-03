export type LogsRange = '15m' | '1h' | '6h' | '24h' | '7d';
export type LogWindowKey = '5m' | '15m' | '1h' | '6h' | '24h' | '7d';

export type LogEntryLevel = 'verbose' | 'debug' | 'info' | 'warn' | 'error' | 'fatal';

export type OverrideLevel = 'VERBOSE' | 'DEBUG' | 'INFO' | 'WARN' | 'ERROR';
export const LEVEL_DURATIONS_MIN = [15, 30, 60, 120] as const;
export type LevelDurationMin = (typeof LEVEL_DURATIONS_MIN)[number] | null;

export type ExportFormat = 'json' | 'csv' | 'ndjson';

export type AuditDomain =
  | 'cache'
  | 'storage'
  | 'queue'
  | 'messaging'
  | 'scheduler'
  | 'jobs'
  | 'database'
  | 'runtime'
  | 'logs';

export type SpanCategory = 'api' | 'db' | 'http' | 'job' | 'usecase' | 'internal';
export type RecordedSpanKind = 'server' | 'client' | 'producer' | 'consumer' | 'internal';
export type RecordedSpanStatus = 'ok' | 'error' | 'unset';

export interface TraceSpanDto {
  readonly traceId: string;
  readonly spanId: string;
  readonly parentSpanId: string | null;
  readonly name: string;
  readonly category: SpanCategory;
  readonly kind: RecordedSpanKind;
  readonly runtime: string;
  readonly service: string;
  readonly startTimeMs: number;
  readonly endTimeMs: number;
  readonly durationMs: number;
  readonly status: RecordedSpanStatus;
  readonly statusMessage: string | null;
  readonly attributes: Record<string, string | number | boolean>;
}

export interface RecentTraceSummaryDto {
  readonly traceId: string;
  readonly rootName: string;
  readonly runtime: string;
  readonly service: string;
  readonly status: 'ok' | 'error';
  readonly durationMs: number;
  readonly spanCount: number;
  readonly startedAt: string;
}

export interface TracingConfigStatsDto {
  readonly enabled: boolean;
  readonly serviceName: string;
  readonly runtime: string;
  readonly exporter: string;
  readonly otlpEndpoint: string | null;
  readonly sampler: string;
  readonly samplingRatio: number;
  readonly ignoreRoutes: readonly string[];
  readonly consoleBufferEnabled: boolean;
  readonly consoleBufferMax: number;
  readonly bufferedSpans: number;
  readonly exportedSpans: number;
  readonly droppedSpans: number;
}

export interface LogSinkStatsDto {
  enabled: boolean;
  driver: string;
  endpoint: string | null;
  batchSize: number;
  flushMs: number;
  indexPrefix: string;
  sent: number;
  dropped: number;
  lastSuccessAt: string | null;
  lastErrorAt: string | null;
  lastError: string | null;
}

export type LogMetadataValue =
  | string
  | number
  | boolean
  | null
  | LogMetadataValue[]
  | LogMetadata;

export interface LogMetadata {
  [key: string]: LogMetadataValue;
}

export interface LogRowDto {
  id: string;
  at: string;
  level: LogEntryLevel;
  service: string | null;
  runtime: string | null;
  instance: string | null;
  module: string | null;
  action: string | null;
  message: string;
  correlationId: string | null;
  requestId: string | null;
  traceId: string | null;
  jobId: string | null;
  jobType: string | null;
  messageId: string | null;
  executionId: string | null;
  userId: string | null;
  route: string | null;
  errorType: string | null;
  errorCode: string | null;
  durationMs: number | null;
  slowRequest: boolean;
  status: number | null;
  fingerprint: string | null;
  hasStack: boolean;
  hasMetadata: boolean;
}

export interface LogCoverageDto {
  runtime: string;
  entries: number;
  capacity: number;
  oldestAt: string | null;
}

export type ResolvedIdKind = 'request' | 'job' | 'execution' | 'correlation' | 'trace' | 'log';

export interface ResolvedIdDto {
  id: string;
  kinds: ResolvedIdKind[];
  queue: string | null;
}

export interface LogSearchDto {
  items: LogRowDto[];
  nextCursor: string | null;
  scanned: number;
  matched: number;
  coverage: LogCoverageDto[];
  resolved: ResolvedIdDto | null;
}

export interface LogTailDto {
  items: LogRowDto[];
  more: boolean;
  latestCursor: string | null;
}

export interface LogSearchParams {
  q?: string | null;
  level?: string | null;
  runtime?: string | null;
  service?: string | null;
  module?: string | null;
  action?: string | null;
  correlationId?: string | null;
  requestId?: string | null;
  traceId?: string | null;
  jobId?: string | null;
  messageId?: string | null;
  executionId?: string | null;
  userId?: string | null;
  id?: string | null;
  status?: string | null;
  endpoint?: string | null;
  errorType?: string | null;
  instance?: string | null;
  fingerprint?: string | null;
  slowOnly?: boolean;
  window?: LogWindowKey | null;
  from?: string | null;
  to?: string | null;
  cursor?: string | null;
  limit?: number;
}

export interface LogTailParams extends Omit<LogSearchParams, 'cursor'> {
  after?: string | null;
}

export interface SlowRequestItemDto {
  id: string;
  at: string;
  method: string | null;
  route: string | null;
  status: number | null;
  durationMs: number | null;
  requestId: string | null;
  traceId: string | null;
  correlationId: string | null;
  runtime: string | null;
}

export interface SlowRequestsDto {
  available: boolean;
  thresholdMs: number;
  items: SlowRequestItemDto[];
}

export type LogDependencyKind = 'database' | 'cache' | 'storage' | 'messaging' | 'http';

export interface LogLinksDto {
  request: {
    id: string;
    method: string | null;
    route: string | null;
    status: number | null;
  } | null;
  job: { id: string; queue: string | null; type: string | null } | null;
  execution: { id: string; taskId: string | null } | null;
  message: { id: string } | null;
  correlationId: string | null;
  traceId: string | null;
  dependency: LogDependencyKind | null;
}

export interface LogDetailDto extends LogRowDto {
  stack: string | null;
  metadata: LogMetadata | null;
  detailsHidden: boolean;
  links: LogLinksDto;
  before: LogRowDto[];
  after: LogRowDto[];
  group: {
    fingerprint: string;
    count: number;
    firstSeen: string | null;
  } | null;
}

export interface LogIssueDto {
  key: string;
  severity: 'info' | 'warning' | 'critical' | 'ok';
  params: Record<string, string | number>;
  target:
    | { kind: 'explorer'; query: Record<string, string> }
    | { kind: 'error'; fingerprint: string }
    | { kind: 'config' }
    | null;
}

export interface LogsBackendDto {
  bufferSize: number;
  consoleFormat: 'json' | 'text';
}

export interface LogsKpisDto {
  logsPerMin: number | null;
  errors: number | null;
  warnings: number | null;
  fatal: number | null;
  errorRatePercent: number | null;
  uniqueErrors: number;
  dropped: number | null;
}

export interface LogSourceDto {
  runtime: string;
  perMin: number | null;
  errors: number;
  warnings: number;
  instances: number;
}

export interface LogModuleDto {
  module: string;
  total: number;
  errors: number;
}

export interface LogLevelShareDto {
  level: LogEntryLevel;
  count: number;
  percent: number | null;
}

export interface ErrorGroupRowDto {
  fingerprint: string;
  errorType: string | null;
  template: string;
  module: string | null;
  frame: string | null;
  count: number;
  total: number;
  firstSeen: string | null;
  lastSeen: string | null;
  trend: 'up' | 'down' | 'flat' | 'new';
  changePercent: number | null;
  isNew: boolean;
  spiking: boolean;
  runtimes: string[];
  jobTypes: string[];
  routes: string[];
  spark: number[];
}

export interface ErrorGroupsDto {
  items: ErrorGroupRowDto[];
  otherCount: number;
}

export interface CountShareDto {
  name: string;
  count: number;
}

export interface ErrorGroupDetailDto extends ErrorGroupRowDto {
  series: { t: string; count: number }[];
  baselinePerMin: number | null;
  currentPerMin: number | null;
  affected: { runtimes: CountShareDto[]; jobTypes: CountShareDto[]; routes: CountShareDto[] };
  samples: LogRowDto[];
  nearestStart: { runtime: string; minutesBefore: number } | null;
  dependency: LogLinksDto['dependency'];
}

export interface LogsSeriesPointDto {
  t: string;
  debug: number;
  info: number;
  warn: number;
  error: number;
  fatal: number;
}

export interface LogsSeriesDto {
  bucketSec: number;
  points: LogsSeriesPointDto[];
  spike: { at: string; beforePerMin: number; afterPerMin: number } | null;
}

export interface AuditEventDto {
  id: string;
  at: string;
  domain: AuditDomain;
  action: string;
  target: string | null;
  result: 'success' | 'failed';
  actor: string | null;
  ip: string | null;
  detail: string | null;
  error: string | null;
  durationMs: number | null;
}

export interface AuditListDto {
  items: AuditEventDto[];
  nextCursor: string | null;
  total: number;
  domains: { domain: AuditDomain; entries: number; oldestAt: string | null }[];
}

export interface AuditListParams {
  window?: LogWindowKey | null;
  domain?: AuditDomain | null;
  result?: 'success' | 'failed' | null;
  q?: string | null;
  cursor?: string | null;
  limit?: number;
}

export interface LevelStateDto {
  runtime: string;
  running: boolean;
  instances: {
    instance: string;
    level: string;
    baseLevel: string;
    dropped: number;
    written: number;
    lastSuccessAt: string | null;
    lastError: string | null;
  }[];
  override: {
    level: string;
    previous: string;
    until: string | null;
    modules: string[];
  } | null;
}

export interface SetLogLevelInput {
  runtime: string;
  level: OverrideLevel;
  durationMin: LevelDurationMin;
  modules: string[];
}

export interface LogsOverviewDto {
  status: 'streaming' | 'idle' | 'degraded' | 'unavailable';
  lastIngestAt: string | null;
  kpis: LogsKpisDto;
  levels: LogLevelShareDto[];
  sources: LogSourceDto[];
  modules: LogModuleDto[];
  issues: LogIssueDto[];
  topErrors: ErrorGroupRowDto[];
  recentAudit: AuditEventDto[];
  levelsActive: { runtime: string; level: string; modules: string[] }[];
}

export interface TraceEventDto {
  at: string;
  component: string;
  level: 'info' | 'warn' | 'error';
  label: string;
  detail: string | null;
  module: string | null;
  logId: string | null;
  link: { kind: 'request' | 'job' | 'execution'; id: string; queue?: string | null } | null;
}

export interface TraceNodeDto {
  component: string;
  label: string;
  status: 'ok' | 'error';
  events: number;
  firstAt: string;
  link: TraceEventDto['link'];
}

export interface TraceDto {
  id: string;
  resolvedFrom: ResolvedIdKind[];
  correlationId: string | null;
  traceId: string | null;
  durationMs: number | null;
  status: 'failed' | 'ok' | 'running' | 'unknown';
  services: string[];
  counts: { logs: number; errors: number; jobs: number; requests: number };
  root: { label: string; at: string } | null;
  failurePoint: {
    component: string;
    label: string;
    errorType: string | null;
    logId: string | null;
  } | null;
  flow: TraceNodeDto[];
  events: TraceEventDto[];
  spans: TraceSpanDto[];
  truncated: boolean;
}

export interface LogsReportTotalsDto {
  logs: number | null;
  errors: number | null;
  warnings: number | null;
  fatal: number | null;
  uniqueErrors: number;
  peakPerMin: number | null;
  topError: { fingerprint: string; label: string; count: number } | null;
  topErrorSource: { runtime: string; count: number } | null;
}

export interface LogsReportDto {
  current: LogsReportTotalsDto;
  previous: LogsReportTotalsDto;
  available: boolean;
}

export interface LogsConfigDto {
  backend: LogsBackendDto;
  serviceName: string;
  slowRequestMs: number;
  environment: string;
  runtimes: LevelStateDto[];
  buffers: LogCoverageDto[];
  retention: { key: string; value: string | number }[];
  redaction: { keys: string[]; patterns: string[] };
  requestBody: { enabled: boolean; allowlist: string[]; maxBytes: number };
  sink: LogSinkStatsDto;
  tracing: TracingConfigStatsDto | null;
  permissions: {
    levelChange: boolean;
    levelPermanent: boolean;
    export: boolean;
    exportMax: number;
    details: boolean;
    audit: boolean;
  };
  rules: Record<string, number>;
  modules: string[];
}

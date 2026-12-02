import type { Availability } from '@core/ui/blocks';

export type CacheRange = '15m' | '1h' | '6h' | '24h';
export type CacheMetric = 'hitRate' | 'reads' | 'operations' | 'memory' | 'keys' | 'evictions';
export type CacheSeverity = 'warning' | 'critical' | 'info';
export type CacheHealthStatus = 'healthy' | 'degraded' | 'unavailable' | 'reconnecting' | 'unknown';
export type CacheConnectionState =
  | 'connected'
  | 'connecting'
  | 'reconnecting'
  | 'disconnected'
  | 'disabled';

export type CacheCapability =
  | 'serverInfo'
  | 'namespaces'
  | 'scan'
  | 'keyDetail'
  | 'valuePreview'
  | 'memoryUsage'
  | 'clients'
  | 'evictions'
  | 'deleteKey'
  | 'clearNamespace'
  | 'flush';

export type TtlBucketId = 'lt1m' | '1to10m' | '10to60m' | '1to24h' | 'gt24h' | 'none';
export const TTL_BUCKETS: readonly TtlBucketId[] = [
  'lt1m',
  '1to10m',
  '10to60m',
  '1to24h',
  'gt24h',
  'none',
];

export type CacheErrorKind = 'connection' | 'timeout' | 'command' | 'oom' | 'serialization';

export type SectionDto<T> = Availability<T>;

export type ValueSample =
  | { kind: 'json'; value: unknown; truncated: boolean }
  | { kind: 'text'; value: string; truncated: boolean }
  | { kind: 'entries'; value: unknown; truncated: boolean; total: number | null };

export interface CacheDegradedStatus {
  degraded: boolean;
  consecutiveFailures: number;
  bypassedCount: number;
  openedAt: string | null;
  cooldownUntil: string | null;
  lastErrorKind: string | null;
  lastErrorMessage: string | null;
}

export interface RedisHaOverviewDto {
  mode: 'standalone' | 'sentinel' | 'cluster';
  state: string;
  ready: boolean;
  endpoints: string[];
  currentPrimary: string | null;
  masterName: string | null;
  reconnectCount: number;
  failoverCount: number;
  lastFailoverAt: string | null;
  lastSwitchReason: string | null;
  lastError: string | null;
  timeouts: {
    connectTimeoutMs: number;
    commandTimeoutMs: number;
  };
  degraded: CacheDegradedStatus;
}

export interface HotKeyDto {
  key: string;
  namespace: string;
  hits: number;
  rpm: number;
  sharePercent: number;
  lastAccessedAt: string;
  hot: boolean;
}

export interface CacheReasonDto {
  code: string;
  message: string;
}

export interface CacheAlertDto {
  id: string;
  rule: string;
  severity: CacheSeverity;
  title: string;
  message: string;
  since: string;
  tab: string;
  namespace: string | null;
}

export interface CacheHealthDto {
  status: CacheHealthStatus;
  reasons: CacheReasonDto[];
  state: CacheConnectionState;
  lastSuccessAt: string | null;
  pingMs: number | null;
}

export interface HitRateContextDto {
  currentPercent: number | null;
  baselinePercent: number | null;
  changePoints: number | null;
  reads: number | null;
  status: 'normal' | 'low' | 'insufficient';
}

export interface ServerMemoryDto {
  usedBytes: number | null;
  peakBytes: number | null;
  maxBytes: number | null;
  policy: string | null;
  fragmentationRatio: number | null;
}

export interface CacheMemoryKpiDto {
  cacheBytes: number | null;
  limitBytes: number | null;
  limitSource: 'maxmemory' | 'config' | null;
  percent: number | null;
}

export interface CacheKpisDto {
  hitRatePercent: number | null;
  missRatePercent: number | null;
  hits: number | null;
  misses: number | null;
  opsPerSec: number | null;
  errors: number;
  keys: number | null;
  keysTruncated: boolean;
  memory: CacheMemoryKpiDto;
  evictionsPerMin: number | null;
  evictedInRange: number | null;
  expiredPerMin: number | null;
  connections: number | null;
  serverOpsPerSec: number | null;
}

export interface KeyspaceSummaryDto {
  at: string;
  totalKeys: number;
  scannedKeys: number;
  truncated: boolean;
  persistent: number;
  expiring: number;
  avgTtlMs: number | null;
  expiringNext60s: number;
  ttlDistribution: Record<TtlBucketId, number>;
}

export interface NamespaceRowDto {
  name: string;
  keys: number;
  bytes: number;
  persistent: number;
  avgTtlMs: number | null;
  expiringSoon: number;
  session: boolean;
  sensitive: boolean;
}

export interface CacheReportDto {
  hits: number | null;
  misses: number | null;
  hitRatePercent: number | null;
  errors: number;
  peakMemoryBytes: number | null;
  evictions: number | null;
  expired: number | null;
  peakKeys: number | null;
}

export interface CacheSettingsDto {
  actionsEnabled: boolean;
  flushEnabled: boolean;
  largeKeyBytes: number;
  expirySpikeKeys: number;
  hitRateWarnPercent: number;
  hotKeyWarnRpm?: number;
}

export interface CacheOverviewDto {
  range: CacheRange;
  driver: string;
  environment: string;
  capabilities: CacheCapability[];
  health: CacheHealthDto;
  ha?: RedisHaOverviewDto;
  kpis: CacheKpisDto;
  hitRate: HitRateContextDto;
  alerts: CacheAlertDto[];
  keyspace: KeyspaceSummaryDto | null;
  topNamespaces: NamespaceRowDto[];
  server: SectionDto<ServerMemoryDto>;
  largestNamespace: { name: string; bytes: number } | null;
  report: { today: CacheReportDto; yesterday: CacheReportDto };
  settings: CacheSettingsDto;
}

export interface CacheMetricsDto {
  unit: string;
  series: Array<{
    id: string;
    label: string;
    unit: string;
    points: Array<{ t: number; value: number }>;
  }>;
  serverWide: boolean;
}

export interface CacheNamespacesDto {
  keyspace: KeyspaceSummaryDto | null;
  namespaces: NamespaceRowDto[];
  depth: number;
}

export interface LargeKeyDto {
  key: string;
  namespace: string;
  bytes: number;
  type: string | null;
  ttlMs: number | null;
  large: boolean;
}

export interface NamespaceDetailDto {
  namespace: NamespaceRowDto;
  largestKeys: LargeKeyDto[];
  actionsEnabled: boolean;
}

export interface KeyRowDto {
  key: string;
  namespace: string;
  type: string | null;
  bytes: number | null;
  ttlMs: number | null;
}

export interface CacheKeysDto {
  keys: SectionDto<KeyRowDto[]>;
  cursor: string;
  done: boolean;
  examined: number;
}

export interface KeyDetailDto {
  key: string;
  fullKey: string;
  namespace: string;
  type: string;
  ttlMs: number | null;
  bytes: number | null;
  encoding: string | null;
  length: number | null;
  large: boolean;
  value:
    | { state: 'shown'; sample: ValueSample; redacted: boolean }
    | { state: 'hidden'; reason: 'disabled' | 'sensitive' | 'unsupported' };
  actionsEnabled: boolean;
}

export interface CacheMemoryDto {
  largestKeys: LargeKeyDto[];
  largeKeyBytes: number;
  hotKeys?: HotKeyDto[];
  hotKeyWarnRpm?: number;
  hotKeyWindowSec?: number;
}

export interface CacheClientDto {
  id: string;
  name: string;
  runtime: string | null;
  bull: boolean;
  addr: string | null;
  ageSec: number | null;
  idleSec: number | null;
  command: string | null;
  blocked: boolean;
}

export interface CacheClientsDto {
  clients: SectionDto<CacheClientDto[]>;
  byRuntime: Array<{ runtime: string; connections: number; blocked: number; bull: number }>;
  server: SectionDto<{
    connectedClients: number | null;
    maxClients: number | null;
    percent: number | null;
    blockedClients: number | null;
    rejectedConnections: number | null;
  }>;
}

export interface CacheErrorRecordDto {
  at: string;
  kind: CacheErrorKind;
  operation: string;
  namespace: string;
  message: string;
  runtime: string | null;
  correlationId: string | null;
}

export interface CacheErrorsDto {
  counts: Record<CacheErrorKind, number>;
  items: CacheErrorRecordDto[];
}

export interface FlushImpactDto {
  environment: string;
  keys: number | null;
  bytes: number | null;
  truncated: boolean;
  sessionKeys: number;
  sessionNamespaces: string[];
}

export interface CacheConfigDto {
  items: Array<{
    key: string;
    value: string | number | boolean | null;
    sensitive?: boolean;
    group: string;
  }>;
}

export interface PingResultDto {
  ok: boolean;
  latencyMs: number | null;
  error: string | null;
  state: string;
  at: string;
}

export interface ScanKeysParams {
  match?: string;
  type?: string;
  ttl?: 'any' | 'persistent' | 'expiring' | 'lt1m';
  namespace?: string;
  cursor?: string;
  count?: number;
}

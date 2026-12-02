export type TrafficRange = '5m' | '15m' | '1h' | '6h' | '24h' | '7d';
export type EndpointSort = 'traffic' | 'latency' | 'p95' | 'errors';
export type EndpointStatus =
  | 'healthy'
  | 'slow'
  | 'high_error'
  | 'failing'
  | 'idle'
  | 'low_traffic';
export type StatusClass = '2xx' | '3xx' | '4xx' | '5xx';
export type TimeseriesMetric = 'requests' | 'latency' | 'errors' | 'status';

export interface TrafficFilterParams {
  range: string;
  includeInternal?: boolean;
  method?: string;
  routeId?: string;
}

export interface TrafficRouteDto {
  id: string;
  method: string;
  route: string;
  module: string;
  internal: boolean;
}

export interface ReasonDto {
  code: string;
  message: string;
}

export interface TrafficStatsDto {
  requests: number;
  requestsPerSecond: number;
  avgLatencyMs: number | null;
  p50LatencyMs: number | null;
  p95LatencyMs: number | null;
  p99LatencyMs: number | null;
  clientErrors: number;
  serverErrors: number;
  errorRatePercent: number;
  clientErrorRatePercent: number;
}

export interface TrafficComparisonDto {
  requestsPercent: number | null;
  p95Percent: number | null;
  errorRateDelta: number | null;
}

export interface StatusCountDto {
  status: number;
  count: number;
}

export interface StatusClassDto {
  class: StatusClass;
  count: number;
  percent: number;
}

export interface TrafficSettingsDto {
  endpointP95WarnMs: number;
  errorRateWarnPercent: number;
  errorRateCritPercent: number;
}

export interface TrafficSummaryDto {
  stats: TrafficStatsDto;
  comparison: TrafficComparisonDto;
  requestsToday: number | null;
  hasTraffic: boolean;
  statusClasses: StatusClassDto[];
  topStatuses: StatusCountDto[];
  settings: TrafficSettingsDto;
}

export interface SeriesPointDto {
  t: number;
  value: number;
}

export interface TrafficTimeseriesDto {
  metric: TimeseriesMetric;
  stepSec: number;
  unit: 'rps' | 'ms' | 'percent';
  series: Array<{ id: string; points: SeriesPointDto[] }>;
  current: number | null;
  average: number | null;
  peak: number | null;
  peakAt: number | null;
}

export interface EndpointRowDto extends TrafficRouteDto {
  stats: TrafficStatsDto;
  status: EndpointStatus;
  reasons: ReasonDto[];
}

export interface EndpointDetailDto extends EndpointRowDto {
  range: string;
  comparison: TrafficComparisonDto;
  requestsToday: number | null;
  topStatuses: StatusCountDto[];
}

export interface ErrorTopRouteDto {
  routeId: string;
  method: string;
  route: string;
  clientErrors: number;
  serverErrors: number;
}

export interface ErrorAnalysisDto {
  stats: TrafficStatsDto;
  topRoutes: ErrorTopRouteDto[];
  topStatuses: StatusCountDto[];
}

export type ProblemKind =
  | 'trafficSpike'
  | 'errorSpike'
  | 'latency'
  | 'endpoint.slow'
  | 'endpoint.high_error'
  | 'endpoint.failing';

export interface TrafficProblemDto {
  kind: ProblemKind;
  severity: 'warning' | 'critical';
  title: string;
  message: string;
  routeId: string | null;
  since: string | null;
}

export interface SecurityTrafficDto {
  status: 401 | 403 | 429;
  count: number;
  topRoute: { method: string; route: string } | null;
}

export interface TrafficSummary24hDto {
  total: number;
  successful: number;
  clientErrors: number;
  serverErrors: number;
  peak: { at: string; requestsPerSecond: number } | null;
  slowest: { from: string; to: string; p95LatencyMs: number } | null;
}

export interface TrafficInsightsDto {
  problems: TrafficProblemDto[];
  security: SecurityTrafficDto[];
  rateLimit: { configured: boolean; mode: string; message: string };
  last24h: TrafficSummary24hDto;
}

export interface GatewayConsistencyCheckDto {
  id: string;
  status: 'pass' | 'warn' | 'fail';
  message: string;
  details?: Record<string, unknown>;
}

export interface GatewayServiceDomainDto {
  domain: string;
  serviceName: string;
  upstreamDefault: string;
  prefixes: readonly string[];
  stripPrefix: boolean;
  stability: 'v1-stable';
  description: string;
}

export interface TrafficGatewayConfigDto {
  status: 'ok' | 'warn' | 'fail';
  proxy: {
    trustMode: string;
    trustedCidrs: readonly string[];
    maxHops: number;
    ipHeaders: readonly string[];
    forwardedPrefixHeader: string;
  };
  timeouts: {
    lbConnectTimeoutMs: number;
    lbSendTimeoutMs: number;
    lbReadTimeoutMs: number;
    lbKeepAliveTimeoutMs: number;
    apiConnectionTimeoutMs: number;
    apiRequestTimeoutMs: number;
    apiKeepAliveTimeoutMs: number;
    apiHeadersTimeoutMs: number;
  };
  bodyLimits: {
    gatewayMaxBodySizeBytes: number;
    apiMaxBodySizeBytes: number;
    apiJsonBodyLimitBytes: number;
    maxParamLength: number;
  };
  rateLimit: {
    layerMode: string;
    gatewaySourceHeader: string;
    gatewaySourceValue: string;
    skipBackendIpWhenEdgeApplied: boolean;
    alwaysEnforceIpRoutes: readonly string[];
    gatewayEdgeRps: number;
    gatewayEdgeBurst: number;
    backendDefaultRule: {
      windowSeconds: number;
      maxRequestsPerIp: number;
      maxRequestsPerUser: number;
      maxRequestsPerApi: number;
    } | null;
    distributedStoreReady: boolean;
  };
  gateway: {
    vendor: string;
    sharedSecretHeader: string;
    sharedSecretConfigured: boolean;
    strictConsistencyCheck: boolean;
  };
  checks: readonly GatewayConsistencyCheckDto[];
  serviceRouting: {
    apiPrefix: string;
    valid: boolean;
    collisions: readonly { prefix: string; domains: readonly string[] }[];
    domains: readonly GatewayServiceDomainDto[];
  };
}

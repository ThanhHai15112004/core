export type HttpClientOpsHealthStatus = 'healthy' | 'warning' | 'error' | 'idle';

export type CircuitBreakerState = 'CLOSED' | 'OPEN' | 'HALF_OPEN';

export type HttpMethod = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE' | 'HEAD' | 'OPTIONS';

export type RetryStormSeverity = 'warning' | 'critical';

export interface HttpRetryPolicyDto {
  readonly maxRetries: number;
  readonly maxRetriesCap?: number;
  readonly baseDelayMs: number;
  readonly maxDelayMs: number;
  readonly jitter: boolean;
  readonly retryableStatusCodes: readonly number[];
  readonly retryNonIdempotent: boolean;
  readonly respectRetryAfter: boolean;
}

export interface HttpCircuitBreakerPolicyDto {
  readonly enabled: boolean;
  readonly failureThreshold: number;
  readonly failureWindowMs: number;
  readonly resetTimeoutMs: number;
  readonly halfOpenMaxProbes: number;
  readonly halfOpenSuccessThreshold?: number;
}

export interface HttpConcurrencyPolicyDto {
  readonly enabled: boolean;
  readonly maxConcurrent: number;
  readonly maxQueue: number;
  readonly queueTimeoutMs: number;
}

export interface HttpRetryStormPolicyDto {
  readonly retriesPerMinThreshold: number;
  readonly retryRatioPercent: number;
  readonly minRequests: number;
  readonly sheddingEnabled: boolean;
}

export interface HttpServicePolicyDto {
  readonly name: string;
  readonly baseUrl?: string;
  readonly timeoutMs: number;
  readonly defaultHeaders?: Record<string, string>;
  readonly retry: HttpRetryPolicyDto;
  readonly circuitBreaker: HttpCircuitBreakerPolicyDto;
  readonly concurrency: HttpConcurrencyPolicyDto;
}

export interface CircuitBreakerSnapshotDto {
  readonly service: string;
  readonly state: CircuitBreakerState;
  readonly consecutiveFailures: number;
  readonly failuresInWindow: number;
  readonly failureThreshold: number;
  readonly failureWindowMs: number;
  readonly resetTimeoutMs: number;
  readonly openedAt: string | null;
  readonly nextAttemptAt: string | null;
  readonly lastFailureReason: string | null;
  readonly halfOpenInFlight: number;
  readonly halfOpenSuccesses: number;
  readonly halfOpenSuccessThreshold: number;
  readonly totalTrips: number;
}

export interface ConcurrencyLimiterSnapshotDto {
  readonly service: string;
  readonly enabled: boolean;
  readonly inFlight: number;
  readonly maxConcurrent: number;
  readonly queued: number;
  readonly maxQueue: number;
  readonly peakInFlight: number;
  readonly totalRejected: number;
}

export interface RetryStormServiceSnapshotDto {
  readonly service: string;
  readonly active: boolean;
  readonly severity: RetryStormSeverity | null;
  readonly retriesInLastMin: number;
  readonly requestsInLastMin: number;
  readonly retryRatioPercent: number;
  readonly retriesPerMinThreshold: number;
  readonly retryRatioThresholdPercent: number;
  readonly sheddingActive: boolean;
  readonly sheddedRetriesCount: number;
  readonly detectedAt: string | null;
  readonly reason: string | null;
}

export interface RetryStormOverviewSnapshotDto {
  readonly activeStormCount: number;
  readonly totalRetriesInLastMin: number;
  readonly totalSheddedRetries: number;
  readonly policy: HttpRetryStormPolicyDto;
  readonly alerts: readonly RetryStormServiceSnapshotDto[];
}

export interface HttpServiceMetricsSnapshotDto {
  readonly service: string;
  readonly totalRequests: number;
  readonly successRequests: number;
  readonly failedRequests: number;
  readonly retryCount: number;
  readonly timeoutCount: number;
  readonly circuitRejectedCount: number;
  readonly concurrencyRejectedCount: number;
  readonly retryStormSheddedCount: number;
  readonly errorRatePercent: number;
  readonly avgDurationMs: number;
  readonly p95DurationMs: number;
  readonly lastRequestAt: string | null;
  readonly lastStatus: number | null;
  readonly lastError: string | null;
}

export interface HttpClientRecentErrorDto {
  readonly id: string;
  readonly time: string;
  readonly service: string;
  readonly method: HttpMethod;
  readonly url: string;
  readonly status: number | null;
  readonly code: string;
  readonly message: string;
  readonly durationMs: number;
  readonly attempts: number;
  readonly requestId: string | null;
  readonly traceId: string | null;
}

export interface ApiTimeoutRecordDto {
  readonly method: string;
  readonly route: string;
  readonly timeoutMs: number;
  readonly at: string;
}

export interface HttpClientServiceOverviewDto {
  readonly service: string;
  readonly configured: boolean;
  readonly policy: HttpServicePolicyDto;
  readonly metrics: HttpServiceMetricsSnapshotDto;
  readonly circuit: CircuitBreakerSnapshotDto;
  readonly concurrency: ConcurrencyLimiterSnapshotDto;
  readonly retryStorm: RetryStormServiceSnapshotDto;
}

export interface ResilienceQueueProfileDto {
  readonly queue: string;
  readonly defaultTimeoutMs: number;
  readonly defaultAttempts: number;
  readonly defaultBackoff: string;
  readonly defaultBackoffDelayMs: number;
  readonly defaultConcurrency: number;
}

export interface ResilienceLayersSummaryDto {
  readonly api: {
    readonly defaultTimeoutMs: number;
    readonly connectionTimeoutMs: number;
    readonly keepAliveTimeoutMs: number;
    readonly totalTimeouts: number;
    readonly lastTimeoutAt: string | null;
    readonly recentTimeouts: readonly ApiTimeoutRecordDto[];
  };
  readonly database: {
    readonly connectTimeoutMs: number;
    readonly queryTimeoutMs: number;
    readonly transactionTimeoutMs: number;
    readonly retryMax: number;
    readonly retryBaseDelayMs: number;
    readonly retryMaxDelayMs: number;
    readonly retryJitter: boolean;
    readonly timeoutCount: number;
    readonly retryCount: number;
    readonly retryRecoveredCount: number;
    readonly retryExhaustedCount: number;
  };
  readonly queue: {
    readonly brokerTimeoutMs: number;
    readonly defaultExecutionTimeoutMs: number;
    readonly maxAttempts: number;
    readonly maxAttemptsCap: number;
    readonly backoffType: string;
    readonly backoffDelayMs: number;
    readonly backoffJitter: number;
    readonly retryStormPerMin: number;
    readonly profiles: readonly ResilienceQueueProfileDto[];
  };
  readonly provider: {
    readonly defaultTimeoutMs: number;
    readonly maxRetries: number;
    readonly maxRetriesCap: number;
    readonly baseDelayMs: number;
    readonly maxDelayMs: number;
    readonly jitter: boolean;
    readonly circuitBreakerEnabled: boolean;
    readonly concurrencyEnabled: boolean;
    readonly maxConcurrent: number;
    readonly maxQueue: number;
    readonly retryStormPerMin: number;
    readonly retryStormRatioPercent: number;
    readonly retryStormSheddingEnabled: boolean;
    readonly activeRetryStorms: number;
    readonly totalRequests: number;
    readonly retryCount: number;
    readonly timeoutCount: number;
    readonly circuitRejectedCount: number;
    readonly concurrencyRejectedCount: number;
    readonly retryStormSheddedCount: number;
  };
}

export interface HttpClientOpsOverviewDto {
  readonly status: HttpClientOpsHealthStatus;
  readonly totals: {
    readonly serviceCount: number;
    readonly configuredServiceCount: number;
    readonly openCircuits: number;
    readonly halfOpenCircuits: number;
    readonly activeRetryStorms: number;
    readonly totalInFlight: number;
    readonly retriesInLastMin: number;
    readonly totalRequests: number;
    readonly successRequests: number;
    readonly failedRequests: number;
    readonly retryCount: number;
    readonly timeoutCount: number;
    readonly circuitRejectedCount: number;
    readonly concurrencyRejectedCount: number;
    readonly retryStormSheddedCount: number;
    readonly errorRatePercent: number;
    readonly avgDurationMs: number;
    readonly p95DurationMs: number;
  };
  readonly retryStorm: RetryStormOverviewSnapshotDto;
  readonly resilience: ResilienceLayersSummaryDto;
  readonly services: HttpClientServiceOverviewDto[];
  readonly recentErrors: HttpClientRecentErrorDto[];
}

export interface HttpClientConfiguredServiceDto {
  readonly name: string;
  readonly baseUrl: string | null;
  readonly timeoutMs: number;
  readonly maxRetries: number;
  readonly circuitBreakerEnabled: boolean;
  readonly maxConcurrent: number;
  readonly defaultHeaders: Record<string, string>;
}

export interface HttpClientOpsConfigDto {
  readonly defaultTimeoutMs: number;
  readonly retry: {
    readonly maxRetries: number;
    readonly maxRetriesCap: number;
    readonly baseDelayMs: number;
    readonly maxDelayMs: number;
    readonly jitter: boolean;
    readonly respectRetryAfter: boolean;
    readonly retryNonIdempotent: boolean;
  };
  readonly circuitBreaker: {
    readonly enabled: boolean;
    readonly failureThreshold: number;
    readonly failureWindowMs: number;
    readonly resetTimeoutMs: number;
    readonly halfOpenMaxProbes: number;
    readonly halfOpenSuccessThreshold: number;
  };
  readonly concurrency: {
    readonly enabled: boolean;
    readonly maxConcurrent: number;
    readonly maxQueue: number;
    readonly queueTimeoutMs: number;
  };
  readonly retryStorm: {
    readonly retriesPerMinThreshold: number;
    readonly retryRatioPercent: number;
    readonly minRequests: number;
    readonly sheddingEnabled: boolean;
  };
  readonly logging: {
    readonly enabled: boolean;
    readonly maxErrorBodyLength: number;
  };
  readonly opsResetEnabled: boolean;
  readonly configuredServices: readonly HttpClientConfiguredServiceDto[];
}

export interface HttpClientCircuitResetResultDto {
  readonly service: string;
  readonly reset: boolean;
  readonly state: 'CLOSED';
  readonly message: string;
}

export interface HttpClientAllCircuitsResetResultDto {
  readonly resetCount: number;
  readonly message: string;
}

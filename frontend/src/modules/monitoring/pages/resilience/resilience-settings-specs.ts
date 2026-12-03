import type {
  HttpClientOpsConfigDto,
  ResilienceLayersSummaryDto,
} from '../../types/http-client-ops.types';
import type { ResilienceSettingsTabId } from './ResilienceLayersTab';

export type ResilienceSettingKey =
  | 'resilience.api.request_timeout_ms'
  | 'resilience.db.retry_max'
  | 'resilience.db.retry_base_delay_ms'
  | 'resilience.db.retry_max_delay_ms'
  | 'resilience.db.retry_jitter'
  | 'resilience.http.timeout_ms'
  | 'resilience.http.retry_max'
  | 'resilience.http.retry_max_cap'
  | 'resilience.http.retry_base_delay_ms'
  | 'resilience.http.retry_max_delay_ms'
  | 'resilience.http.retry_jitter'
  | 'resilience.http.cb_enabled'
  | 'resilience.http.cb_failure_threshold'
  | 'resilience.http.cb_failure_window_ms'
  | 'resilience.http.cb_reset_timeout_ms'
  | 'resilience.http.cb_half_open_probes'
  | 'resilience.http.cb_half_open_success_threshold'
  | 'resilience.http.concurrency_enabled'
  | 'resilience.http.max_concurrent'
  | 'resilience.http.max_queue'
  | 'resilience.http.queue_timeout_ms'
  | 'resilience.http.retry_storm_per_min'
  | 'resilience.http.retry_storm_ratio_percent'
  | 'resilience.http.retry_storm_min_requests'
  | 'resilience.http.retry_storm_shedding';

export interface ResilienceSettingSpec {
  readonly key: ResilienceSettingKey;
  readonly tab: ResilienceSettingsTabId;
  readonly group:
    | 'apiDynamic'
    | 'dbDynamic'
    | 'httpTimeoutRetry'
    | 'httpCircuitBreaker'
    | 'httpBulkhead'
    | 'httpRetryStorm';
  readonly valueType: 'NUMBER' | 'BOOLEAN';
  readonly min?: number;
  readonly max?: number;
  readonly integerOnly?: boolean;
  readonly defaultValue: number | boolean;
  readonly fallbackValue: (
    config?: HttpClientOpsConfigDto,
    resilience?: ResilienceLayersSummaryDto,
  ) => unknown;
}

export const RESILIENCE_SETTING_SPECS: readonly ResilienceSettingSpec[] = [
  // 1. API Layer (1)
  {
    key: 'resilience.api.request_timeout_ms',
    tab: 'api',
    group: 'apiDynamic',
    valueType: 'NUMBER',
    min: 0,
    max: 600_000,
    integerOnly: true,
    defaultValue: 30_000,
    fallbackValue: (_c, r) => r?.api.defaultTimeoutMs,
  },

  // 2. Database Layer (4)
  {
    key: 'resilience.db.retry_max',
    tab: 'db',
    group: 'dbDynamic',
    valueType: 'NUMBER',
    min: 0,
    max: 5,
    integerOnly: true,
    defaultValue: 2,
    fallbackValue: (_c, r) => r?.database.retryMax,
  },
  {
    key: 'resilience.db.retry_base_delay_ms',
    tab: 'db',
    group: 'dbDynamic',
    valueType: 'NUMBER',
    min: 10,
    max: 10_000,
    integerOnly: true,
    defaultValue: 100,
    fallbackValue: (_c, r) => r?.database.retryBaseDelayMs,
  },
  {
    key: 'resilience.db.retry_max_delay_ms',
    tab: 'db',
    group: 'dbDynamic',
    valueType: 'NUMBER',
    min: 50,
    max: 30_000,
    integerOnly: true,
    defaultValue: 2_000,
    fallbackValue: (_c, r) => r?.database.retryMaxDelayMs,
  },
  {
    key: 'resilience.db.retry_jitter',
    tab: 'db',
    group: 'dbDynamic',
    valueType: 'BOOLEAN',
    defaultValue: true,
    fallbackValue: (_c, r) => r?.database.retryJitter,
  },

  // 3. Provider Timeout & Retry (6)
  {
    key: 'resilience.http.timeout_ms',
    tab: 'circuit-retry',
    group: 'httpTimeoutRetry',
    valueType: 'NUMBER',
    min: 100,
    max: 300_000,
    integerOnly: true,
    defaultValue: 10_000,
    fallbackValue: (c, r) => c?.defaultTimeoutMs ?? r?.provider.defaultTimeoutMs,
  },
  {
    key: 'resilience.http.retry_max',
    tab: 'circuit-retry',
    group: 'httpTimeoutRetry',
    valueType: 'NUMBER',
    min: 0,
    max: 10,
    integerOnly: true,
    defaultValue: 2,
    fallbackValue: (c, r) => c?.retry.maxRetries ?? r?.provider.maxRetries,
  },
  {
    key: 'resilience.http.retry_max_cap',
    tab: 'circuit-retry',
    group: 'httpTimeoutRetry',
    valueType: 'NUMBER',
    min: 1,
    max: 10,
    integerOnly: true,
    defaultValue: 5,
    fallbackValue: (c, r) => c?.retry.maxRetriesCap ?? r?.provider.maxRetriesCap,
  },
  {
    key: 'resilience.http.retry_base_delay_ms',
    tab: 'circuit-retry',
    group: 'httpTimeoutRetry',
    valueType: 'NUMBER',
    min: 10,
    max: 30_000,
    integerOnly: true,
    defaultValue: 250,
    fallbackValue: (c, r) => c?.retry.baseDelayMs ?? r?.provider.baseDelayMs,
  },
  {
    key: 'resilience.http.retry_max_delay_ms',
    tab: 'circuit-retry',
    group: 'httpTimeoutRetry',
    valueType: 'NUMBER',
    min: 100,
    max: 120_000,
    integerOnly: true,
    defaultValue: 5_000,
    fallbackValue: (c, r) => c?.retry.maxDelayMs ?? r?.provider.maxDelayMs,
  },
  {
    key: 'resilience.http.retry_jitter',
    tab: 'circuit-retry',
    group: 'httpTimeoutRetry',
    valueType: 'BOOLEAN',
    defaultValue: true,
    fallbackValue: (c, r) => c?.retry.jitter ?? r?.provider.jitter,
  },

  // 4. Provider Circuit Breaker (6)
  {
    key: 'resilience.http.cb_enabled',
    tab: 'circuit-retry',
    group: 'httpCircuitBreaker',
    valueType: 'BOOLEAN',
    defaultValue: true,
    fallbackValue: (c, r) => c?.circuitBreaker.enabled ?? r?.provider.circuitBreakerEnabled,
  },
  {
    key: 'resilience.http.cb_failure_threshold',
    tab: 'circuit-retry',
    group: 'httpCircuitBreaker',
    valueType: 'NUMBER',
    min: 1,
    max: 100,
    integerOnly: true,
    defaultValue: 5,
    fallbackValue: (c) => c?.circuitBreaker.failureThreshold,
  },
  {
    key: 'resilience.http.cb_failure_window_ms',
    tab: 'circuit-retry',
    group: 'httpCircuitBreaker',
    valueType: 'NUMBER',
    min: 1_000,
    max: 600_000,
    integerOnly: true,
    defaultValue: 60_000,
    fallbackValue: (c) => c?.circuitBreaker.failureWindowMs,
  },
  {
    key: 'resilience.http.cb_reset_timeout_ms',
    tab: 'circuit-retry',
    group: 'httpCircuitBreaker',
    valueType: 'NUMBER',
    min: 1_000,
    max: 600_000,
    integerOnly: true,
    defaultValue: 30_000,
    fallbackValue: (c) => c?.circuitBreaker.resetTimeoutMs,
  },
  {
    key: 'resilience.http.cb_half_open_probes',
    tab: 'circuit-retry',
    group: 'httpCircuitBreaker',
    valueType: 'NUMBER',
    min: 1,
    max: 20,
    integerOnly: true,
    defaultValue: 1,
    fallbackValue: (c) => c?.circuitBreaker.halfOpenMaxProbes,
  },
  {
    key: 'resilience.http.cb_half_open_success_threshold',
    tab: 'circuit-retry',
    group: 'httpCircuitBreaker',
    valueType: 'NUMBER',
    min: 1,
    max: 20,
    integerOnly: true,
    defaultValue: 1,
    fallbackValue: (c) => c?.circuitBreaker.halfOpenSuccessThreshold,
  },

  // 5. Provider Bulkhead (4)
  {
    key: 'resilience.http.concurrency_enabled',
    tab: 'bulkhead-storm',
    group: 'httpBulkhead',
    valueType: 'BOOLEAN',
    defaultValue: true,
    fallbackValue: (c, r) => c?.concurrency.enabled ?? r?.provider.concurrencyEnabled,
  },
  {
    key: 'resilience.http.max_concurrent',
    tab: 'bulkhead-storm',
    group: 'httpBulkhead',
    valueType: 'NUMBER',
    min: 1,
    max: 1_000,
    integerOnly: true,
    defaultValue: 20,
    fallbackValue: (c, r) => c?.concurrency.maxConcurrent ?? r?.provider.maxConcurrent,
  },
  {
    key: 'resilience.http.max_queue',
    tab: 'bulkhead-storm',
    group: 'httpBulkhead',
    valueType: 'NUMBER',
    min: 0,
    max: 1_000,
    integerOnly: true,
    defaultValue: 0,
    fallbackValue: (c, r) => c?.concurrency.maxQueue ?? r?.provider.maxQueue,
  },
  {
    key: 'resilience.http.queue_timeout_ms',
    tab: 'bulkhead-storm',
    group: 'httpBulkhead',
    valueType: 'NUMBER',
    min: 50,
    max: 60_000,
    integerOnly: true,
    defaultValue: 2_000,
    fallbackValue: (c) => c?.concurrency.queueTimeoutMs,
  },

  // 6. Provider Retry Storm (4)
  {
    key: 'resilience.http.retry_storm_per_min',
    tab: 'bulkhead-storm',
    group: 'httpRetryStorm',
    valueType: 'NUMBER',
    min: 5,
    max: 100_000,
    integerOnly: true,
    defaultValue: 60,
    fallbackValue: (c, r) => c?.retryStorm.retriesPerMinThreshold ?? r?.provider.retryStormPerMin,
  },
  {
    key: 'resilience.http.retry_storm_ratio_percent',
    tab: 'bulkhead-storm',
    group: 'httpRetryStorm',
    valueType: 'NUMBER',
    min: 5,
    max: 100,
    integerOnly: true,
    defaultValue: 25,
    fallbackValue: (c, r) =>
      c?.retryStorm.retryRatioPercent ?? r?.provider.retryStormRatioPercent,
  },
  {
    key: 'resilience.http.retry_storm_min_requests',
    tab: 'bulkhead-storm',
    group: 'httpRetryStorm',
    valueType: 'NUMBER',
    min: 5,
    max: 10_000,
    integerOnly: true,
    defaultValue: 20,
    fallbackValue: (c) => c?.retryStorm.minRequests,
  },
  {
    key: 'resilience.http.retry_storm_shedding',
    tab: 'bulkhead-storm',
    group: 'httpRetryStorm',
    valueType: 'BOOLEAN',
    defaultValue: true,
    fallbackValue: (c, r) =>
      c?.retryStorm.sheddingEnabled ?? r?.provider.retryStormSheddingEnabled,
  },
];

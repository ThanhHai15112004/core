import { describe, expect, it } from 'vitest';
import type {
  CircuitBreakerState,
  HttpClientServiceOverviewDto,
} from '../../types/http-client-ops.types';
import {
  bulkheadUsagePercent,
  circuitStateTone,
  errorRateTone,
  healthStatusTone,
  httpStatusTone,
  isMaskedHeaderValue,
  retryStormTone,
  sortServicesByRisk,
} from './resilience-format';

function makeService(
  name: string,
  opts: {
    state?: CircuitBreakerState;
    storm?: boolean;
    errorRatePercent?: number;
    p95DurationMs?: number;
  } = {},
): HttpClientServiceOverviewDto {
  const state = opts.state ?? 'CLOSED';
  return {
    service: name,
    configured: true,
    policy: {
      name,
      timeoutMs: 10_000,
      retry: {
        maxRetries: 2,
        maxRetriesCap: 5,
        baseDelayMs: 250,
        maxDelayMs: 5_000,
        jitter: true,
        retryableStatusCodes: [408, 429, 502, 503, 504],
        retryNonIdempotent: false,
        respectRetryAfter: true,
      },
      circuitBreaker: {
        enabled: true,
        failureThreshold: 5,
        failureWindowMs: 60_000,
        resetTimeoutMs: 30_000,
        halfOpenMaxProbes: 1,
        halfOpenSuccessThreshold: 1,
      },
      concurrency: {
        enabled: true,
        maxConcurrent: 20,
        maxQueue: 0,
        queueTimeoutMs: 2_000,
      },
    },
    metrics: {
      service: name,
      totalRequests: 100,
      successRequests: 95,
      failedRequests: 5,
      retryCount: 2,
      timeoutCount: 0,
      circuitRejectedCount: 0,
      concurrencyRejectedCount: 0,
      retryStormSheddedCount: 0,
      errorRatePercent: opts.errorRatePercent ?? 0,
      avgDurationMs: 40,
      p95DurationMs: opts.p95DurationMs ?? 80,
      lastRequestAt: null,
      lastStatus: 200,
      lastError: null,
    },
    circuit: {
      service: name,
      state,
      consecutiveFailures: 0,
      failuresInWindow: 0,
      failureThreshold: 5,
      failureWindowMs: 60_000,
      resetTimeoutMs: 30_000,
      openedAt: null,
      nextAttemptAt: null,
      lastFailureReason: null,
      halfOpenInFlight: 0,
      halfOpenSuccesses: 0,
      halfOpenSuccessThreshold: 1,
      totalTrips: 0,
    },
    concurrency: {
      service: name,
      enabled: true,
      inFlight: 2,
      maxConcurrent: 20,
      queued: 0,
      maxQueue: 0,
      peakInFlight: 5,
      totalRejected: 0,
    },
    retryStorm: {
      service: name,
      active: opts.storm ?? false,
      severity: opts.storm ? 'warning' : null,
      retriesInLastMin: opts.storm ? 70 : 1,
      requestsInLastMin: 100,
      retryRatioPercent: opts.storm ? 70 : 1,
      retriesPerMinThreshold: 60,
      retryRatioThresholdPercent: 25,
      sheddingActive: opts.storm ?? false,
      sheddedRetriesCount: 0,
      detectedAt: null,
      reason: null,
    },
  };
}

describe('resilience-format helpers', () => {
  it('maps health, circuit, storm, error rate, and HTTP status tones accurately', () => {
    expect(healthStatusTone('healthy')).toBe('ok');
    expect(healthStatusTone('warning')).toBe('warn');
    expect(healthStatusTone('error')).toBe('crit');
    expect(healthStatusTone('idle')).toBe('unknown');
    expect(healthStatusTone(undefined)).toBe('unknown');

    expect(circuitStateTone('CLOSED')).toBe('ok');
    expect(circuitStateTone('HALF_OPEN')).toBe('warn');
    expect(circuitStateTone('OPEN')).toBe('crit');

    expect(retryStormTone({ active: false, severity: null })).toBe('ok');
    expect(retryStormTone({ active: true, severity: 'warning' })).toBe('warn');
    expect(retryStormTone({ active: true, severity: 'critical' })).toBe('crit');

    expect(errorRateTone(0, 0)).toBe('unknown');
    expect(errorRateTone(1.5, 100)).toBe('ok');
    expect(errorRateTone(5, 100)).toBe('warn');
    expect(errorRateTone(10, 100)).toBe('crit');

    expect(httpStatusTone(null)).toBe('crit');
    expect(httpStatusTone(503)).toBe('crit');
    expect(httpStatusTone(429)).toBe('warn');
    expect(httpStatusTone(200)).toBe('ok');
    expect(httpStatusTone(100)).toBe('unknown');
  });

  it('computes bulkhead usage percent safely including disabled or zero-max edge cases', () => {
    expect(bulkheadUsagePercent({ enabled: false, inFlight: 5, maxConcurrent: 20 })).toBeNull();
    expect(bulkheadUsagePercent({ enabled: true, inFlight: 5, maxConcurrent: 0 })).toBeNull();
    expect(bulkheadUsagePercent({ enabled: true, inFlight: 5, maxConcurrent: 20 })).toBe(25);
    expect(bulkheadUsagePercent({ enabled: true, inFlight: 30, maxConcurrent: 20 })).toBe(100);
  });

  it('sorts services by risk priority: OPEN > HALF_OPEN > active storm > errorRate > p95 > name', () => {
    const sorted = sortServicesByRisk([
      makeService('zeta', { state: 'CLOSED', errorRatePercent: 0, p95DurationMs: 50 }),
      makeService('alpha', { state: 'CLOSED', errorRatePercent: 0, p95DurationMs: 120 }),
      makeService('storm-svc', { state: 'CLOSED', storm: true, errorRatePercent: 2 }),
      makeService('half-svc', { state: 'HALF_OPEN', errorRatePercent: 1 }),
      makeService('open-svc', { state: 'OPEN', errorRatePercent: 20 }),
    ]);

    expect(sorted.map((s) => s.service)).toEqual([
      'open-svc',
      'half-svc',
      'storm-svc',
      'alpha',
      'zeta',
    ]);
  });

  it('detects redacted header values', () => {
    expect(isMaskedHeaderValue('[REDACTED]')).toBe(true);
    expect(isMaskedHeaderValue('***')).toBe(true);
    expect(isMaskedHeaderValue('Bea***xyz')).toBe(true);
    expect(isMaskedHeaderValue('••••••••')).toBe(true);
    expect(isMaskedHeaderValue('application/json')).toBe(false);
  });
});

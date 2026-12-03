import type { Tone } from '@core/theme';
import type {
  CircuitBreakerState,
  ConcurrencyLimiterSnapshotDto,
  HttpClientOpsHealthStatus,
  HttpClientServiceOverviewDto,
  RetryStormServiceSnapshotDto,
} from '../../types/http-client-ops.types';

const CIRCUIT_SORT_RANK: Record<CircuitBreakerState, number> = {
  OPEN: 0,
  HALF_OPEN: 1,
  CLOSED: 2,
};

export function healthStatusTone(status?: HttpClientOpsHealthStatus): Tone {
  switch (status) {
    case 'healthy':
      return 'ok';
    case 'warning':
      return 'warn';
    case 'error':
      return 'crit';
    case 'idle':
    default:
      return 'unknown';
  }
}

export function circuitStateTone(state: CircuitBreakerState): Tone {
  switch (state) {
    case 'CLOSED':
      return 'ok';
    case 'HALF_OPEN':
      return 'warn';
    case 'OPEN':
      return 'crit';
  }
}

export function retryStormTone(
  storm: Pick<RetryStormServiceSnapshotDto, 'active' | 'severity'>,
): Tone {
  if (!storm.active) return 'ok';
  return storm.severity === 'critical' ? 'crit' : 'warn';
}

export function errorRateTone(errorRatePercent: number, totalRequests: number): Tone {
  if (totalRequests <= 0) return 'unknown';
  if (errorRatePercent >= 10) return 'crit';
  if (errorRatePercent >= 5) return 'warn';
  return 'ok';
}

export function httpStatusTone(status: number | null): Tone {
  if (status === null || status >= 500) return 'crit';
  if (status >= 400) return 'warn';
  if (status >= 200) return 'ok';
  return 'unknown';
}

export function bulkheadUsagePercent(
  concurrency: Pick<ConcurrencyLimiterSnapshotDto, 'enabled' | 'inFlight' | 'maxConcurrent'>,
): number | null {
  if (!concurrency.enabled || concurrency.maxConcurrent <= 0) return null;
  return Math.min(100, Math.round((concurrency.inFlight / concurrency.maxConcurrent) * 1000) / 10);
}

export function sortServicesByRisk(
  services: readonly HttpClientServiceOverviewDto[],
): HttpClientServiceOverviewDto[] {
  return [...services].sort((a, b) => {
    const rankDiff = CIRCUIT_SORT_RANK[a.circuit.state] - CIRCUIT_SORT_RANK[b.circuit.state];
    if (rankDiff !== 0) return rankDiff;

    const aStorm = a.retryStorm.active ? 1 : 0;
    const bStorm = b.retryStorm.active ? 1 : 0;
    if (aStorm !== bStorm) return bStorm - aStorm;

    if (a.metrics.errorRatePercent !== b.metrics.errorRatePercent) {
      return b.metrics.errorRatePercent - a.metrics.errorRatePercent;
    }

    if (a.metrics.p95DurationMs !== b.metrics.p95DurationMs) {
      return b.metrics.p95DurationMs - a.metrics.p95DurationMs;
    }

    return a.service.localeCompare(b.service);
  });
}

export function isMaskedHeaderValue(value: string): boolean {
  const trimmed = value.trim();
  return (
    trimmed === '[REDACTED]' ||
    trimmed === '••••••••' ||
    /^\*{3,}$/.test(trimmed) ||
    /\*{3,}/.test(trimmed)
  );
}

import type { useFormat } from '@core/hooks/useFormat';
import { NO_VALUE } from '@core/lib/format';
import type { Tone } from '@core/theme';
import type {
  AlertEventStatus,
  AlertMetricKey,
  AlertOperator,
  AlertSeverity,
} from '../../types/metrics-ops.types';

export type Formatter = ReturnType<typeof useFormat>;

export const OPERATOR_SYMBOL: Record<AlertOperator, string> = {
  gt: '>',
  gte: '>=',
  lt: '<',
  lte: '<=',
};

export const METRIC_UNIT: Record<AlertMetricKey, string> = {
  'http.request_rate': 'rps',
  'http.error_rate': '%',
  'http.latency_p50': 'ms',
  'http.latency_p95': 'ms',
  'http.latency_p99': 'ms',
  'runtime.cpu_percent': '%',
  'runtime.memory_percent': '%',
  'runtime.event_loop_p99_ms': 'ms',
  'db.pool_utilization_percent': '%',
  'db.pool_waiting': 'conn',
  'queue.backlog': 'jobs',
  'queue.oldest_job_age_sec': 's',
  'redis.latency_p95_ms': 'ms',
  'provider.latency_p95_ms': 'ms',
};

export function formatAlertMetricValue(
  value: number | null | undefined,
  metricKey: AlertMetricKey,
  f: Formatter,
): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return NO_VALUE;
  const unit = METRIC_UNIT[metricKey];
  if (unit === '%') return f.percent(value);
  if (unit === 'ms') return f.duration(value);
  if (unit === 'rps') return f.rate(value);
  if (unit === 's') return f.uptime(value);
  return `${f.number(value, Math.abs(value) >= 100 ? 0 : 1)} ${unit}`;
}

export function formatSecondsShort(sec: number): string {
  if (sec >= 3600 && sec % 3600 === 0) return `${sec / 3600}h`;
  if (sec >= 60 && sec % 60 === 0) return `${sec / 60}m`;
  return `${sec}s`;
}

export function severityTone(severity: AlertSeverity): Tone {
  switch (severity) {
    case 'CRITICAL':
      return 'crit';
    case 'WARNING':
      return 'warn';
    default:
      return 'info';
  }
}

export function eventStatusTone(status: AlertEventStatus): Tone {
  switch (status) {
    case 'FIRING':
      return 'crit';
    case 'ACKNOWLEDGED':
      return 'warn';
    case 'RESOLVED':
      return 'ok';
  }
}

export function deliveryStatusTone(status: 'sent' | 'skipped' | 'failed'): Tone {
  switch (status) {
    case 'sent':
      return 'ok';
    case 'failed':
      return 'crit';
    default:
      return 'unknown';
  }
}

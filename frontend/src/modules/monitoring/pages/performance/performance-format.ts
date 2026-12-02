import type { useFormat } from '@core/hooks/useFormat';
import { NO_VALUE } from '@core/lib/format';
import type { TimeseriesMetric } from '../../types/performance.types';

export type Formatter = ReturnType<typeof useFormat>;

export function formatMetricValue(
  value: number | null | undefined,
  metric: TimeseriesMetric,
  f: Formatter,
): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return NO_VALUE;
  switch (metric) {
    case 'latency':
    case 'eventLoop':
    case 'dbLatency':
      return f.duration(value);
    case 'throughput':
      return f.rate(value);
    case 'errors':
    case 'cpu':
      return f.percent(value);
    case 'memory':
      return f.mb(value);
    case 'gc':
      return f.withUnit(value, 'ms/min', 1);
    case 'queueDepth':
      return f.compact(value);
  }
}

export function formatUnitValue(
  value: number | null | undefined,
  unit: string,
  f: Formatter,
): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return NO_VALUE;
  if (unit === 'ms') return f.duration(value);
  if (unit === '%') return f.percent(value);
  if (unit === 'MB') return f.mb(value);
  if (unit === 'rps') return f.rate(value);
  if (unit === '/min') return `${f.number(value, 1)}/min`;
  if (!unit) return f.compact(value);
  return f.withUnit(value, unit, Math.abs(value) >= 100 ? 0 : 1);
}

export function computeDeltaPercent(
  current: number | null | undefined,
  baseline: number | null | undefined,
): number | null {
  if (
    current === null ||
    current === undefined ||
    baseline === null ||
    baseline === undefined ||
    !Number.isFinite(current) ||
    !Number.isFinite(baseline) ||
    baseline === 0
  ) {
    return null;
  }
  return Number((((current - baseline) / Math.abs(baseline)) * 100).toFixed(1));
}

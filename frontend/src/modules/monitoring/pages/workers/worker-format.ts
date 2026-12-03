import { NO_VALUE } from '@core/lib/format';
import type { Tone } from '@core/theme';
import type { ChartColor, TimeSeries } from '@core/ui/charts';
import type {
  BackgroundStatus,
  JobState,
  QueueRowDto,
  QueueStatus,
  RateBalanceDto,
  WorkerInstanceStatus,
  WorkerSeriesDto,
} from '../../types/worker-ops.types';

const DEFAULT_SERIES_COLORS: readonly ChartColor[] = [
  'series-1',
  'series-2',
  'series-3',
  'series-4',
  'series-5',
];

const QUEUE_STATUS_RANK: Record<QueueStatus, number> = {
  no_consumer: 0,
  high_failure: 1,
  backlog: 2,
  slow: 3,
  paused: 4,
  healthy: 5,
  idle: 6,
};

export function backgroundStatusTone(status?: BackgroundStatus): Tone {
  switch (status) {
    case 'healthy':
      return 'ok';
    case 'degraded':
    case 'paused':
    case 'recovering':
      return 'warn';
    case 'down':
      return 'crit';
    case 'unknown':
    default:
      return 'unknown';
  }
}

export function queueStatusTone(status: QueueStatus): Tone {
  switch (status) {
    case 'healthy':
      return 'ok';
    case 'backlog':
    case 'slow':
    case 'paused':
      return 'warn';
    case 'high_failure':
    case 'no_consumer':
      return 'crit';
    case 'idle':
      return 'unknown';
  }
}

export function workerStatusTone(status: WorkerInstanceStatus): Tone {
  switch (status) {
    case 'healthy':
      return 'ok';
    case 'busy':
    case 'paused':
      return 'warn';
    case 'high_memory':
    case 'high_cpu':
      return 'crit';
  }
}

export function jobStateTone(state: JobState): Tone {
  switch (state) {
    case 'completed':
      return 'ok';
    case 'active':
    case 'waiting':
    case 'prioritized':
      return 'info';
    case 'delayed':
    case 'retrying':
      return 'warn';
    case 'failed':
      return 'crit';
  }
}

export function rateStateTone(state: RateBalanceDto['state'] | undefined): Tone {
  switch (state) {
    case 'growing':
      return 'warn';
    case 'draining':
      return 'info';
    case 'stable':
      return 'ok';
    default:
      return 'unknown';
  }
}

export function sortQueuesByRisk(queues: readonly QueueRowDto[]): QueueRowDto[] {
  return [...queues].sort((a, b) => {
    const rankDiff = QUEUE_STATUS_RANK[a.status] - QUEUE_STATUS_RANK[b.status];
    if (rankDiff !== 0) return rankDiff;
    if (a.failed !== b.failed) return b.failed - a.failed;
    if (a.waiting !== b.waiting) return b.waiting - a.waiting;
    return a.name.localeCompare(b.name);
  });
}

export function toWorkerTimeSeries(
  raw: readonly WorkerSeriesDto[],
  colors: readonly ChartColor[] = DEFAULT_SERIES_COLORS,
  area = true,
): TimeSeries[] {
  return raw.map((s, idx) => ({
    id: s.id,
    label: s.label,
    color: colors[idx % colors.length],
    area,
    points: s.points.map((p) => ({ t: p.t, v: p.value })),
  }));
}

export function clampRetryCount(
  requested: number,
  availableFailed: number,
  maxAllowed: number,
): number {
  const cap = Math.max(0, Math.min(availableFailed, maxAllowed));
  if (cap === 0 || !Number.isFinite(requested)) return 0;
  return Math.max(1, Math.min(Math.floor(requested), cap));
}

export function formatWaitAgeSec(sec: number | null | undefined): string {
  if (sec === null || sec === undefined || Number.isNaN(sec) || sec < 0) return NO_VALUE;
  const total = Math.floor(sec);
  if (total < 60) return `${total}s`;
  const mins = Math.floor(total / 60);
  const remSec = total % 60;
  if (mins < 60) return remSec > 0 ? `${mins}m ${remSec}s` : `${mins}m`;
  const hours = Math.floor(mins / 60);
  const remMin = mins % 60;
  return remMin > 0 ? `${hours}h ${remMin}m` : `${hours}h`;
}

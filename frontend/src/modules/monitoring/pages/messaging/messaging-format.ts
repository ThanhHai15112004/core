import type { Tone } from '@core/theme';
import type { ChartColor, TimeSeries } from '@core/ui/charts';
import type {
  ChannelStatus,
  ConsumerRowDto,
  ConsumerStatus,
  DomainEventHandlerRowDto,
  LifecycleEntryDto,
  MessageStatus,
  MessagingHealthStatus,
  MessagingSeriesDto,
} from '../../types/messaging-ops.types';

const DEFAULT_SERIES_COLORS: readonly ChartColor[] = [
  'series-1',
  'series-2',
  'series-3',
  'series-4',
  'series-5',
];

export function messagingHealthTone(status?: MessagingHealthStatus): Tone {
  switch (status) {
    case 'healthy':
      return 'ok';
    case 'degraded':
    case 'reconnecting':
      return 'warn';
    case 'unavailable':
      return 'crit';
    case 'unknown':
    default:
      return 'unknown';
  }
}

export function balanceStateTone(
  state: 'growing' | 'draining' | 'stable' | null | undefined,
): Tone {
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

export function channelStatusTone(status: ChannelStatus): Tone {
  switch (status) {
    case 'healthy':
      return 'ok';
    case 'lagging':
      return 'warn';
    case 'high_failure':
    case 'no_consumer':
      return 'crit';
    case 'idle':
      return 'unknown';
  }
}

export function consumerStatusTone(status: ConsumerStatus): Tone {
  switch (status) {
    case 'healthy':
      return 'ok';
    case 'lagging':
    case 'slow':
    case 'paused':
      return 'warn';
    case 'high_failure':
    case 'offline':
      return 'crit';
  }
}

export function messageStatusTone(status: MessageStatus): Tone {
  switch (status) {
    case 'delivered':
      return 'ok';
    case 'processing':
    case 'queued':
    case 'scheduled':
      return 'info';
    case 'retrying':
      return 'warn';
    case 'dead_letter':
      return 'crit';
    case 'unknown':
      return 'unknown';
  }
}

export function lifecycleTone(type: LifecycleEntryDto['type']): Tone {
  switch (type) {
    case 'completed':
      return 'ok';
    case 'failed':
    case 'dead_lettered':
    case 'stalled':
    case 'cancelled':
      return 'crit';
    case 'retry_scheduled':
    case 'retried_manually':
    case 'replayed':
    case 'cancel_requested':
      return 'warn';
    case 'published':
    case 'received':
    case 'skipped':
      return 'info';
  }
}

export function idempotencyTone(idempotent: boolean | null | undefined): Tone {
  if (idempotent === true) return 'ok';
  if (idempotent === false) return 'warn';
  return 'unknown';
}

export function resolveQueueIdempotency(
  queue: string,
  consumers: readonly ConsumerRowDto[],
): boolean | null {
  const matched = consumers.filter((c) => c.queue === queue);
  if (matched.length === 0) return null;
  if (matched.some((c) => c.idempotent === false)) return false;
  if (matched.every((c) => c.idempotent === true)) return true;
  return null;
}

export function toTimeSeries(
  raw: readonly MessagingSeriesDto[],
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

export function sortDomainHandlers(
  handlers: readonly DomainEventHandlerRowDto[],
): DomainEventHandlerRowDto[] {
  return [...handlers].sort((a, b) => {
    const aReqFail = a.criticality === 'required' && a.failedCount > 0 ? 1 : 0;
    const bReqFail = b.criticality === 'required' && b.failedCount > 0 ? 1 : 0;
    if (aReqFail !== bReqFail) return bReqFail - aReqFail;

    const aFail = a.failedCount > 0 ? 1 : 0;
    const bFail = b.failedCount > 0 ? 1 : 0;
    if (aFail !== bFail) return bFail - aFail;

    if (a.failedCount !== b.failedCount) return b.failedCount - a.failedCount;
    return b.invokedCount - a.invokedCount;
  });
}

import { describe, expect, it } from 'vitest';
import type {
  ConsumerRowDto,
  DomainEventHandlerRowDto,
  MessagingSeriesDto,
} from '../../types/messaging-ops.types';
import {
  balanceStateTone,
  channelStatusTone,
  messageStatusTone,
  resolveQueueIdempotency,
  sortDomainHandlers,
  toTimeSeries,
} from './messaging-format';

function makeConsumer(queue: string, idempotent: boolean | null): ConsumerRowDto {
  return {
    consumer: `proc-${queue}`,
    queue,
    runtime: 'worker',
    instances: [],
    brokerWorkers: 1,
    failed: 0,
    perSec: 1,
    failureRatePercent: 0,
    avgMs: 10,
    p95Ms: 20,
    p99Ms: 30,
    lag: 0,
    idempotent,
    status: 'healthy',
  };
}

function makeHandler(
  id: string,
  criticality: 'required' | 'optional',
  failedCount: number,
  invokedCount: number,
): DomainEventHandlerRowDto {
  return {
    id,
    module: 'orders',
    eventPattern: 'OrderCreated',
    criticality,
    description: null,
    registeredAt: '2026-12-01T00:00:00.000Z',
    invokedCount,
    succeededCount: invokedCount - failedCount,
    failedCount,
    lastInvokedAt: null,
    lastErrorAt: null,
    lastErrorMessage: null,
  };
}

describe('messaging-format helpers', () => {
  it('resolves queue idempotency safely', () => {
    expect(resolveQueueIdempotency('q1', [])).toBeNull();
    expect(resolveQueueIdempotency('q1', [makeConsumer('q1', true)])).toBe(true);
    expect(
      resolveQueueIdempotency('q1', [makeConsumer('q1', true), makeConsumer('q1', false)]),
    ).toBe(false);
    expect(
      resolveQueueIdempotency('q1', [makeConsumer('q1', true), makeConsumer('q1', null)]),
    ).toBeNull();
  });

  it('sorts failed required domain handlers to the top', () => {
    const sorted = sortDomainHandlers([
      makeHandler('h-ok', 'required', 0, 100),
      makeHandler('h-opt-fail', 'optional', 3, 50),
      makeHandler('h-req-fail', 'required', 1, 10),
    ]);
    expect(sorted.map((h) => h.id)).toEqual(['h-req-fail', 'h-opt-fail', 'h-ok']);
  });

  it('converts messaging series DTO to TimeSeries', () => {
    const raw: MessagingSeriesDto[] = [
      { id: 'pub', label: 'Publish', unit: '/s', points: [{ t: 1000, value: 4.5 }] },
    ];
    expect(toTimeSeries(raw)).toEqual([
      {
        id: 'pub',
        label: 'Publish',
        color: 'series-1',
        area: true,
        points: [{ t: 1000, v: 4.5 }],
      },
    ]);
  });

  it('maps tones for balance, channel, and message status', () => {
    expect(balanceStateTone('growing')).toBe('warn');
    expect(balanceStateTone('draining')).toBe('info');
    expect(balanceStateTone('stable')).toBe('ok');
    expect(balanceStateTone(null)).toBe('unknown');

    expect(channelStatusTone('no_consumer')).toBe('crit');
    expect(channelStatusTone('lagging')).toBe('warn');
    expect(channelStatusTone('healthy')).toBe('ok');

    expect(messageStatusTone('dead_letter')).toBe('crit');
    expect(messageStatusTone('retrying')).toBe('warn');
    expect(messageStatusTone('delivered')).toBe('ok');
  });
});

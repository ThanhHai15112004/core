import { describe, expect, it } from 'vitest';
import { NO_VALUE } from '@core/lib/format';
import type {
  QueueRowDto,
  QueueStatus,
  WorkerSeriesDto,
} from '../../types/worker-ops.types';
import {
  backgroundStatusTone,
  clampRetryCount,
  formatWaitAgeSec,
  jobStateTone,
  queueStatusTone,
  rateStateTone,
  sortQueuesByRisk,
  toWorkerTimeSeries,
  workerStatusTone,
} from './worker-format';

function makeQueue(
  name: string,
  status: QueueStatus,
  failed = 0,
  waiting = 0,
): QueueRowDto {
  return {
    name,
    status,
    waiting,
    active: 0,
    delayed: 0,
    failed,
    paused: status === 'paused',
    workers: status === 'no_consumer' ? 0 : 1,
    concurrency: 5,
    incomingPerMin: 10,
    processingPerMin: 10,
    growthPerMin: 0,
    failureRatePercent: 0,
    avgMs: 20,
    p95Ms: 40,
    oldestWaitingSec: null,
    oldestWaitingId: null,
  };
}

describe('worker-format helpers', () => {
  it('maps status tones accurately across background, queue, worker, job, and rate', () => {
    expect(backgroundStatusTone('healthy')).toBe('ok');
    expect(backgroundStatusTone('degraded')).toBe('warn');
    expect(backgroundStatusTone('paused')).toBe('warn');
    expect(backgroundStatusTone('down')).toBe('crit');
    expect(backgroundStatusTone(undefined)).toBe('unknown');

    expect(queueStatusTone('no_consumer')).toBe('crit');
    expect(queueStatusTone('high_failure')).toBe('crit');
    expect(queueStatusTone('backlog')).toBe('warn');
    expect(queueStatusTone('paused')).toBe('warn');
    expect(queueStatusTone('healthy')).toBe('ok');
    expect(queueStatusTone('idle')).toBe('unknown');

    expect(workerStatusTone('high_memory')).toBe('crit');
    expect(workerStatusTone('high_cpu')).toBe('crit');
    expect(workerStatusTone('busy')).toBe('warn');
    expect(workerStatusTone('healthy')).toBe('ok');

    expect(jobStateTone('failed')).toBe('crit');
    expect(jobStateTone('retrying')).toBe('warn');
    expect(jobStateTone('active')).toBe('info');
    expect(jobStateTone('completed')).toBe('ok');

    expect(rateStateTone('growing')).toBe('warn');
    expect(rateStateTone('draining')).toBe('info');
    expect(rateStateTone('stable')).toBe('ok');
    expect(rateStateTone(null)).toBe('unknown');
  });

  it('sorts queues by risk severity then failed/waiting counts', () => {
    const sorted = sortQueuesByRisk([
      makeQueue('system.idle', 'idle', 0, 0),
      makeQueue('system.ok', 'healthy', 0, 5),
      makeQueue('system.backlog', 'backlog', 0, 120),
      makeQueue('system.fail', 'high_failure', 12, 10),
      makeQueue('system.dead', 'no_consumer', 0, 3),
    ]);

    expect(sorted.map((q) => q.name)).toEqual([
      'system.dead',
      'system.fail',
      'system.backlog',
      'system.ok',
      'system.idle',
    ]);
  });

  it('clamps retry count safely to availableFailed and maxAllowed', () => {
    expect(clampRetryCount(100, 30, 50)).toBe(30);
    expect(clampRetryCount(100, 80, 50)).toBe(50);
    expect(clampRetryCount(0, 10, 50)).toBe(1);
    expect(clampRetryCount(5, 0, 50)).toBe(0);
    expect(clampRetryCount(5, 10, 0)).toBe(0);
  });

  it('formats wait age seconds and converts series DTOs', () => {
    expect(formatWaitAgeSec(null)).toBe(NO_VALUE);
    expect(formatWaitAgeSec(45)).toBe('45s');
    expect(formatWaitAgeSec(192)).toBe('3m 12s');
    expect(formatWaitAgeSec(3900)).toBe('1h 5m');

    const raw: WorkerSeriesDto[] = [
      { id: 'done', label: 'Completed', unit: '/m', points: [{ t: 1000, value: 12 }] },
    ];
    expect(toWorkerTimeSeries(raw)).toEqual([
      {
        id: 'done',
        label: 'Completed',
        color: 'series-1',
        area: true,
        points: [{ t: 1000, v: 12 }],
      },
    ]);
  });
});

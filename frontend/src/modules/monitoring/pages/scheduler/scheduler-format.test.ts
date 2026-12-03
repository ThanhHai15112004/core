import { describe, expect, it } from 'vitest';
import type {
  ConcentrationDto,
  TaskDisplayStatus,
  TaskRowDto,
  TimelineDto,
} from '../../types/scheduler-ops.types';
import {
  buildGanttData,
  executionStatusTone,
  findConcentrationForTime,
  hasTimezoneMismatch,
  schedulerStatusTone,
  sortTasksByRisk,
  taskStatusTone,
  toDurationSeries,
} from './scheduler-format';

function makeTask(
  id: string,
  status: TaskDisplayStatus,
  consecutiveFailures = 0,
  nextRunAt: string | null = null,
): TaskRowDto {
  return {
    id,
    name: id,
    description: null,
    type: 'cron',
    schedule: {
      type: 'cron',
      expression: '*/5 * * * *',
      intervalMs: null,
      timezone: 'UTC',
      utcOffset: '+00:00',
      description: 'Every 5 minutes',
    },
    enabled: status !== 'disabled',
    running: status === 'running' ? 1 : 0,
    status,
    health: status === 'failing' ? 'error' : 'healthy',
    lastRunAt: null,
    lastStatus: null,
    lastDurationMs: null,
    lastError: null,
    lastExecutionId: null,
    nextRunAt,
    iterations: 0,
    consecutiveFailures,
    executions24h: 10,
    successRatePercent: 100,
    downstreamQueue: 'system.events',
  };
}

describe('scheduler-format helpers', () => {
  it('maps status tones and detects timezone mismatch', () => {
    expect(schedulerStatusTone('healthy')).toBe('ok');
    expect(schedulerStatusTone('paused')).toBe('warn');
    expect(schedulerStatusTone('down')).toBe('crit');
    expect(schedulerStatusTone(undefined)).toBe('unknown');

    expect(taskStatusTone('failing')).toBe('crit');
    expect(taskStatusTone('running')).toBe('info');
    expect(taskStatusTone('enabled')).toBe('ok');
    expect(taskStatusTone('disabled')).toBe('unknown');

    expect(executionStatusTone('failed')).toBe('crit');
    expect(executionStatusTone('scheduled')).toBe('warn');
    expect(executionStatusTone('running')).toBe('info');
    expect(executionStatusTone('success')).toBe('ok');

    expect(
      hasTimezoneMismatch({ schedule: 'Asia/Ho_Chi_Minh', scheduleOffset: '+07:00', runtime: 'UTC' }),
    ).toBe(true);
    expect(
      hasTimezoneMismatch({ schedule: 'UTC', scheduleOffset: '+00:00', runtime: 'UTC' }),
    ).toBe(false);
    expect(
      hasTimezoneMismatch({ schedule: 'UTC', scheduleOffset: '+00:00', runtime: null }),
    ).toBe(false);
  });

  it('sorts tasks by risk: failing > running > enabled > disabled', () => {
    const sorted = sortTasksByRisk([
      makeTask('t-disabled', 'disabled', 0, null),
      makeTask('t-enabled', 'enabled', 0, '2026-12-03T10:10:00.000Z'),
      makeTask('t-running', 'running', 0, '2026-12-03T10:05:00.000Z'),
      makeTask('t-fail-low', 'failing', 1, null),
      makeTask('t-fail-high', 'failing', 5, null),
    ]);

    expect(sorted.map((t) => t.id)).toEqual([
      't-fail-high',
      't-fail-low',
      't-running',
      't-enabled',
      't-disabled',
    ]);
  });

  it('matches concentration windows and builds duration & Gantt data', () => {
    const concentrations: ConcentrationDto[] = [
      {
        from: '2026-12-03T10:00:00.000Z',
        to: '2026-12-03T10:05:00.000Z',
        count: 4,
        tasks: ['a', 'b', 'c', 'd'],
      },
    ];
    expect(findConcentrationForTime('2026-12-03T10:03:00.000Z', concentrations)?.count).toBe(4);
    expect(findConcentrationForTime('2026-12-03T11:00:00.000Z', concentrations)).toBeNull();

    expect(
      toDurationSeries([{ t: 1000, durationMs: 250, status: 'success' }], 'Duration'),
    ).toEqual([
      {
        id: 'duration',
        label: 'Duration',
        color: 'series-1',
        area: true,
        points: [{ t: 1000, v: 250 }],
      },
    ]);

    const timeline: TimelineDto = {
      from: '2026-12-03T09:00:00.000Z',
      to: '2026-12-03T10:00:00.000Z',
      lanes: [
        {
          taskId: 'cleanup',
          taskName: 'Cleanup Tokens',
          executions: [
            {
              id: 'exec-1',
              taskId: 'cleanup',
              taskName: 'Cleanup Tokens',
              trigger: 'scheduled',
              status: 'success',
              scheduledAt: '2026-12-03T09:30:00.000Z',
              startedAt: '2026-12-03T09:30:01.000Z',
              finishedAt: '2026-12-03T09:30:03.000Z',
              durationMs: 2000,
              runningMs: null,
              slow: false,
              attempts: 1,
              correlationId: 'c1',
              error: null,
              jobs: [],
            },
          ],
        },
      ],
      upcoming: [
        {
          taskId: 'cleanup',
          taskName: 'Cleanup Tokens',
          at: '2026-12-03T10:05:00.000Z',
          expression: '*/5 * * * *',
          description: 'Every 5m',
        },
      ],
      truncated: false,
    };

    const gantt = buildGanttData(
      timeline,
      'Now',
      Date.parse('2026-12-03T09:45:00.000Z'),
    );
    expect(gantt.rows).toHaveLength(1);
    expect(gantt.items).toHaveLength(2);
    expect(gantt.items[0]!.end).toBeGreaterThan(gantt.items[0]!.start);
    expect(gantt.markers).toHaveLength(1);
  });
});

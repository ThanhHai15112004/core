import { describe, expect, it } from 'vitest';
import {
  EMPTY_EXPLORER_FILTERS,
  attemptResultTone,
  computeStepGapMs,
  countAdvancedFilters,
  diagnosisTone,
  hasAnyExplorerFilter,
  isBulkRetryEligible,
  jobPriorityTone,
  jobRowKey,
  jobStatusTone,
  jobsOverviewStatusTone,
  lifecycleStepTone,
  parseBulkRetryReasonKey,
  parseJobsUrlFilters,
  summarizeBulkRetry,
  toLogLevel,
} from './jobs-format';

describe('jobs-format', () => {
  it('maps overview, job, priority, attempt, lifecycle and diagnosis tones', () => {
    expect(jobsOverviewStatusTone('processing')).toBe('info');
    expect(jobsOverviewStatusTone('idle')).toBe('ok');
    expect(jobsOverviewStatusTone('degraded')).toBe('warn');
    expect(jobsOverviewStatusTone('critical')).toBe('crit');
    expect(jobsOverviewStatusTone('unavailable')).toBe('crit');

    expect(jobStatusTone('completed')).toBe('ok');
    expect(jobStatusTone('active')).toBe('info');
    expect(jobStatusTone('waiting')).toBe('warn');
    expect(jobStatusTone('failed')).toBe('crit');
    expect(jobStatusTone('stalled')).toBe('crit');
    expect(jobStatusTone('cancelled')).toBe('unknown');

    expect(jobPriorityTone('critical')).toBe('crit');
    expect(jobPriorityTone('high')).toBe('warn');
    expect(jobPriorityTone('normal')).toBe('info');
    expect(jobPriorityTone('low')).toBe('unknown');

    expect(attemptResultTone('completed')).toBe('ok');
    expect(attemptResultTone('failed')).toBe('crit');
    expect(attemptResultTone('running')).toBe('info');
    expect(attemptResultTone('cancelled')).toBe('unknown');

    expect(lifecycleStepTone('completed')).toBe('ok');
    expect(lifecycleStepTone('exhausted')).toBe('crit');
    expect(lifecycleStepTone('retry_scheduled')).toBe('warn');
    expect(lifecycleStepTone('picked')).toBe('info');
    expect(lifecycleStepTone('created')).toBe('unknown');

    expect(diagnosisTone('wait')).toBe('warn');
    expect(diagnosisTone('processing')).toBe('warn');
    expect(diagnosisTone(null)).toBe('unknown');
  });

  it('normalizes log levels for LevelBadge', () => {
    expect(toLogLevel('FATAL')).toBe('fatal');
    expect(toLogLevel('err')).toBe('error');
    expect(toLogLevel('warning')).toBe('warn');
    expect(toLogLevel('debug')).toBe('debug');
    expect(toLogLevel('trace')).toBe('verbose');
    expect(toLogLevel('custom')).toBe('info');
  });

  it('determines bulk retry eligibility and summarizes results', () => {
    expect(jobRowKey({ queue: 'mail', id: '42' })).toBe('mail|42');
    expect(isBulkRetryEligible({ status: 'failed', retryable: true })).toBe(true);
    expect(isBulkRetryEligible({ status: 'failed', retryable: null })).toBe(true);
    expect(isBulkRetryEligible({ status: 'failed', retryable: false })).toBe(false);
    expect(isBulkRetryEligible({ status: 'completed', retryable: true })).toBe(false);

    expect(
      summarizeBulkRetry([
        { queue: 'q1', id: '1', result: 'retried', reason: null },
        { queue: 'q1', id: '2', result: 'skipped', reason: 'NON_RETRYABLE' },
        { queue: 'q1', id: '3', result: 'skipped', reason: 'STATE_COMPLETED' },
        { queue: 'q1', id: '4', result: 'failed', reason: 'FAILED' },
      ]),
    ).toEqual({ retried: 1, skipped: 2, failed: 1, total: 4 });

    expect(parseBulkRetryReasonKey(null)).toBeNull();
    expect(parseBulkRetryReasonKey('NON_RETRYABLE')).toEqual({
      kind: 'code',
      code: 'NON_RETRYABLE',
    });
    expect(parseBulkRetryReasonKey('STATE_ACTIVE')).toEqual({
      kind: 'state',
      state: 'active',
    });
  });

  it('parses URL filters safely and ignores invalid enum values', () => {
    const valid = new URLSearchParams(
      'queue=notifications&status=failed&search=job-99&priority=critical&window=6h&source=scheduler&errorType=TimeoutError&jobId=job-99',
    );
    expect(parseJobsUrlFilters(valid)).toEqual({
      filters: {
        queue: 'notifications',
        status: 'failed',
        search: 'job-99',
        priority: 'critical',
        window: '6h',
        source: 'scheduler',
        errorType: 'TimeoutError',
      },
      jobId: 'job-99',
      jobQueue: 'notifications',
    });

    const invalid = new URLSearchParams('status=bogus&priority=mega&window=99d&source=unknown');
    expect(parseJobsUrlFilters(invalid)).toEqual({
      filters: {},
      jobId: null,
      jobQueue: null,
    });
  });

  it('counts advanced filters and computes step time gaps', () => {
    expect(hasAnyExplorerFilter(EMPTY_EXPLORER_FILTERS)).toBe(false);
    expect(
      countAdvancedFilters({
        ...EMPTY_EXPLORER_FILTERS,
        worker: 'worker-1',
        source: 'http',
        minAttempts: '2',
      }),
    ).toBe(3);
    expect(
      hasAnyExplorerFilter({
        ...EMPTY_EXPLORER_FILTERS,
        errorType: 'NetworkError',
      }),
    ).toBe(true);

    expect(computeStepGapMs(null, '2026-01-01T00:00:05.000Z')).toBeNull();
    expect(computeStepGapMs('2026-01-01T00:00:05.000Z', '2026-01-01T00:00:05.000Z')).toBeNull();
    expect(computeStepGapMs('2026-01-01T00:00:01.000Z', '2026-01-01T00:00:03.500Z')).toBe(2500);
  });
});

import type { Tone } from '@core/theme';
import type { LogLevel } from '@core/ui/blocks';
import type {
  AttemptResponseDto,
  JobBulkRetryItemDto,
  JobPriorityLevel,
  JobRowDto,
  JobSourceKind,
  JobStatus,
  JobsSearchWindow,
  JobsStatus,
  LifecycleStepKind,
} from '../../types/jobs-ops.types';

export interface JobsExplorerFilters {
  status: JobStatus | '';
  queue: string;
  priority: JobPriorityLevel | '';
  window: JobsSearchWindow | '';
  search: string;
  worker: string;
  source: JobSourceKind | '';
  minAttempts: string;
  minDurationMs: string;
  errorType: string;
  type: string;
}

export const EMPTY_EXPLORER_FILTERS: JobsExplorerFilters = {
  status: '',
  queue: '',
  priority: '',
  window: '',
  search: '',
  worker: '',
  source: '',
  minAttempts: '',
  minDurationMs: '',
  errorType: '',
  type: '',
};

const VALID_JOB_STATUSES: readonly JobStatus[] = [
  'waiting',
  'active',
  'completed',
  'failed',
  'retrying',
  'delayed',
  'stalled',
  'cancelled',
];

const VALID_PRIORITIES: readonly JobPriorityLevel[] = ['critical', 'high', 'normal', 'low'];
const VALID_WINDOWS: readonly JobsSearchWindow[] = ['15m', '1h', '6h', '24h', '7d'];
const VALID_SOURCES: readonly JobSourceKind[] = ['http', 'scheduler', 'job', 'manual', 'system'];

export function jobsOverviewStatusTone(status: JobsStatus): Tone {
  switch (status) {
    case 'processing':
      return 'info';
    case 'idle':
      return 'ok';
    case 'degraded':
      return 'warn';
    case 'critical':
    case 'unavailable':
      return 'crit';
  }
}

export function jobStatusTone(status: JobStatus): Tone {
  switch (status) {
    case 'completed':
      return 'ok';
    case 'active':
      return 'info';
    case 'waiting':
    case 'delayed':
    case 'retrying':
      return 'warn';
    case 'failed':
    case 'stalled':
      return 'crit';
    case 'cancelled':
      return 'unknown';
  }
}

export function jobPriorityTone(level: JobPriorityLevel): Tone {
  switch (level) {
    case 'critical':
      return 'crit';
    case 'high':
      return 'warn';
    case 'normal':
      return 'info';
    case 'low':
      return 'unknown';
  }
}

export function attemptResultTone(result: AttemptResponseDto['result']): Tone {
  switch (result) {
    case 'completed':
      return 'ok';
    case 'failed':
      return 'crit';
    case 'running':
      return 'info';
    case 'cancelled':
    case 'unknown':
      return 'unknown';
  }
}

export function lifecycleStepTone(kind: LifecycleStepKind): Tone {
  switch (kind) {
    case 'completed':
      return 'ok';
    case 'failed':
    case 'exhausted':
    case 'stalled':
      return 'crit';
    case 'retry_scheduled':
    case 'cancel_requested':
    case 'scheduled':
    case 'waiting':
      return 'warn';
    case 'picked':
    case 'running':
    case 'retried_manually':
    case 'replayed':
      return 'info';
    case 'created':
    case 'enqueued':
    case 'cancelled':
      return 'unknown';
  }
}

export function diagnosisTone(diagnosis: 'wait' | 'processing' | null): Tone {
  return diagnosis === 'wait' || diagnosis === 'processing' ? 'warn' : 'unknown';
}

export function toLogLevel(level: string): LogLevel {
  const norm = level.trim().toLowerCase();
  switch (norm) {
    case 'fatal':
      return 'fatal';
    case 'error':
    case 'err':
      return 'error';
    case 'warn':
    case 'warning':
      return 'warn';
    case 'debug':
      return 'debug';
    case 'verbose':
    case 'trace':
      return 'verbose';
    default:
      return 'info';
  }
}

export function jobRowKey(row: Pick<JobRowDto, 'queue' | 'id'>): string {
  return `${row.queue}|${row.id}`;
}

export function isBulkRetryEligible(row: Pick<JobRowDto, 'status' | 'retryable'>): boolean {
  return row.status === 'failed' && row.retryable !== false;
}

export function summarizeBulkRetry(items: readonly JobBulkRetryItemDto[]): {
  retried: number;
  skipped: number;
  failed: number;
  total: number;
} {
  let retried = 0;
  let skipped = 0;
  let failed = 0;
  for (const item of items) {
    if (item.result === 'retried') retried++;
    else if (item.result === 'skipped') skipped++;
    else failed++;
  }
  return { retried, skipped, failed, total: items.length };
}

export function parseBulkRetryReasonKey(
  reason: string | null,
): { kind: 'state'; state: string } | { kind: 'code'; code: string } | null {
  if (!reason) return null;
  if (reason.startsWith('STATE_')) {
    return { kind: 'state', state: reason.slice(6).toLowerCase() };
  }
  return { kind: 'code', code: reason };
}

export function computeStepGapMs(prevAt: string | null, currAt: string | null): number | null {
  if (!prevAt || !currAt) return null;
  const prev = Date.parse(prevAt);
  const curr = Date.parse(currAt);
  if (!Number.isFinite(prev) || !Number.isFinite(curr)) return null;
  const diff = curr - prev;
  return diff > 0 ? diff : null;
}

export function parseJobsUrlFilters(search: URLSearchParams): {
  filters: Partial<JobsExplorerFilters>;
  jobId: string | null;
  jobQueue: string | null;
} {
  const filters: Partial<JobsExplorerFilters> = {};

  const status = search.get('status')?.trim();
  if (status && (VALID_JOB_STATUSES as readonly string[]).includes(status)) {
    filters.status = status as JobStatus;
  }

  const queue = search.get('queue')?.trim();
  if (queue) filters.queue = queue;

  const priority = search.get('priority')?.trim();
  if (priority && (VALID_PRIORITIES as readonly string[]).includes(priority)) {
    filters.priority = priority as JobPriorityLevel;
  }

  const win = search.get('window')?.trim();
  if (win && (VALID_WINDOWS as readonly string[]).includes(win)) {
    filters.window = win as JobsSearchWindow;
  }

  const query = search.get('search')?.trim();
  if (query) filters.search = query;

  const worker = search.get('worker')?.trim();
  if (worker) filters.worker = worker;

  const source = search.get('source')?.trim();
  if (source && (VALID_SOURCES as readonly string[]).includes(source)) {
    filters.source = source as JobSourceKind;
  }

  const minAttempts = search.get('minAttempts')?.trim();
  if (minAttempts && /^\d+$/.test(minAttempts)) {
    filters.minAttempts = minAttempts;
  }

  const minDurationMs = search.get('minDurationMs')?.trim();
  if (minDurationMs && /^\d+$/.test(minDurationMs)) {
    filters.minDurationMs = minDurationMs;
  }

  const errorType = search.get('errorType')?.trim();
  if (errorType) filters.errorType = errorType;

  const type = search.get('type')?.trim();
  if (type) filters.type = type;

  const jobId = search.get('jobId')?.trim() || null;
  const jobQueue = queue || null;

  return { filters, jobId, jobQueue };
}

export function countAdvancedFilters(f: JobsExplorerFilters): number {
  let count = 0;
  if (f.worker.trim()) count++;
  if (f.source) count++;
  if (f.minAttempts.trim()) count++;
  if (f.minDurationMs.trim()) count++;
  if (f.errorType.trim()) count++;
  if (f.type.trim()) count++;
  return count;
}

export function hasAnyExplorerFilter(f: JobsExplorerFilters): boolean {
  return Boolean(
    f.status ||
      f.queue ||
      f.priority ||
      f.window ||
      f.search.trim() ||
      countAdvancedFilters(f) > 0,
  );
}

export function parseNonNegativeInt(raw: string): number | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const n = Number(trimmed);
  if (!Number.isFinite(n) || n < 0) return null;
  return Math.floor(n);
}

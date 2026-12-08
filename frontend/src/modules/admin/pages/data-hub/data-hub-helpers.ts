export const ALL_FILTER = '__all__';

export const JOB_STATUS_OPTIONS = [
  'COMPLETED',
  'PROCESSING',
  'QUEUED',
  'PARTIAL',
  'FAILED',
  'EXPIRED',
] as const;

export const EXPORT_FORMAT_OPTIONS = ['xlsx', 'csv', 'pdf'] as const;

export const REPORT_FREQUENCY_OPTIONS = ['DAILY', 'WEEKLY', 'MONTHLY'] as const;

export const REPORT_FORMAT_NONE = '__json__';

export const FALLBACK_EXPORT_PROFILES = ['users', 'organizations', 'codes'] as const;

export type BadgeTone = 'ok' | 'warn' | 'crit' | 'info' | 'unknown';

export function jobStatusTone(status: string): BadgeTone {
  switch (status.toUpperCase()) {
    case 'COMPLETED':
      return 'ok';
    case 'QUEUED':
    case 'PROCESSING':
      return 'info';
    case 'PARTIAL':
    case 'EXPIRED':
      return 'warn';
    case 'FAILED':
    case 'CANCELLED':
      return 'crit';
    default:
      return 'unknown';
  }
}

export function dataSourceTone(source: string): BadgeTone {
  switch (source.toUpperCase()) {
    case 'CACHE':
      return 'ok';
    case 'REPLICA':
      return 'info';
    case 'PRIMARY':
      return 'warn';
    default:
      return 'unknown';
  }
}

export function operationTone(op: string): BadgeTone {
  switch (op.toUpperCase()) {
    case 'SYNC':
      return 'info';
    case 'REBUILD':
      return 'warn';
    case 'REMOVE':
      return 'crit';
    default:
      return 'unknown';
  }
}

export const ALL_FILTER = '__all__';

export const CALENDAR_EVENT_TYPE_OPTIONS = [
  'MEETING',
  'TRAINING',
  'DEADLINE',
  'MAINTENANCE',
  'HOLIDAY',
  'OTHER',
] as const;

export const CALENDAR_VISIBILITY_OPTIONS = ['PUBLIC', 'INTERNAL', 'PRIVATE'] as const;

export const CALENDAR_STATUS_OPTIONS = [
  'SCHEDULED',
  'IN_PROGRESS',
  'COMPLETED',
  'CANCELLED',
  'POSTPONED',
] as const;

export const CALENDAR_RECURRENCE_OPTIONS = ['NONE', 'DAILY', 'WEEKLY', 'MONTHLY'] as const;

export const CALENDAR_RSVP_OPTIONS = ['ACCEPTED', 'TENTATIVE', 'DECLINED'] as const;

export const TEMPLATE_TYPE_OPTIONS = ['NOTIFICATION', 'EMAIL', 'DOCUMENT'] as const;

export const TEMPLATE_CHANNEL_OPTIONS = ['IN_APP', 'EMAIL', 'SMS', 'PUSH', 'DOCUMENT'] as const;

export const TEMPLATE_CATEGORY_OPTIONS = ['SYSTEM', 'WORK', 'SECURITY', 'ANNOUNCEMENT'] as const;

export const TEMPLATE_LOCALE_OPTIONS = ['vi', 'en'] as const;

export const DOCUMENT_FORMAT_OPTIONS = ['HTML', 'PDF', 'MARKDOWN', 'TXT'] as const;

export const TIMELINE_SOURCE_OPTIONS = ['ALL', 'COMMENT', 'WORKFLOW', 'AUDIT'] as const;

export type BadgeTone = 'ok' | 'warn' | 'crit' | 'info' | 'unknown';

export function calendarStatusTone(statusName: string): BadgeTone {
  switch (statusName.toUpperCase()) {
    case 'COMPLETED':
      return 'ok';
    case 'SCHEDULED':
    case 'IN_PROGRESS':
      return 'info';
    case 'POSTPONED':
      return 'warn';
    case 'CANCELLED':
      return 'crit';
    default:
      return 'unknown';
  }
}

export function templateStatusTone(status: string): BadgeTone {
  switch (status.toUpperCase()) {
    case 'PUBLISHED':
      return 'ok';
    case 'DRAFT':
      return 'warn';
    case 'ARCHIVED':
      return 'unknown';
    default:
      return 'info';
  }
}

export function timelineSourceTone(source: 'COMMENT' | 'WORKFLOW' | 'AUDIT'): BadgeTone {
  switch (source) {
    case 'COMMENT':
      return 'info';
    case 'WORKFLOW':
      return 'ok';
    case 'AUDIT':
      return 'warn';
  }
}

export function toDateTimeLocal(iso: string | null | undefined): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function fromDateTimeLocal(local: string): string | null {
  const trimmed = local.trim();
  if (!trimmed) return null;
  const d = new Date(trimmed);
  if (Number.isNaN(d.getTime())) return null;
  return d.toISOString();
}

export function defaultEventWindow(): { startAt: string; endAt: string } {
  const start = new Date();
  start.setMinutes(0, 0, 0);
  start.setHours(start.getHours() + 1);
  const end = new Date(start.getTime() + 60 * 60 * 1000);
  return {
    startAt: toDateTimeLocal(start.toISOString()),
    endAt: toDateTimeLocal(end.toISOString()),
  };
}

export function splitVariablesCsv(raw: string): string[] {
  return Array.from(
    new Set(
      raw
        .split(',')
        .map((v) => v.trim())
        .filter(Boolean),
    ),
  );
}

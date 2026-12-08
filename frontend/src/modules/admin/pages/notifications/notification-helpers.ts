export const ALL_FILTER = '__all__';

export const CATEGORY_OPTIONS = ['SYSTEM', 'WORK', 'SECURITY', 'ANNOUNCEMENT'] as const;

export const PRIORITY_OPTIONS = ['LOW', 'NORMAL', 'HIGH', 'URGENT'] as const;

export const TARGET_TYPE_OPTIONS = ['SINGLE_USER', 'USER_GROUP', 'ROLE', 'ORG_UNIT'] as const;

export const CHANNEL_OPTIONS = ['IN_APP', 'EMAIL', 'SMS', 'PUSH'] as const;

export const EXTERNAL_CHANNEL_OPTIONS = ['EMAIL', 'SMS', 'PUSH'] as const;

export const DELIVERY_STATUS_OPTIONS = [
  'QUEUED',
  'SENT',
  'DELIVERED',
  'FAILED',
  'SUPPRESSED',
] as const;

export const SUPPRESSION_REASON_OPTIONS = [
  'MANUAL_BLOCK',
  'HARD_BOUNCE',
  'INVALID_FORMAT',
  'UNREGISTERED_TOKEN',
  'UNSUBSCRIBED',
  'SPAM_COMPLAINT',
] as const;

export type BadgeTone = 'ok' | 'warn' | 'crit' | 'info' | 'unknown';

export function priorityTone(priority: string): BadgeTone {
  switch (priority.toUpperCase()) {
    case 'URGENT':
      return 'crit';
    case 'HIGH':
      return 'warn';
    case 'NORMAL':
      return 'info';
    case 'LOW':
      return 'unknown';
    default:
      return 'unknown';
  }
}

export function deliveryStatusTone(status: string): BadgeTone {
  switch (status.toUpperCase()) {
    case 'DELIVERED':
    case 'SENT':
      return 'ok';
    case 'QUEUED':
      return 'info';
    case 'SUPPRESSED':
      return 'warn';
    case 'FAILED':
      return 'crit';
    default:
      return 'unknown';
  }
}

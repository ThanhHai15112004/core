import { JOB_PRIORITIES, QUEUES } from '@packages/messaging/index.js';
import { NOTIFICATION_CATEGORY, parseNotificationCategory } from '../contracts/index.js';

export interface NotificationChannelJobRecipient {
  readonly userId?: number | null;
  readonly recipientAddress: string;
}

export interface NotificationChannelJobInput {
  readonly channel: string;
  readonly templateCode?: string | null;
  readonly category?: number | string;
  readonly isCritical?: boolean;
  readonly recipients: readonly NotificationChannelJobRecipient[];
  readonly batchSize?: number;
  readonly idempotencyKey?: string;
  readonly maxAttempts?: number;
  readonly timeoutMs?: number;
}

export interface NotificationChannelJobPayload {
  readonly channel: string;
  readonly templateCode: string | null;
  readonly recipients: readonly NotificationChannelJobRecipient[];
  readonly batchSize: number;
}

/** Quyết định công việc gửi tin vào hàng đợi nào, ưu tiên bao nhiêu và mang theo dữ liệu gì */
export function buildChannelJob(input: NotificationChannelJobInput) {
  const resolvedCategory =
    input.category !== undefined
      ? parseNotificationCategory(input.category)
      : NOTIFICATION_CATEGORY.SYSTEM;
  const isUrgent =
    Boolean(input.isCritical) ||
    resolvedCategory === NOTIFICATION_CATEGORY.SECURITY ||
    (input.templateCode ?? '').toUpperCase().includes('OTP');

  const targetQueue = isUrgent ? QUEUES.SYSTEM_CRITICAL : QUEUES.SYSTEM_NOTIFICATIONS;
  const priority = isUrgent
    ? JOB_PRIORITIES.CRITICAL
    : input.recipients.length > 1
      ? JOB_PRIORITIES.NORMAL
      : JOB_PRIORITIES.HIGH;
  const topic =
    input.recipients.length > 1 ? 'notifications.dispatch_batch' : 'notifications.dispatch_single';

  const payload: NotificationChannelJobPayload = {
    channel: input.channel.trim().toUpperCase(),
    templateCode: input.templateCode ?? null,
    recipients: input.recipients,
    batchSize: Math.max(1, input.batchSize ?? 50),
  };
  const options = {
    priority,
    ...(input.idempotencyKey ? { idempotencyKey: input.idempotencyKey } : {}),
    ...(input.maxAttempts ? { attempts: input.maxAttempts } : {}),
    ...(input.timeoutMs ? { timeoutMs: input.timeoutMs } : {}),
    index: {
      channel: input.channel.trim().toUpperCase(),
      ...(input.templateCode ? { templateCode: input.templateCode } : {}),
    },
  };
  return { topic, payload, targetQueue, options };
}

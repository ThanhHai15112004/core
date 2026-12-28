import type { NotificationDeliveryEntity } from '../entities/notification-delivery.entity.js';
import type { ResolvedNotificationRuntimeConfig } from '../types/notification-delivery.types.js';
import type { PendingChannelDeliveryTask } from './notification-delivery-task.helper.js';

/** Mọi thứ đã chuẩn bị xong cho một lượt gửi, trước khi quyết định gửi hay từ chối */
export interface DeliveryDraft {
  readonly task: PendingChannelDeliveryTask;
  readonly batchKey: string;
  readonly providerCode: string;
  readonly destination: string;
  readonly renderedSubject: string | null;
  readonly renderedBody: string;
  readonly idempotencyKey: string;
  readonly segmentsCount: number;
  readonly now: Date;
  readonly runtimeConfig: ResolvedNotificationRuntimeConfig;
}

export type DeliveryDraftResult = Pick<
  NotificationDeliveryEntity,
  | 'status'
  | 'errorType'
  | 'errorCode'
  | 'errorMessage'
  | 'attemptCount'
  | 'estimatedCost'
  | 'failedAt'
>;

/** Ghép bản ghi lượt gửi mới từ phần chuẩn bị và kết quả ban đầu */
export function buildDeliveryRecord(draft: DeliveryDraft, result: DeliveryDraftResult) {
  const { task, runtimeConfig } = draft;
  return {
    notificationId: Number(task.notification.id),
    recipientId: task.recipientEntry?.id !== undefined ? Number(task.recipientEntry.id) : null,
    recipientUserId: task.recipientUserId,
    organizationUnitId: task.notification.organizationUnitId ?? null,
    channel: task.channel,
    providerCode: draft.providerCode,
    destination: draft.destination,
    templateCode: task.templateCode ?? null,
    renderedSubject: draft.renderedSubject,
    renderedBody: draft.renderedBody,
    idempotencyKey: draft.idempotencyKey,
    batchKey: draft.batchKey,
    maxAttempts: runtimeConfig.retryMaxAttempts,
    nextRetryAt: null,
    providerMessageId: null,
    segmentsCount: draft.segmentsCount,
    currency: runtimeConfig.quotaCurrency,
    queuedAt: draft.now,
    sentAt: null,
    deliveredAt: null,
    ...result,
  };
}

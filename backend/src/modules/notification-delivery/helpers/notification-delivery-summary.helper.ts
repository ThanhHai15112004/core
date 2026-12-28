import { NOTIFICATION_CHANNEL, NOTIFICATION_DELIVERY_STATUS } from '../contracts/index.js';
import type {
  NotificationBatchDeliverySummaryView,
  NotificationDeliveryItemView,
  ResolvedNotificationRuntimeConfig,
} from '../types/notification-delivery.types.js';

/** Đếm kết quả của cả đợt gửi: số theo trạng thái, số đoạn SMS và tổng chi phí ước tính */
export function summarizeChannelDeliveries(
  views: readonly NotificationDeliveryItemView[],
  totals: { readonly totalBatches: number; readonly deduplicatedCount: number },
  runtimeConfig: ResolvedNotificationRuntimeConfig,
): NotificationBatchDeliverySummaryView {
  let queuedCount = 0;
  let sentCount = 0;
  let deliveredCount = 0;
  let failedCount = 0;
  let suppressedCount = 0;
  let totalSmsSegments = 0;
  let totalEstimatedCost = 0;

  for (const view of views) {
    switch (view.status) {
      case NOTIFICATION_DELIVERY_STATUS.QUEUED:
        queuedCount++;
        break;
      case NOTIFICATION_DELIVERY_STATUS.SENT:
        sentCount++;
        break;
      case NOTIFICATION_DELIVERY_STATUS.DELIVERED:
        deliveredCount++;
        break;
      case NOTIFICATION_DELIVERY_STATUS.SUPPRESSED:
        suppressedCount++;
        break;
      default:
        failedCount++;
        break;
    }

    const wentOut =
      view.status === NOTIFICATION_DELIVERY_STATUS.SENT ||
      view.status === NOTIFICATION_DELIVERY_STATUS.DELIVERED;
    if (view.channel === NOTIFICATION_CHANNEL.SMS && wentOut) {
      totalSmsSegments += view.segmentsCount;
    }
    if (wentOut) {
      totalEstimatedCost = Number((totalEstimatedCost + view.estimatedCost).toFixed(4));
    }
  }

  return {
    totalChannelDeliveries: views.length,
    totalBatches: totals.totalBatches,
    batchSize: runtimeConfig.dispatchBatchSize,
    queuedCount,
    sentCount,
    deliveredCount,
    failedCount,
    suppressedCount,
    deduplicatedCount: totals.deduplicatedCount,
    totalSmsSegments,
    totalEstimatedCost,
    currency: runtimeConfig.quotaCurrency,
  };
}

import { notificationsApi } from '../../notifications/services/notifications.api';
import type {
  ListDispatchesFilterParams,
  NotificationCategoryName,
  NotificationChannelName,
  NotificationChannelQuotaItem,
  NotificationDeliveryItem,
  NotificationDispatchDetail,
  NotificationDispatchHistoryItem,
  NotificationPriorityName,
  NotificationQuotaSummary,
  NotificationRuntimeConfig,
  NotificationSuppressionItem,
  NotificationTargetTypeName,
  SendNotificationPayload,
} from '../../notifications/types/notifications.types';

export type {
  ListDispatchesFilterParams,
  NotificationCategoryName,
  NotificationChannelName,
  NotificationChannelQuotaItem,
  NotificationDeliveryItem,
  NotificationDispatchDetail,
  NotificationDispatchHistoryItem,
  NotificationPriorityName,
  NotificationQuotaSummary,
  NotificationRuntimeConfig,
  NotificationSuppressionItem,
  NotificationTargetTypeName,
  SendNotificationPayload,
};

/** Facade API thống nhất cho phân hệ Thông báo (`/admin/notifications/*`). */
export const adminNotificationsApi = {
  getConfig: (): Promise<NotificationRuntimeConfig> => notificationsApi.getConfig(),

  updateConfig: (
    payload: Partial<NotificationRuntimeConfig>,
  ): Promise<NotificationRuntimeConfig> => notificationsApi.updateConfig(payload),

  listDispatches: async (
    params: ListDispatchesFilterParams = {},
  ): Promise<NotificationDispatchHistoryItem[]> => {
    const res = await notificationsApi.listDispatches({ limit: 100, ...params });
    return res.data;
  },

  getDispatchDetail: (id: number): Promise<NotificationDispatchDetail> =>
    notificationsApi.getDispatchDetail(id),

  sendNotification: (payload: SendNotificationPayload): Promise<NotificationDispatchDetail> =>
    notificationsApi.sendNotification(payload),

  listDeliveries: async (): Promise<NotificationDeliveryItem[]> => {
    const res = await notificationsApi.listDeliveries();
    return res.data;
  },

  retryDelivery: (id: number): Promise<NotificationDeliveryItem> =>
    notificationsApi.retryDelivery(id),

  retryDueDeliveries: (): Promise<{ retriedCount: number; succeededCount: number }> =>
    notificationsApi.retryDueDeliveries(),

  listSuppressions: async (): Promise<NotificationSuppressionItem[]> => {
    const res = await notificationsApi.listSuppressions();
    return res.data;
  },

  addSuppression: (payload: {
    channel: NotificationChannelName;
    destination: string;
    reason?: string;
    errorMessage?: string;
  }): Promise<NotificationSuppressionItem> => notificationsApi.addSuppression(payload),

  removeSuppression: (id: number): Promise<{ removed: boolean; id: number }> =>
    notificationsApi.removeSuppression(id),

  getQuotaSummary: (): Promise<NotificationQuotaSummary> => notificationsApi.getQuotaSummary(),
};

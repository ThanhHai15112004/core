import { Inject, Injectable, Optional } from '@nestjs/common';
import {
  PROVIDER_TYPE,
  ProviderRegistryService,
  type PaginatedResult,
  defaultCodeRegistry,
  defaultProviderRegistry,
} from '@packages/kernel/index.js';
import type { UserIdentity } from '@packages/security/index.js';
import { BaseMessagePublisherProvider, type MessageEnvelope } from '@packages/messaging/index.js';
import {
  type ITemplatesPublicService,
  TEMPLATES_PUBLIC_SERVICE,
} from '@modules/templates/contracts/index.js';
import { NotificationChannelAdapterRegistry } from '../adapters/notification-channel.adapters.js';
import {
  type INotificationDeliveryPublicService,
  NOTIFICATION_CHANNEL,
  NOTIFICATION_DELIVERY_CODE_TYPES,
  type NotificationChannelCode,
} from '../contracts/index.js';
import { createChannelHealthProbe } from '../helpers/notification-channel-health.helper.js';
import {
  buildChannelJob,
  type NotificationChannelJobInput,
  type NotificationChannelJobPayload,
} from '../helpers/notification-channel-job.helper.js';
import {
  resolveNotificationTemplate,
  type NotificationTemplateContent,
} from '../helpers/notification-template-lookup.helper.js';
import { NotificationDeliveryRepository } from '../repositories/notification-delivery.repository.js';
import type {
  CreateNotificationSuppressionRequest,
  ListNotificationDeliveriesQuery,
  ListNotificationSuppressionsQuery,
  RegisterPushSubscriptionRequest,
  UpdateDeliveryStatusWebhookRequest,
} from '../requests/notification-delivery.requests.js';
import type {
  NotificationDeliveryItemResponse,
  NotificationPushSubscriptionItemResponse,
  NotificationQuotaAndCostSummaryResponse,
  NotificationSuppressionItemResponse,
  RetryDueDeliveriesResponse,
} from '../responses/notification-delivery.response.js';
import type {
  NotificationDeliveryItemView,
  NotificationRecipientContact,
} from '../types/notification-delivery.types.js';
import {
  NotificationDeliveryDispatchService,
  type DispatchExternalChannelDeliveriesParams,
  type DispatchExternalChannelDeliveriesResult,
} from './notification-delivery-dispatch.service.js';
import { NotificationDeliveryGovernanceService } from './notification-delivery-governance.service.js';
import { NotificationDeliveryRetryService } from './notification-delivery-retry.service.js';

@Injectable()
export class NotificationDeliveryService implements INotificationDeliveryPublicService {
  constructor(
    private readonly channelsRepo: NotificationDeliveryRepository,
    private readonly adapterRegistry: NotificationChannelAdapterRegistry,
    private readonly governanceService: NotificationDeliveryGovernanceService,
    private readonly dispatchService: NotificationDeliveryDispatchService,
    private readonly retryService: NotificationDeliveryRetryService,
    @Optional()
    private readonly messagePublisher?: BaseMessagePublisherProvider,
    @Optional()
    @Inject(TEMPLATES_PUBLIC_SERVICE)
    private readonly templatesPublicService?: ITemplatesPublicService | null,
    @Optional()
    private readonly providerRegistry: ProviderRegistryService = defaultProviderRegistry,
  ) {
    this.registerCodeUsageCheckers();
    this.registerChannelHealthProbes();
  }

  /** Đăng ký cách kiểm tra sức khỏe cho nhà cung cấp email và SMS; chưa có bộ gửi thì báo DOWN */
  private registerChannelHealthProbes(): void {
    this.providerRegistry.registerHealthProbe(
      PROVIDER_TYPE.EMAIL,
      '*',
      createChannelHealthProbe(this.adapterRegistry, NOTIFICATION_CHANNEL.EMAIL),
    );
    this.providerRegistry.registerHealthProbe(
      PROVIDER_TYPE.SMS,
      '*',
      createChannelHealthProbe(this.adapterRegistry, NOTIFICATION_CHANNEL.SMS),
    );
  }

  /** Đăng ký bộ đếm nơi đang dùng mã trạng thái gửi và lý do chặn; hiện luôn trả về 0 */
  private registerCodeUsageCheckers(): void {
    defaultCodeRegistry.registerUsageChecker(
      NOTIFICATION_DELIVERY_CODE_TYPES.DELIVERY_STATUS,
      NOTIFICATION_DELIVERY_CODE_TYPES.DELIVERY_STATUS,
      async () => 0,
    );
    defaultCodeRegistry.registerUsageChecker(
      NOTIFICATION_DELIVERY_CODE_TYPES.SUPPRESSION_REASON,
      NOTIFICATION_DELIVERY_CODE_TYPES.SUPPRESSION_REASON,
      async () => 0,
    );
  }

  /** Tìm mẫu thông báo theo mã, kênh, ngôn ngữ; không có thì lấy mẫu mặc định hệ thống, hết thì null */
  public async resolveTemplateByCode(
    code: string,
    channel: NotificationChannelCode,
    locale = 'vi',
  ): Promise<NotificationTemplateContent | null> {
    return resolveNotificationTemplate(
      this.channelsRepo,
      this.templatesPublicService,
      code,
      channel,
      locale,
    );
  }

  // ==================== 1. MULTI-CHANNEL BATCH DISPATCH, QUOTA, SUPPRESSION & RETRY ====================

  /** Gửi một thông báo ra email, SMS, thông báo đẩy cho danh sách người nhận */
  public async dispatchExternalChannelDeliveries(
    params: DispatchExternalChannelDeliveriesParams,
  ): Promise<DispatchExternalChannelDeliveriesResult> {
    return this.dispatchService.dispatch(params);
  }

  // ==================== 2. RETRY & WEBHOOK STATUS TRACKING ====================

  /** Gửi lại một lượt gửi theo yêu cầu */
  public async retrySingleDelivery(
    deliveryId: number,
    actor?: UserIdentity,
    locale = 'vi',
  ): Promise<NotificationDeliveryItemResponse> {
    return this.retryService.retrySingleDelivery(deliveryId, actor, locale);
  }

  /** Gửi lại các lượt đã đến hạn thử lại */
  public async retryDueDeliveries(
    now: Date = new Date(),
    actor?: UserIdentity,
    locale = 'vi',
  ): Promise<RetryDueDeliveriesResponse> {
    return this.retryService.retryDueDeliveries(now, actor, locale);
  }

  /** Cập nhật trạng thái một lượt gửi theo kết quả nhà cung cấp báo về */
  public async updateDeliveryStatusWebhook(
    deliveryId: number,
    input: UpdateDeliveryStatusWebhookRequest,
    actor?: UserIdentity,
    locale = 'vi',
  ): Promise<NotificationDeliveryItemResponse> {
    return this.governanceService.updateDeliveryStatusWebhook(deliveryId, input, actor, locale);
  }

  /** Lấy danh sách lượt gửi thông báo có lọc và phân trang */
  public async listDeliveries(
    query: ListNotificationDeliveriesQuery,
    locale = 'vi',
  ): Promise<PaginatedResult<NotificationDeliveryItemResponse>> {
    return this.governanceService.listDeliveries(query, locale);
  }

  /** Lấy mọi lượt gửi qua các kênh của một thông báo */
  public async listDeliveriesForNotification(
    notificationId: number,
    locale = 'vi',
  ): Promise<NotificationDeliveryItemView[]> {
    return this.governanceService.listDeliveriesForNotification(notificationId, locale);
  }

  // ==================== 3. SUPPRESSION LIST MANAGEMENT ====================

  public async listSuppressions(
    query: ListNotificationSuppressionsQuery,
    locale = 'vi',
  ): Promise<PaginatedResult<NotificationSuppressionItemResponse>> {
    return this.governanceService.listSuppressions(query, locale);
  }

  /** Thêm một địa chỉ vào danh sách chặn gửi do quản trị viên chọn */
  public async addSuppression(
    input: CreateNotificationSuppressionRequest,
    actor?: UserIdentity,
    locale = 'vi',
  ): Promise<NotificationSuppressionItemResponse> {
    return this.governanceService.addSuppression(input, actor, locale);
  }

  /** Gỡ một địa chỉ khỏi danh sách chặn gửi; không tìm thấy thì báo lỗi */
  public async removeSuppression(
    id: number,
    actor?: UserIdentity,
  ): Promise<{ removed: boolean; id: number }> {
    return this.governanceService.removeSuppression(id, actor);
  }

  // ==================== 4. PUSH SUBSCRIPTIONS MANAGEMENT ====================

  public async listUserPushSubscriptions(
    userId: number,
  ): Promise<NotificationPushSubscriptionItemResponse[]> {
    return this.governanceService.listUserPushSubscriptions(userId);
  }

  /** Đăng ký hoặc cập nhật một thiết bị nhận thông báo đẩy cho người dùng */
  public async registerPushSubscription(
    userId: number,
    input: RegisterPushSubscriptionRequest,
    actor?: UserIdentity,
  ): Promise<NotificationPushSubscriptionItemResponse> {
    return this.governanceService.registerPushSubscription(userId, input, actor);
  }

  /** Xóa một thiết bị nhận thông báo đẩy của người dùng; không tìm thấy thì báo lỗi */
  public async unregisterPushSubscription(
    userId: number,
    subscriptionId: number,
    actor?: UserIdentity,
  ): Promise<{ removed: true; id: number }> {
    return this.governanceService.unregisterPushSubscription(userId, subscriptionId, actor);
  }

  /** Liệt kê lượt gửi, địa chỉ bị chặn và thiết bị còn giữ thông tin của một người */
  public async listPersonalDataOfRecipient(
    recipient: NotificationRecipientContact,
  ): Promise<Record<string, unknown>[]> {
    return this.governanceService.listPersonalDataOfRecipient(recipient);
  }

  /** Xóa thông tin của một người khỏi lượt gửi, danh sách chặn và danh sách thiết bị */
  public async erasePersonalDataOfRecipient(
    recipient: NotificationRecipientContact,
  ): Promise<{ readonly erasedCount: number; readonly anonymizedCount: number }> {
    return this.governanceService.erasePersonalDataOfRecipient(recipient);
  }

  // ==================== 5. QUOTA & COST TRACKING SUMMARY ====================

  public async getQuotaAndCostSummary(
    organizationUnitId?: number | null,
    now: Date = new Date(),
  ): Promise<NotificationQuotaAndCostSummaryResponse> {
    return this.governanceService.getQuotaAndCostSummary(organizationUnitId, now);
  }

  /**
   * Đẩy công việc gửi Email / SMS / Push Notification vào Queue chuyên biệt:
   * - Nếu là thông báo Bảo mật / OTP (`isCritical = true` hoặc `category === SECURITY`): đẩy vào `system.critical` với `priority = CRITICAL (1)`.
   * - Nếu là thông báo đơn lẻ thông thường: đẩy vào `system.notifications` với `priority = HIGH (5)`.
   * - Nếu là gửi hàng loạt theo lô (`recipients.length > 1`): đẩy vào `system.notifications` với `priority = NORMAL (50)`.
   */
  public async enqueueChannelJob(
    input: NotificationChannelJobInput,
  ): Promise<MessageEnvelope<NotificationChannelJobPayload> | null> {
    if (!this.messagePublisher) return null;
    const { topic, payload, targetQueue, options } = buildChannelJob(input);
    return this.messagePublisher.publish(topic, payload, targetQueue, options);
  }
}

export { NotificationDeliveryService as NotificationChannelsService };

import { Injectable, Optional } from '@nestjs/common';
import {
  BadRequestAppException,
  NotFoundAppException,
  ProviderRegistryService,
  defaultProviderRegistry,
} from '@packages/kernel/index.js';
import { AuditLogService, type UserIdentity } from '@packages/security/index.js';
import {
  NOTIFICATION_DELIVERY_AUDIT_META,
  NOTIFICATION_DELIVERY_STATUS,
  NOTIFICATION_ERROR_TYPE,
  parseNotificationChannel,
} from '../contracts/index.js';
import { ERASED_RECIPIENT } from '../enum/notification-delivery.enum.js';
import { resolveNotificationRuntimeConfig } from '../helpers/notification-delivery-config.helper.js';
import { rerouteFromPausedProvider } from '../helpers/notification-provider-selection.helper.js';
import { NotificationDeliveryMapper } from '../mappers/notification-delivery.mapper.js';
import { NotificationDeliveryRepository } from '../repositories/notification-delivery.repository.js';
import type {
  NotificationDeliveryItemResponse,
  RetryDueDeliveriesResponse,
} from '../responses/notification-delivery.response.js';
import type { NotificationDeliveryItemView } from '../types/notification-delivery.types.js';
import { NotificationProviderSendService } from './notification-provider-send.service.js';

/** Tiến trình đang gửi mà chết giữa chừng thì sau khoảng này tin mới được gửi lại */
const HOLD_WHILE_SENDING_MS = 10 * 60_000;

/** Gửi lại thông báo: một lượt theo yêu cầu, hoặc mọi lượt đã đến hạn */
@Injectable()
export class NotificationDeliveryRetryService {
  constructor(
    private readonly channelsRepo: NotificationDeliveryRepository,
    private readonly mapper: NotificationDeliveryMapper,
    @Optional()
    private readonly providerRegistry: ProviderRegistryService = defaultProviderRegistry,
    private readonly sendService: NotificationProviderSendService,
    @Optional() private readonly auditLogService?: AuditLogService,
  ) {}

  /** Gửi lại một lượt; đã gửi rồi thì thôi, địa chỉ đang bị chặn thì không gửi */
  public async retrySingleDelivery(
    deliveryId: number,
    actor?: UserIdentity,
    locale = 'vi',
  ): Promise<NotificationDeliveryItemResponse> {
    const delivery = await this.channelsRepo.findDeliveryById(deliveryId);
    if (!delivery) {
      throw new NotFoundAppException('notification-delivery.deliveryNotFound', { id: deliveryId });
    }

    // Idempotency guard: if already SENT or DELIVERED, do NOT resend!
    if (
      Number(delivery.status) === NOTIFICATION_DELIVERY_STATUS.SENT ||
      Number(delivery.status) === NOTIFICATION_DELIVERY_STATUS.DELIVERED
    ) {
      return this.mapper.toDeliveryItemView(delivery, locale);
    }

    if (
      Number(delivery.status) === NOTIFICATION_DELIVERY_STATUS.SUPPRESSED ||
      delivery.destination === ERASED_RECIPIENT
    ) {
      throw new BadRequestAppException('notification-delivery.cannotRetrySuppressedDestination');
    }

    const runtimeConfig = resolveNotificationRuntimeConfig(delivery.organizationUnitId ?? null);

    // Check if destination was suppressed in the meantime
    const activeBlocked = await this.channelsRepo.findActiveSuppressionsForDestinations(
      Number(delivery.channel),
      [delivery.destination],
    );
    if (activeBlocked.has(delivery.destination.trim().toLowerCase())) {
      delivery.status = NOTIFICATION_DELIVERY_STATUS.SUPPRESSED;
      delivery.errorType = NOTIFICATION_ERROR_TYPE.SUPPRESSED;
      delivery.errorCode = 'DESTINATION_SUPPRESSED';
      delivery.errorMessage = 'Destination is currently in active suppression list';
      delivery.nextRetryAt = null;
      const savedSuppressed = await this.channelsRepo.saveEntity(delivery);
      return this.mapper.toDeliveryItemView(savedSuppressed, locale);
    }

    const updated = await this.sendService.attempt({
      delivery,
      runtimeConfig,
    });

    await this.recordAudit(
      actor,
      'RETRY_NOTIFICATION_DELIVERY',
      NOTIFICATION_DELIVERY_AUDIT_META.ENTITY_DELIVERY,
      String(deliveryId),
      null,
      { status: updated.status, attemptCount: updated.attemptCount },
    );

    return this.mapper.toDeliveryItemView(updated, locale);
  }

  /** Gửi lại các lượt đã đến hạn thử lại rồi trả về số thành công, số hẹn tiếp và số hỏng hẳn */
  public async retryDueDeliveries(
    now: Date = new Date(),
    actor?: UserIdentity,
    locale = 'vi',
  ): Promise<RetryDueDeliveriesResponse> {
    // Bước 1: lấy các lượt đã đến hạn rồi gửi lại
    const runtimeConfig = resolveNotificationRuntimeConfig(null);
    const dueList = await this.channelsRepo.findDueRetryDeliveries(
      now,
      runtimeConfig.dispatchBatchSize,
    );
    let retriedCount = 0;
    const updatedViews: NotificationDeliveryItemView[] = [];

    for (const delivery of dueList) {
      if (
        Number(delivery.status) === NOTIFICATION_DELIVERY_STATUS.SENT ||
        Number(delivery.status) === NOTIFICATION_DELIVERY_STATUS.DELIVERED
      ) {
        continue;
      }
      const channel = parseNotificationChannel(delivery.channel);
      if (!rerouteFromPausedProvider(this.providerRegistry, delivery, channel)) {
        continue;
      }
      // Tính từ lúc gửi tin này, vì một lượt quét nhiều tin có thể kéo dài hơn thời gian giữ chỗ
      const heldUntil = new Date(Date.now() + HOLD_WHILE_SENDING_MS);
      if (!(await this.channelsRepo.holdForRetry(Number(delivery.id), now, heldUntil))) {
        continue;
      }

      retriedCount++;
      const updated = await this.sendService.attempt({ delivery, runtimeConfig });
      updatedViews.push(this.mapper.toDeliveryItemView(updated, locale));
    }

    // Bước 2: đếm kết quả và ghi nhật ký
    const counts = {
      scannedCount: dueList.length,
      retriedCount,
      ...countRetryResults(updatedViews),
    };
    if (retriedCount > 0) {
      await this.recordAudit(
        actor,
        'RETRY_DUE_NOTIFICATION_DELIVERIES',
        NOTIFICATION_DELIVERY_AUDIT_META.ENTITY_DELIVERY,
        'batch',
        null,
        counts,
      );
    }
    return { ...counts, items: updatedViews };
  }

  /** Ghi nhật ký kiểm toán cho việc gửi thông báo; lỗi khi ghi được bỏ qua */
  private async recordAudit(
    actor: UserIdentity | undefined,
    action: string,
    resourceType: string,
    resourceId: string,
    beforeData: Record<string, unknown> | null,
    afterData: Record<string, unknown> | null,
  ): Promise<void> {
    if (!this.auditLogService) return;
    await this.auditLogService
      .record({
        actor: actor ?? null,
        actorUserId: actor?.id ?? null,
        actorIdentifier: actor?.email ?? actor?.username ?? 'system',
        module: NOTIFICATION_DELIVERY_AUDIT_META.MODULE,
        feature: 'multi_channel_notifications',
        action,
        resourceType,
        resourceId,
        beforeData,
        afterData,
      })
      .catch(() => undefined);
  }
}

/** Chia kết quả gửi lại thành: thành công, hẹn tiếp, hỏng hẳn */
function countRetryResults(views: readonly NotificationDeliveryItemView[]) {
  let succeededCount = 0;
  let rescheduledCount = 0;
  let permanentFailedCount = 0;
  for (const view of views) {
    if (
      view.status === NOTIFICATION_DELIVERY_STATUS.SENT ||
      view.status === NOTIFICATION_DELIVERY_STATUS.DELIVERED
    ) {
      succeededCount++;
    } else if (view.status === NOTIFICATION_DELIVERY_STATUS.QUEUED) {
      rescheduledCount++;
    } else {
      permanentFailedCount++;
    }
  }
  return { succeededCount, rescheduledCount, permanentFailedCount };
}

import { performance } from 'node:perf_hooks';
import { Injectable, Optional } from '@nestjs/common';
import { ProviderRegistryService, defaultProviderRegistry } from '@packages/kernel/index.js';
import {
  NotificationChannelAdapterRegistry,
  type PushSubscriptionTarget,
} from '../adapters/notification-channel.adapters.js';
import {
  NOTIFICATION_CHANNEL,
  NOTIFICATION_DELIVERY_STATUS,
  NOTIFICATION_ERROR_TYPE,
  NOTIFICATION_SUPPRESSION_REASON,
  parseNotificationChannel,
  type NotificationChannelCode,
} from '../contracts/index.js';
import type { NotificationDeliveryEntity } from '../entities/notification-delivery.entity.js';
import {
  computeExponentialBackoffRetryAt,
  resolveCurrentQuotaPeriodKeys,
} from '../helpers/notification-delivery-policy.helper.js';
import { toPushSubscriptionTarget } from '../helpers/notification-delivery-task.helper.js';
import {
  mapChannelToProviderType,
  rerouteFromPausedProvider,
} from '../helpers/notification-provider-selection.helper.js';
import { NotificationDeliveryRepository } from '../repositories/notification-delivery.repository.js';
import type { ResolvedNotificationRuntimeConfig } from '../types/notification-delivery.types.js';

type ChannelAdapter = NonNullable<ReturnType<NotificationChannelAdapterRegistry['getAdapter']>>;
type ProviderSendResult = Awaited<ReturnType<ChannelAdapter['send']>>;
type QuotaPeriodKeys = ReturnType<typeof resolveCurrentQuotaPeriodKeys>;

export interface ProviderSendParams {
  delivery: NotificationDeliveryEntity;
  renderedHtml?: string | null | undefined;
  pushSubscription?: PushSubscriptionTarget | null | undefined;
  metadata?: Record<string, unknown> | null | undefined;
  runtimeConfig: ResolvedNotificationRuntimeConfig;
  suppressedSet?: Set<string> | undefined;
}

/** Gọi nhà cung cấp gửi thật một lượt gửi đã lưu, rồi lưu kết quả */
@Injectable()
export class NotificationProviderSendService {
  constructor(
    private readonly channelsRepo: NotificationDeliveryRepository,
    private readonly adapterRegistry: NotificationChannelAdapterRegistry,
    @Optional()
    private readonly providerRegistry: ProviderRegistryService = defaultProviderRegistry,
  ) {}

  /** Lỗi tạm thời thì hẹn gửi lại, lỗi hẳn thì đánh dấu hỏng */
  public async attempt(params: ProviderSendParams): Promise<NotificationDeliveryEntity> {
    const { delivery, runtimeConfig } = params;
    const channel = parseNotificationChannel(delivery.channel);
    const now = new Date();
    const periodKeys = resolveCurrentQuotaPeriodKeys(now);

    // Bước 1: nhà cung cấp tạm dừng mà không có dự phòng thì hẹn lại
    if (!rerouteFromPausedProvider(this.providerRegistry, delivery, channel)) {
      return this.postponeForPausedProvider(delivery, runtimeConfig, now);
    }

    // Bước 2: tìm bộ gửi của kênh, tính thêm một lần thử
    const adapter = this.adapterRegistry.getAdapter(channel);
    delivery.attemptCount = Number(delivery.attemptCount ?? 0) + 1;
    if (!adapter) {
      return this.failForMissingAdapter(delivery, channel, now);
    }

    // Bước 3: gửi
    const sendResult = await this.callProvider(adapter, channel, params);

    // Bước 4: lưu kết quả
    if (sendResult.success) {
      return this.saveSent(delivery, channel, sendResult, now, periodKeys);
    }
    const isTransient =
      sendResult.errorType === NOTIFICATION_ERROR_TYPE.TRANSIENT ||
      sendResult.errorType === NOTIFICATION_ERROR_TYPE.RATE_LIMITED;
    const canRetry =
      isTransient &&
      runtimeConfig.retryEnabled &&
      delivery.attemptCount < Number(delivery.maxAttempts ?? runtimeConfig.retryMaxAttempts);

    delivery.errorType = sendResult.errorType;
    delivery.errorCode = sendResult.errorCode;
    delivery.errorMessage = sendResult.errorMessage;

    if (canRetry) {
      delivery.status = NOTIFICATION_DELIVERY_STATUS.QUEUED;
      delivery.nextRetryAt = computeExponentialBackoffRetryAt(
        delivery.attemptCount,
        runtimeConfig.retryBaseDelaySec,
        now,
      );
      return this.channelsRepo.saveEntity(delivery);
    }

    const savedFailed = await this.saveFailed(delivery, channel, now, periodKeys);
    if (sendResult.shouldSuppressDestination && runtimeConfig.autoSuppressOnPermanentFailure) {
      await this.suppressDestination(delivery, channel, sendResult, params.suppressedSet);
    }
    return savedFailed;
  }

  /** Giữ lượt gửi ở hàng chờ, ít nhất 30 giây sau mới thử lại */
  private postponeForPausedProvider(
    delivery: NotificationDeliveryEntity,
    runtimeConfig: ResolvedNotificationRuntimeConfig,
    now: Date,
  ): Promise<NotificationDeliveryEntity> {
    delivery.status = NOTIFICATION_DELIVERY_STATUS.QUEUED;
    delivery.errorType = NOTIFICATION_ERROR_TYPE.TRANSIENT;
    delivery.errorCode = 'PROVIDER_PAUSED';
    delivery.errorMessage = `Provider '${delivery.providerCode}' is currently paused`;
    delivery.nextRetryAt = new Date(
      now.getTime() + Math.max(30, runtimeConfig.retryBaseDelaySec) * 1000,
    );
    return this.channelsRepo.saveEntity(delivery);
  }

  /** Kênh không có bộ gửi: hỏng hẳn */
  private failForMissingAdapter(
    delivery: NotificationDeliveryEntity,
    channel: NotificationChannelCode,
    now: Date,
  ): Promise<NotificationDeliveryEntity> {
    delivery.status = NOTIFICATION_DELIVERY_STATUS.FAILED;
    delivery.errorType = NOTIFICATION_ERROR_TYPE.PERMANENT;
    delivery.errorCode = 'ADAPTER_NOT_FOUND';
    delivery.errorMessage = `No provider adapter registered for channel ${channel}`;
    delivery.failedAt = now;
    delivery.nextRetryAt = null;
    return this.channelsRepo.saveEntity(delivery);
  }

  /** Gửi qua bộ gửi của kênh và ghi lại thời gian, kết quả cho nhà cung cấp */
  private async callProvider(
    adapter: ChannelAdapter,
    channel: NotificationChannelCode,
    params: ProviderSendParams,
  ): Promise<ProviderSendResult> {
    const { delivery, renderedHtml, runtimeConfig } = params;
    const registryType = mapChannelToProviderType(channel);
    let pushSubscription = params.pushSubscription ?? null;
    if (channel === NOTIFICATION_CHANNEL.PUSH && !pushSubscription) {
      pushSubscription = await this.findPushSubscription(delivery);
    }
    const effectiveMetadata = this.mergeProviderConfig(delivery, channel, params.metadata);

    const sendStarted = performance.now();
    const sendResult = await adapter.send({
      channel,
      providerCode: delivery.providerCode,
      destination: delivery.destination,
      subject: delivery.renderedSubject,
      body: delivery.renderedBody,
      htmlBody: renderedHtml ?? null,
      fromAddress: runtimeConfig.emailFromAddress,
      fromName: runtimeConfig.emailFromName,
      senderId: runtimeConfig.smsSenderId,
      pushSubscription,
      idempotencyKey: delivery.idempotencyKey,
      metadata: effectiveMetadata,
    });
    const sendLatencyMs = performance.now() - sendStarted;
    if (registryType && this.providerRegistry.hasProvidersOfType(registryType)) {
      void this.providerRegistry.recordInvocation({
        providerType: registryType,
        providerCode: delivery.providerCode,
        success: sendResult.success,
        latencyMs: sendLatencyMs,
        errorCode: sendResult.errorCode,
        errorMessage: sendResult.errorMessage,
        organizationUnitId: delivery.organizationUnitId ?? null,
      });
    }
    return sendResult;
  }

  /** Khi gửi lại: tìm lại thiết bị theo mã thiết bị đã lưu */
  private async findPushSubscription(
    delivery: NotificationDeliveryEntity,
  ): Promise<PushSubscriptionTarget | null> {
    if (!this.channelsRepo.findActivePushSubscriptionsByUserIds) return null;
    const activeSubs = await this.channelsRepo.findActivePushSubscriptionsByUserIds([
      Number(delivery.recipientUserId),
    ]);
    const matched = activeSubs.find((s) => s.deviceToken === delivery.destination);
    return matched ? toPushSubscriptionTarget(matched) : null;
  }

  /** Ghép cấu hình của nhà cung cấp vào dữ liệu kèm theo; giá trị người gọi truyền vào được ưu tiên */
  private mergeProviderConfig(
    delivery: NotificationDeliveryEntity,
    channel: NotificationChannelCode,
    metadata: Record<string, unknown> | null | undefined,
  ): Record<string, unknown> | null {
    const registryType = mapChannelToProviderType(channel);
    const providerSnapshot =
      registryType && this.providerRegistry.hasProvidersOfType(registryType)
        ? this.providerRegistry.findByDomainRefOrCode(registryType, delivery.providerCode)
        : null;
    if (!providerSnapshot || Object.keys(providerSnapshot.config ?? {}).length === 0) {
      return metadata ?? null;
    }
    return {
      ...(metadata ?? {}),
      providerConfig: {
        ...providerSnapshot.config,
        ...(metadata?.providerConfig && typeof metadata.providerConfig === 'object'
          ? (metadata.providerConfig as Record<string, unknown>)
          : {}),
      },
    };
  }

  /** Lưu lượt gửi thành công rồi cộng số đã gửi và chi phí */
  private async saveSent(
    delivery: NotificationDeliveryEntity,
    channel: NotificationChannelCode,
    sendResult: ProviderSendResult,
    now: Date,
    periodKeys: QuotaPeriodKeys,
  ): Promise<NotificationDeliveryEntity> {
    delivery.status =
      sendResult.status === 'DELIVERED'
        ? NOTIFICATION_DELIVERY_STATUS.DELIVERED
        : NOTIFICATION_DELIVERY_STATUS.SENT;
    delivery.providerMessageId = sendResult.providerMessageId;
    delivery.errorType = NOTIFICATION_ERROR_TYPE.NONE;
    delivery.errorCode = null;
    delivery.errorMessage = null;
    delivery.nextRetryAt = null;
    delivery.sentAt = now;
    delivery.deliveredAt = sendResult.status === 'DELIVERED' ? now : null;
    delivery.failedAt = null;

    const saved = await this.channelsRepo.saveEntity(delivery);
    await this.channelsRepo.recordQuotaDelta({
      channel,
      providerCode: delivery.providerCode,
      dailyPeriodKey: periodKeys.dailyPeriodKey,
      monthlyPeriodKey: periodKeys.monthlyPeriodKey,
      currency: delivery.currency,
      sentDelta: 1,
      deliveredDelta: sendResult.status === 'DELIVERED' ? 1 : 0,
      segmentsDelta: Number(delivery.segmentsCount ?? 1),
      costDelta: Number(delivery.estimatedCost ?? 0),
    });
    return saved;
  }

  /** Lỗi hẳn hoặc hết số lần thử: đánh dấu hỏng, không tính tiền */
  private async saveFailed(
    delivery: NotificationDeliveryEntity,
    channel: NotificationChannelCode,
    now: Date,
    periodKeys: QuotaPeriodKeys,
  ): Promise<NotificationDeliveryEntity> {
    delivery.status = NOTIFICATION_DELIVERY_STATUS.FAILED;
    delivery.nextRetryAt = null;
    delivery.failedAt = now;
    delivery.estimatedCost = '0.0000';

    const savedFailed = await this.channelsRepo.saveEntity(delivery);
    await this.channelsRepo.recordQuotaDelta({
      channel,
      providerCode: delivery.providerCode,
      dailyPeriodKey: periodKeys.dailyPeriodKey,
      monthlyPeriodKey: periodKeys.monthlyPeriodKey,
      currency: delivery.currency,
      failedDelta: 1,
    });
    return savedFailed;
  }

  /** Đưa địa chỉ hỏng vào danh sách chặn; thiết bị đẩy thì tắt luôn */
  private async suppressDestination(
    delivery: NotificationDeliveryEntity,
    channel: NotificationChannelCode,
    sendResult: ProviderSendResult,
    suppressedSet: Set<string> | undefined,
  ): Promise<void> {
    const reason =
      sendResult.suppressionReason ??
      (channel === NOTIFICATION_CHANNEL.PUSH
        ? NOTIFICATION_SUPPRESSION_REASON.UNREGISTERED_TOKEN
        : NOTIFICATION_SUPPRESSION_REASON.HARD_BOUNCE);

    await this.channelsRepo.upsertSuppression({
      channel,
      destination: delivery.destination,
      reason,
      providerCode: delivery.providerCode,
      errorCode: sendResult.errorCode,
      errorMessage: sendResult.errorMessage,
      sourceNotificationId: Number(delivery.notificationId),
    });
    suppressedSet?.add(delivery.destination.toLowerCase());

    if (channel === NOTIFICATION_CHANNEL.PUSH) {
      await this.channelsRepo.deactivatePushToken(
        delivery.destination,
        sendResult.errorMessage ?? 'Unregistered push token',
      );
    }
  }
}

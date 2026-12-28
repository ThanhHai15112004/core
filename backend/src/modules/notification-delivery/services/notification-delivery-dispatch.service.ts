import { Inject, Injectable, Optional } from '@nestjs/common';
import { type IUsersPublicService, USERS_PUBLIC_SERVICE } from '@modules/users/contracts/index.js';
import {
  NOTIFICATION_CHANNEL,
  NOTIFICATION_DELIVERY_STATUS,
  type NotificationChannelCode,
} from '../contracts/index.js';
import type { NotificationPushSubscriptionEntity } from '../entities/notification-push-subscription.entity.js';
import { chunkItemsIntoBatches } from '../helpers/notification-delivery-policy.helper.js';
import { summarizeChannelDeliveries } from '../helpers/notification-delivery-summary.helper.js';
import {
  buildDeliveryTasks,
  type PendingChannelDeliveryTask,
} from '../helpers/notification-delivery-task.helper.js';
import { NotificationDeliveryMapper } from '../mappers/notification-delivery.mapper.js';
import { NotificationDeliveryRepository } from '../repositories/notification-delivery.repository.js';
import type {
  DispatchExternalChannelNotificationInput,
  DispatchExternalChannelRecipientEntryInput,
  NotificationBatchDeliverySummaryView,
  NotificationDeliveryItemView,
  ResolvedNotificationRuntimeConfig,
} from '../types/notification-delivery.types.js';
import { NotificationDeliveryTaskService } from './notification-delivery-task.service.js';

export interface DispatchExternalChannelDeliveriesParams {
  notification: DispatchExternalChannelNotificationInput;
  savedRecipients: readonly DispatchExternalChannelRecipientEntryInput[];
  recipientUserIds: readonly number[];
  templateCode?: string | null | undefined;
  templateVariables?: Record<string, unknown> | null | undefined;
  locale?: string | undefined;
  callerIdempotencyKey?: string | null | undefined;
  metadata?: Record<string, unknown> | null | undefined;
  runtimeConfig: ResolvedNotificationRuntimeConfig;
}

export interface DispatchExternalChannelDeliveriesResult {
  readonly deliveries: NotificationDeliveryItemView[];
  readonly summary: NotificationBatchDeliverySummaryView;
}

type TaskBatches = ReturnType<typeof chunkItemsIntoBatches<PendingChannelDeliveryTask>>;

/** Gửi một thông báo ra các kênh ngoài cho nhiều người nhận, theo lô và đúng tốc độ cho phép */
@Injectable()
export class NotificationDeliveryDispatchService {
  constructor(
    private readonly channelsRepo: NotificationDeliveryRepository,
    private readonly mapper: NotificationDeliveryMapper,
    private readonly taskService: NotificationDeliveryTaskService,
    @Optional()
    @Inject(USERS_PUBLIC_SERVICE)
    private readonly usersPublicService?: IUsersPublicService | null,
  ) {}

  /** Chuẩn bị danh sách việc gửi, gửi từng việc rồi tổng hợp kết quả */
  public async dispatch(
    params: DispatchExternalChannelDeliveriesParams,
  ): Promise<DispatchExternalChannelDeliveriesResult> {
    const { notification, recipientUserIds, runtimeConfig } = params;
    const externalRecipients = params.savedRecipients.filter(
      (r) => Number(r.channel) !== NOTIFICATION_CHANNEL.IN_APP,
    );

    if (externalRecipients.length === 0) {
      return {
        deliveries: [],
        summary: summarizeChannelDeliveries(
          [],
          { totalBatches: 0, deduplicatedCount: 0 },
          runtimeConfig,
        ),
      };
    }

    // Bước 1: lấy thông tin liên hệ và thiết bị của người nhận
    const contactByUserId = await this.loadContacts(recipientUserIds);
    const hasPush = externalRecipients.some((r) => Number(r.channel) === NOTIFICATION_CHANNEL.PUSH);
    const pushSubsByUserId = await this.loadPushSubscriptions(hasPush, recipientUserIds);

    // Bước 2: lập danh sách việc gửi và lấy trước danh sách địa chỉ bị chặn
    const tasks = buildDeliveryTasks({
      notification,
      recipients: externalRecipients,
      contactByUserId,
      pushSubsByUserId,
      templateCode: params.templateCode,
      templateVariables: params.templateVariables,
      locale: params.locale ?? 'vi',
      callerIdempotencyKey: params.callerIdempotencyKey,
      metadata: params.metadata,
      runtimeConfig,
    });
    const suppressedByChannel = await this.loadSuppressions(tasks);

    // Bước 3: chia lô rồi gửi
    const batches = chunkItemsIntoBatches(
      tasks,
      runtimeConfig.dispatchBatchSize,
      notification.code,
    );
    const { deliveries, deduplicatedCount } = await this.sendBatches(
      batches,
      suppressedByChannel,
      runtimeConfig,
    );

    // Bước 4: tổng hợp kết quả
    return {
      deliveries,
      summary: summarizeChannelDeliveries(
        deliveries,
        { totalBatches: batches.length, deduplicatedCount },
        runtimeConfig,
      ),
    };
  }

  /** Lấy email, số điện thoại, tên, ngôn ngữ của nhiều người dùng trong một lần */
  private async loadContacts(recipientUserIds: readonly number[]) {
    const contacts =
      this.usersPublicService?.findUserContactsByIds && recipientUserIds.length > 0
        ? await this.usersPublicService.findUserContactsByIds(recipientUserIds)
        : [];
    return new Map(contacts.map((c) => [Number(c.id), c]));
  }

  /** Lấy các thiết bị nhận thông báo đẩy, gom theo người dùng; không gửi đẩy thì bỏ qua */
  private async loadPushSubscriptions(hasPush: boolean, recipientUserIds: readonly number[]) {
    const pushSubs = hasPush
      ? await this.channelsRepo.findActivePushSubscriptionsByUserIds(recipientUserIds)
      : [];
    const pushSubsByUserId = new Map<number, NotificationPushSubscriptionEntity[]>();
    for (const sub of pushSubs) {
      const uid = Number(sub.userId);
      const list = pushSubsByUserId.get(uid) ?? [];
      list.push(sub);
      pushSubsByUserId.set(uid, list);
    }
    return pushSubsByUserId;
  }

  /** Lấy trước địa chỉ đang bị chặn theo từng kênh để khỏi hỏi DB cho từng người */
  private async loadSuppressions(tasks: readonly PendingChannelDeliveryTask[]) {
    const suppressedByChannel = new Map<NotificationChannelCode, Set<string>>();
    for (const ch of [
      NOTIFICATION_CHANNEL.EMAIL,
      NOTIFICATION_CHANNEL.SMS,
      NOTIFICATION_CHANNEL.PUSH,
    ] as const) {
      const dests = tasks.filter((t) => t.channel === ch).map((t) => t.destination);
      if (dests.length > 0) {
        const blocked = await this.channelsRepo.findActiveSuppressionsForDestinations(ch, dests);
        suppressedByChannel.set(ch, blocked);
      } else {
        suppressedByChannel.set(ch, new Set());
      }
    }
    return suppressedByChannel;
  }

  /** Gửi lần lượt từng việc; đủ số lượt trong một giây thì chờ sang giây kế tiếp */
  private async sendBatches(
    batches: TaskBatches,
    suppressedByChannel: ReadonlyMap<NotificationChannelCode, Set<string>>,
    runtimeConfig: ResolvedNotificationRuntimeConfig,
  ) {
    const deliveries: NotificationDeliveryItemView[] = [];
    let deduplicatedCount = 0;
    const maxPerSec = Math.max(0, Math.floor(runtimeConfig.dispatchRateLimitPerSec ?? 0));
    let rateWindowStartMs = Date.now();
    let sentInCurrentWindow = 0;

    for (const batch of batches) {
      for (const task of batch.items) {
        if (maxPerSec > 0 && sentInCurrentWindow >= maxPerSec) {
          const elapsedMs = Date.now() - rateWindowStartMs;
          if (elapsedMs < 1000) {
            await new Promise<void>((resolve) => setTimeout(resolve, 1000 - elapsedMs));
          }
          rateWindowStartMs = Date.now();
          sentInCurrentWindow = 0;
        }

        const result = await this.taskService.execute({
          task,
          batchKey: batch.batchKey,
          suppressedSet: suppressedByChannel.get(task.channel) ?? new Set(),
          runtimeConfig,
        });

        if (
          !result.deduplicated &&
          result.entity.status !== NOTIFICATION_DELIVERY_STATUS.SUPPRESSED
        ) {
          sentInCurrentWindow++;
        }
        if (result.deduplicated) {
          deduplicatedCount++;
        }
        deliveries.push(this.mapper.toDeliveryItemView(result.entity, task.locale));
      }
    }
    return { deliveries, deduplicatedCount };
  }
}

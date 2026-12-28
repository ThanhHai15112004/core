import type { UserNotificationContactView } from '@modules/users/contracts/index.js';
import type { PushSubscriptionTarget } from '../adapters/notification-channel.adapters.js';
import {
  NOTIFICATION_CHANNEL,
  parseNotificationChannel,
  type NotificationChannelCode,
} from '../contracts/index.js';
import type { NotificationPushSubscriptionEntity } from '../entities/notification-push-subscription.entity.js';
import type {
  DispatchExternalChannelNotificationInput,
  DispatchExternalChannelRecipientEntryInput,
  ResolvedNotificationRuntimeConfig,
} from '../types/notification-delivery.types.js';

export interface PendingChannelDeliveryTask {
  readonly notification: DispatchExternalChannelNotificationInput;
  readonly recipientEntry: DispatchExternalChannelRecipientEntryInput | null;
  readonly recipientUserId: number;
  readonly channel: NotificationChannelCode;
  readonly destination: string;
  readonly contact: UserNotificationContactView | undefined;
  readonly templateCode: string | null;
  readonly templateVariables: Record<string, unknown>;
  readonly locale: string;
  readonly pushSubscription?: PushSubscriptionTarget | null | undefined;
  readonly callerIdempotencyKey?: string | null | undefined;
  readonly metadata?: Record<string, unknown> | null | undefined;
}

export interface BuildDeliveryTasksInput {
  readonly notification: DispatchExternalChannelNotificationInput;
  readonly recipients: readonly DispatchExternalChannelRecipientEntryInput[];
  readonly contactByUserId: ReadonlyMap<number, UserNotificationContactView>;
  readonly pushSubsByUserId: ReadonlyMap<number, NotificationPushSubscriptionEntity[]>;
  readonly templateCode: string | null | undefined;
  readonly templateVariables: Record<string, unknown> | null | undefined;
  readonly locale: string;
  readonly callerIdempotencyKey: string | null | undefined;
  readonly metadata: Record<string, unknown> | null | undefined;
  readonly runtimeConfig: ResolvedNotificationRuntimeConfig;
}

type TaskDestination = Pick<PendingChannelDeliveryTask, 'destination' | 'pushSubscription'>;

/** Lập danh sách việc cần gửi: mỗi người nhận trên mỗi kênh, mỗi thiết bị một việc */
export function buildDeliveryTasks(input: BuildDeliveryTasksInput): PendingChannelDeliveryTask[] {
  const { notification, metadata, templateCode, callerIdempotencyKey } = input;
  const tasks: PendingChannelDeliveryTask[] = [];

  for (const rec of input.recipients) {
    const ch = parseNotificationChannel(rec.channel);
    if (!isChannelFeatureFlagEnabled(ch, input.runtimeConfig)) {
      continue;
    }

    const uid = Number(rec.recipientUserId);
    const contact = input.contactByUserId.get(uid);
    const sharedFields = {
      notification,
      recipientEntry: rec,
      recipientUserId: uid,
      channel: ch,
      contact,
      templateCode: templateCode ?? null,
      templateVariables: buildTemplateVariables(input, uid, contact),
      locale: contact?.preferredLocale || input.locale || 'vi',
      callerIdempotencyKey,
      metadata,
    };
    const userSubs = input.pushSubsByUserId.get(uid) ?? [];
    for (const target of resolveDestinations(ch, contact, userSubs, metadata)) {
      tasks.push({ ...sharedFields, ...target });
    }
  }
  return tasks;
}

/** Giá trị điền vào mẫu thông báo của một người nhận */
function buildTemplateVariables(
  input: BuildDeliveryTasksInput,
  uid: number,
  contact: UserNotificationContactView | undefined,
): Record<string, unknown> {
  return {
    title: input.notification.title,
    content: input.notification.content,
    fullName: contact?.fullName ?? `User #${uid}`,
    username: contact?.username ?? `user_${uid}`,
    email: contact?.email ?? '',
    phone: contact?.phone ?? '',
    ...(input.templateVariables ?? {}),
  };
}

/** Địa chỉ nhận theo kênh: ưu tiên địa chỉ được chỉ định riêng, rồi mới tới thông tin người dùng */
function resolveDestinations(
  channel: NotificationChannelCode,
  contact: UserNotificationContactView | undefined,
  userSubs: readonly NotificationPushSubscriptionEntity[],
  metadata: Record<string, unknown> | null | undefined,
): TaskDestination[] {
  const overrides =
    metadata?.destinationOverrides && typeof metadata.destinationOverrides === 'object'
      ? (metadata.destinationOverrides as Record<string, string>)
      : {};

  if (channel === NOTIFICATION_CHANNEL.EMAIL) {
    const destination =
      overrides.EMAIL ??
      (typeof metadata?.emailOverride === 'string' ? metadata.emailOverride : null) ??
      contact?.email ??
      '';
    return [{ destination }];
  }
  if (channel === NOTIFICATION_CHANNEL.SMS) {
    const destination =
      overrides.SMS ??
      (typeof metadata?.phoneOverride === 'string' ? metadata.phoneOverride : null) ??
      contact?.phone ??
      '';
    return [{ destination }];
  }
  if (channel === NOTIFICATION_CHANNEL.PUSH) {
    const overrideToken =
      overrides.PUSH ??
      (typeof metadata?.pushTokenOverride === 'string' ? metadata.pushTokenOverride : null);
    if (overrideToken) return [{ destination: overrideToken, pushSubscription: null }];
    if (userSubs.length === 0) return [{ destination: '', pushSubscription: null }];
    return userSubs.map((sub) => ({
      destination: sub.deviceToken,
      pushSubscription: toPushSubscriptionTarget(sub),
    }));
  }
  return [];
}

/** Lấy phần thông tin thiết bị cần để gửi thông báo đẩy */
export function toPushSubscriptionTarget(
  sub: NotificationPushSubscriptionEntity,
): PushSubscriptionTarget {
  return {
    endpoint: sub.endpoint ?? null,
    p256dhKey: sub.p256dhKey ?? null,
    authKey: sub.authKey ?? null,
    platform: sub.platform ?? null,
    deviceName: sub.deviceName ?? null,
  };
}

/** Kiểm tra cờ tính năng của một kênh thông báo có đang bật không */
function isChannelFeatureFlagEnabled(
  channel: NotificationChannelCode,
  runtimeConfig: ResolvedNotificationRuntimeConfig,
): boolean {
  if (channel === NOTIFICATION_CHANNEL.EMAIL) return runtimeConfig.emailFeatureEnabled;
  if (channel === NOTIFICATION_CHANNEL.SMS) return runtimeConfig.smsFeatureEnabled;
  if (channel === NOTIFICATION_CHANNEL.PUSH) return runtimeConfig.pushFeatureEnabled;
  return runtimeConfig.inAppFeatureEnabled;
}

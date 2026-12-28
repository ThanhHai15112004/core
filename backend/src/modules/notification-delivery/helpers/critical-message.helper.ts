import {
  PROVIDER_TYPE,
  defaultProviderRegistry,
  type ProviderTypeName,
} from '@packages/kernel/index.js';
import type {
  ChannelProviderSendResult,
  INotificationChannelProviderAdapter,
} from '../adapters/notification-channel.adapters.js';
import {
  NOTIFICATION_CHANNEL,
  type NotificationChannelCode,
} from '../enum/notification-delivery.enum.js';
import { resolveNotificationRuntimeConfig } from './notification-delivery-config.helper.js';

export interface CriticalMessage {
  readonly topic: string;
  readonly destination: string;
  readonly code?: string | undefined;
  readonly templateCode?: string | undefined;
  readonly idempotencyKey: string;
  readonly metadata?: Record<string, unknown> | null | undefined;
}

export interface ConfiguredProvider {
  readonly providerCode: string;
  readonly providerConfig: Record<string, unknown>;
}

const LOG_ONLY_PROVIDER = 'CONSOLE';

const PROVIDER_TYPE_BY_CHANNEL: Partial<Record<NotificationChannelCode, ProviderTypeName>> = {
  [NOTIFICATION_CHANNEL.EMAIL]: PROVIDER_TYPE.EMAIL,
  [NOTIFICATION_CHANNEL.SMS]: PROVIDER_TYPE.SMS,
};

/** Tìm nhà cung cấp admin đã chọn cho kênh; chưa chọn thì trả mã rỗng để bộ gửi dùng cấu hình chung */
export function findConfiguredProvider(channel: NotificationChannelCode): ConfiguredProvider {
  const providerType = PROVIDER_TYPE_BY_CHANNEL[channel];
  if (providerType) {
    const { provider, blockedByPolicy } = defaultProviderRegistry.resolveProvider({ providerType });
    if (blockedByPolicy) {
      return { providerCode: LOG_ONLY_PROVIDER, providerConfig: {} };
    }
    if (provider && provider.domainRefCode !== LOG_ONLY_PROVIDER) {
      return {
        providerCode: provider.providerCode.toUpperCase(),
        providerConfig: provider.config,
      };
    }
  }

  const providerInSettings = readProviderFromSettings(channel);
  return {
    providerCode: providerInSettings === LOG_ONLY_PROVIDER ? '' : providerInSettings,
    providerConfig: {},
  };
}

/** Đọc mã nhà cung cấp của kênh trong cài đặt thông báo */
function readProviderFromSettings(channel: NotificationChannelCode): string {
  const settings = resolveNotificationRuntimeConfig();
  if (channel === NOTIFICATION_CHANNEL.SMS) return settings.smsProvider.trim().toUpperCase();
  if (channel === NOTIFICATION_CHANNEL.PUSH) return settings.pushProvider.trim().toUpperCase();
  return settings.emailProvider.trim().toUpperCase();
}

/** Gửi ngay một tin khẩn (mã OTP, đặt lại mật khẩu, cảnh báo) qua nhà cung cấp đang cấu hình */
export async function sendCriticalMessage(
  adapter: INotificationChannelProviderAdapter,
  message: CriticalMessage,
): Promise<ChannelProviderSendResult> {
  const { providerCode, providerConfig } = findConfiguredProvider(adapter.channel);

  return adapter.send({
    channel: adapter.channel,
    providerCode,
    destination: message.destination,
    subject: `[CRITICAL] ${message.templateCode ?? message.topic}`,
    body: message.code
      ? `Verification code: ${message.code}`
      : `Critical security alert: ${message.topic}`,
    idempotencyKey: message.idempotencyKey,
    metadata: { ...message.metadata, providerConfig },
  });
}

import {
  PROVIDER_TYPE,
  type ProviderRegistryService,
  type ProviderTypeName,
} from '@packages/kernel/index.js';
import { NOTIFICATION_CHANNEL, type NotificationChannelCode } from '../contracts/index.js';
import type { NotificationDeliveryEntity } from '../entities/notification-delivery.entity.js';
import type { ResolvedNotificationRuntimeConfig } from '../types/notification-delivery.types.js';

/** Đổi kênh thông báo sang loại nhà cung cấp; chỉ có với email và SMS, kênh khác trả về null */
export function mapChannelToProviderType(
  channel: NotificationChannelCode,
): ProviderTypeName | null {
  if (channel === NOTIFICATION_CHANNEL.EMAIL) return PROVIDER_TYPE.EMAIL;
  if (channel === NOTIFICATION_CHANNEL.SMS) return PROVIDER_TYPE.SMS;
  return null;
}

/** Chọn nhà cung cấp cho kênh theo đơn vị; bị chính sách chặn thì trả kèm lý do chặn */
export function resolveChannelProviderSelection(
  providerRegistry: ProviderRegistryService,
  channel: NotificationChannelCode,
  runtimeConfig: ResolvedNotificationRuntimeConfig,
  organizationUnitId?: number | null,
): { readonly providerCode: string; readonly blockedReason: string | null } {
  const registryType = mapChannelToProviderType(channel);
  if (registryType && providerRegistry.hasProvidersOfType(registryType)) {
    const resolution = providerRegistry.resolveProvider({
      providerType: registryType,
      organizationUnitId: organizationUnitId ?? null,
    });
    if (resolution.resolved && resolution.provider) {
      return {
        providerCode: resolution.provider.providerCode.toUpperCase(),
        blockedReason: null,
      };
    }
    if (resolution.blockedByPolicy) {
      return {
        providerCode: (
          resolution.primaryProviderCode ?? resolveProviderCodeForChannel(channel, runtimeConfig)
        ).toUpperCase(),
        blockedReason: resolution.reason,
      };
    }
  }
  return {
    providerCode: resolveProviderCodeForChannel(channel, runtimeConfig),
    blockedReason: null,
  };
}

/** Lấy mã nhà cung cấp của kênh theo cấu hình; chưa cấu hình thì dùng CONSOLE */
function resolveProviderCodeForChannel(
  channel: NotificationChannelCode,
  runtimeConfig: ResolvedNotificationRuntimeConfig,
): string {
  if (channel === NOTIFICATION_CHANNEL.EMAIL) {
    return (runtimeConfig.emailProvider || 'CONSOLE').trim().toUpperCase();
  }
  if (channel === NOTIFICATION_CHANNEL.SMS) {
    return (runtimeConfig.smsProvider || 'CONSOLE').trim().toUpperCase();
  }
  if (channel === NOTIFICATION_CHANNEL.PUSH) {
    return (runtimeConfig.pushProvider || 'CONSOLE').trim().toUpperCase();
  }
  return 'IN_APP';
}

/**
 * Nhà cung cấp của lượt gửi đang tạm dừng thì đổi sang nhà cung cấp dự phòng.
 * Trả về false khi đang tạm dừng mà không có ai thay.
 */
export function rerouteFromPausedProvider(
  providerRegistry: ProviderRegistryService,
  delivery: NotificationDeliveryEntity,
  channel: NotificationChannelCode,
): boolean {
  const registryType = mapChannelToProviderType(channel);
  const isPaused =
    registryType &&
    providerRegistry.hasProvidersOfType(registryType) &&
    providerRegistry.isProviderPaused(registryType, delivery.providerCode);
  if (!isPaused) return true;

  const route = providerRegistry.resolveProvider({
    providerType: registryType,
    organizationUnitId: delivery.organizationUnitId ?? null,
  });
  if (
    route.resolved &&
    route.provider?.providerCode &&
    !providerRegistry.isProviderPaused(registryType, route.provider.providerCode)
  ) {
    delivery.providerCode = route.provider.providerCode;
    return true;
  }
  return false;
}

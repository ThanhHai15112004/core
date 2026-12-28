import { defaultSettingRegistry } from '@packages/kernel/index.js';
import {
  NOTIFICATION_DELIVERY_SETTING_KEYS,
  type NotificationChannelName,
} from '../enum/notification-delivery.enum.js';
import type {
  DefaultCategoryChannelMatrix,
  ResolvedNotificationRuntimeConfig,
} from '../types/notification-delivery.types.js';

export const DEFAULT_NOTIFICATION_PREFERENCE_MATRIX: DefaultCategoryChannelMatrix = {
  SYSTEM: { inApp: true, email: true, sms: false, push: true },
  WORK: { inApp: true, email: true, sms: false, push: true },
  SECURITY: { inApp: true, email: true, sms: true, push: true },
  ANNOUNCEMENT: { inApp: true, email: false, sms: false, push: true },
};

const VALID_CHANNEL_NAMES = new Set<NotificationChannelName>(['IN_APP', 'EMAIL', 'SMS', 'PUSH']);

/** Làm sạch danh sách kênh gửi tin trong cài đặt, bỏ tên sai và trùng; rỗng thì dùng danh sách mặc định */
function normalizeChannelNameList(
  raw: unknown,
  fallback: readonly NotificationChannelName[],
): NotificationChannelName[] {
  if (!Array.isArray(raw)) return [...fallback];
  const result: NotificationChannelName[] = [];
  for (const item of raw) {
    const norm = String(item ?? '')
      .trim()
      .toUpperCase() as NotificationChannelName;
    if (VALID_CHANNEL_NAMES.has(norm) && !result.includes(norm)) {
      result.push(norm);
    }
  }
  return result.length > 0 ? result : [...fallback];
}

/** Ghép cài đặt kênh nhận mặc định theo từng loại thông báo với bảng mặc định có sẵn trong code */
function normalizeDefaultPreferenceMatrix(raw: unknown): DefaultCategoryChannelMatrix {
  const result: DefaultCategoryChannelMatrix = {
    SYSTEM: { ...DEFAULT_NOTIFICATION_PREFERENCE_MATRIX.SYSTEM! },
    WORK: { ...DEFAULT_NOTIFICATION_PREFERENCE_MATRIX.WORK! },
    SECURITY: { ...DEFAULT_NOTIFICATION_PREFERENCE_MATRIX.SECURITY! },
    ANNOUNCEMENT: { ...DEFAULT_NOTIFICATION_PREFERENCE_MATRIX.ANNOUNCEMENT! },
  };

  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return result;
  }

  for (const [key, val] of Object.entries(raw as Record<string, unknown>)) {
    if (!val || typeof val !== 'object' || Array.isArray(val)) continue;
    const catKey = key.trim().toUpperCase();
    const record = val as Record<string, unknown>;
    const base = result[catKey] ?? { inApp: true, email: true, sms: false, push: true };
    result[catKey] = {
      inApp: typeof record.inApp === 'boolean' ? record.inApp : base.inApp,
      email: typeof record.email === 'boolean' ? record.email : base.email,
      sms: typeof record.sms === 'boolean' ? record.sms : base.sms,
      push: typeof record.push === 'boolean' ? record.push : base.push,
    };
  }

  return result;
}

/** Kênh đang bật, kênh mặc định và bảng kênh nhận theo loại thông báo */
export function readChannelChoices(
  settingCtx: { organizationUnitId: number } | undefined,
): Pick<
  ResolvedNotificationRuntimeConfig,
  'enabledChannels' | 'defaultChannels' | 'defaultPreferenceMatrix'
> {
  const rawEnabledChannels = defaultSettingRegistry.getJson<unknown>(
    NOTIFICATION_DELIVERY_SETTING_KEYS.CHANNELS_ENABLED,
    settingCtx,
    ['IN_APP', 'EMAIL', 'SMS', 'PUSH'],
  );
  const enabledChannels = normalizeChannelNameList(rawEnabledChannels, [
    'IN_APP',
    'EMAIL',
    'SMS',
    'PUSH',
  ]);

  const rawDefaultChannels = defaultSettingRegistry.getJson<unknown>(
    NOTIFICATION_DELIVERY_SETTING_KEYS.CHANNELS_DEFAULT,
    settingCtx,
    ['IN_APP'],
  );
  const defaultChannels = normalizeChannelNameList(rawDefaultChannels, ['IN_APP']).filter((c) =>
    enabledChannels.includes(c),
  );

  const rawDefaultMatrix = defaultSettingRegistry.getJson<unknown>(
    NOTIFICATION_DELIVERY_SETTING_KEYS.DEFAULT_PREFERENCE_MATRIX,
    settingCtx,
    DEFAULT_NOTIFICATION_PREFERENCE_MATRIX,
  );
  const defaultPreferenceMatrix = normalizeDefaultPreferenceMatrix(rawDefaultMatrix);
  return {
    enabledChannels,
    defaultChannels: defaultChannels.length > 0 ? defaultChannels : ['IN_APP'],
    defaultPreferenceMatrix,
  };
}

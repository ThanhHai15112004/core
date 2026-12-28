import {
  defaultFeatureFlagRegistry,
  defaultSettingRegistry,
  discoverInstalledModules,
} from '@packages/kernel/index.js';
import {
  NOTIFICATION_DELIVERY_FEATURE_FLAG_KEYS,
  NOTIFICATION_DELIVERY_SETTING_KEYS,
} from '../enum/notification-delivery.enum.js';
import type { ResolvedNotificationRuntimeConfig } from '../types/notification-delivery.types.js';
import { readChannelChoices } from './notification-channel-choices.helper.js';

export { DEFAULT_NOTIFICATION_PREFERENCE_MATRIX } from './notification-channel-choices.helper.js';

type SettingContext = { organizationUnitId: number } | undefined;

interface FlagContext {
  userId?: string;
  roles?: readonly string[];
  organizationUnitIds?: string[];
}

/** Công tắc chung: có gửi thông báo không, có hiện trong ứng dụng không */
function readMainSwitches(
  settingCtx: SettingContext,
  flagCtx: FlagContext,
): Pick<ResolvedNotificationRuntimeConfig, 'enabled' | 'inAppFeatureEnabled'> {
  const enabled = defaultSettingRegistry.getBoolean(
    NOTIFICATION_DELIVERY_SETTING_KEYS.ENABLED,
    settingCtx,
    true,
  );
  const inAppFeatureEnabled = defaultFeatureFlagRegistry.isEnabled(
    NOTIFICATION_DELIVERY_FEATURE_FLAG_KEYS.IN_APP_ENABLED,
    flagCtx,
  );
  return {
    enabled,
    inAppFeatureEnabled,
  };
}

/** Gửi theo đơn vị và theo vai trò: module có cài không, các công tắc */
function readTargetingConfig(
  settingCtx: SettingContext,
  flagCtx: FlagContext,
): Pick<
  ResolvedNotificationRuntimeConfig,
  | 'orgUnitModuleInstalled'
  | 'orgUnitTargetingEnabled'
  | 'orgUnitBroadcastFlagEnabled'
  | 'orgUnitIncludeSubUnitsDefault'
  | 'roleTargetingEnabled'
  | 'roleBroadcastFlagEnabled'
> {
  const registryModules = defaultFeatureFlagRegistry.getInstalledModules();
  const activeInstalledModules =
    registryModules.length > 0 ? registryModules : discoverInstalledModules();
  const installedModules = new Set(activeInstalledModules.map((m) => m.trim().toLowerCase()));
  const orgUnitModuleInstalled = installedModules.has('organizations');
  const orgUnitTargetingEnabled = defaultSettingRegistry.getBoolean(
    NOTIFICATION_DELIVERY_SETTING_KEYS.ORG_UNIT_TARGETING_ENABLED,
    settingCtx,
    true,
  );
  const orgUnitBroadcastFlagEnabled = defaultFeatureFlagRegistry.isEnabled(
    NOTIFICATION_DELIVERY_FEATURE_FLAG_KEYS.ORG_UNIT_BROADCAST,
    flagCtx,
  );
  const orgUnitIncludeSubUnitsDefault = defaultSettingRegistry.getBoolean(
    NOTIFICATION_DELIVERY_SETTING_KEYS.ORG_UNIT_INCLUDE_SUB_UNITS_DEFAULT,
    settingCtx,
    true,
  );
  const roleTargetingEnabled = defaultSettingRegistry.getBoolean(
    NOTIFICATION_DELIVERY_SETTING_KEYS.ROLE_TARGETING_ENABLED,
    settingCtx,
    true,
  );
  const roleBroadcastFlagEnabled = defaultFeatureFlagRegistry.isEnabled(
    NOTIFICATION_DELIVERY_FEATURE_FLAG_KEYS.ROLE_BROADCAST,
    flagCtx,
  );
  return {
    orgUnitModuleInstalled,
    orgUnitTargetingEnabled,
    orgUnitBroadcastFlagEnabled,
    orgUnitIncludeSubUnitsDefault,
    roleTargetingEnabled,
    roleBroadcastFlagEnabled,
  };
}

/** Người dùng được tự chỉnh những gì và hộp thư thông báo hoạt động ra sao */
function readInboxConfig(
  settingCtx: SettingContext,
  flagCtx: FlagContext,
): Pick<
  ResolvedNotificationRuntimeConfig,
  | 'allowUserCustomization'
  | 'userPreferencesFlagEnabled'
  | 'lockSecurityInApp'
  | 'autoReadOnOpen'
  | 'retentionDays'
  | 'pollingIntervalSec'
> {
  const allowUserCustomization = defaultSettingRegistry.getBoolean(
    NOTIFICATION_DELIVERY_SETTING_KEYS.ALLOW_USER_CUSTOMIZATION,
    settingCtx,
    true,
  );
  const userPreferencesFlagEnabled = defaultFeatureFlagRegistry.isEnabled(
    NOTIFICATION_DELIVERY_FEATURE_FLAG_KEYS.USER_PREFERENCES,
    flagCtx,
  );
  const lockSecurityInApp = defaultSettingRegistry.getBoolean(
    NOTIFICATION_DELIVERY_SETTING_KEYS.LOCK_SECURITY_IN_APP,
    settingCtx,
    true,
  );
  const autoReadOnOpen = defaultSettingRegistry.getBoolean(
    NOTIFICATION_DELIVERY_SETTING_KEYS.AUTO_READ_ON_OPEN,
    settingCtx,
    true,
  );
  const retentionDays = defaultSettingRegistry.getNumber(
    NOTIFICATION_DELIVERY_SETTING_KEYS.RETENTION_DAYS,
    settingCtx,
    90,
  );
  const pollingIntervalSec = defaultSettingRegistry.getNumber(
    NOTIFICATION_DELIVERY_SETTING_KEYS.POLLING_INTERVAL_SEC,
    settingCtx,
    30,
  );
  return {
    allowUserCustomization,
    userPreferencesFlagEnabled,
    lockSecurityInApp,
    autoReadOnOpen,
    retentionDays,
    pollingIntervalSec,
  };
}

/** Giới hạn số người nhận, độ dài nội dung và số dòng mỗi trang */
function readSizeLimits(
  settingCtx: SettingContext,
): Pick<
  ResolvedNotificationRuntimeConfig,
  | 'maxRecipientsPerBatch'
  | 'maxTitleLength'
  | 'maxBodyLength'
  | 'paginationDefaultPageSize'
  | 'paginationMaxPageSize'
> {
  const maxRecipientsPerBatch = defaultSettingRegistry.getNumber(
    NOTIFICATION_DELIVERY_SETTING_KEYS.MAX_RECIPIENTS_PER_BATCH,
    settingCtx,
    5000,
  );
  const maxTitleLength = defaultSettingRegistry.getNumber(
    NOTIFICATION_DELIVERY_SETTING_KEYS.MAX_TITLE_LENGTH,
    settingCtx,
    255,
  );
  const maxBodyLength = defaultSettingRegistry.getNumber(
    NOTIFICATION_DELIVERY_SETTING_KEYS.MAX_BODY_LENGTH,
    settingCtx,
    5000,
  );
  const paginationDefaultPageSize = defaultSettingRegistry.getNumber(
    NOTIFICATION_DELIVERY_SETTING_KEYS.PAGINATION_DEFAULT_PAGE_SIZE,
    settingCtx,
    20,
  );
  const paginationMaxPageSize = defaultSettingRegistry.getNumber(
    NOTIFICATION_DELIVERY_SETTING_KEYS.PAGINATION_MAX_PAGE_SIZE,
    settingCtx,
    100,
  );
  return {
    maxRecipientsPerBatch,
    maxTitleLength,
    maxBodyLength,
    paginationDefaultPageSize,
    paginationMaxPageSize,
  };
}

/** Cài đặt kênh email: bật tắt, nhà cung cấp, người gửi, hạn mức, đơn giá */
function readEmailConfig(
  settingCtx: SettingContext,
  flagCtx: FlagContext,
): Pick<
  ResolvedNotificationRuntimeConfig,
  | 'emailFeatureEnabled'
  | 'emailProvider'
  | 'emailFromAddress'
  | 'emailFromName'
  | 'emailDailyQuota'
  | 'emailCostPerMessage'
> {
  const emailFeatureEnabled = defaultFeatureFlagRegistry.isEnabled(
    NOTIFICATION_DELIVERY_FEATURE_FLAG_KEYS.EMAIL_ENABLED,
    flagCtx,
  );
  const emailProvider = defaultSettingRegistry.getString(
    NOTIFICATION_DELIVERY_SETTING_KEYS.EMAIL_PROVIDER,
    settingCtx,
    'CONSOLE',
  );
  const emailFromAddress = defaultSettingRegistry.getString(
    NOTIFICATION_DELIVERY_SETTING_KEYS.EMAIL_FROM_ADDRESS,
    settingCtx,
    'no-reply@core.local',
  );
  const emailFromName = defaultSettingRegistry.getString(
    NOTIFICATION_DELIVERY_SETTING_KEYS.EMAIL_FROM_NAME,
    settingCtx,
    'Core System',
  );
  const emailDailyQuota = defaultSettingRegistry.getNumber(
    NOTIFICATION_DELIVERY_SETTING_KEYS.EMAIL_DAILY_QUOTA,
    settingCtx,
    50000,
  );
  const emailCostPerMessage = defaultSettingRegistry.getNumber(
    NOTIFICATION_DELIVERY_SETTING_KEYS.EMAIL_COST_PER_MESSAGE,
    settingCtx,
    20,
  );
  return {
    emailFeatureEnabled,
    emailProvider,
    emailFromAddress,
    emailFromName,
    emailDailyQuota,
    emailCostPerMessage,
  };
}

/** Cài đặt kênh SMS: bật tắt, nhà cung cấp, tên người gửi, hạn mức, ngân sách, đơn giá */
function readSmsConfig(
  settingCtx: SettingContext,
  flagCtx: FlagContext,
): Pick<
  ResolvedNotificationRuntimeConfig,
  | 'smsFeatureEnabled'
  | 'smsProvider'
  | 'smsSenderId'
  | 'smsDailyQuota'
  | 'smsMonthlyBudget'
  | 'smsCostPerSegment'
> {
  const smsFeatureEnabled = defaultFeatureFlagRegistry.isEnabled(
    NOTIFICATION_DELIVERY_FEATURE_FLAG_KEYS.SMS_ENABLED,
    flagCtx,
  );
  const smsProvider = defaultSettingRegistry.getString(
    NOTIFICATION_DELIVERY_SETTING_KEYS.SMS_PROVIDER,
    settingCtx,
    'CONSOLE',
  );
  const smsSenderId = defaultSettingRegistry.getString(
    NOTIFICATION_DELIVERY_SETTING_KEYS.SMS_SENDER_ID,
    settingCtx,
    'CORE_APP',
  );
  const smsDailyQuota = defaultSettingRegistry.getNumber(
    NOTIFICATION_DELIVERY_SETTING_KEYS.SMS_DAILY_QUOTA,
    settingCtx,
    10000,
  );
  const smsMonthlyBudget = defaultSettingRegistry.getNumber(
    NOTIFICATION_DELIVERY_SETTING_KEYS.SMS_MONTHLY_BUDGET,
    settingCtx,
    5000000,
  );
  const smsCostPerSegment = defaultSettingRegistry.getNumber(
    NOTIFICATION_DELIVERY_SETTING_KEYS.SMS_COST_PER_SEGMENT,
    settingCtx,
    800,
  );
  return {
    smsFeatureEnabled,
    smsProvider,
    smsSenderId,
    smsDailyQuota,
    smsMonthlyBudget,
    smsCostPerSegment,
  };
}

/** Cài đặt kênh thông báo đẩy: bật tắt, nhà cung cấp, hạn mức, đơn giá */
function readPushConfig(
  settingCtx: SettingContext,
  flagCtx: FlagContext,
): Pick<
  ResolvedNotificationRuntimeConfig,
  'pushFeatureEnabled' | 'pushProvider' | 'pushDailyQuota' | 'pushCostPerMessage'
> {
  const pushFeatureEnabled = defaultFeatureFlagRegistry.isEnabled(
    NOTIFICATION_DELIVERY_FEATURE_FLAG_KEYS.PUSH_ENABLED,
    flagCtx,
  );
  const pushProvider = defaultSettingRegistry.getString(
    NOTIFICATION_DELIVERY_SETTING_KEYS.PUSH_PROVIDER,
    settingCtx,
    'CONSOLE',
  );
  const pushDailyQuota = defaultSettingRegistry.getNumber(
    NOTIFICATION_DELIVERY_SETTING_KEYS.PUSH_DAILY_QUOTA,
    settingCtx,
    100000,
  );
  const pushCostPerMessage = defaultSettingRegistry.getNumber(
    NOTIFICATION_DELIVERY_SETTING_KEYS.PUSH_COST_PER_MESSAGE,
    settingCtx,
    0,
  );
  return {
    pushFeatureEnabled,
    pushProvider,
    pushDailyQuota,
    pushCostPerMessage,
  };
}

/** Cách gửi theo lô, gửi lại, tự chặn địa chỉ hỏng và cách tính hạn mức */
function readDispatchConfig(
  settingCtx: SettingContext,
): Pick<
  ResolvedNotificationRuntimeConfig,
  | 'dispatchBatchSize'
  | 'dispatchRateLimitPerSec'
  | 'retryEnabled'
  | 'retryMaxAttempts'
  | 'retryBaseDelaySec'
  | 'autoSuppressOnPermanentFailure'
  | 'quotaCurrency'
  | 'quotaHardStopOnExceed'
> {
  const dispatchBatchSize = defaultSettingRegistry.getNumber(
    NOTIFICATION_DELIVERY_SETTING_KEYS.DISPATCH_BATCH_SIZE,
    settingCtx,
    100,
  );
  const dispatchRateLimitPerSec = defaultSettingRegistry.getNumber(
    NOTIFICATION_DELIVERY_SETTING_KEYS.DISPATCH_RATE_LIMIT_PER_SEC,
    settingCtx,
    50,
  );
  const retryEnabled = defaultSettingRegistry.getBoolean(
    NOTIFICATION_DELIVERY_SETTING_KEYS.RETRY_ENABLED,
    settingCtx,
    true,
  );
  const retryMaxAttempts = defaultSettingRegistry.getNumber(
    NOTIFICATION_DELIVERY_SETTING_KEYS.RETRY_MAX_ATTEMPTS,
    settingCtx,
    3,
  );
  const retryBaseDelaySec = defaultSettingRegistry.getNumber(
    NOTIFICATION_DELIVERY_SETTING_KEYS.RETRY_BASE_DELAY_SEC,
    settingCtx,
    30,
  );
  const autoSuppressOnPermanentFailure = defaultSettingRegistry.getBoolean(
    NOTIFICATION_DELIVERY_SETTING_KEYS.AUTO_SUPPRESS_ON_PERMANENT_FAILURE,
    settingCtx,
    true,
  );
  const quotaCurrency = defaultSettingRegistry.getString(
    NOTIFICATION_DELIVERY_SETTING_KEYS.QUOTA_CURRENCY,
    settingCtx,
    'VND',
  );
  const quotaHardStopOnExceed = defaultSettingRegistry.getBoolean(
    NOTIFICATION_DELIVERY_SETTING_KEYS.QUOTA_HARD_STOP_ON_EXCEED,
    settingCtx,
    true,
  );
  return {
    dispatchBatchSize,
    dispatchRateLimitPerSec,
    retryEnabled,
    retryMaxAttempts,
    retryBaseDelaySec,
    autoSuppressOnPermanentFailure,
    quotaCurrency,
    quotaHardStopOnExceed,
  };
}

/** Gom mọi cài đặt gửi thông báo đang áp dụng cho đơn vị, người dùng: bật tắt, kênh, hạn mức, chi phí */
export function resolveNotificationRuntimeConfig(
  organizationUnitId?: number | null,
  actorContext?: {
    userId?: number | string | null;
    roles?: readonly string[];
  },
): ResolvedNotificationRuntimeConfig {
  const settingCtx =
    organizationUnitId !== undefined && organizationUnitId !== null
      ? { organizationUnitId: Number(organizationUnitId) }
      : undefined;

  const flagCtx = {
    ...(actorContext?.userId !== undefined && actorContext?.userId !== null
      ? { userId: String(actorContext.userId) }
      : {}),
    ...(actorContext?.roles ? { roles: actorContext.roles } : {}),
    ...(organizationUnitId !== undefined && organizationUnitId !== null
      ? { organizationUnitIds: [String(organizationUnitId)] }
      : {}),
  };

  return {
    ...readMainSwitches(settingCtx, flagCtx),
    ...readTargetingConfig(settingCtx, flagCtx),
    ...readInboxConfig(settingCtx, flagCtx),
    ...readSizeLimits(settingCtx),
    ...readChannelChoices(settingCtx),
    ...readEmailConfig(settingCtx, flagCtx),
    ...readSmsConfig(settingCtx, flagCtx),
    ...readPushConfig(settingCtx, flagCtx),
    ...readDispatchConfig(settingCtx),
  };
}

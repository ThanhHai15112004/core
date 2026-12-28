import { defaultCodeRegistry } from '@packages/kernel/index.js';
import {
  NOTIFICATIONS_AUDIT_META,
  NOTIFICATIONS_CODE_TYPES,
  NOTIFICATIONS_FEATURE_FLAG_KEYS,
  NOTIFICATIONS_SEQUENCE_KEYS,
  NOTIFICATIONS_SETTING_KEYS,
  NOTIFICATION_CATEGORY,
  NOTIFICATION_CHANNEL,
  NOTIFICATION_DELIVERY_STATUS,
  NOTIFICATION_DISPATCH_STATUS,
  NOTIFICATION_DOCUMENT_FORMAT,
  NOTIFICATION_ERROR_TYPE,
  NOTIFICATION_INBOX_STATUS,
  NOTIFICATION_PRIORITY,
  NOTIFICATION_PUSH_PLATFORM,
  NOTIFICATION_SUPPRESSION_REASON,
  NOTIFICATION_TARGET_TYPE,
  NOTIFICATION_TEMPLATE_TYPE,
  NOTIFICATION_TEMPLATE_VERSION_STATUS,
  type NotificationCategoryCode,
  type NotificationCategoryName,
  type NotificationChannelCode,
  type NotificationChannelName,
  type NotificationDeliveryStatusCode,
  type NotificationDeliveryStatusName,
  type NotificationDispatchStatusCode,
  type NotificationDispatchStatusName,
  type NotificationDocumentFormatName,
  type NotificationErrorTypeCode,
  type NotificationErrorTypeName,
  type NotificationInboxStatusCode,
  type NotificationInboxStatusName,
  type NotificationPriorityCode,
  type NotificationPriorityName,
  type NotificationPushPlatformCode,
  type NotificationPushPlatformName,
  type NotificationSuppressionReasonCode,
  type NotificationSuppressionReasonName,
  type NotificationTargetTypeCode,
  type NotificationTargetTypeName,
  type NotificationTemplateTypeName,
  type NotificationTemplateVersionStatusName,
} from '../enum/notifications.enum.js';
import type {
  NotificationBatchDeliverySummaryView,
  NotificationChannelQuotaItemView,
  NotificationDeliveryItemView,
  NotificationDispatchDetailView,
  NotificationDispatchHistoryItemView,
  NotificationInboxItemView,
  NotificationPreferenceItemView,
  NotificationPushSubscriptionItemView,
  NotificationQuotaAndCostSummaryView,
  NotificationSuppressionItemView,
  NotificationTemplateItemView,
  NotificationTemplatePreviewView,
  NotificationTemplateUsageItemView,
  NotificationTemplateVersionItemView,
  NotificationUnreadSummaryView,
  RenderedDocumentFromTemplateView,
  ResolvedNotificationRuntimeConfig,
  TemplateVersionMutationResultView,
} from '../types/notifications.types.js';

export {
  NOTIFICATIONS_AUDIT_META,
  NOTIFICATIONS_CODE_TYPES,
  NOTIFICATIONS_FEATURE_FLAG_KEYS,
  NOTIFICATIONS_SEQUENCE_KEYS,
  NOTIFICATIONS_SETTING_KEYS,
  NOTIFICATION_CATEGORY,
  NOTIFICATION_CHANNEL,
  NOTIFICATION_DELIVERY_STATUS,
  NOTIFICATION_DISPATCH_STATUS,
  NOTIFICATION_DOCUMENT_FORMAT,
  NOTIFICATION_ERROR_TYPE,
  NOTIFICATION_INBOX_STATUS,
  NOTIFICATION_PRIORITY,
  NOTIFICATION_PUSH_PLATFORM,
  NOTIFICATION_SUPPRESSION_REASON,
  NOTIFICATION_TARGET_TYPE,
  NOTIFICATION_TEMPLATE_TYPE,
  NOTIFICATION_TEMPLATE_VERSION_STATUS,
  type NotificationCategoryCode,
  type NotificationCategoryName,
  type NotificationChannelCode,
  type NotificationChannelName,
  type NotificationDeliveryStatusCode,
  type NotificationDeliveryStatusName,
  type NotificationDispatchStatusCode,
  type NotificationDispatchStatusName,
  type NotificationDocumentFormatName,
  type NotificationErrorTypeCode,
  type NotificationErrorTypeName,
  type NotificationInboxStatusCode,
  type NotificationInboxStatusName,
  type NotificationPriorityCode,
  type NotificationPriorityName,
  type NotificationPushPlatformCode,
  type NotificationPushPlatformName,
  type NotificationSuppressionReasonCode,
  type NotificationSuppressionReasonName,
  type NotificationTargetTypeCode,
  type NotificationTargetTypeName,
  type NotificationTemplateTypeName,
  type NotificationTemplateVersionStatusName,
  type NotificationBatchDeliverySummaryView,
  type NotificationChannelQuotaItemView,
  type NotificationDeliveryItemView,
  type NotificationDispatchDetailView,
  type NotificationDispatchHistoryItemView,
  type NotificationInboxItemView,
  type NotificationPreferenceItemView,
  type NotificationPushSubscriptionItemView,
  type NotificationQuotaAndCostSummaryView,
  type NotificationSuppressionItemView,
  type NotificationTemplateItemView,
  type NotificationTemplatePreviewView,
  type NotificationTemplateUsageItemView,
  type NotificationTemplateVersionItemView,
  type NotificationUnreadSummaryView,
  type RenderedDocumentFromTemplateView,
  type ResolvedNotificationRuntimeConfig,
  type TemplateVersionMutationResultView,
};

/** Đổi giá trị nhập vào (số, mã, tên) thành mã số loại thông báo; không nhận ra thì là SYSTEM */
export function parseNotificationCategory(val: unknown): NotificationCategoryCode {
  return defaultCodeRegistry.parseToNumericCode(
    NOTIFICATIONS_CODE_TYPES.CATEGORY,
    val,
    NOTIFICATION_CATEGORY.SYSTEM,
  );
}

/** Đổi mã số loại thông báo sang tên mã như SYSTEM, WORK; mã lạ trả về SYSTEM */
export function getNotificationCategoryName(code: number): NotificationCategoryName {
  return defaultCodeRegistry.getCodeName(
    NOTIFICATIONS_CODE_TYPES.CATEGORY,
    code,
    'SYSTEM',
  ) as NotificationCategoryName;
}

/** Lấy tên hiển thị của loại thông báo theo ngôn ngữ người xem */
export function getNotificationCategoryLabel(code: number, locale = 'vi'): string {
  return defaultCodeRegistry.getLabel(NOTIFICATIONS_CODE_TYPES.CATEGORY, code, locale);
}

/** Đổi giá trị nhập vào thành mã số mức ưu tiên; không nhận ra thì là NORMAL */
export function parseNotificationPriority(val: unknown): NotificationPriorityCode {
  const resolved = defaultCodeRegistry.parseToNumericCode(
    NOTIFICATIONS_CODE_TYPES.PRIORITY,
    val,
    NOTIFICATION_PRIORITY.NORMAL,
  );
  if (
    resolved === NOTIFICATION_PRIORITY.LOW ||
    resolved === NOTIFICATION_PRIORITY.NORMAL ||
    resolved === NOTIFICATION_PRIORITY.HIGH ||
    resolved === NOTIFICATION_PRIORITY.URGENT
  ) {
    return resolved;
  }
  return NOTIFICATION_PRIORITY.NORMAL;
}

/** Đổi mã số mức ưu tiên sang tên LOW, NORMAL, HIGH, URGENT; mã lạ trả về NORMAL */
export function getNotificationPriorityName(code: number): NotificationPriorityName {
  const name = defaultCodeRegistry.getCodeName(NOTIFICATIONS_CODE_TYPES.PRIORITY, code, 'NORMAL');
  if (name === 'LOW' || name === 'NORMAL' || name === 'HIGH' || name === 'URGENT') {
    return name;
  }
  return 'NORMAL';
}

/** Lấy tên hiển thị của mức ưu tiên thông báo theo ngôn ngữ */
export function getNotificationPriorityLabel(code: number, locale = 'vi'): string {
  return defaultCodeRegistry.getLabel(NOTIFICATIONS_CODE_TYPES.PRIORITY, code, locale);
}

/** Đổi giá trị nhập vào thành mã số kiểu người nhận; không nhận ra thì là một người (SINGLE_USER) */
export function parseNotificationTargetType(val: unknown): NotificationTargetTypeCode {
  const resolved = defaultCodeRegistry.parseToNumericCode(
    NOTIFICATIONS_CODE_TYPES.TARGET_TYPE,
    val,
    NOTIFICATION_TARGET_TYPE.SINGLE_USER,
  );
  if (
    resolved === NOTIFICATION_TARGET_TYPE.SINGLE_USER ||
    resolved === NOTIFICATION_TARGET_TYPE.USER_GROUP ||
    resolved === NOTIFICATION_TARGET_TYPE.ROLE ||
    resolved === NOTIFICATION_TARGET_TYPE.ORG_UNIT
  ) {
    return resolved;
  }
  return NOTIFICATION_TARGET_TYPE.SINGLE_USER;
}

/** Đổi mã số kiểu người nhận sang tên như ROLE, ORG_UNIT; mã lạ trả về SINGLE_USER */
export function getNotificationTargetTypeName(code: number): NotificationTargetTypeName {
  const name = defaultCodeRegistry.getCodeName(
    NOTIFICATIONS_CODE_TYPES.TARGET_TYPE,
    code,
    'SINGLE_USER',
  );
  if (name === 'SINGLE_USER' || name === 'USER_GROUP' || name === 'ROLE' || name === 'ORG_UNIT') {
    return name;
  }
  return 'SINGLE_USER';
}

/** Lấy tên hiển thị của kiểu người nhận thông báo theo ngôn ngữ */
export function getNotificationTargetTypeLabel(code: number, locale = 'vi'): string {
  return defaultCodeRegistry.getLabel(NOTIFICATIONS_CODE_TYPES.TARGET_TYPE, code, locale);
}

/** Đổi giá trị nhập vào thành mã số kênh gửi, nhận cả DOC; không nhận ra thì là IN_APP */
export function parseNotificationChannel(val: unknown): NotificationChannelCode {
  if (
    val === NOTIFICATION_CHANNEL.DOCUMENT ||
    val === '5' ||
    String(val ?? '')
      .trim()
      .toUpperCase() === 'DOCUMENT' ||
    String(val ?? '')
      .trim()
      .toUpperCase() === 'DOC'
  ) {
    return NOTIFICATION_CHANNEL.DOCUMENT;
  }
  const resolved = defaultCodeRegistry.parseToNumericCode(
    NOTIFICATIONS_CODE_TYPES.CHANNEL,
    val,
    NOTIFICATION_CHANNEL.IN_APP,
  );
  if (
    resolved === NOTIFICATION_CHANNEL.IN_APP ||
    resolved === NOTIFICATION_CHANNEL.EMAIL ||
    resolved === NOTIFICATION_CHANNEL.SMS ||
    resolved === NOTIFICATION_CHANNEL.PUSH ||
    resolved === NOTIFICATION_CHANNEL.DOCUMENT
  ) {
    return resolved;
  }
  return NOTIFICATION_CHANNEL.IN_APP;
}

/** Đổi mã số kênh gửi sang tên như EMAIL, SMS, PUSH; mã lạ trả về IN_APP */
export function getNotificationChannelName(code: number): NotificationChannelName {
  if (code === NOTIFICATION_CHANNEL.DOCUMENT) {
    return 'DOCUMENT';
  }
  const name = defaultCodeRegistry.getCodeName(NOTIFICATIONS_CODE_TYPES.CHANNEL, code, 'IN_APP');
  if (
    name === 'IN_APP' ||
    name === 'EMAIL' ||
    name === 'SMS' ||
    name === 'PUSH' ||
    name === 'DOCUMENT'
  ) {
    return name;
  }
  return 'IN_APP';
}

/** Đổi giá trị nhập vào thành mã số trạng thái trong hộp thư; không nhận ra thì là ACTIVE */
export function parseNotificationInboxStatus(val: unknown): NotificationInboxStatusCode {
  const resolved = defaultCodeRegistry.parseToNumericCode(
    NOTIFICATIONS_CODE_TYPES.INBOX_STATUS,
    val,
    NOTIFICATION_INBOX_STATUS.ACTIVE,
  );
  if (
    resolved === NOTIFICATION_INBOX_STATUS.ACTIVE ||
    resolved === NOTIFICATION_INBOX_STATUS.ARCHIVED ||
    resolved === NOTIFICATION_INBOX_STATUS.DELETED
  ) {
    return resolved;
  }
  return NOTIFICATION_INBOX_STATUS.ACTIVE;
}

/** Đổi mã số trạng thái hộp thư sang tên ACTIVE, ARCHIVED, DELETED; mã lạ trả về ACTIVE */
export function getNotificationInboxStatusName(code: number): NotificationInboxStatusName {
  const name = defaultCodeRegistry.getCodeName(
    NOTIFICATIONS_CODE_TYPES.INBOX_STATUS,
    code,
    'ACTIVE',
  );
  if (name === 'ACTIVE' || name === 'ARCHIVED' || name === 'DELETED') {
    return name;
  }
  return 'ACTIVE';
}

/** Đổi giá trị nhập vào thành mã số trạng thái gửi; không nhận ra thì là QUEUED */
export function parseNotificationDeliveryStatus(val: unknown): NotificationDeliveryStatusCode {
  const resolved = defaultCodeRegistry.parseToNumericCode(
    NOTIFICATIONS_CODE_TYPES.DELIVERY_STATUS,
    val,
    NOTIFICATION_DELIVERY_STATUS.QUEUED,
  );
  if (
    resolved === NOTIFICATION_DELIVERY_STATUS.QUEUED ||
    resolved === NOTIFICATION_DELIVERY_STATUS.SENT ||
    resolved === NOTIFICATION_DELIVERY_STATUS.DELIVERED ||
    resolved === NOTIFICATION_DELIVERY_STATUS.FAILED ||
    resolved === NOTIFICATION_DELIVERY_STATUS.SUPPRESSED
  ) {
    return resolved;
  }
  return NOTIFICATION_DELIVERY_STATUS.QUEUED;
}

/** Đổi mã số trạng thái gửi sang tên như SENT, FAILED; mã lạ trả về QUEUED */
export function getNotificationDeliveryStatusName(code: number): NotificationDeliveryStatusName {
  const name = defaultCodeRegistry.getCodeName(
    NOTIFICATIONS_CODE_TYPES.DELIVERY_STATUS,
    code,
    'QUEUED',
  );
  if (
    name === 'QUEUED' ||
    name === 'SENT' ||
    name === 'DELIVERED' ||
    name === 'FAILED' ||
    name === 'SUPPRESSED'
  ) {
    return name;
  }
  switch (code) {
    case NOTIFICATION_DELIVERY_STATUS.SENT:
      return 'SENT';
    case NOTIFICATION_DELIVERY_STATUS.DELIVERED:
      return 'DELIVERED';
    case NOTIFICATION_DELIVERY_STATUS.FAILED:
      return 'FAILED';
    case NOTIFICATION_DELIVERY_STATUS.SUPPRESSED:
      return 'SUPPRESSED';
    default:
      return 'QUEUED';
  }
}

/** Lấy tên hiển thị của trạng thái gửi thông báo theo ngôn ngữ */
export function getNotificationDeliveryStatusLabel(code: number, locale = 'vi'): string {
  return defaultCodeRegistry.getLabel(NOTIFICATIONS_CODE_TYPES.DELIVERY_STATUS, code, locale);
}

/** Đổi mã số loại lỗi gửi sang tên như TRANSIENT, PERMANENT; mã lạ trả về NONE */
export function getNotificationErrorTypeName(code: number): NotificationErrorTypeName {
  switch (code) {
    case NOTIFICATION_ERROR_TYPE.TRANSIENT:
      return 'TRANSIENT';
    case NOTIFICATION_ERROR_TYPE.PERMANENT:
      return 'PERMANENT';
    case NOTIFICATION_ERROR_TYPE.RATE_LIMITED:
      return 'RATE_LIMITED';
    case NOTIFICATION_ERROR_TYPE.QUOTA_EXCEEDED:
      return 'QUOTA_EXCEEDED';
    case NOTIFICATION_ERROR_TYPE.SUPPRESSED:
      return 'SUPPRESSED';
    default:
      return 'NONE';
  }
}

/** Đổi giá trị nhập vào thành mã số lý do chặn gửi; không nhận ra thì là MANUAL_BLOCK */
export function parseNotificationSuppressionReason(
  val: unknown,
): NotificationSuppressionReasonCode {
  if (typeof val === 'number') {
    if (val >= 1 && val <= 6) return val as NotificationSuppressionReasonCode;
  }
  if (typeof val === 'string') {
    const upper = val.trim().toUpperCase();
    if (upper in NOTIFICATION_SUPPRESSION_REASON) {
      return NOTIFICATION_SUPPRESSION_REASON[upper as keyof typeof NOTIFICATION_SUPPRESSION_REASON];
    }
  }
  const resolved = defaultCodeRegistry.parseToNumericCode(
    NOTIFICATIONS_CODE_TYPES.SUPPRESSION_REASON,
    val,
    NOTIFICATION_SUPPRESSION_REASON.MANUAL_BLOCK,
  );
  if (resolved >= 1 && resolved <= 6) {
    return resolved as NotificationSuppressionReasonCode;
  }
  return NOTIFICATION_SUPPRESSION_REASON.MANUAL_BLOCK;
}

/** Đổi mã số lý do chặn gửi sang tên như HARD_BOUNCE; mã lạ trả về MANUAL_BLOCK */
export function getNotificationSuppressionReasonName(
  code: number,
): NotificationSuppressionReasonName {
  switch (code) {
    case NOTIFICATION_SUPPRESSION_REASON.HARD_BOUNCE:
      return 'HARD_BOUNCE';
    case NOTIFICATION_SUPPRESSION_REASON.INVALID_FORMAT:
      return 'INVALID_FORMAT';
    case NOTIFICATION_SUPPRESSION_REASON.UNREGISTERED_TOKEN:
      return 'UNREGISTERED_TOKEN';
    case NOTIFICATION_SUPPRESSION_REASON.UNSUBSCRIBED:
      return 'UNSUBSCRIBED';
    case NOTIFICATION_SUPPRESSION_REASON.SPAM_COMPLAINT:
      return 'SPAM_COMPLAINT';
    default:
      return 'MANUAL_BLOCK';
  }
}

/** Lấy tên hiển thị của lý do chặn gửi theo ngôn ngữ */
export function getNotificationSuppressionReasonLabel(code: number, locale = 'vi'): string {
  return defaultCodeRegistry.getLabel(NOTIFICATIONS_CODE_TYPES.SUPPRESSION_REASON, code, locale);
}

/** Đổi giá trị nhập vào thành mã nền tảng thông báo đẩy (Android, iOS); còn lại coi là web */
export function parseNotificationPushPlatform(val: unknown): NotificationPushPlatformCode {
  if (
    val === 2 ||
    val === '2' ||
    String(val).toUpperCase() === 'FCM_ANDROID' ||
    String(val).toUpperCase() === 'FCM'
  ) {
    return NOTIFICATION_PUSH_PLATFORM.FCM_ANDROID;
  }
  if (
    val === 3 ||
    val === '3' ||
    String(val).toUpperCase() === 'APNS_IOS' ||
    String(val).toUpperCase() === 'APNS'
  ) {
    return NOTIFICATION_PUSH_PLATFORM.APNS_IOS;
  }
  return NOTIFICATION_PUSH_PLATFORM.WEB_PUSH;
}

/** Đổi mã nền tảng thông báo đẩy sang tên FCM_ANDROID, APNS_IOS; còn lại là WEB_PUSH */
export function getNotificationPushPlatformName(code: number): NotificationPushPlatformName {
  switch (code) {
    case NOTIFICATION_PUSH_PLATFORM.FCM_ANDROID:
      return 'FCM_ANDROID';
    case NOTIFICATION_PUSH_PLATFORM.APNS_IOS:
      return 'APNS_IOS';
    default:
      return 'WEB_PUSH';
  }
}

export interface DispatchNotificationPublicInput {
  readonly title?: string | undefined;
  readonly content?: string | undefined;
  readonly templateCode?: string | null | undefined;
  readonly templateVariables?: Record<string, unknown> | null | undefined;
  readonly locale?: string | undefined;
  readonly idempotencyKey?: string | null | undefined;
  readonly category?: NotificationCategoryCode | NotificationCategoryName | undefined;
  readonly priority?: NotificationPriorityCode | NotificationPriorityName | undefined;
  readonly targetType: NotificationTargetTypeCode | NotificationTargetTypeName;
  readonly userId?: number | undefined;
  readonly userIds?: readonly number[] | undefined;
  readonly roleIds?: readonly number[] | undefined;
  readonly roleCodes?: readonly string[] | undefined;
  readonly organizationUnitIds?: readonly number[] | undefined;
  readonly includeSubUnits?: boolean | undefined;
  readonly channels?: readonly (NotificationChannelCode | NotificationChannelName)[] | undefined;
  readonly actionUrl?: string | null | undefined;
  readonly referenceModule?: string | null | undefined;
  readonly referenceType?: string | null | undefined;
  readonly referenceId?: string | null | undefined;
  readonly metadata?: Record<string, unknown> | null | undefined;
  readonly senderUserId?: number | null | undefined;
  readonly organizationUnitId?: number | null | undefined;
  readonly forceDeliver?: boolean | undefined;
}

export interface INotificationsPublicService {
  dispatch(input: DispatchNotificationPublicInput): Promise<NotificationDispatchDetailView>;
  getUnreadSummary(userId: number): Promise<NotificationUnreadSummaryView>;
  getUserPreferences(
    userId: number,
    organizationUnitId?: number | null,
  ): Promise<NotificationPreferenceItemView[]>;
  getRuntimeConfig(organizationUnitId?: number | null): ResolvedNotificationRuntimeConfig;
  /** Hai hàm phục vụ yêu cầu xem và xóa dữ liệu cá nhân */
  listInboxDataOfUser(userId: number): Promise<Record<string, unknown>[]>;
  eraseInboxDataOfUser(userId: number): Promise<number>;
}

export const NOTIFICATIONS_PUBLIC_SERVICE = Symbol('NOTIFICATIONS_PUBLIC_SERVICE');

import {
  DEFAULT_SYSTEM_NOTIFICATION_TEMPLATES,
  type ITemplatesPublicService,
} from '@modules/templates/contracts/index.js';
import type { NotificationChannelCode } from '../contracts/index.js';
import type { NotificationDeliveryRepository } from '../repositories/notification-delivery.repository.js';

export interface NotificationTemplateContent {
  readonly code: string;
  readonly subjectTemplate: string | null;
  readonly bodyTemplate: string;
  readonly htmlTemplate: string | null;
}

/** Tìm mẫu thông báo theo mã, kênh, ngôn ngữ; không có thì lấy mẫu mặc định hệ thống, hết thì null */
export async function resolveNotificationTemplate(
  channelsRepo: NotificationDeliveryRepository,
  templatesPublicService: ITemplatesPublicService | null | undefined,
  code: string,
  channel: NotificationChannelCode,
  locale = 'vi',
): Promise<NotificationTemplateContent | null> {
  const cleanCode = code.trim().toUpperCase();
  const cleanLocale = locale.trim().toLowerCase() || 'vi';

  if (templatesPublicService?.resolveTemplateByCode) {
    return templatesPublicService.resolveTemplateByCode(cleanCode, channel, cleanLocale);
  }

  const stored = await findStoredTemplate(channelsRepo, cleanCode, channel, cleanLocale);
  return stored ?? findDefaultTemplate(cleanCode, channel, cleanLocale);
}

/** Tìm mẫu lưu trong DB qua repository (nếu repository có hỗ trợ) */
export async function findStoredTemplate(
  channelsRepo: NotificationDeliveryRepository,
  cleanCode: string,
  channel: NotificationChannelCode,
  cleanLocale: string,
): Promise<NotificationTemplateContent | null> {
  const repoWithTemplates = channelsRepo as unknown as {
    findTemplateByCodeChannelLocale?: (
      c: string,
      ch: number,
      loc: string,
    ) => Promise<{
      code: string;
      subjectTemplate?: string | null;
      bodyTemplate: string;
      htmlTemplate?: string | null;
    } | null>;
  };
  if (!repoWithTemplates.findTemplateByCodeChannelLocale) return null;

  const dbTemplate = await repoWithTemplates.findTemplateByCodeChannelLocale(
    cleanCode,
    channel,
    cleanLocale,
  );
  if (!dbTemplate) return null;
  return {
    code: dbTemplate.code,
    subjectTemplate: dbTemplate.subjectTemplate ?? null,
    bodyTemplate: dbTemplate.bodyTemplate,
    htmlTemplate: dbTemplate.htmlTemplate ?? null,
  };
}

/** Lấy mẫu mặc định của hệ thống: khớp đúng ngôn ngữ, rồi đúng kênh, rồi chỉ đúng mã */
export function findDefaultTemplate(
  cleanCode: string,
  channel: NotificationChannelCode,
  cleanLocale: string,
): NotificationTemplateContent | null {
  const fallback =
    DEFAULT_SYSTEM_NOTIFICATION_TEMPLATES.find(
      (t) => t.code === cleanCode && t.channel === channel && t.locale === cleanLocale,
    ) ??
    DEFAULT_SYSTEM_NOTIFICATION_TEMPLATES.find(
      (t) => t.code === cleanCode && t.channel === channel,
    ) ??
    DEFAULT_SYSTEM_NOTIFICATION_TEMPLATES.find((t) => t.code === cleanCode);

  if (!fallback) return null;
  return {
    code: fallback.code,
    subjectTemplate: fallback.subjectTemplate,
    bodyTemplate: fallback.bodyTemplate,
    htmlTemplate: fallback.htmlTemplate,
  };
}

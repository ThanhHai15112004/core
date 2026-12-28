import { randomUUID } from 'node:crypto';
import { Injectable, Logger, Optional } from '@nestjs/common';
import { BaseMessagePublisherProvider, JOB_PRIORITIES, QUEUES } from '@packages/messaging/index.js';
import {
  NOTIFICATION_CHANNEL,
  NotificationChannelAdapterRegistry,
  sendCriticalMessage,
} from '@modules/notification-delivery/contracts/index.js';
import type { IEmailNotificationAdapter, ISmsOtpProvider } from '../contracts/index.js';

export interface DispatchedEmailNotificationLog {
  readonly messageId: string;
  readonly userId: number;
  readonly email: string;
  readonly otpCode: string;
  readonly expiresInSeconds: number;
  readonly purpose: 'MFA_EMAIL_OTP' | 'EMAIL_VERIFICATION' | 'PASSWORD_RESET';
  readonly verificationToken?: string | undefined;
  readonly sentAt: string;
}

export interface DispatchedSmsOtpLog {
  readonly providerMessageId: string;
  readonly userId: number;
  readonly phone: string;
  readonly otpCode: string;
  readonly expiresInSeconds: number;
  readonly purpose: 'MFA_SMS_OTP' | 'PHONE_VERIFICATION';
  readonly sentAt: string;
}

interface OtpMessage {
  readonly topic: 'auth.password_reset.send' | 'auth.otp.send';
  readonly channel: 'EMAIL' | 'SMS';
  readonly userId: number;
  readonly recipientAddress: string;
  readonly code: string;
  readonly purpose: string;
  readonly metadata: Record<string, unknown>;
}

/** Gửi mã OTP qua hàng đợi; hàng đợi không nhận thì gửi ngay tại chỗ. Trả về false nếu chưa có gì được gửi đi */
async function deliverOtpMessage(
  message: OtpMessage,
  logger: Logger,
  publisher?: BaseMessagePublisherProvider | null,
  channelAdapters?: NotificationChannelAdapterRegistry,
): Promise<boolean> {
  if (!publisher) {
    logger.warn(`${message.purpose} for user #${message.userId} was NOT sent: no message queue`);
    return false;
  }

  try {
    await putOtpMessageInQueue(message, publisher);
    return true;
  } catch (error) {
    logger.warn(
      `Queue refused ${message.purpose} for user #${message.userId}, sending directly: ${error instanceof Error ? error.message : String(error)}`,
    );
  }

  return sendOtpMessageNow(message, logger, channelAdapters);
}

/** Đưa mã OTP vào hàng đợi gửi gấp để worker gửi đi */
async function putOtpMessageInQueue(
  message: OtpMessage,
  publisher: BaseMessagePublisherProvider,
): Promise<void> {
  const { topic, channel, userId, recipientAddress, code, purpose, metadata } = message;
  await publisher.publish(
    topic,
    { userId, recipientAddress, channel, code, templateCode: purpose, metadata },
    QUEUES.SYSTEM_CRITICAL,
    { priority: JOB_PRIORITIES.CRITICAL, index: { userId, channel, purpose } },
  );
}

/** Gửi mã OTP ngay trong tiến trình hiện tại; chỉ ghi log hoặc gửi lỗi thì trả về false */
async function sendOtpMessageNow(
  message: OtpMessage,
  logger: Logger,
  channelAdapters = new NotificationChannelAdapterRegistry(),
): Promise<boolean> {
  const adapter = channelAdapters.getAdapter(NOTIFICATION_CHANNEL[message.channel]);
  if (!adapter) return false;

  const result = await sendCriticalMessage(adapter, {
    topic: message.topic,
    destination: message.recipientAddress,
    code: message.code,
    templateCode: message.purpose,
    idempotencyKey: randomUUID(),
    metadata: message.metadata,
  });
  if (result.success && !result.loggedOnly) return true;

  logger.warn(
    `${message.purpose} for user #${message.userId} was NOT sent: ${result.errorMessage ?? 'no email/SMS provider is configured'}`,
  );
  return false;
}

/**
 * Adapter mặc định gửi OTP/Verification qua Email (Mục 3.5.1).
 * Các dự án triển khai thực tế có thể override token `AUTH_EMAIL_NOTIFICATION_ADAPTER`
 * để kết nối SMTP / SendGrid / AWS SES / Notification Queue.
 */
@Injectable()
export class DefaultEmailNotificationAdapter implements IEmailNotificationAdapter {
  private readonly logger = new Logger(DefaultEmailNotificationAdapter.name);
  private readonly history: DispatchedEmailNotificationLog[] = [];

  constructor(
    @Optional() private readonly messagePublisher?: BaseMessagePublisherProvider | null,
    @Optional() private readonly channelAdapters?: NotificationChannelAdapterRegistry,
  ) {}

  /** Gửi email chứa mã OTP và giữ nhật ký trong RAM; `delivered` là false khi email chưa được gửi đi */
  public async sendOtpEmail(payload: {
    userId: number;
    email: string;
    otpCode: string;
    expiresInSeconds: number;
    purpose: 'MFA_EMAIL_OTP' | 'EMAIL_VERIFICATION' | 'PASSWORD_RESET';
    verificationToken?: string | undefined;
  }): Promise<{ delivered: boolean; messageId?: string }> {
    const messageId = `email-otp-${randomUUID()}`;
    const entry: DispatchedEmailNotificationLog = {
      messageId,
      userId: payload.userId,
      email: payload.email,
      otpCode: payload.otpCode,
      expiresInSeconds: payload.expiresInSeconds,
      purpose: payload.purpose,
      ...(payload.verificationToken ? { verificationToken: payload.verificationToken } : {}),
      sentAt: new Date().toISOString(),
    };
    this.history.unshift(entry);
    if (this.history.length > 100) {
      this.history.length = 100;
    }

    const delivered = await deliverOtpMessage(
      {
        topic: payload.purpose === 'PASSWORD_RESET' ? 'auth.password_reset.send' : 'auth.otp.send',
        channel: 'EMAIL',
        userId: payload.userId,
        recipientAddress: payload.email,
        code: payload.otpCode,
        purpose: payload.purpose,
        metadata: {
          expiresInSeconds: payload.expiresInSeconds,
          ...(payload.verificationToken ? { verificationToken: payload.verificationToken } : {}),
        },
      },
      this.logger,
      this.messagePublisher,
      this.channelAdapters,
    );
    return { delivered, messageId };
  }

  /** Trả về 100 email OTP gửi gần nhất đang giữ trong RAM, mới nhất đứng trước */
  public getDispatchedHistory(): readonly DispatchedEmailNotificationLog[] {
    return this.history;
  }
}

/**
 * Provider mặc định gửi OTP qua SMS (Mục 3.5.2).
 * Các dự án triển khai thực tế có thể override token `AUTH_SMS_OTP_PROVIDER`
 * để gắn cổng SMS riêng (Viettel, FPT, VNPT, Twilio, Infobip...).
 */
@Injectable()
export class DefaultSmsOtpProvider implements ISmsOtpProvider {
  private readonly logger = new Logger(DefaultSmsOtpProvider.name);
  private readonly history: DispatchedSmsOtpLog[] = [];

  constructor(
    @Optional() private readonly messagePublisher?: BaseMessagePublisherProvider | null,
    @Optional() private readonly channelAdapters?: NotificationChannelAdapterRegistry,
  ) {}

  /** Gửi SMS chứa mã OTP và giữ nhật ký trong RAM; `delivered` là false khi SMS chưa được gửi đi */
  public async sendOtpSms(payload: {
    userId: number;
    phone: string;
    otpCode: string;
    expiresInSeconds: number;
    purpose: 'MFA_SMS_OTP' | 'PHONE_VERIFICATION';
  }): Promise<{ delivered: boolean; providerMessageId?: string }> {
    const providerMessageId = `sms-otp-${randomUUID()}`;
    const entry: DispatchedSmsOtpLog = {
      providerMessageId,
      userId: payload.userId,
      phone: payload.phone,
      otpCode: payload.otpCode,
      expiresInSeconds: payload.expiresInSeconds,
      purpose: payload.purpose,
      sentAt: new Date().toISOString(),
    };
    this.history.unshift(entry);
    if (this.history.length > 100) {
      this.history.length = 100;
    }

    const delivered = await deliverOtpMessage(
      {
        topic: 'auth.otp.send',
        channel: 'SMS',
        userId: payload.userId,
        recipientAddress: payload.phone,
        code: payload.otpCode,
        purpose: payload.purpose,
        metadata: { expiresInSeconds: payload.expiresInSeconds },
      },
      this.logger,
      this.messagePublisher,
      this.channelAdapters,
    );
    return { delivered, providerMessageId };
  }

  /** Trả về 100 SMS OTP gửi gần nhất đang giữ trong RAM, mới nhất đứng trước */
  public getDispatchedHistory(): readonly DispatchedSmsOtpLog[] {
    return this.history;
  }
}

/** Tạo bộ gửi email OTP mặc định không nối hàng đợi, chỉ giữ nhật ký trong RAM */
export function createDefaultEmailNotificationAdapter(): IEmailNotificationAdapter {
  return new DefaultEmailNotificationAdapter();
}

/** Tạo bộ gửi SMS OTP mặc định không nối hàng đợi, chỉ giữ nhật ký trong RAM */
export function createDefaultSmsOtpProvider(): ISmsOtpProvider {
  return new DefaultSmsOtpProvider();
}

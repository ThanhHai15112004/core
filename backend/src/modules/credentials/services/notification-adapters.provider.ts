import { randomUUID } from 'node:crypto';
import { Injectable, Logger, Optional } from '@nestjs/common';
import { BaseMessagePublisherProvider, JOB_PRIORITIES, QUEUES } from '@packages/messaging/index.js';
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
  ) {}

  /** Đưa email chứa mã OTP vào hàng đợi gửi gấp và giữ nhật ký trong RAM; xếp hàng lỗi thì chỉ ghi cảnh báo */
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

    if (this.messagePublisher) {
      const topic =
        payload.purpose === 'PASSWORD_RESET' ? 'auth.password_reset.send' : 'auth.otp.send';
      await this.messagePublisher
        .publish(
          topic,
          {
            userId: payload.userId,
            recipientAddress: payload.email,
            channel: 'EMAIL',
            code: payload.otpCode,
            templateCode: payload.purpose,
            metadata: {
              expiresInSeconds: payload.expiresInSeconds,
              ...(payload.verificationToken
                ? { verificationToken: payload.verificationToken }
                : {}),
            },
          },
          QUEUES.SYSTEM_CRITICAL,
          {
            priority: JOB_PRIORITIES.CRITICAL,
            index: {
              userId: payload.userId,
              channel: 'EMAIL',
              purpose: payload.purpose,
            },
          },
        )
        .catch((err) => {
          this.logger.warn(
            `Failed to enqueue critical OTP email for user #${payload.userId}: ${err instanceof Error ? err.message : String(err)}`,
          );
          return null;
        });
    }

    this.logger.log(
      `[EmailNotificationAdapter] Dispatched ${payload.purpose} to user #${payload.userId} (messageId=${messageId})`,
    );
    return { delivered: true, messageId };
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
  ) {}

  /** Đưa tin nhắn SMS chứa mã OTP vào hàng đợi gửi gấp và giữ nhật ký trong RAM; lỗi thì chỉ ghi cảnh báo */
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

    if (this.messagePublisher) {
      await this.messagePublisher
        .publish(
          'auth.otp.send',
          {
            userId: payload.userId,
            recipientAddress: payload.phone,
            channel: 'SMS',
            code: payload.otpCode,
            templateCode: payload.purpose,
            metadata: {
              expiresInSeconds: payload.expiresInSeconds,
            },
          },
          QUEUES.SYSTEM_CRITICAL,
          {
            priority: JOB_PRIORITIES.CRITICAL,
            index: {
              userId: payload.userId,
              channel: 'SMS',
              purpose: payload.purpose,
            },
          },
        )
        .catch((err) => {
          this.logger.warn(
            `Failed to enqueue critical OTP SMS for user #${payload.userId}: ${err instanceof Error ? err.message : String(err)}`,
          );
          return null;
        });
    }

    this.logger.log(
      `[SmsOtpProvider] Dispatched ${payload.purpose} to user #${payload.userId} (providerMessageId=${providerMessageId})`,
    );
    return { delivered: true, providerMessageId };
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

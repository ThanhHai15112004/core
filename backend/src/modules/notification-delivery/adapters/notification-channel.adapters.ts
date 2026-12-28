import { randomUUID } from 'node:crypto';
import { Inject, Injectable, Logger, Optional } from '@nestjs/common';
import { CoreConfigService } from '@packages/config/index.js';
import { HTTP_CLIENT_TOKEN, type HttpClientContract } from '@packages/http-client/index.js';
import type {
  ProviderHealthProbeInput,
  ProviderHealthProbeResult,
} from '@packages/kernel/index.js';
import {
  NOTIFICATION_CHANNEL,
  NOTIFICATION_ERROR_TYPE,
  NOTIFICATION_SUPPRESSION_REASON,
  type NotificationChannelCode,
  type NotificationErrorTypeCode,
  type NotificationSuppressionReasonCode,
} from '../enum/notification-delivery.enum.js';
import {
  probeHttpEndpoint,
  probeSmtpServer,
  sendEmailViaHttpApi,
  sendPushViaHttpApi,
  sendSmsViaHttpApi,
  sendSmtpEmail,
} from '../helpers/notification-transport.helper.js';

export interface PushSubscriptionTarget {
  readonly endpoint?: string | null | undefined;
  readonly p256dhKey?: string | null | undefined;
  readonly authKey?: string | null | undefined;
  readonly platform?: number | string | null | undefined;
  readonly deviceName?: string | null | undefined;
}

export interface ChannelProviderSendRequest {
  readonly channel: NotificationChannelCode;
  readonly providerCode: string;
  readonly destination: string;
  readonly subject?: string | null | undefined;
  readonly body: string;
  readonly htmlBody?: string | null | undefined;
  readonly fromAddress?: string | null | undefined;
  readonly fromName?: string | null | undefined;
  readonly senderId?: string | null | undefined;
  readonly pushSubscription?: PushSubscriptionTarget | null | undefined;
  readonly idempotencyKey: string;
  readonly metadata?: Record<string, unknown> | null | undefined;
}

export interface ChannelProviderSendResult {
  readonly success: boolean;
  readonly status: 'SENT' | 'DELIVERED' | 'FAILED';
  readonly providerCode: string;
  readonly providerMessageId: string | null;
  readonly errorType: NotificationErrorTypeCode;
  readonly errorCode: string | null;
  readonly errorMessage: string | null;
  readonly shouldSuppressDestination: boolean;
  readonly suppressionReason?: NotificationSuppressionReasonCode | undefined;
  /** true: tin chỉ được ghi log vì chưa cấu hình nhà cung cấp, người nhận không nhận được gì */
  readonly loggedOnly?: boolean | undefined;
}

export interface INotificationChannelProviderAdapter {
  readonly channel: NotificationChannelCode;
  send(request: ChannelProviderSendRequest): Promise<ChannelProviderSendResult>;
  checkHealth?(input: ProviderHealthProbeInput): Promise<ProviderHealthProbeResult>;
}

/** Lấy cấu hình riêng của nhà cung cấp gửi tin trong dữ liệu kèm theo; không có thì trả về rỗng */
function readProviderConfig(metadata?: Record<string, unknown> | null): Record<string, unknown> {
  const candidate = metadata?.providerConfig;
  return candidate && typeof candidate === 'object' && !Array.isArray(candidate)
    ? (candidate as Record<string, unknown>)
    : {};
}

/** Đọc giá trị chữ đầu tiên không trống trong các tên cấu hình được thử; không có thì trả về chuỗi rỗng */
function readStringOpt(obj: Record<string, unknown>, ...keys: string[]): string {
  for (const key of keys) {
    const val = obj[key];
    if (typeof val === 'string' && val.trim().length > 0) {
      return val.trim();
    }
  }
  return '';
}

/** Đọc giá trị số đầu tiên hợp lệ trong các tên cấu hình được thử; không có thì dùng giá trị mặc định */
function readNumberOpt(obj: Record<string, unknown>, fallback: number, ...keys: string[]): number {
  for (const key of keys) {
    const val = obj[key];
    if (typeof val === 'number' && Number.isFinite(val)) return val;
    if (typeof val === 'string' && val.trim() !== '') {
      const parsed = Number(val);
      if (Number.isFinite(parsed)) return parsed;
    }
  }
  return fallback;
}

/** Đọc giá trị bật/tắt đầu tiên hợp lệ trong các tên cấu hình; không có thì dùng giá trị mặc định */
function readBooleanOpt(
  obj: Record<string, unknown>,
  fallback: boolean,
  ...keys: string[]
): boolean {
  for (const key of keys) {
    const val = obj[key];
    if (typeof val === 'boolean') return val;
    if (typeof val === 'string') {
      const lower = val.trim().toLowerCase();
      if (lower === 'true' || lower === '1') return true;
      if (lower === 'false' || lower === '0') return false;
    }
  }
  return fallback;
}

/** Kiểm tra nhà cung cấp có phải CONSOLE không (chế độ chỉ ghi log, không gửi tin thật) */
function isConsoleMode(providerCode: string): boolean {
  return providerCode.trim().toUpperCase() === 'CONSOLE';
}

/** Giả lập lỗi gửi tin, chỉ dùng ở môi trường test, khi được yêu cầu hoặc địa chỉ nhận có từ khóa đặc biệt */
function simulateFailureForTest(
  request: ChannelProviderSendRequest,
): ChannelProviderSendResult | null {
  const destLower = request.destination.trim().toLowerCase();
  const sim = String(request.metadata?.simulateDeliveryFailure ?? '').toUpperCase();

  // 1. Transient error (timeout / 503 / rate-limit)
  if (sim === 'TRANSIENT' || destLower.includes('transient') || destLower.includes('timeout')) {
    return {
      success: false,
      status: 'FAILED',
      providerCode: request.providerCode,
      providerMessageId: null,
      errorType: NOTIFICATION_ERROR_TYPE.TRANSIENT,
      errorCode: 'PROVIDER_TIMEOUT_503',
      errorMessage: 'Temporary upstream timeout (503 Service Unavailable)',
      shouldSuppressDestination: false,
    };
  }

  if (sim === 'RATE_LIMITED' || destLower.includes('ratelimit')) {
    return {
      success: false,
      status: 'FAILED',
      providerCode: request.providerCode,
      providerMessageId: null,
      errorType: NOTIFICATION_ERROR_TYPE.RATE_LIMITED,
      errorCode: 'PROVIDER_RATE_LIMIT_429',
      errorMessage: 'Provider rate limit exceeded (429 Too Many Requests)',
      shouldSuppressDestination: false,
    };
  }

  // 2. Permanent error (Hard bounce / Unregistered token / Invalid recipient)
  if (
    sim === 'HARD_BOUNCE' ||
    destLower.startsWith('bounce@') ||
    destLower.includes('hardbounce') ||
    destLower.endsWith('@bounce.invalid')
  ) {
    return {
      success: false,
      status: 'FAILED',
      providerCode: request.providerCode,
      providerMessageId: null,
      errorType: NOTIFICATION_ERROR_TYPE.PERMANENT,
      errorCode: 'SMTP_550_USER_UNKNOWN',
      errorMessage: `Hard bounce: mailbox does not exist (${request.destination})`,
      shouldSuppressDestination: true,
      suppressionReason: NOTIFICATION_SUPPRESSION_REASON.HARD_BOUNCE,
    };
  }

  if (
    sim === 'UNREGISTERED_TOKEN' ||
    destLower.includes('expired_token') ||
    destLower.includes('unregistered') ||
    destLower.includes('dead_token')
  ) {
    return {
      success: false,
      status: 'FAILED',
      providerCode: request.providerCode,
      providerMessageId: null,
      errorType: NOTIFICATION_ERROR_TYPE.PERMANENT,
      errorCode: 'PUSH_UNREGISTERED_TOKEN',
      errorMessage: `Push endpoint or token is no longer registered (${request.destination})`,
      shouldSuppressDestination: true,
      suppressionReason: NOTIFICATION_SUPPRESSION_REASON.UNREGISTERED_TOKEN,
    };
  }

  if (sim === 'INVALID_NUMBER' || destLower.endsWith('00000000')) {
    return {
      success: false,
      status: 'FAILED',
      providerCode: request.providerCode,
      providerMessageId: null,
      errorType: NOTIFICATION_ERROR_TYPE.PERMANENT,
      errorCode: 'SMS_INVALID_DESTINATION',
      errorMessage: `Permanent SMS carrier rejection for number ${request.destination}`,
      shouldSuppressDestination: true,
      suppressionReason: NOTIFICATION_SUPPRESSION_REASON.HARD_BOUNCE,
    };
  }

  return null;
}

@Injectable()
export class EmailChannelProviderAdapter implements INotificationChannelProviderAdapter {
  public readonly channel = NOTIFICATION_CHANNEL.EMAIL;
  private readonly logger = new Logger(EmailChannelProviderAdapter.name);

  constructor(
    @Optional() private readonly config?: CoreConfigService | null,
    @Optional()
    @Inject(HTTP_CLIENT_TOKEN)
    private readonly httpClient?: HttpClientContract | null,
  ) {}

  /** Gửi email qua API hoặc máy chủ SMTP; chế độ CONSOLE hoặc chưa cấu hình thì chỉ ghi log và coi như đã gửi */
  public async send(request: ChannelProviderSendRequest): Promise<ChannelProviderSendResult> {
    const failure = this.config?.isTest ? simulateFailureForTest(request) : null;
    if (failure) {
      return failure;
    }

    const pCfg = readProviderConfig(request.metadata);
    const emailCfg = this.config?.integrations.email;
    const providerCode = request.providerCode || emailCfg?.provider || 'CONSOLE';

    if (!isConsoleMode(providerCode)) {
      const apiUrl = readStringOpt(pCfg, 'apiUrl', 'endpoint') || (emailCfg?.apiUrl ?? '');
      const smtpHost = readStringOpt(pCfg, 'smtpHost', 'host') || (emailCfg?.smtpHost ?? '');
      const fromAddress =
        request.fromAddress ||
        readStringOpt(pCfg, 'fromAddress') ||
        emailCfg?.fromAddress ||
        'no-reply@core.local';
      const fromName =
        request.fromName ||
        readStringOpt(pCfg, 'fromName') ||
        emailCfg?.fromName ||
        'Core Platform';
      const timeoutMs = readNumberOpt(pCfg, emailCfg?.timeoutMs ?? 10_000, 'timeoutMs');

      if (apiUrl) {
        const outcome = await sendEmailViaHttpApi({
          providerCode,
          apiUrl,
          apiKey: readStringOpt(pCfg, 'apiKey', 'apiKeySecret') || (emailCfg?.apiKeySecret ?? ''),
          fromAddress,
          fromName,
          toAddress: request.destination,
          subject: request.subject ?? '(No Subject)',
          textBody: request.body,
          htmlBody: request.htmlBody ?? null,
          idempotencyKey: request.idempotencyKey,
          timeoutMs,
          httpClient: this.httpClient,
        });
        return { ...outcome, providerCode };
      }

      if (smtpHost) {
        const smtpPort = readNumberOpt(pCfg, emailCfg?.smtpPort ?? 587, 'smtpPort', 'port');
        const smtpUser = readStringOpt(pCfg, 'smtpUser', 'user') || (emailCfg?.smtpUser ?? '');
        const smtpPass =
          readStringOpt(pCfg, 'smtpPassword', 'smtpPass', 'password') ||
          (emailCfg?.smtpPassword ?? '');
        const outcome = await sendSmtpEmail({
          host: smtpHost,
          port: smtpPort,
          secure: readBooleanOpt(
            pCfg,
            emailCfg?.smtpSecure ?? smtpPort === 465,
            'smtpSecure',
            'secure',
          ),
          requireTls: readBooleanOpt(
            pCfg,
            emailCfg?.smtpRequireTls ?? false,
            'smtpRequireTls',
            'requireTls',
          ),
          rejectUnauthorized: readBooleanOpt(
            pCfg,
            emailCfg?.smtpTlsRejectUnauthorized ?? true,
            'smtpTlsRejectUnauthorized',
            'rejectUnauthorized',
          ),
          ...(smtpUser ? { user: smtpUser, password: smtpPass } : {}),
          fromAddress,
          fromName,
          toAddress: request.destination,
          subject: request.subject ?? '(No Subject)',
          textBody: request.body,
          htmlBody: request.htmlBody ?? null,
          timeoutMs,
        });
        return { ...outcome, providerCode };
      }
    }

    const providerMessageId = `email-${providerCode.toLowerCase()}-${randomUUID()}`;
    this.logger.debug(
      `[EmailAdapter:${providerCode}] Sent email (console fallback) to ${request.destination} (msgId=${providerMessageId})`,
    );

    const autoDeliver = request.metadata?.simulateQueuedSentOnly !== true;
    return {
      success: true,
      status: autoDeliver ? 'DELIVERED' : 'SENT',
      providerCode,
      providerMessageId,
      errorType: NOTIFICATION_ERROR_TYPE.NONE,
      errorCode: null,
      errorMessage: null,
      shouldSuppressDestination: false,
      loggedOnly: true,
    };
  }

  /** Kiểm tra kết nối tới dịch vụ gửi email; chế độ CONSOLE hoặc chưa cấu hình thì luôn báo tốt */
  public async checkHealth(input: ProviderHealthProbeInput): Promise<ProviderHealthProbeResult> {
    const emailCfg = this.config?.integrations.email;
    const pCfg = input.config ?? {};
    const smtpHost = readStringOpt(pCfg, 'smtpHost', 'host') || (emailCfg?.smtpHost ?? '');
    const apiUrl = readStringOpt(pCfg, 'apiUrl', 'endpoint') || (emailCfg?.apiUrl ?? '');

    if (apiUrl && !isConsoleMode(input.providerCode)) {
      const probe = await probeHttpEndpoint(apiUrl, input.timeoutMs, this.httpClient);
      return {
        status: probe.ok ? 'HEALTHY' : 'DOWN',
        latencyMs: probe.latencyMs,
        httpStatus: probe.status ?? null,
        errorCode: probe.ok ? null : (probe.errorCode ?? 'EMAIL_HTTP_UNREACHABLE'),
        errorMessage: probe.ok ? null : (probe.errorMessage ?? 'Email HTTP gateway unreachable'),
        details: { channel: this.channel, transport: 'http', apiUrl },
      };
    }

    if (smtpHost && !isConsoleMode(input.providerCode)) {
      const smtpPort = readNumberOpt(pCfg, emailCfg?.smtpPort ?? 587, 'smtpPort', 'port');
      const probe = await probeSmtpServer({
        host: smtpHost,
        port: smtpPort,
        secure: readBooleanOpt(
          pCfg,
          emailCfg?.smtpSecure ?? smtpPort === 465,
          'smtpSecure',
          'secure',
        ),
        rejectUnauthorized: readBooleanOpt(
          pCfg,
          emailCfg?.smtpTlsRejectUnauthorized ?? true,
          'smtpTlsRejectUnauthorized',
          'rejectUnauthorized',
        ),
        timeoutMs: input.timeoutMs,
      });
      return {
        status: probe.ok ? 'HEALTHY' : 'DOWN',
        latencyMs: probe.latencyMs,
        errorCode: probe.ok ? null : (probe.errorCode ?? 'SMTP_UNREACHABLE'),
        errorMessage: probe.ok ? null : (probe.errorMessage ?? 'SMTP server unreachable'),
        details: { channel: this.channel, transport: 'smtp', host: smtpHost, port: smtpPort },
      };
    }

    return {
      status: 'HEALTHY',
      latencyMs: 0,
      errorCode: null,
      errorMessage: null,
      details: { channel: this.channel, transport: 'console' },
    };
  }
}

@Injectable()
export class SmsChannelProviderAdapter implements INotificationChannelProviderAdapter {
  public readonly channel = NOTIFICATION_CHANNEL.SMS;
  private readonly logger = new Logger(SmsChannelProviderAdapter.name);

  constructor(
    @Optional() private readonly config?: CoreConfigService | null,
    @Optional()
    @Inject(HTTP_CLIENT_TOKEN)
    private readonly httpClient?: HttpClientContract | null,
  ) {}

  /** Gửi SMS qua API nhà cung cấp; chế độ CONSOLE hoặc chưa cấu hình thì chỉ ghi log và coi như đã gửi */
  public async send(request: ChannelProviderSendRequest): Promise<ChannelProviderSendResult> {
    const failure = this.config?.isTest ? simulateFailureForTest(request) : null;
    if (failure) {
      return failure;
    }

    const pCfg = readProviderConfig(request.metadata);
    const smsCfg = this.config?.integrations.sms;
    const providerCode = request.providerCode || smsCfg?.provider || 'CONSOLE';

    if (!isConsoleMode(providerCode)) {
      const apiUrl = readStringOpt(pCfg, 'apiUrl', 'endpoint') || (smsCfg?.apiUrl ?? '');
      const accountSid = readStringOpt(pCfg, 'accountSid') || (smsCfg?.accountSid ?? '');
      if (apiUrl || accountSid) {
        const outcome = await sendSmsViaHttpApi({
          providerCode,
          apiUrl,
          accountSid,
          apiKey: readStringOpt(pCfg, 'apiKey', 'apiKeySecret') || (smsCfg?.apiKeySecret ?? ''),
          apiSecret: readStringOpt(pCfg, 'apiSecret', 'authToken') || (smsCfg?.apiSecret ?? ''),
          senderId:
            request.senderId || readStringOpt(pCfg, 'senderId') || smsCfg?.senderId || 'CORE',
          toPhone: request.destination,
          body: request.body,
          idempotencyKey: request.idempotencyKey,
          timeoutMs: readNumberOpt(pCfg, smsCfg?.timeoutMs ?? 10_000, 'timeoutMs'),
          httpClient: this.httpClient,
        });
        return { ...outcome, providerCode };
      }
    }

    const providerMessageId = `sms-${providerCode.toLowerCase()}-${randomUUID()}`;
    this.logger.debug(
      `[SmsAdapter:${providerCode}] Sent SMS (console fallback, sender=${request.senderId ?? 'CORE'}) to ${request.destination} (msgId=${providerMessageId})`,
    );

    const autoDeliver = request.metadata?.simulateQueuedSentOnly !== true;
    return {
      success: true,
      status: autoDeliver ? 'DELIVERED' : 'SENT',
      providerCode,
      providerMessageId,
      errorType: NOTIFICATION_ERROR_TYPE.NONE,
      errorCode: null,
      errorMessage: null,
      shouldSuppressDestination: false,
      loggedOnly: true,
    };
  }

  /** Kiểm tra kết nối tới dịch vụ gửi SMS; chế độ CONSOLE hoặc chưa khai địa chỉ API thì luôn báo tốt */
  public async checkHealth(input: ProviderHealthProbeInput): Promise<ProviderHealthProbeResult> {
    const smsCfg = this.config?.integrations.sms;
    const pCfg = input.config ?? {};
    const apiUrl = readStringOpt(pCfg, 'apiUrl', 'endpoint') || (smsCfg?.apiUrl ?? '');

    if (apiUrl && !isConsoleMode(input.providerCode)) {
      const probe = await probeHttpEndpoint(apiUrl, input.timeoutMs, this.httpClient);
      return {
        status: probe.ok ? 'HEALTHY' : 'DOWN',
        latencyMs: probe.latencyMs,
        httpStatus: probe.status ?? null,
        errorCode: probe.ok ? null : (probe.errorCode ?? 'SMS_HTTP_UNREACHABLE'),
        errorMessage: probe.ok ? null : (probe.errorMessage ?? 'SMS HTTP gateway unreachable'),
        details: { channel: this.channel, transport: 'http', apiUrl },
      };
    }

    return {
      status: 'HEALTHY',
      latencyMs: 0,
      errorCode: null,
      errorMessage: null,
      details: { channel: this.channel, transport: 'console' },
    };
  }
}

@Injectable()
export class PushChannelProviderAdapter implements INotificationChannelProviderAdapter {
  public readonly channel = NOTIFICATION_CHANNEL.PUSH;
  private readonly logger = new Logger(PushChannelProviderAdapter.name);

  constructor(
    @Optional() private readonly config?: CoreConfigService | null,
    @Optional()
    @Inject(HTTP_CLIENT_TOKEN)
    private readonly httpClient?: HttpClientContract | null,
  ) {}

  /** Gửi thông báo đẩy tới thiết bị; chế độ CONSOLE hoặc chưa cấu hình thì chỉ ghi log và coi như đã gửi */
  public async send(request: ChannelProviderSendRequest): Promise<ChannelProviderSendResult> {
    const failure = this.config?.isTest ? simulateFailureForTest(request) : null;
    if (failure) {
      return failure;
    }

    const pCfg = readProviderConfig(request.metadata);
    const pushCfg = this.config?.integrations.push;
    const providerCode = request.providerCode || pushCfg?.provider || 'CONSOLE';

    if (!isConsoleMode(providerCode)) {
      const webPushEndpoint =
        request.pushSubscription?.endpoint || readStringOpt(pCfg, 'webPushEndpoint') || null;
      const fcmProjectId = readStringOpt(pCfg, 'fcmProjectId') || (pushCfg?.fcmProjectId ?? '');
      const fcmEndpoint = readStringOpt(pCfg, 'fcmEndpoint') || (pushCfg?.fcmEndpoint ?? '');
      const fcmAccessToken =
        readStringOpt(pCfg, 'fcmAccessToken') || (pushCfg?.fcmAccessToken ?? '');
      const webhookUrl = readStringOpt(pCfg, 'webhookUrl', 'apiUrl') || (pushCfg?.webhookUrl ?? '');

      if (
        webPushEndpoint ||
        (fcmEndpoint && fcmAccessToken) ||
        (fcmProjectId && fcmAccessToken) ||
        webhookUrl
      ) {
        const stringData: Record<string, string> = {
          idempotencyKey: request.idempotencyKey,
        };
        if (request.metadata) {
          for (const [key, val] of Object.entries(request.metadata)) {
            if (typeof val === 'string' || typeof val === 'number' || typeof val === 'boolean') {
              stringData[key] = String(val);
            }
          }
        }
        const outcome = await sendPushViaHttpApi({
          providerCode,
          deviceToken: request.destination,
          title: request.subject ?? 'Notification',
          body: request.body,
          data: stringData,
          fcmProjectId,
          fcmEndpoint,
          fcmAccessToken,
          webPushEndpoint,
          webPushP256dhKey: request.pushSubscription?.p256dhKey ?? null,
          webPushAuthKey: request.pushSubscription?.authKey ?? null,
          vapidPublicKey: readStringOpt(pCfg, 'vapidPublicKey') || (pushCfg?.vapidPublicKey ?? ''),
          vapidPrivateKey:
            readStringOpt(pCfg, 'vapidPrivateKey', 'vapidPrivateKeySecret') ||
            (pushCfg?.vapidPrivateKeySecret ?? ''),
          vapidSubject: readStringOpt(pCfg, 'vapidSubject') || (pushCfg?.vapidSubject ?? ''),
          webhookUrl,
          apiKey: readStringOpt(pCfg, 'apiKey', 'apiKeySecret') || (pushCfg?.apiKeySecret ?? ''),
          timeoutMs: readNumberOpt(pCfg, pushCfg?.timeoutMs ?? 10_000, 'timeoutMs'),
          httpClient: this.httpClient,
        });
        return { ...outcome, providerCode };
      }
    }

    const providerMessageId = `push-${providerCode.toLowerCase()}-${randomUUID()}`;
    this.logger.debug(
      `[PushAdapter:${providerCode}] Sent Push (console fallback) to ${request.destination} (msgId=${providerMessageId})`,
    );

    const autoDeliver = request.metadata?.simulateQueuedSentOnly !== true;
    return {
      success: true,
      status: autoDeliver ? 'DELIVERED' : 'SENT',
      providerCode,
      providerMessageId,
      errorType: NOTIFICATION_ERROR_TYPE.NONE,
      errorCode: null,
      errorMessage: null,
      shouldSuppressDestination: false,
      loggedOnly: true,
    };
  }

  /** Kiểm tra kết nối tới dịch vụ thông báo đẩy; chế độ CONSOLE hoặc chưa khai địa chỉ dịch vụ thì luôn báo tốt */
  public async checkHealth(input: ProviderHealthProbeInput): Promise<ProviderHealthProbeResult> {
    const pushCfg = this.config?.integrations.push;
    const pCfg = input.config ?? {};
    const endpoint =
      readStringOpt(pCfg, 'fcmEndpoint', 'webhookUrl', 'apiUrl') ||
      pushCfg?.fcmEndpoint ||
      pushCfg?.webhookUrl ||
      '';

    if (endpoint && !isConsoleMode(input.providerCode)) {
      const probe = await probeHttpEndpoint(endpoint, input.timeoutMs, this.httpClient);
      return {
        status: probe.ok ? 'HEALTHY' : 'DOWN',
        latencyMs: probe.latencyMs,
        httpStatus: probe.status ?? null,
        errorCode: probe.ok ? null : (probe.errorCode ?? 'PUSH_HTTP_UNREACHABLE'),
        errorMessage: probe.ok ? null : (probe.errorMessage ?? 'Push gateway unreachable'),
        details: { channel: this.channel, transport: 'http', endpoint },
      };
    }

    return {
      status: 'HEALTHY',
      latencyMs: 0,
      errorCode: null,
      errorMessage: null,
      details: { channel: this.channel, transport: 'console' },
    };
  }
}

@Injectable()
export class NotificationChannelAdapterRegistry {
  private readonly adapters = new Map<
    NotificationChannelCode,
    INotificationChannelProviderAdapter
  >();

  constructor(
    emailAdapter?: EmailChannelProviderAdapter,
    smsAdapter?: SmsChannelProviderAdapter,
    pushAdapter?: PushChannelProviderAdapter,
  ) {
    this.adapters.set(
      NOTIFICATION_CHANNEL.EMAIL,
      emailAdapter ?? new EmailChannelProviderAdapter(),
    );
    this.adapters.set(NOTIFICATION_CHANNEL.SMS, smsAdapter ?? new SmsChannelProviderAdapter());
    this.adapters.set(NOTIFICATION_CHANNEL.PUSH, pushAdapter ?? new PushChannelProviderAdapter());
  }

  /** Đăng ký bộ gửi tin cho một kênh, thay thế bộ gửi đang dùng của kênh đó */
  public registerAdapter(
    channel: NotificationChannelCode,
    adapter: INotificationChannelProviderAdapter,
  ): void {
    this.adapters.set(channel, adapter);
  }

  /** Lấy bộ gửi tin của một kênh (email, SMS, thông báo đẩy); chưa có thì trả về null */
  public getAdapter(channel: NotificationChannelCode): INotificationChannelProviderAdapter | null {
    return this.adapters.get(channel) ?? null;
  }
}

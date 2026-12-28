import type { HttpClientContract } from '@packages/http-client/index.js';
import { randomUUID } from 'node:crypto';
import { NOTIFICATION_ERROR_TYPE } from '../enum/notification-delivery.enum.js';
import {
  buildFailedOutcome,
  buildNetworkErrorOutcome,
  buildSentOutcome,
  classifyHttpError,
  readProviderMessageId,
  sendHttpWithClient,
  type SimpleHttpResult,
  type TransportSendOutcome,
} from './notification-http-transport.helper.js';

export interface SmsHttpSendOptions {
  providerCode: string;
  apiUrl: string;
  accountSid?: string | undefined;
  apiKey?: string | undefined;
  apiSecret?: string | undefined;
  senderId: string;
  toPhone: string;
  body: string;
  idempotencyKey: string;
  timeoutMs: number;
  httpClient?: HttpClientContract | null | undefined;
}

/** Gửi SMS qua Twilio hoặc API nhà cung cấp khác; thiếu cấu hình hay lỗi mạng thì trả về kết quả thất bại */
export async function sendSmsViaHttpApi(
  options: SmsHttpSendOptions,
): Promise<TransportSendOutcome> {
  const providerUpper = options.providerCode.toUpperCase();
  const isTwilio =
    providerUpper.includes('TWILIO') || Boolean(options.accountSid && !options.apiUrl);

  const url =
    options.apiUrl ||
    (options.accountSid
      ? `https://api.twilio.com/2010-04-01/Accounts/${encodeURIComponent(options.accountSid)}/Messages.json`
      : '');

  if (!url) {
    return buildFailedOutcome(
      NOTIFICATION_ERROR_TYPE.PERMANENT,
      'SMS_CONFIG_MISSING',
      'SMS HTTP endpoint or Twilio Account SID is not configured',
    );
  }

  try {
    const res = isTwilio ? await postTwilioSms(options, url) : await postGatewaySms(options, url);
    if (!res.ok) {
      return classifyHttpError(res.status, res.text, 'SMS');
    }
    const messageId = readProviderMessageId(res.text, ['sid', 'id', 'messageId', 'message_id']);
    return buildSentOutcome(messageId ?? `sms-http-${randomUUID()}`);
  } catch (error) {
    return buildNetworkErrorOutcome('SMS_HTTP_NETWORK_ERROR', error);
  }
}

/** Gọi Twilio: dữ liệu dạng form, đăng nhập Basic */
async function postTwilioSms(options: SmsHttpSendOptions, url: string): Promise<SimpleHttpResult> {
  const form = new URLSearchParams({
    To: options.toPhone,
    From: options.senderId,
    Body: options.body,
  });
  const authUser = options.accountSid || options.apiKey || '';
  const authPass = options.apiSecret || options.apiKey || '';
  const basic = Buffer.from(`${authUser}:${authPass}`, 'utf8').toString('base64');
  const serviceName = `notification-sms-${options.providerCode.toLowerCase()}`;
  return sendHttpWithClient(options.httpClient, serviceName, 'POST', url, {
    headers: {
      authorization: `Basic ${basic}`,
      'content-type': 'application/x-www-form-urlencoded',
    },
    body: form.toString(),
    timeoutMs: options.timeoutMs,
  });
}

/** Gọi cổng SMS chung: dữ liệu JSON, đăng nhập Bearer */
async function postGatewaySms(options: SmsHttpSendOptions, url: string): Promise<SimpleHttpResult> {
  const headers: Record<string, string> = {
    'content-type': 'application/json',
    'x-idempotency-key': options.idempotencyKey,
  };
  if (options.apiKey) {
    headers.authorization = `Bearer ${options.apiKey}`;
  }
  const serviceName = `notification-sms-${options.providerCode.toLowerCase()}`;
  return sendHttpWithClient(options.httpClient, serviceName, 'POST', url, {
    headers,
    body: {
      to: options.toPhone,
      from: options.senderId,
      body: options.body,
      idempotencyKey: options.idempotencyKey,
    },
    timeoutMs: options.timeoutMs,
  });
}

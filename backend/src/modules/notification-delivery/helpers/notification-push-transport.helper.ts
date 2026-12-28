import type { HttpClientContract } from '@packages/http-client/index.js';
import { createPrivateKey, randomUUID, sign } from 'node:crypto';
import { NOTIFICATION_ERROR_TYPE } from '../enum/notification-delivery.enum.js';
import {
  buildFailedOutcome,
  buildNetworkErrorOutcome,
  buildSentOutcome,
  classifyHttpError,
  readProviderMessageId,
  sendHttpWithClient,
  type TransportSendOutcome,
} from './notification-http-transport.helper.js';

export interface PushHttpSendOptions {
  providerCode: string;
  deviceToken: string;
  title: string;
  body: string;
  data?: Record<string, string> | undefined;
  fcmProjectId?: string | undefined;
  fcmEndpoint?: string | undefined;
  fcmAccessToken?: string | undefined;
  webPushEndpoint?: string | null | undefined;
  webPushP256dhKey?: string | null | undefined;
  webPushAuthKey?: string | null | undefined;
  vapidPublicKey?: string | undefined;
  vapidPrivateKey?: string | undefined;
  vapidSubject?: string | undefined;
  webhookUrl?: string | undefined;
  apiKey?: string | undefined;
  timeoutMs: number;
  httpClient?: HttpClientContract | null | undefined;
}

/** Đổi dữ liệu sang chuỗi base64 dùng được trong đường dẫn, để tạo chữ ký cho thông báo đẩy web */
function toBase64Url(input: Buffer | string): string {
  return Buffer.from(input)
    .toString('base64')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/g, '');
}

/** Tạo chữ ký chứng minh máy chủ được quyền gửi thông báo đẩy web, hạn 12 giờ; khóa sai thì trả về null */
function buildVapidAuthorizationHeader(
  endpointUrl: string,
  subject: string,
  publicKey: string,
  privateKeyPem: string,
): string | null {
  try {
    const parsed = new URL(endpointUrl);
    const audience = `${parsed.protocol}//${parsed.host}`;
    const exp = Math.floor(Date.now() / 1000) + 12 * 3600;
    const header = toBase64Url(JSON.stringify({ typ: 'JWT', alg: 'ES256' }));
    const payload = toBase64Url(JSON.stringify({ aud: audience, exp, sub: subject }));
    const signingInput = `${header}.${payload}`;
    const keyObject = createPrivateKey(privateKeyPem);
    const signature = sign('sha256', Buffer.from(signingInput, 'utf8'), {
      key: keyObject,
      dsaEncoding: 'ieee-p1363',
    });
    const jwt = `${signingInput}.${toBase64Url(signature)}`;
    return `vapid t=${jwt}, k=${publicKey}`;
  } catch {
    return null;
  }
}

/** Gửi thông báo đẩy qua trình duyệt web, Firebase hoặc webhook, tùy cấu hình; lỗi thì trả về kết quả thất bại */
export async function sendPushViaHttpApi(
  options: PushHttpSendOptions,
): Promise<TransportSendOutcome> {
  try {
    // 1. WebPush Subscription Endpoint (RFC 8030 / VAPID RFC 8292)
    if (options.webPushEndpoint && /^https?:\/\//i.test(options.webPushEndpoint)) {
      return await sendWebPush(options, options.webPushEndpoint);
    }

    // 2. FCM HTTP v1 API
    const fcmUrl =
      options.fcmEndpoint ||
      (options.fcmProjectId
        ? `https://fcm.googleapis.com/v1/projects/${encodeURIComponent(options.fcmProjectId)}/messages:send`
        : '');
    if (fcmUrl && options.fcmAccessToken) {
      return await sendFcmPush(options, fcmUrl, options.fcmAccessToken);
    }

    // 3. Generic Push Gateway Webhook
    if (options.webhookUrl) {
      return await sendWebhookPush(options, options.webhookUrl);
    }

    return buildFailedOutcome(
      NOTIFICATION_ERROR_TYPE.PERMANENT,
      'PUSH_CONFIG_MISSING',
      'Push transport endpoint (WebPush / FCM / Webhook) is not configured',
    );
  } catch (error) {
    return buildNetworkErrorOutcome('PUSH_HTTP_NETWORK_ERROR', error);
  }
}

/** Gửi thẳng tới địa chỉ đăng ký của trình duyệt */
async function sendWebPush(
  options: PushHttpSendOptions,
  endpoint: string,
): Promise<TransportSendOutcome> {
  const headers: Record<string, string> = {
    ttl: '86400',
    urgency: 'normal',
    'content-type': 'application/json',
  };
  if (options.vapidPublicKey && options.vapidPrivateKey) {
    const authHeader = buildVapidAuthorizationHeader(
      endpoint,
      options.vapidSubject || 'mailto:no-reply@core.local',
      options.vapidPublicKey,
      options.vapidPrivateKey,
    );
    if (authHeader) {
      headers.authorization = authHeader;
    }
  }
  const serviceName = `notification-push-${options.providerCode.toLowerCase()}`;
  const res = await sendHttpWithClient(options.httpClient, serviceName, 'POST', endpoint, {
    headers,
    body: {
      title: options.title,
      body: options.body,
      data: options.data ?? {},
      subscriptionKeys: {
        p256dh: options.webPushP256dhKey ?? null,
        auth: options.webPushAuthKey ?? null,
      },
    },
    timeoutMs: options.timeoutMs,
  });
  if (!res.ok) {
    return classifyHttpError(res.status, res.text, 'PUSH');
  }
  return buildSentOutcome(res.headers.location ?? `webpush-${randomUUID()}`);
}

/** Gửi qua Firebase Cloud Messaging */
async function sendFcmPush(
  options: PushHttpSendOptions,
  fcmUrl: string,
  accessToken: string,
): Promise<TransportSendOutcome> {
  const serviceName = `notification-push-${options.providerCode.toLowerCase()}`;
  const res = await sendHttpWithClient(options.httpClient, serviceName, 'POST', fcmUrl, {
    headers: {
      authorization: `Bearer ${accessToken}`,
      'content-type': 'application/json',
    },
    body: {
      message: {
        token: options.deviceToken,
        notification: {
          title: options.title,
          body: options.body,
        },
        ...(options.data ? { data: options.data } : {}),
      },
    },
    timeoutMs: options.timeoutMs,
  });
  if (!res.ok) {
    return classifyHttpError(res.status, res.text, 'PUSH');
  }
  return buildSentOutcome(readProviderMessageId(res.text, ['name']) ?? `fcm-${randomUUID()}`);
}

/** Gửi qua cổng đẩy thông báo riêng (webhook) */
async function sendWebhookPush(
  options: PushHttpSendOptions,
  webhookUrl: string,
): Promise<TransportSendOutcome> {
  const headers: Record<string, string> = { 'content-type': 'application/json' };
  if (options.apiKey) {
    headers.authorization = `Bearer ${options.apiKey}`;
  }
  const serviceName = `notification-push-${options.providerCode.toLowerCase()}`;
  const res = await sendHttpWithClient(options.httpClient, serviceName, 'POST', webhookUrl, {
    headers,
    body: {
      token: options.deviceToken,
      title: options.title,
      body: options.body,
      data: options.data ?? {},
    },
    timeoutMs: options.timeoutMs,
  });
  if (!res.ok) {
    return classifyHttpError(res.status, res.text, 'PUSH');
  }
  return buildSentOutcome(`push-webhook-${randomUUID()}`);
}

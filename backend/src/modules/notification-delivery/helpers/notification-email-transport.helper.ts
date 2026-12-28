import type { HttpClientContract } from '@packages/http-client/index.js';
import { randomUUID } from 'node:crypto';
import {
  buildNetworkErrorOutcome,
  buildSentOutcome,
  classifyHttpError,
  readProviderMessageId,
  sendHttpWithClient,
  type TransportSendOutcome,
} from './notification-http-transport.helper.js';

export interface EmailHttpSendOptions {
  providerCode: string;
  apiUrl: string;
  apiKey: string;
  fromAddress: string;
  fromName?: string | null | undefined;
  toAddress: string;
  subject: string;
  textBody: string;
  htmlBody?: string | null | undefined;
  idempotencyKey: string;
  timeoutMs: number;
  httpClient?: HttpClientContract | null | undefined;
}

/** Gửi email qua API nhà cung cấp (SendGrid, Resend hoặc API chung); lỗi mạng thì trả về kết quả thất bại */
export async function sendEmailViaHttpApi(
  options: EmailHttpSendOptions,
): Promise<TransportSendOutcome> {
  const headers: Record<string, string> = {
    'content-type': 'application/json',
    'x-idempotency-key': options.idempotencyKey,
  };
  if (options.apiKey) {
    headers.authorization = `Bearer ${options.apiKey}`;
  }
  const bodyPayload = buildEmailApiPayload(options);

  try {
    const res = await sendHttpWithClient(
      options.httpClient,
      `notification-email-${options.providerCode.toLowerCase()}`,
      'POST',
      options.apiUrl,
      { headers, body: bodyPayload, timeoutMs: options.timeoutMs },
    );
    if (!res.ok) {
      return classifyHttpError(res.status, res.text, 'EMAIL');
    }
    const headerId = res.headers['x-message-id'] ?? null;
    const messageId =
      headerId || (readProviderMessageId(res.text, ['id', 'messageId', 'message_id']) ?? headerId);
    return buildSentOutcome(messageId ?? `email-http-${randomUUID()}`);
  } catch (error) {
    return buildNetworkErrorOutcome('EMAIL_HTTP_NETWORK_ERROR', error);
  }
}

/** Soạn nội dung gửi lên API email theo đúng kiểu của từng nhà cung cấp */
function buildEmailApiPayload(options: EmailHttpSendOptions): Record<string, unknown> {
  const providerUpper = options.providerCode.toUpperCase();
  if (providerUpper.includes('SENDGRID')) {
    const content: Array<{ type: string; value: string }> = [
      { type: 'text/plain', value: options.textBody },
    ];
    if (options.htmlBody) {
      content.push({ type: 'text/html', value: options.htmlBody });
    }
    return {
      personalizations: [{ to: [{ email: options.toAddress }] }],
      from: {
        email: options.fromAddress,
        ...(options.fromName ? { name: options.fromName } : {}),
      },
      subject: options.subject,
      content,
    };
  }
  if (providerUpper.includes('RESEND')) {
    return {
      from: options.fromName ? `${options.fromName} <${options.fromAddress}>` : options.fromAddress,
      to: [options.toAddress],
      subject: options.subject,
      text: options.textBody,
      ...(options.htmlBody ? { html: options.htmlBody } : {}),
    };
  }
  return {
    to: options.toAddress,
    from: options.fromAddress,
    fromName: options.fromName ?? undefined,
    subject: options.subject,
    text: options.textBody,
    html: options.htmlBody ?? undefined,
    idempotencyKey: options.idempotencyKey,
  };
}

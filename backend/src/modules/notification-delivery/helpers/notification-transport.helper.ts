import { createPrivateKey, randomUUID, sign } from 'node:crypto';
import * as net from 'node:net';
import * as tls from 'node:tls';
import {
  BaseHttpClientProvider,
  HttpStatusError,
  type HttpClientContract,
  type HttpMethod,
} from '@packages/http-client/index.js';
import {
  NOTIFICATION_ERROR_TYPE,
  NOTIFICATION_SUPPRESSION_REASON,
  type NotificationErrorTypeCode,
  type NotificationSuppressionReasonCode,
} from '../enum/notification-delivery.enum.js';

export interface TransportSendOutcome {
  readonly success: boolean;
  readonly status: 'SENT' | 'DELIVERED' | 'FAILED';
  readonly providerMessageId: string | null;
  readonly errorType: NotificationErrorTypeCode;
  readonly errorCode: string | null;
  readonly errorMessage: string | null;
  readonly shouldSuppressDestination: boolean;
  readonly suppressionReason?: NotificationSuppressionReasonCode | undefined;
}

export interface SmtpSendOptions {
  readonly host: string;
  readonly port: number;
  readonly secure?: boolean | undefined;
  readonly requireTls?: boolean | undefined;
  readonly rejectUnauthorized?: boolean | undefined;
  readonly user?: string | undefined;
  readonly password?: string | undefined;
  readonly fromAddress: string;
  readonly fromName?: string | null | undefined;
  readonly toAddress: string;
  readonly subject: string;
  readonly textBody: string;
  readonly htmlBody?: string | null | undefined;
  readonly messageId?: string | undefined;
  readonly timeoutMs?: number | undefined;
}

interface SmtpResponse {
  readonly code: number;
  readonly lines: string[];
  readonly raw: string;
}

/** Bỏ ký tự xuống dòng trong tiêu đề email để tránh bị chèn thêm nội dung trái phép */
function sanitizeHeaderValue(value: string): string {
  return value.replace(/[\r\n]+/g, ' ').trim();
}

/** Mã hóa tiêu đề email có dấu theo chuẩn để hiển thị đúng; chỉ có chữ không dấu thì giữ nguyên */
function encodeRfc2047Header(value: string): string {
  const clean = sanitizeHeaderValue(value);
  if (/^[\x20-\x7E]*$/.test(clean)) {
    return clean;
  }
  return `=?UTF-8?B?${Buffer.from(clean, 'utf8').toString('base64')}?=`;
}

/** Chuẩn hóa xuống dòng và dấu chấm đầu dòng để máy chủ SMTP không hiểu nhầm là hết email */
function dotStuffSmtpBody(rawMessage: string): string {
  return rawMessage.replace(/\r?\n/g, '\r\n').replace(/(^|\r\n)\./g, '$1..');
}

/** Ghép người gửi, người nhận, tiêu đề và nội dung thành một email hoàn chỉnh, kèm bản HTML nếu có */
function buildMimeMessage(options: SmtpSendOptions, messageId: string): string {
  const fromEmail = sanitizeHeaderValue(options.fromAddress);
  const fromHeader = options.fromName?.trim()
    ? `"${encodeRfc2047Header(options.fromName.trim()).replace(/"/g, '\\"')}" <${fromEmail}>`
    : `<${fromEmail}>`;
  const toHeader = sanitizeHeaderValue(options.toAddress);
  const subjectHeader = encodeRfc2047Header(options.subject || '(No Subject)');
  const dateHeader = new Date().toUTCString();

  const headers = [
    `From: ${fromHeader}`,
    `To: <${toHeader}>`,
    `Subject: ${subjectHeader}`,
    `Date: ${dateHeader}`,
    `Message-ID: <${messageId}>`,
    'MIME-Version: 1.0',
  ];

  if (options.htmlBody && options.htmlBody.trim().length > 0) {
    const boundary = `core-mime-${randomUUID().replace(/-/g, '')}`;
    headers.push(`Content-Type: multipart/alternative; boundary="${boundary}"`);
    const textBase64 = Buffer.from(options.textBody, 'utf8').toString('base64');
    const htmlBase64 = Buffer.from(options.htmlBody, 'utf8').toString('base64');
    return [
      headers.join('\r\n'),
      '',
      `--${boundary}`,
      'Content-Type: text/plain; charset=UTF-8',
      'Content-Transfer-Encoding: base64',
      '',
      textBase64,
      `--${boundary}`,
      'Content-Type: text/html; charset=UTF-8',
      'Content-Transfer-Encoding: base64',
      '',
      htmlBase64,
      `--${boundary}--`,
      '',
    ].join('\r\n');
  }

  headers.push('Content-Type: text/plain; charset=UTF-8', 'Content-Transfer-Encoding: base64');
  return [
    headers.join('\r\n'),
    '',
    Buffer.from(options.textBody, 'utf8').toString('base64'),
    '',
  ].join('\r\n');
}

class SmtpLineSession {
  private buffer = '';
  private closed = false;
  private socketError: Error | null = null;
  private pendingResolve: ((res: SmtpResponse) => void) | null = null;
  private pendingReject: ((err: Error) => void) | null = null;
  private pendingTimer: ReturnType<typeof setTimeout> | null = null;
  private bufferedResponses: SmtpResponse[] = [];
  private activeLines: string[] = [];

  constructor(
    private socket: net.Socket | tls.TLSSocket,
    private readonly timeoutMs: number,
  ) {
    this.attachListeners(socket);
  }

  /** Bắt đầu nghe dữ liệu, lỗi và tín hiệu đóng của kết nối tới máy chủ email */
  private attachListeners(sock: net.Socket | tls.TLSSocket): void {
    sock.on('data', this.onData);
    sock.on('error', this.onError);
    sock.on('close', this.onClose);
  }

  /** Ngừng nghe dữ liệu, lỗi và tín hiệu đóng của kết nối tới máy chủ email */
  private detachListeners(sock: net.Socket | tls.TLSSocket): void {
    sock.off('data', this.onData);
    sock.off('error', this.onError);
    sock.off('close', this.onClose);
  }

  private readonly onData = (chunk: Buffer): void => {
    this.buffer += chunk.toString('utf8');
    let idx = this.buffer.indexOf('\n');
    while (idx !== -1) {
      const line = this.buffer.slice(0, idx).replace(/\r$/, '');
      this.buffer = this.buffer.slice(idx + 1);
      if (line.length >= 3 && /^\d{3}/.test(line)) {
        this.activeLines.push(line);
        if (line.length === 3 || line[3] === ' ') {
          const code = Number.parseInt(line.slice(0, 3), 10);
          const response: SmtpResponse = {
            code,
            lines: [...this.activeLines],
            raw: this.activeLines.join('\n'),
          };
          this.activeLines = [];
          if (this.pendingResolve) {
            const resolve = this.pendingResolve;
            this.clearPending();
            resolve(response);
          } else {
            this.bufferedResponses.push(response);
          }
        }
      }
      idx = this.buffer.indexOf('\n');
    }
  };

  private readonly onError = (err: Error): void => {
    this.socketError = err;
    if (this.pendingReject) {
      const reject = this.pendingReject;
      this.clearPending();
      reject(err);
    }
  };

  private readonly onClose = (): void => {
    this.closed = true;
    if (this.pendingReject) {
      const reject = this.pendingReject;
      this.clearPending();
      reject(this.socketError ?? new Error('SMTP connection closed unexpectedly'));
    }
  };

  /** Hủy việc đang chờ máy chủ email trả lời, gồm cả bộ đếm hết giờ */
  private clearPending(): void {
    if (this.pendingTimer) {
      clearTimeout(this.pendingTimer);
      this.pendingTimer = null;
    }
    this.pendingResolve = null;
    this.pendingReject = null;
  }

  /** Chờ câu trả lời tiếp theo từ máy chủ email; quá thời gian hoặc mất kết nối thì báo lỗi */
  public readResponse(): Promise<SmtpResponse> {
    const queued = this.bufferedResponses.shift();
    if (queued) {
      return Promise.resolve(queued);
    }
    if (this.socketError) {
      return Promise.reject(this.socketError);
    }
    if (this.closed) {
      return Promise.reject(new Error('SMTP connection closed'));
    }
    return new Promise<SmtpResponse>((resolve, reject) => {
      this.pendingResolve = resolve;
      this.pendingReject = reject;
      this.pendingTimer = setTimeout(() => {
        this.clearPending();
        reject(new Error(`SMTP read timeout after ${this.timeoutMs}ms`));
      }, this.timeoutMs);
    });
  }

  /** Gửi một lệnh tới máy chủ email rồi chờ câu trả lời */
  public async command(line: string): Promise<SmtpResponse> {
    await this.writeRaw(`${line}\r\n`);
    return this.readResponse();
  }

  /** Gửi dữ liệu thô tới máy chủ email; kết nối đã đóng thì báo lỗi */
  public writeRaw(payload: string): Promise<void> {
    return new Promise<void>((resolve, reject) => {
      if (this.closed || this.socket.destroyed) {
        reject(new Error('SMTP socket is closed'));
        return;
      }
      this.socket.write(payload, 'utf8', (err) => {
        if (err) reject(err);
        else resolve();
      });
    });
  }

  /** Chuyển kết nối tới máy chủ email sang dạng mã hóa TLS; quá thời gian thì báo lỗi */
  public async upgradeToTls(host: string, rejectUnauthorized: boolean): Promise<void> {
    const previous = this.socket;
    this.detachListeners(previous);
    const tlsSocket = await new Promise<tls.TLSSocket>((resolve, reject) => {
      let settled = false;
      const timer = setTimeout(() => {
        if (!settled) {
          settled = true;
          reject(new Error(`SMTP STARTTLS handshake timeout after ${this.timeoutMs}ms`));
        }
      }, this.timeoutMs);
      const upgraded = tls.connect({
        socket: previous,
        servername: host,
        rejectUnauthorized,
      });
      upgraded.once('secureConnect', () => {
        if (!settled) {
          settled = true;
          clearTimeout(timer);
          resolve(upgraded);
        }
      });
      upgraded.once('error', (err) => {
        if (!settled) {
          settled = true;
          clearTimeout(timer);
          reject(err);
        }
      });
    });
    this.socket = tlsSocket;
    this.attachListeners(tlsSocket);
  }

  /** Đóng kết nối tới máy chủ email, bỏ qua lỗi khi đóng */
  public close(): void {
    this.clearPending();
    try {
      this.detachListeners(this.socket);
      this.socket.destroy();
    } catch {
      // ignore close errors
    }
  }
}

/** Mở kết nối tới máy chủ email, có hoặc không mã hóa; quá thời gian thì báo lỗi */
async function openSmtpSocket(
  host: string,
  port: number,
  secure: boolean,
  rejectUnauthorized: boolean,
  timeoutMs: number,
): Promise<net.Socket | tls.TLSSocket> {
  return new Promise<net.Socket | tls.TLSSocket>((resolve, reject) => {
    let settled = false;
    const sock = secure
      ? tls.connect({ host, port, servername: host, rejectUnauthorized })
      : net.createConnection({ host, port });

    const timer = setTimeout(() => {
      if (!settled) {
        settled = true;
        sock.destroy();
        reject(new Error(`SMTP connect timeout (${host}:${port}) after ${timeoutMs}ms`));
      }
    }, timeoutMs);

    const onReady = () => {
      if (!settled) {
        settled = true;
        clearTimeout(timer);
        resolve(sock);
      }
    };

    sock.once(secure ? 'secureConnect' : 'connect', onReady);
    sock.once('error', (err) => {
      if (!settled) {
        settled = true;
        clearTimeout(timer);
        sock.destroy();
        reject(err);
      }
    });
  });
}

/** Phân loại lỗi máy chủ email trả về: gửi quá nhanh, lỗi tạm thời hay hỏng hẳn; địa chỉ sai thì chặn gửi tiếp */
function classifySmtpFailure(code: number, message: string): TransportSendOutcome {
  if (code === 429 || /rate.?limit|too many/i.test(message)) {
    return {
      success: false,
      status: 'FAILED',
      providerMessageId: null,
      errorType: NOTIFICATION_ERROR_TYPE.RATE_LIMITED,
      errorCode: `SMTP_${code}`,
      errorMessage: message,
      shouldSuppressDestination: false,
    };
  }
  if (code >= 400 && code < 500) {
    return {
      success: false,
      status: 'FAILED',
      providerMessageId: null,
      errorType: NOTIFICATION_ERROR_TYPE.TRANSIENT,
      errorCode: `SMTP_${code}`,
      errorMessage: message,
      shouldSuppressDestination: false,
    };
  }
  const isHardBounce = code === 550 || code === 551 || code === 553;
  return {
    success: false,
    status: 'FAILED',
    providerMessageId: null,
    errorType: NOTIFICATION_ERROR_TYPE.PERMANENT,
    errorCode: `SMTP_${code}`,
    errorMessage: message,
    shouldSuppressDestination: isHardBounce,
    ...(isHardBounce ? { suppressionReason: NOTIFICATION_SUPPRESSION_REASON.HARD_BOUNCE } : {}),
  };
}

/**
 * Gửi email thật qua giao thức SMTP/SMTPS/STARTTLS (RFC 5321/5322) không phụ thuộc package ngoài.
 */
export async function sendSmtpEmail(options: SmtpSendOptions): Promise<TransportSendOutcome> {
  const timeoutMs = Math.max(500, options.timeoutMs ?? 10_000);
  const secure = options.secure ?? options.port === 465;
  const rejectUnauthorized = options.rejectUnauthorized ?? true;
  const domainPart = options.fromAddress.split('@')[1] || 'core.local';
  const messageId = options.messageId ?? `${randomUUID()}@${domainPart}`;

  let session: SmtpLineSession | null = null;
  try {
    const socket = await openSmtpSocket(
      options.host,
      options.port,
      secure,
      rejectUnauthorized,
      timeoutMs,
    );
    session = new SmtpLineSession(socket, timeoutMs);

    const greeting = await session.readResponse();
    if (greeting.code !== 220) {
      return classifySmtpFailure(greeting.code, greeting.raw);
    }

    let ehlo = await session.command(`EHLO ${domainPart}`);
    if (ehlo.code !== 250) {
      ehlo = await session.command(`HELO ${domainPart}`);
      if (ehlo.code !== 250) {
        return classifySmtpFailure(ehlo.code, ehlo.raw);
      }
    }

    const supportsStartTls = ehlo.lines.some((line) => /\bSTARTTLS\b/i.test(line));
    if (!secure && (supportsStartTls || options.requireTls)) {
      const startTlsRes = await session.command('STARTTLS');
      if (startTlsRes.code !== 220) {
        if (options.requireTls) {
          return classifySmtpFailure(startTlsRes.code, startTlsRes.raw);
        }
      } else {
        await session.upgradeToTls(options.host, rejectUnauthorized);
        ehlo = await session.command(`EHLO ${domainPart}`);
        if (ehlo.code !== 250) {
          return classifySmtpFailure(ehlo.code, ehlo.raw);
        }
      }
    }

    if (options.user && options.password !== undefined) {
      const plainToken = Buffer.from(
        `\u0000${options.user}\u0000${options.password}`,
        'utf8',
      ).toString('base64');
      const authRes = await session.command(`AUTH PLAIN ${plainToken}`);
      if (authRes.code !== 235) {
        const loginRes = await session.command('AUTH LOGIN');
        if (loginRes.code !== 334) {
          return classifySmtpFailure(authRes.code, authRes.raw);
        }
        const userRes = await session.command(Buffer.from(options.user, 'utf8').toString('base64'));
        if (userRes.code !== 334) {
          return classifySmtpFailure(userRes.code, userRes.raw);
        }
        const passRes = await session.command(
          Buffer.from(options.password, 'utf8').toString('base64'),
        );
        if (passRes.code !== 235) {
          return classifySmtpFailure(passRes.code, passRes.raw);
        }
      }
    }

    const mailFrom = await session.command(
      `MAIL FROM:<${sanitizeHeaderValue(options.fromAddress)}>`,
    );
    if (mailFrom.code !== 250) {
      return classifySmtpFailure(mailFrom.code, mailFrom.raw);
    }

    const rcptTo = await session.command(`RCPT TO:<${sanitizeHeaderValue(options.toAddress)}>`);
    if (rcptTo.code !== 250 && rcptTo.code !== 251) {
      return classifySmtpFailure(rcptTo.code, rcptTo.raw);
    }

    const dataStart = await session.command('DATA');
    if (dataStart.code !== 354) {
      return classifySmtpFailure(dataStart.code, dataStart.raw);
    }

    const mime = buildMimeMessage(options, messageId);
    await session.writeRaw(`${dotStuffSmtpBody(mime)}\r\n.\r\n`);
    const dataEnd = await session.readResponse();
    if (dataEnd.code !== 250) {
      return classifySmtpFailure(dataEnd.code, dataEnd.raw);
    }

    await session.command('QUIT').catch(() => undefined);

    return {
      success: true,
      status: 'SENT',
      providerMessageId: messageId,
      errorType: NOTIFICATION_ERROR_TYPE.NONE,
      errorCode: null,
      errorMessage: null,
      shouldSuppressDestination: false,
    };
  } catch (error) {
    return {
      success: false,
      status: 'FAILED',
      providerMessageId: null,
      errorType: NOTIFICATION_ERROR_TYPE.TRANSIENT,
      errorCode: 'SMTP_NETWORK_ERROR',
      errorMessage: error instanceof Error ? error.message : String(error),
      shouldSuppressDestination: false,
    };
  } finally {
    session?.close();
  }
}

/**
 * Kiểm tra sống thật máy chủ SMTP bằng bắt tay banner 220 + EHLO + QUIT.
 */
export async function probeSmtpServer(options: {
  host: string;
  port: number;
  secure?: boolean | undefined;
  rejectUnauthorized?: boolean | undefined;
  timeoutMs?: number | undefined;
}): Promise<{ ok: boolean; latencyMs: number; errorCode?: string; errorMessage?: string }> {
  const started = Date.now();
  const timeoutMs = Math.max(500, options.timeoutMs ?? 5_000);
  let session: SmtpLineSession | null = null;
  try {
    const socket = await openSmtpSocket(
      options.host,
      options.port,
      options.secure ?? options.port === 465,
      options.rejectUnauthorized ?? true,
      timeoutMs,
    );
    session = new SmtpLineSession(socket, timeoutMs);
    const greeting = await session.readResponse();
    if (greeting.code !== 220) {
      return {
        ok: false,
        latencyMs: Date.now() - started,
        errorCode: `SMTP_${greeting.code}`,
        errorMessage: greeting.raw,
      };
    }
    await session.command('NOOP').catch(() => undefined);
    await session.command('QUIT').catch(() => undefined);
    return { ok: true, latencyMs: Date.now() - started };
  } catch (error) {
    return {
      ok: false,
      latencyMs: Date.now() - started,
      errorCode: 'SMTP_UNREACHABLE',
      errorMessage: error instanceof Error ? error.message : String(error),
    };
  } finally {
    session?.close();
  }
}

const defaultNotificationHttpClient = new BaseHttpClientProvider();

interface SimpleHttpResult {
  readonly status: number;
  readonly ok: boolean;
  readonly headers: Record<string, string>;
  readonly text: string;
}

/** Gọi API của nhà cung cấp gửi tin, không tự thử lại; mã lỗi HTTP được trả về thay vì ném lỗi */
async function sendHttpWithClient(
  httpClient: HttpClientContract | null | undefined,
  service: string,
  method: HttpMethod,
  url: string,
  options: {
    headers?: Record<string, string>;
    body?: string | Record<string, unknown>;
    timeoutMs: number;
  },
): Promise<SimpleHttpResult> {
  const client = httpClient ?? defaultNotificationHttpClient;
  try {
    const res = await client.requestRaw<string>(method, url, options.body, {
      service,
      headers: options.headers,
      timeoutMs: Math.max(500, options.timeoutMs),
      responseType: 'text',
      retry: { maxRetries: 0 },
      skipCircuitBreaker: true,
    });
    return {
      status: res.status,
      ok: res.status >= 200 && res.status < 300,
      headers: res.headers,
      text: typeof res.data === 'string' ? res.data : '',
    };
  } catch (error) {
    if (error instanceof HttpStatusError && error.status !== null) {
      return {
        status: error.status,
        ok: false,
        headers: {},
        text: error.responseSnippet ?? error.message,
      };
    }
    throw error;
  }
}

/** Phân loại lỗi API gửi tin: gửi quá nhanh, lỗi tạm thời hay hỏng hẳn; địa chỉ nhận hỏng thì chặn gửi tiếp */
function classifyHttpError(
  status: number,
  bodyText: string,
  channel: 'EMAIL' | 'SMS' | 'PUSH',
): TransportSendOutcome {
  if (status === 429) {
    return {
      success: false,
      status: 'FAILED',
      providerMessageId: null,
      errorType: NOTIFICATION_ERROR_TYPE.RATE_LIMITED,
      errorCode: `${channel}_HTTP_429`,
      errorMessage: bodyText.slice(0, 300) || 'Provider rate limit exceeded (429)',
      shouldSuppressDestination: false,
    };
  }
  if (status >= 500 || status === 408) {
    return {
      success: false,
      status: 'FAILED',
      providerMessageId: null,
      errorType: NOTIFICATION_ERROR_TYPE.TRANSIENT,
      errorCode: `${channel}_HTTP_${status}`,
      errorMessage: bodyText.slice(0, 300) || `Provider upstream error (${status})`,
      shouldSuppressDestination: false,
    };
  }
  const isUnregisteredPush =
    channel === 'PUSH' &&
    (status === 404 ||
      status === 410 ||
      /UNREGISTERED|NotRegistered|InvalidRegistration/i.test(bodyText));
  const isHardBounce =
    (channel === 'EMAIL' || channel === 'SMS') &&
    (status === 422 ||
      /invalid.*recipient|invalid.*number|hard.?bounce|unsubscribed/i.test(bodyText));

  return {
    success: false,
    status: 'FAILED',
    providerMessageId: null,
    errorType: NOTIFICATION_ERROR_TYPE.PERMANENT,
    errorCode: isUnregisteredPush ? 'PUSH_UNREGISTERED_TOKEN' : `${channel}_HTTP_${status}`,
    errorMessage: bodyText.slice(0, 300) || `Provider rejected request (${status})`,
    shouldSuppressDestination: isUnregisteredPush || isHardBounce,
    ...(isUnregisteredPush
      ? { suppressionReason: NOTIFICATION_SUPPRESSION_REASON.UNREGISTERED_TOKEN }
      : isHardBounce
        ? { suppressionReason: NOTIFICATION_SUPPRESSION_REASON.HARD_BOUNCE }
        : {}),
  };
}

/** Gửi email qua API nhà cung cấp (SendGrid, Resend hoặc API chung); lỗi mạng thì trả về kết quả thất bại */
export async function sendEmailViaHttpApi(options: {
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
}): Promise<TransportSendOutcome> {
  const providerUpper = options.providerCode.toUpperCase();
  const headers: Record<string, string> = {
    'content-type': 'application/json',
    'x-idempotency-key': options.idempotencyKey,
  };
  if (options.apiKey) {
    headers.authorization = `Bearer ${options.apiKey}`;
  }

  let bodyPayload: Record<string, unknown>;
  if (providerUpper.includes('SENDGRID')) {
    const content: Array<{ type: string; value: string }> = [
      { type: 'text/plain', value: options.textBody },
    ];
    if (options.htmlBody) {
      content.push({ type: 'text/html', value: options.htmlBody });
    }
    bodyPayload = {
      personalizations: [{ to: [{ email: options.toAddress }] }],
      from: {
        email: options.fromAddress,
        ...(options.fromName ? { name: options.fromName } : {}),
      },
      subject: options.subject,
      content,
    };
  } else if (providerUpper.includes('RESEND')) {
    bodyPayload = {
      from: options.fromName ? `${options.fromName} <${options.fromAddress}>` : options.fromAddress,
      to: [options.toAddress],
      subject: options.subject,
      text: options.textBody,
      ...(options.htmlBody ? { html: options.htmlBody } : {}),
    };
  } else {
    bodyPayload = {
      to: options.toAddress,
      from: options.fromAddress,
      fromName: options.fromName ?? undefined,
      subject: options.subject,
      text: options.textBody,
      html: options.htmlBody ?? undefined,
      idempotencyKey: options.idempotencyKey,
    };
  }

  try {
    const res = await sendHttpWithClient(
      options.httpClient,
      `notification-email-${options.providerCode.toLowerCase()}`,
      'POST',
      options.apiUrl,
      { headers, body: bodyPayload, timeoutMs: options.timeoutMs },
    );
    const text = res.text;
    if (!res.ok) {
      return classifyHttpError(res.status, text, 'EMAIL');
    }
    let parsedId: string | null = res.headers['x-message-id'] ?? null;
    if (!parsedId && text.trim().startsWith('{')) {
      try {
        const parsed = JSON.parse(text) as Record<string, unknown>;
        const candidate = parsed.id ?? parsed.messageId ?? parsed.message_id;
        if (typeof candidate === 'string' && candidate.trim()) {
          parsedId = candidate.trim();
        }
      } catch {
        // non-JSON 202 response (e.g., SendGrid)
      }
    }
    return {
      success: true,
      status: 'SENT',
      providerMessageId: parsedId ?? `email-http-${randomUUID()}`,
      errorType: NOTIFICATION_ERROR_TYPE.NONE,
      errorCode: null,
      errorMessage: null,
      shouldSuppressDestination: false,
    };
  } catch (error) {
    return {
      success: false,
      status: 'FAILED',
      providerMessageId: null,
      errorType: NOTIFICATION_ERROR_TYPE.TRANSIENT,
      errorCode: 'EMAIL_HTTP_NETWORK_ERROR',
      errorMessage: error instanceof Error ? error.message : String(error),
      shouldSuppressDestination: false,
    };
  }
}

/** Gửi SMS qua Twilio hoặc API nhà cung cấp khác; thiếu cấu hình hay lỗi mạng thì trả về kết quả thất bại */
export async function sendSmsViaHttpApi(options: {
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
}): Promise<TransportSendOutcome> {
  const providerUpper = options.providerCode.toUpperCase();
  const isTwilio =
    providerUpper.includes('TWILIO') || Boolean(options.accountSid && !options.apiUrl);

  const url =
    options.apiUrl ||
    (options.accountSid
      ? `https://api.twilio.com/2010-04-01/Accounts/${encodeURIComponent(options.accountSid)}/Messages.json`
      : '');

  if (!url) {
    return {
      success: false,
      status: 'FAILED',
      providerMessageId: null,
      errorType: NOTIFICATION_ERROR_TYPE.PERMANENT,
      errorCode: 'SMS_CONFIG_MISSING',
      errorMessage: 'SMS HTTP endpoint or Twilio Account SID is not configured',
      shouldSuppressDestination: false,
    };
  }

  try {
    const serviceName = `notification-sms-${options.providerCode.toLowerCase()}`;
    let res: SimpleHttpResult;
    if (isTwilio) {
      const form = new URLSearchParams({
        To: options.toPhone,
        From: options.senderId,
        Body: options.body,
      });
      const authUser = options.accountSid || options.apiKey || '';
      const authPass = options.apiSecret || options.apiKey || '';
      const basic = Buffer.from(`${authUser}:${authPass}`, 'utf8').toString('base64');
      res = await sendHttpWithClient(options.httpClient, serviceName, 'POST', url, {
        headers: {
          authorization: `Basic ${basic}`,
          'content-type': 'application/x-www-form-urlencoded',
        },
        body: form.toString(),
        timeoutMs: options.timeoutMs,
      });
    } else {
      const headers: Record<string, string> = {
        'content-type': 'application/json',
        'x-idempotency-key': options.idempotencyKey,
      };
      if (options.apiKey) {
        headers.authorization = `Bearer ${options.apiKey}`;
      }
      res = await sendHttpWithClient(options.httpClient, serviceName, 'POST', url, {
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

    const text = res.text;
    if (!res.ok) {
      return classifyHttpError(res.status, text, 'SMS');
    }

    let msgId: string | null = null;
    if (text.trim().startsWith('{')) {
      try {
        const parsed = JSON.parse(text) as Record<string, unknown>;
        const candidate = parsed.sid ?? parsed.id ?? parsed.messageId ?? parsed.message_id;
        if (typeof candidate === 'string' && candidate.trim()) {
          msgId = candidate.trim();
        }
      } catch {
        // ignore JSON parse issues
      }
    }

    return {
      success: true,
      status: 'SENT',
      providerMessageId: msgId ?? `sms-http-${randomUUID()}`,
      errorType: NOTIFICATION_ERROR_TYPE.NONE,
      errorCode: null,
      errorMessage: null,
      shouldSuppressDestination: false,
    };
  } catch (error) {
    return {
      success: false,
      status: 'FAILED',
      providerMessageId: null,
      errorType: NOTIFICATION_ERROR_TYPE.TRANSIENT,
      errorCode: 'SMS_HTTP_NETWORK_ERROR',
      errorMessage: error instanceof Error ? error.message : String(error),
      shouldSuppressDestination: false,
    };
  }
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
export async function sendPushViaHttpApi(options: {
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
}): Promise<TransportSendOutcome> {
  const serviceName = `notification-push-${options.providerCode.toLowerCase()}`;
  try {
    // 1. WebPush Subscription Endpoint (RFC 8030 / VAPID RFC 8292)
    if (options.webPushEndpoint && /^https?:\/\//i.test(options.webPushEndpoint)) {
      const headers: Record<string, string> = {
        ttl: '86400',
        urgency: 'normal',
        'content-type': 'application/json',
      };
      if (options.vapidPublicKey && options.vapidPrivateKey) {
        const authHeader = buildVapidAuthorizationHeader(
          options.webPushEndpoint,
          options.vapidSubject || 'mailto:no-reply@core.local',
          options.vapidPublicKey,
          options.vapidPrivateKey,
        );
        if (authHeader) {
          headers.authorization = authHeader;
        }
      }
      const res = await sendHttpWithClient(
        options.httpClient,
        serviceName,
        'POST',
        options.webPushEndpoint,
        {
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
        },
      );
      if (!res.ok) {
        return classifyHttpError(res.status, res.text, 'PUSH');
      }
      return {
        success: true,
        status: 'SENT',
        providerMessageId: res.headers.location ?? `webpush-${randomUUID()}`,
        errorType: NOTIFICATION_ERROR_TYPE.NONE,
        errorCode: null,
        errorMessage: null,
        shouldSuppressDestination: false,
      };
    }

    // 2. FCM HTTP v1 API
    const fcmUrl =
      options.fcmEndpoint ||
      (options.fcmProjectId
        ? `https://fcm.googleapis.com/v1/projects/${encodeURIComponent(options.fcmProjectId)}/messages:send`
        : '');
    if (fcmUrl && options.fcmAccessToken) {
      const res = await sendHttpWithClient(options.httpClient, serviceName, 'POST', fcmUrl, {
        headers: {
          authorization: `Bearer ${options.fcmAccessToken}`,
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
      let fcmId: string | null = null;
      if (res.text.trim().startsWith('{')) {
        try {
          const parsed = JSON.parse(res.text) as Record<string, unknown>;
          if (typeof parsed.name === 'string' && parsed.name.trim()) {
            fcmId = parsed.name.trim();
          }
        } catch {
          // ignore
        }
      }
      return {
        success: true,
        status: 'SENT',
        providerMessageId: fcmId ?? `fcm-${randomUUID()}`,
        errorType: NOTIFICATION_ERROR_TYPE.NONE,
        errorCode: null,
        errorMessage: null,
        shouldSuppressDestination: false,
      };
    }

    // 3. Generic Push Gateway Webhook
    if (options.webhookUrl) {
      const headers: Record<string, string> = { 'content-type': 'application/json' };
      if (options.apiKey) {
        headers.authorization = `Bearer ${options.apiKey}`;
      }
      const res = await sendHttpWithClient(
        options.httpClient,
        serviceName,
        'POST',
        options.webhookUrl,
        {
          headers,
          body: {
            token: options.deviceToken,
            title: options.title,
            body: options.body,
            data: options.data ?? {},
          },
          timeoutMs: options.timeoutMs,
        },
      );
      if (!res.ok) {
        return classifyHttpError(res.status, res.text, 'PUSH');
      }
      return {
        success: true,
        status: 'SENT',
        providerMessageId: `push-webhook-${randomUUID()}`,
        errorType: NOTIFICATION_ERROR_TYPE.NONE,
        errorCode: null,
        errorMessage: null,
        shouldSuppressDestination: false,
      };
    }

    return {
      success: false,
      status: 'FAILED',
      providerMessageId: null,
      errorType: NOTIFICATION_ERROR_TYPE.PERMANENT,
      errorCode: 'PUSH_CONFIG_MISSING',
      errorMessage: 'Push transport endpoint (WebPush / FCM / Webhook) is not configured',
      shouldSuppressDestination: false,
    };
  } catch (error) {
    return {
      success: false,
      status: 'FAILED',
      providerMessageId: null,
      errorType: NOTIFICATION_ERROR_TYPE.TRANSIENT,
      errorCode: 'PUSH_HTTP_NETWORK_ERROR',
      errorMessage: error instanceof Error ? error.message : String(error),
      shouldSuppressDestination: false,
    };
  }
}

/** Kiểm tra một địa chỉ dịch vụ còn phản hồi không và mất bao lâu; mã HTTP dưới 500 coi là còn hoạt động */
export async function probeHttpEndpoint(
  url: string,
  timeoutMs: number,
  httpClient?: HttpClientContract | null,
): Promise<{
  ok: boolean;
  status?: number;
  latencyMs: number;
  errorCode?: string;
  errorMessage?: string;
}> {
  const started = Date.now();
  try {
    const res = await sendHttpWithClient(httpClient, 'notification-health-probe', 'HEAD', url, {
      timeoutMs,
    });
    const latencyMs = Date.now() - started;
    if (res.status < 500) {
      return { ok: true, status: res.status, latencyMs };
    }
    return {
      ok: false,
      status: res.status,
      latencyMs,
      errorCode: `HTTP_${res.status}`,
      errorMessage: `Endpoint responded with HTTP ${res.status}`,
    };
  } catch (error) {
    return {
      ok: false,
      latencyMs: Date.now() - started,
      errorCode: 'HTTP_PROBE_ERROR',
      errorMessage: error instanceof Error ? error.message : String(error),
    };
  }
}

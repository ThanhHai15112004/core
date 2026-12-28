import { randomUUID } from 'node:crypto';
import {
  NOTIFICATION_ERROR_TYPE,
  NOTIFICATION_SUPPRESSION_REASON,
} from '../enum/notification-delivery.enum.js';
import {
  buildNetworkErrorOutcome,
  buildSentOutcome,
  type TransportSendOutcome,
} from './notification-http-transport.helper.js';
import {
  buildMimeMessage,
  dotStuffSmtpBody,
  sanitizeHeaderValue,
  type SmtpSendOptions,
} from './notification-mime-message.helper.js';
import { openSmtpSocket, SmtpLineSession } from './notification-smtp-session.helper.js';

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

    // Bước 1: chào hỏi máy chủ và bật mã hóa nếu được
    const greetingFailure = await greetSmtpServer(session, options, domainPart, secure);
    if (greetingFailure) return greetingFailure;

    // Bước 2: đăng nhập
    const loginFailure = await loginSmtp(session, options);
    if (loginFailure) return loginFailure;

    // Bước 3: gửi nội dung email
    const transferFailure = await transferSmtpMessage(session, options, messageId);
    if (transferFailure) return transferFailure;

    await session.command('QUIT').catch(() => undefined);
    return buildSentOutcome(messageId);
  } catch (error) {
    return buildNetworkErrorOutcome('SMTP_NETWORK_ERROR', error);
  } finally {
    session?.close();
  }
}

/** Đọc lời chào, gửi EHLO/HELO rồi STARTTLS; trả về lỗi nếu máy chủ từ chối, ổn thì null */
async function greetSmtpServer(
  session: SmtpLineSession,
  options: SmtpSendOptions,
  domainPart: string,
  secure: boolean,
): Promise<TransportSendOutcome | null> {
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
      await session.upgradeToTls(options.host, options.rejectUnauthorized ?? true);
      ehlo = await session.command(`EHLO ${domainPart}`);
      if (ehlo.code !== 250) {
        return classifySmtpFailure(ehlo.code, ehlo.raw);
      }
    }
  }
  return null;
}

/** Đăng nhập bằng AUTH PLAIN, không được thì AUTH LOGIN; không có tài khoản thì bỏ qua */
async function loginSmtp(
  session: SmtpLineSession,
  options: SmtpSendOptions,
): Promise<TransportSendOutcome | null> {
  if (!options.user || options.password === undefined) return null;

  const plainToken = Buffer.from(`\u0000${options.user}\u0000${options.password}`, 'utf8').toString(
    'base64',
  );
  const authRes = await session.command(`AUTH PLAIN ${plainToken}`);
  if (authRes.code === 235) return null;

  const loginRes = await session.command('AUTH LOGIN');
  if (loginRes.code !== 334) {
    return classifySmtpFailure(authRes.code, authRes.raw);
  }
  const userRes = await session.command(Buffer.from(options.user, 'utf8').toString('base64'));
  if (userRes.code !== 334) {
    return classifySmtpFailure(userRes.code, userRes.raw);
  }
  const passRes = await session.command(Buffer.from(options.password, 'utf8').toString('base64'));
  if (passRes.code !== 235) {
    return classifySmtpFailure(passRes.code, passRes.raw);
  }
  return null;
}

/** Khai báo người gửi, người nhận rồi chuyển nội dung email; trả về lỗi nếu bị từ chối */
async function transferSmtpMessage(
  session: SmtpLineSession,
  options: SmtpSendOptions,
  messageId: string,
): Promise<TransportSendOutcome | null> {
  const mailFrom = await session.command(`MAIL FROM:<${sanitizeHeaderValue(options.fromAddress)}>`);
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
  return null;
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

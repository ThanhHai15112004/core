import { randomUUID } from 'node:crypto';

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

/** Bỏ ký tự xuống dòng trong tiêu đề email để tránh bị chèn thêm nội dung trái phép */
export function sanitizeHeaderValue(value: string): string {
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
export function dotStuffSmtpBody(rawMessage: string): string {
  return rawMessage.replace(/\r?\n/g, '\r\n').replace(/(^|\r\n)\./g, '$1..');
}

/** Ghép người gửi, người nhận, tiêu đề và nội dung thành một email hoàn chỉnh, kèm bản HTML nếu có */
export function buildMimeMessage(options: SmtpSendOptions, messageId: string): string {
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
    return buildMultipartMessage(headers, options.textBody, options.htmlBody);
  }

  headers.push('Content-Type: text/plain; charset=UTF-8', 'Content-Transfer-Encoding: base64');
  return [
    headers.join('\r\n'),
    '',
    Buffer.from(options.textBody, 'utf8').toString('base64'),
    '',
  ].join('\r\n');
}

/** Email có cả bản chữ thường và bản HTML */
function buildMultipartMessage(headers: string[], textBody: string, htmlBody: string): string {
  const boundary = `core-mime-${randomUUID().replace(/-/g, '')}`;
  headers.push(`Content-Type: multipart/alternative; boundary="${boundary}"`);
  const textBase64 = Buffer.from(textBody, 'utf8').toString('base64');
  const htmlBase64 = Buffer.from(htmlBody, 'utf8').toString('base64');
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

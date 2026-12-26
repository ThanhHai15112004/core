import { BadRequestAppException } from '@packages/kernel/index.js';
import { WEBHOOK_DEFAULTS } from '../enum/webhooks.enum.js';

const FORBIDDEN_CUSTOM_HEADER_NAMES = new Set([
  'host',
  'content-length',
  'transfer-encoding',
  'connection',
  'keep-alive',
  'upgrade',
  'content-type',
  'user-agent',
  'x-webhook-id',
  'x-webhook-event',
  'x-webhook-timestamp',
  'x-webhook-signature',
  'x-webhook-attempt',
  'x-correlation-id',
]);

const SENSITIVE_HEADER_PATTERNS = [
  'authorization',
  'proxy-authorization',
  'cookie',
  'set-cookie',
  'x-webhook-signature',
  'x-api-key',
  'api-key',
  'x-auth-token',
  'token',
  'secret',
];

const HEADER_NAME_REGEX = /^[a-zA-Z0-9-]+$/;

/** Kiểm tra chuỗi có ký tự điều khiển ẩn (như xuống dòng) không, để chặn chèn header giả */
function hasControlChars(value: string): boolean {
  for (let i = 0; i < value.length; i += 1) {
    const code = value.charCodeAt(i);
    if (code <= 31 || code === 127) return true;
  }
  return false;
}

/** Kiểm tra các header tự đặt của webhook; tên sai hoặc trùng header hệ thống thì báo lỗi */
export function normalizeAndValidateCustomHeaders(
  headers?: Record<string, string> | null,
): Record<string, string> {
  if (!headers) return {};
  const normalized: Record<string, string> = {};

  for (const [rawKey, rawVal] of Object.entries(headers)) {
    const key = rawKey.trim();
    const lowerKey = key.toLowerCase();
    const val = String(rawVal ?? '').trim();

    if (
      !key ||
      !HEADER_NAME_REGEX.test(key) ||
      FORBIDDEN_CUSTOM_HEADER_NAMES.has(lowerKey) ||
      lowerKey.startsWith('x-webhook-') ||
      hasControlChars(val)
    ) {
      throw new BadRequestAppException('webhooks.invalidHeaders', [
        { field: `customHeaders.${key}`, message: `Forbidden or invalid header "${key}"` },
      ]);
    }
    normalized[key] = val;
  }

  return normalized;
}

/** Kiểm tra tên header có chứa thông tin mật (token, cookie, secret…) không */
export function isSensitiveHeaderName(name: string): boolean {
  const lower = name.trim().toLowerCase();
  return SENSITIVE_HEADER_PATTERNS.some((p) => lower === p || lower.includes(p));
}

/** Che giá trị các header chứa thông tin mật trước khi hiển thị hoặc lưu lại */
export function redactWebhookHeaders(
  headers: Readonly<Record<string, string>>,
): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(headers)) {
    out[k] = isSensitiveHeaderName(k) ? '••••••••' : v;
  }
  return out;
}

/** Che mật khẩu, token trong nội dung phản hồi của nơi nhận webhook và cắt bớt nếu quá dài */
export function sanitizeWebhookResponseSnippet(
  rawBody: string | null | undefined,
  maxLength: number = WEBHOOK_DEFAULTS.MAX_RESPONSE_SNIPPET_LENGTH,
): string | null {
  if (!rawBody) return null;
  const trimmed = rawBody.trim();
  if (!trimmed) return null;

  const redacted = trimmed.replace(
    /(["']?(?:authorization|secret|token|password|api[-_]?key)["']?\s*[:=]\s*["']?)([^\s"',}]+)(["']?)/gi,
    '$1••••••••$3',
  );

  if (redacted.length <= maxLength) {
    return redacted;
  }
  return `${redacted.slice(0, maxLength)}...[truncated]`;
}

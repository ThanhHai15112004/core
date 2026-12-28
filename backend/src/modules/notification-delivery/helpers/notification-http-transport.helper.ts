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

/** Kết quả khi nhà cung cấp đã nhận tin */
export function buildSentOutcome(providerMessageId: string): TransportSendOutcome {
  return {
    success: true,
    status: 'SENT',
    providerMessageId,
    errorType: NOTIFICATION_ERROR_TYPE.NONE,
    errorCode: null,
    errorMessage: null,
    shouldSuppressDestination: false,
  };
}

/** Kết quả thất bại không kèm chặn địa chỉ nhận */
export function buildFailedOutcome(
  errorType: NotificationErrorTypeCode,
  errorCode: string,
  errorMessage: string,
): TransportSendOutcome {
  return {
    success: false,
    status: 'FAILED',
    providerMessageId: null,
    errorType,
    errorCode,
    errorMessage,
    shouldSuppressDestination: false,
  };
}

/** Lỗi mạng khi gọi nhà cung cấp: coi là lỗi tạm thời để còn gửi lại */
export function buildNetworkErrorOutcome(errorCode: string, error: unknown): TransportSendOutcome {
  return buildFailedOutcome(
    NOTIFICATION_ERROR_TYPE.TRANSIENT,
    errorCode,
    error instanceof Error ? error.message : String(error),
  );
}

/** Lấy mã tin nhắn từ phản hồi JSON của nhà cung cấp; không phải JSON thì trả null */
export function readProviderMessageId(text: string, fieldNames: readonly string[]): string | null {
  if (!text.trim().startsWith('{')) return null;
  try {
    const parsed = JSON.parse(text) as Record<string, unknown>;
    const fieldName = fieldNames.find(
      (name) => parsed[name] !== undefined && parsed[name] !== null,
    );
    const candidate = fieldName ? parsed[fieldName] : undefined;
    return typeof candidate === 'string' && candidate.trim() ? candidate.trim() : null;
  } catch {
    // phản hồi không phải JSON (ví dụ SendGrid trả 202)
    return null;
  }
}

const defaultNotificationHttpClient = new BaseHttpClientProvider();

export interface SimpleHttpResult {
  readonly status: number;
  readonly ok: boolean;
  readonly headers: Record<string, string>;
  readonly text: string;
}

/** Gọi API của nhà cung cấp gửi tin, không tự thử lại; mã lỗi HTTP được trả về thay vì ném lỗi */
export async function sendHttpWithClient(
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
export function classifyHttpError(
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

import { getActiveLocale, getActiveTimezone, translate } from '@core/i18n/index';
import { ApiError, type PaginationMeta } from '@core/services/api';
import type { ApiErrorResponse, ApiResponse } from '@core/types/index';
import { frontendConfig } from '../../../config/index';
import {
  MONITORING_API_PATHS,
  MONITORING_AUTH_EXPIRED_EVENT,
  MONITORING_STORAGE_KEYS,
} from '../constants/monitoring.constants';

function isEnvelope<T>(body: unknown): body is ApiResponse<T> {
  return typeof body === 'object' && body !== null && 'success' in body && 'data' in body;
}

function isErrorEnvelope(body: unknown): body is ApiErrorResponse {
  return typeof body === 'object' && body !== null && 'error' in body;
}

export function getMonitoringAccessToken(): string | null {
  try {
    const val =
      typeof window !== 'undefined'
        ? window.localStorage.getItem(MONITORING_STORAGE_KEYS.accessToken)
        : null;
    return val && val.trim().length > 0 ? val.trim() : null;
  } catch {
    return null;
  }
}

export function getMonitoringRefreshToken(): string | null {
  try {
    const val =
      typeof window !== 'undefined'
        ? window.localStorage.getItem(MONITORING_STORAGE_KEYS.refreshToken)
        : null;
    return val && val.trim().length > 0 ? val.trim() : null;
  } catch {
    return null;
  }
}

export function setMonitoringAuthTokens(accessToken: string, refreshToken?: string): void {
  try {
    if (typeof window === 'undefined') return;
    const nextAccess = accessToken.trim();
    if (nextAccess) {
      window.localStorage.setItem(MONITORING_STORAGE_KEYS.accessToken, nextAccess);
    } else {
      window.localStorage.removeItem(MONITORING_STORAGE_KEYS.accessToken);
    }

    if (refreshToken !== undefined) {
      const nextRefresh = refreshToken.trim();
      if (nextRefresh) {
        window.localStorage.setItem(MONITORING_STORAGE_KEYS.refreshToken, nextRefresh);
      } else {
        window.localStorage.removeItem(MONITORING_STORAGE_KEYS.refreshToken);
      }
    }
  } catch {
    // ignore storage errors
  }
}

export function clearMonitoringAuthTokens(): void {
  lastRefreshedAtMs = 0;
  setMonitoringAuthTokens('', '');
}

let inFlightRefreshPromise: Promise<string | null> | null = null;
let lastRefreshedAtMs = 0;

function notifyAuthExpired(): void {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(MONITORING_AUTH_EXPIRED_EVENT));
  }
}

/**
 * Làm mới Access Token riêng cho phiên DevOps Monitoring (single-flight để tránh Refresh Storm).
 */
export async function refreshMonitoringAccessToken(
  forceRefresh = false,
  failedToken?: string | null,
): Promise<string | null> {
  const existing = getMonitoringAccessToken();
  if (!forceRefresh) {
    if (existing) return existing;
  } else if (existing) {
    if (failedToken && existing !== failedToken) {
      return existing;
    }
    if (!failedToken && Date.now() - lastRefreshedAtMs < 2000) {
      return existing;
    }
  }

  if (inFlightRefreshPromise) {
    return inFlightRefreshPromise;
  }

  inFlightRefreshPromise = (async (): Promise<string | null> => {
    const refreshController = new AbortController();
    const refreshTimeoutId = setTimeout(() => refreshController.abort(), 10000);
    try {
      const storedRefresh = getMonitoringRefreshToken();
      if (!storedRefresh) {
        if (existing) {
          clearMonitoringAuthTokens();
        }
        return null;
      }

      const refreshRes = await fetch(
        `${frontendConfig.apiBaseUrl}${MONITORING_API_PATHS.AUTH.REFRESH}`,
        {
          method: 'POST',
          signal: refreshController.signal,
          headers: {
            'Content-Type': 'application/json',
            'Accept-Language': getActiveLocale(),
            'X-Timezone': getActiveTimezone(),
          },
          body: JSON.stringify({ refreshToken: storedRefresh }),
        },
      ).catch(() => null);

      if (refreshRes && refreshRes.ok) {
        const refreshBody: unknown = await refreshRes.json().catch(() => null);
        const payload = isEnvelope<{ accessToken?: string; refreshToken?: string }>(refreshBody)
          ? refreshBody.data
          : (refreshBody as { accessToken?: string; refreshToken?: string } | null);
        if (payload?.accessToken) {
          lastRefreshedAtMs = Date.now();
          setMonitoringAuthTokens(payload.accessToken, payload.refreshToken ?? storedRefresh);
          return payload.accessToken;
        }
      }

      if (refreshRes && (refreshRes.status === 401 || refreshRes.status === 403)) {
        clearMonitoringAuthTokens();
      }

      return null;
    } finally {
      clearTimeout(refreshTimeoutId);
      inFlightRefreshPromise = null;
    }
  })();

  return inFlightRefreshPromise;
}

function normalizeHeaders(headers?: HeadersInit): Record<string, string> {
  if (!headers) return {};
  if (headers instanceof Headers) {
    return Object.fromEntries(headers.entries());
  }
  if (Array.isArray(headers)) {
    return Object.fromEntries(headers);
  }
  return headers;
}

export interface MonitoringFetchOptions extends RequestInit {
  /** Bỏ qua gắn token & refresh tự động cho các endpoint công khai (/auth/login, /health). */
  public?: boolean;
  timeoutMs?: number;
}

export interface MonitoringProbeResult<T> {
  data: T;
  meta?: PaginationMeta;
  httpStatus: number;
  latencyMs: number;
}

async function runMonitoringRequest<T>(
  endpoint: string,
  options: MonitoringFetchOptions,
  allowServiceUnavailable: boolean,
): Promise<MonitoringProbeResult<T>> {
  const { public: isPublic = false, timeoutMs, ...requestInit } = options;
  const effectiveTimeoutMs = timeoutMs ?? frontendConfig.apiTimeoutMs;
  const controller = new AbortController();
  let didTimeout = false;
  const timeoutId = setTimeout(() => {
    didTimeout = true;
    controller.abort(
      new ApiError(
        translate(getActiveLocale(), 'ui.network.timeout', { seconds: Math.round(effectiveTimeoutMs / 1000) }),
        408,
        'REQUEST_TIMEOUT',
      ),
    );
  }, effectiveTimeoutMs);

  const hasBody = requestInit.body !== undefined && requestInit.body !== null;
  const callerHeaders = normalizeHeaders(requestInit.headers);
  const explicitAuth = callerHeaders['Authorization'] ?? callerHeaders['authorization'];
  const explicitToken = explicitAuth ? explicitAuth.replace(/^Bearer\s+/i, '').trim() : null;

  let accessToken =
    explicitToken ??
    (isPublic ? null : getMonitoringAccessToken() ?? (await refreshMonitoringAccessToken(false)));

  const executeRequest = (tokenOverride?: string | null) => {
    const restCallerHeaders = { ...callerHeaders };
    delete restCallerHeaders['Authorization'];
    delete restCallerHeaders['authorization'];

    const nextHeaders: Record<string, string> = {
      ...(hasBody ? { 'Content-Type': 'application/json' } : {}),
      'Accept-Language': getActiveLocale(),
      'X-Timezone': getActiveTimezone(),
      ...restCallerHeaders,
    };
    const effectiveToken = tokenOverride ?? accessToken;
    if (effectiveToken) {
      nextHeaders['Authorization'] = `Bearer ${effectiveToken}`;
    }

    return fetch(`${frontendConfig.apiBaseUrl}${endpoint}`, {
      ...requestInit,
      signal: requestInit.signal ?? controller.signal,
      headers: nextHeaders,
    });
  };

  const startedAt = performance.now();
  try {
    let response = await executeRequest(accessToken);

    if (response.status === 401 && !isPublic && !explicitToken) {
      const refreshedToken = await refreshMonitoringAccessToken(true, accessToken);
      if (refreshedToken) {
        accessToken = refreshedToken;
        response = await executeRequest(refreshedToken);
      } else {
        clearMonitoringAuthTokens();
        notifyAuthExpired();
      }
    }

    const latencyMs = Math.round(performance.now() - startedAt);
    const body: unknown = await response.json().catch(() => null);
    const isAccepted503 = allowServiceUnavailable && response.status === 503 && body !== null && typeof body === 'object';

    if (!response.ok && !isAccepted503) {
      const message = isErrorEnvelope(body) ? body.error.message : response.statusText;
      const code = isErrorEnvelope(body) ? body.error.code : undefined;
      const details = isErrorEnvelope(body) ? body.error.details : undefined;
      throw new ApiError(message, response.status, code, details);
    }

    const data = isEnvelope<T>(body) ? body.data : (body as T);
    const meta =
      isEnvelope<T>(body) && 'meta' in body
        ? ((body as { meta?: PaginationMeta }).meta)
        : undefined;
    return {
      data,
      meta,
      httpStatus: response.status,
      latencyMs,
    };
  } catch (err) {
    if (err instanceof ApiError) {
      throw err;
    }
    const errMsg = err instanceof Error ? err.message : String(err);
    const errName = err instanceof Error ? err.name : '';
    if (
      didTimeout ||
      errName === 'AbortError' ||
      /aborted without reason|The user aborted a request|signal is aborted/i.test(errMsg)
    ) {
      throw new ApiError(
        didTimeout
          ? translate(getActiveLocale(), 'ui.network.timeout', { seconds: Math.round(effectiveTimeoutMs / 1000) })
          : translate(getActiveLocale(), 'ui.network.aborted'),
        408,
        'REQUEST_TIMEOUT',
      );
    }
    throw err;
  } finally {
    clearTimeout(timeoutId);
  }
}

/**
 * HTTP Client cô lập hoàn toàn cho `/monitoring`:
 * chỉ sử dụng token từ `core_monitoring_*`, không chạm `core_iam_*` của app chính.
 */
export async function monitoringFetchApi<T>(
  endpoint: string,
  options: MonitoringFetchOptions = {},
): Promise<T> {
  const result = await runMonitoringRequest<T>(endpoint, options, false);
  return result.data;
}

/**
 * Biến thể trả kèm metadata phân trang `{ data, meta }` cho các endpoint danh sách phân trang.
 */
export async function monitoringFetchApiWithMeta<T>(
  endpoint: string,
  options: MonitoringFetchOptions = {},
): Promise<{ data: T; meta?: PaginationMeta }> {
  const result = await runMonitoringRequest<T>(endpoint, options, false);
  return { data: result.data, meta: result.meta };
}

/**
 * Biến thể probe cho `/health`, `/health/live`, `/health/ready`:
 * giữ nguyên payload JSON và mã HTTP `503` khi tiến trình/dependency chưa sẵn sàng.
 */
export async function monitoringProbeApi<T>(
  endpoint: string,
  options: MonitoringFetchOptions = {},
): Promise<MonitoringProbeResult<T>> {
  return runMonitoringRequest<T>(endpoint, options, true);
}

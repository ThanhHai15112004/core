import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { IAM_ACCESS_TOKEN_KEY, IAM_REFRESH_TOKEN_KEY } from '@core/services/api';
import {
  isMonitoringAuthorizedUser,
  MONITORING_AUTH_EXPIRED_EVENT,
  MONITORING_STORAGE_KEYS,
} from '../constants/monitoring.constants';
import {
  clearMonitoringAuthTokens,
  getMonitoringAccessToken,
  getMonitoringRefreshToken,
  monitoringFetchApi,
  setMonitoringAuthTokens,
} from './monitoring-http';

describe('monitoring-http & role guard', () => {
  const originalFetch = globalThis.fetch;

  beforeEach(() => {
    window.localStorage.clear();
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
    vi.restoreAllMocks();
  });

  it('authorizes super_admin / SUPER_ADMIN and rejects other roles', () => {
    expect(isMonitoringAuthorizedUser(['super_admin'])).toBe(true);
    expect(isMonitoringAuthorizedUser(['SUPER_ADMIN'])).toBe(true);
    expect(isMonitoringAuthorizedUser(['viewer', 'super_admin'])).toBe(true);
    expect(isMonitoringAuthorizedUser(['admin'])).toBe(false);
    expect(isMonitoringAuthorizedUser(['user'])).toBe(false);
    expect(isMonitoringAuthorizedUser([])).toBe(false);
    expect(isMonitoringAuthorizedUser(null)).toBe(false);
  });

  it('stores tokens under core_monitoring_* keys without touching core_iam_* keys', () => {
    window.localStorage.setItem(IAM_ACCESS_TOKEN_KEY, 'main-app-access');
    window.localStorage.setItem(IAM_REFRESH_TOKEN_KEY, 'main-app-refresh');

    setMonitoringAuthTokens('mon-access-1', 'mon-refresh-1');
    expect(getMonitoringAccessToken()).toBe('mon-access-1');
    expect(getMonitoringRefreshToken()).toBe('mon-refresh-1');
    expect(window.localStorage.getItem(MONITORING_STORAGE_KEYS.accessToken)).toBe('mon-access-1');
    expect(window.localStorage.getItem(MONITORING_STORAGE_KEYS.refreshToken)).toBe('mon-refresh-1');

    clearMonitoringAuthTokens();
    expect(getMonitoringAccessToken()).toBeNull();
    expect(getMonitoringRefreshToken()).toBeNull();
    expect(window.localStorage.getItem(IAM_ACCESS_TOKEN_KEY)).toBe('main-app-access');
    expect(window.localStorage.getItem(IAM_REFRESH_TOKEN_KEY)).toBe('main-app-refresh');
  });

  it('refreshes monitoring token on 401 and retries once', async () => {
    setMonitoringAuthTokens('expired-mon-token', 'valid-mon-refresh');

    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ success: false, error: { message: 'Unauthorized', code: 'UNAUTHORIZED' } }), {
          status: 401,
          headers: { 'Content-Type': 'application/json' },
        }),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            success: true,
            data: { accessToken: 'fresh-mon-token', refreshToken: 'fresh-mon-refresh' },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        ),
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ success: true, data: { ok: true } }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        }),
      );

    globalThis.fetch = fetchMock;

    const result = await monitoringFetchApi<{ ok: boolean }>('/ops/overview');
    expect(result).toEqual({ ok: true });
    expect(fetchMock).toHaveBeenCalledTimes(3);
    expect(getMonitoringAccessToken()).toBe('fresh-mon-token');
    expect(getMonitoringRefreshToken()).toBe('fresh-mon-refresh');
  });

  it('clears monitoring tokens and dispatches expiration event when refresh fails', async () => {
    setMonitoringAuthTokens('expired-mon-token', 'revoked-mon-refresh');
    const expiredListener = vi.fn();
    window.addEventListener(MONITORING_AUTH_EXPIRED_EVENT, expiredListener);

    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ success: false, error: { message: 'Unauthorized' } }), {
          status: 401,
          headers: { 'Content-Type': 'application/json' },
        }),
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ success: false, error: { message: 'Invalid refresh token' } }), {
          status: 401,
          headers: { 'Content-Type': 'application/json' },
        }),
      );

    globalThis.fetch = fetchMock;

    await expect(monitoringFetchApi('/ops/overview')).rejects.toThrow();
    expect(getMonitoringAccessToken()).toBeNull();
    expect(getMonitoringRefreshToken()).toBeNull();
    expect(expiredListener).toHaveBeenCalledTimes(1);

    window.removeEventListener(MONITORING_AUTH_EXPIRED_EVENT, expiredListener);
  });
});

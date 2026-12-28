import { afterEach, describe, expect, it, vi } from 'vitest';
import { ApiError, fetchApi, getDisabledModule, isConnectionError, isModuleDisabled } from './api';

afterEach(() => vi.unstubAllGlobals());

describe('ApiError', () => {
  it('giữ lại details của backend để màn hình biết module nào liên quan', async () => {
    const body = {
      success: false,
      error: { code: 'MODULE_DISABLED', message: 'off', details: [{ module: 'files' }] },
    };
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(JSON.stringify(body), { status: 503 })));

    const error = await fetchApi('/health').catch((err: unknown) => err);
    expect(isModuleDisabled(error)).toBe(true);
    expect(getDisabledModule(error)).toBe('files');
  });

  it('chỉ coi là mất kết nối khi mất mạng hoặc hết thời gian chờ', () => {
    expect(isConnectionError(new TypeError('Failed to fetch'))).toBe(true);
    expect(isConnectionError(new ApiError('timeout', 408, 'REQUEST_TIMEOUT'))).toBe(true);
    expect(isConnectionError(new ApiError('Bad Gateway', 502))).toBe(true);
    expect(isConnectionError(new ApiError('off', 503, 'MODULE_DISABLED'))).toBe(false);
    expect(isConnectionError(new ApiError('forbidden', 403))).toBe(false);
    expect(isConnectionError(null)).toBe(false);
  });
});

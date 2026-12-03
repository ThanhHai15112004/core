import { performance } from 'node:perf_hooks';

/**
 * Performs a single HTTP request with monotonic timing and abort timeout.
 */
export async function fetchWithTiming(url, options = {}, timeoutMs = 10000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  const start = performance.now();

  try {
    const response = await fetch(url, {
      ...options,
      redirect: options.redirect ?? 'manual',
      signal: controller.signal,
    });
    const text = await response.text();
    const durationMs = Math.round((performance.now() - start) * 10) / 10;

    let json = null;
    try {
      json = text ? JSON.parse(text) : null;
    } catch {
      json = null;
    }

    const headers = {};
    for (const [k, v] of response.headers.entries()) {
      headers[k.toLowerCase()] = v;
    }

    return {
      ok: response.ok,
      status: response.status,
      headers,
      text,
      json,
      durationMs,
      error: null,
    };
  } catch (err) {
    const durationMs = Math.round((performance.now() - start) * 10) / 10;
    return {
      ok: false,
      status: 0,
      headers: {},
      text: '',
      json: null,
      durationMs,
      error: err instanceof Error ? err.message : String(err),
    };
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Executes an async factory concurrently across a bounded worker pool.
 */
export async function runConcurrentBurst(fn, { concurrency = 6, iterations = 12 } = {}) {
  const total = Math.max(1, Number(iterations) || 1);
  const workers = Math.min(total, Math.max(1, Number(concurrency) || 1));
  const results = new Array(total);
  let nextIndex = 0;

  async function worker() {
    while (true) {
      const current = nextIndex;
      nextIndex += 1;
      if (current >= total) return;
      results[current] = await fn(current);
    }
  }

  await Promise.all(Array.from({ length: workers }, () => worker()));
  return results;
}

/**
 * Resolves authentication for protected endpoints & browser storage injection.
 * Priority: QUALITY_AUTH_TOKEN -> login via QUALITY_AUTH_IDENTIFIER/EMAIL + QUALITY_AUTH_PASSWORD.
 * Never logs or returns raw credentials.
 */
export async function resolveAuthSession({ apiUrl, apiPrefix, authConfig = {}, env = process.env }) {
  const preToken = String(env.QUALITY_AUTH_TOKEN ?? '').trim();
  const cleanApi = String(apiUrl ?? '').replace(/\/+$/, '');
  const cleanPrefix = String(apiPrefix ?? '/api/v1').replace(/\/+$/, '');

  if (preToken) {
    return {
      authenticated: true,
      accessToken: preToken,
      refreshToken: String(env.QUALITY_REFRESH_TOKEN ?? '').trim() || null,
      owned: false,
      note: 'Using QUALITY_AUTH_TOKEN from environment.',
      async logout() {},
    };
  }

  const identifier = String(env.QUALITY_AUTH_IDENTIFIER ?? env.QUALITY_AUTH_EMAIL ?? '').trim();
  const password = String(env.QUALITY_AUTH_PASSWORD ?? '');

  if (!identifier || !password) {
    return {
      authenticated: false,
      accessToken: null,
      refreshToken: null,
      owned: false,
      note: 'No QUALITY_AUTH_TOKEN or QUALITY_AUTH_IDENTIFIER/PASSWORD provided; authenticated checks skipped.',
      async logout() {},
    };
  }

  const loginPath = authConfig.loginPath ?? '/auth/login';
  const logoutPath = authConfig.logoutPath ?? '/auth/logout';
  const loginUrl = `${cleanApi}${cleanPrefix}${loginPath}`;

  const loginRes = await fetchWithTiming(
    loginUrl,
    {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        identifier,
        password,
        deviceName: 'quality-scorecard',
      }),
    },
    10000,
  );

  const payload = loginRes.json?.data ?? loginRes.json;
  const accessToken = payload?.tokens?.accessToken ?? payload?.accessToken ?? null;
  const refreshToken = payload?.tokens?.refreshToken ?? payload?.refreshToken ?? null;

  if (!loginRes.ok || !accessToken) {
    const mfaRequired = Boolean(payload?.mfaRequired || payload?.challengeToken);
    return {
      authenticated: false,
      accessToken: null,
      refreshToken: null,
      owned: false,
      note: mfaRequired
        ? 'Login requires MFA verification; provide QUALITY_AUTH_TOKEN directly.'
        : `Authentication failed (HTTP ${loginRes.status || 'network error'}).`,
      async logout() {},
    };
  }

  return {
    authenticated: true,
    accessToken,
    refreshToken,
    owned: true,
    note: 'Authenticated via credentials login.',
    async logout() {
      try {
        await fetchWithTiming(
          `${cleanApi}${cleanPrefix}${logoutPath}`,
          {
            method: 'POST',
            headers: {
              authorization: `Bearer ${accessToken}`,
              'content-type': 'application/json',
            },
            body: JSON.stringify(refreshToken ? { refreshToken } : {}),
          },
          5000,
        );
      } catch {
        // Ignore cleanup logout errors
      }
    },
  };
}

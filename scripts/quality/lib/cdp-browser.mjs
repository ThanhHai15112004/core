import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const DEFAULT_CHROME_CANDIDATES = [
  '/usr/bin/google-chrome',
  '/usr/bin/google-chrome-stable',
  '/usr/bin/chromium',
  '/usr/bin/chromium-browser',
];

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export function findChromeBinary(env = process.env) {
  const candidates = [env.QUALITY_CHROME_PATH, ...DEFAULT_CHROME_CANDIDATES].filter(Boolean);
  for (const candidate of candidates) {
    if (fs.existsSync(candidate)) return candidate;
  }
  return null;
}

function buildObserverAndStorageScript({ origin, storageItems, clearKeys }) {
  const payload = JSON.stringify({
    origin,
    storageItems: storageItems && typeof storageItems === 'object' ? storageItems : null,
    clearKeys: Array.isArray(clearKeys) ? clearKeys : [],
  });

  return `(() => {
    const cfg = ${payload};
    try {
      if (window.location && window.location.origin === cfg.origin && window.localStorage) {
        if (cfg.storageItems) {
          for (const [k, v] of Object.entries(cfg.storageItems)) {
            if (typeof v === 'string' && v.length > 0) {
              window.localStorage.setItem(k, v);
            }
          }
        } else {
          for (const k of cfg.clearKeys) {
            window.localStorage.removeItem(k);
          }
        }
      }
    } catch {}

    const vitals = (window.__QUALITY_VITALS__ = { fcpMs: null, lcpMs: null, cls: 0 });
    try {
      new PerformanceObserver((list) => {
        for (const entry of list.getEntries()) {
          if (entry.name === 'first-contentful-paint') {
            vitals.fcpMs = Math.round(entry.startTime * 10) / 10;
          }
        }
      }).observe({ type: 'paint', buffered: true });
    } catch {}
    try {
      new PerformanceObserver((list) => {
        const entries = list.getEntries();
        const last = entries[entries.length - 1];
        if (last) {
          vitals.lcpMs = Math.round(last.startTime * 10) / 10;
        }
      }).observe({ type: 'largest-contentful-paint', buffered: true });
    } catch {}
    try {
      new PerformanceObserver((list) => {
        for (const entry of list.getEntries()) {
          if (!entry.hadRecentInput && typeof entry.value === 'number') {
            vitals.cls = Math.round((vitals.cls + entry.value) * 10000) / 10000;
          }
        }
      }).observe({ type: 'layout-shift', buffered: true });
    } catch {}
  })();`;
}

const COLLECT_METRICS_EXPRESSION = `(() => {
  const nav = performance.getEntriesByType('navigation')[0];
  const vitals = window.__QUALITY_VITALS__ || {};
  let fcpMs = vitals.fcpMs ?? null;
  if (fcpMs === null) {
    const paint = performance.getEntriesByType('paint').find((p) => p.name === 'first-contentful-paint');
    if (paint) fcpMs = Math.round(paint.startTime * 10) / 10;
  }
  const root = document.querySelector('#root') || document.body;
  const text = (document.body?.innerText || '').trim();
  const h1 = document.querySelector('h1, h2');
  const scripts = Array.from(document.querySelectorAll('script[src]')).map((s) => s.getAttribute('src') || '');
  return {
    finalUrl: window.location.href,
    pathname: window.location.pathname,
    title: document.title || '',
    ttfbMs: nav ? Math.round(Math.max(0, nav.responseStart - nav.requestStart) * 10) / 10 : null,
    domContentLoadedMs: nav ? Math.round(Math.max(0, nav.domContentLoadedEventEnd) * 10) / 10 : null,
    loadEventMs: nav ? Math.round(Math.max(0, nav.loadEventEnd) * 10) / 10 : null,
    fcpMs,
    lcpMs: vitals.lcpMs ?? fcpMs,
    cls: typeof vitals.cls === 'number' ? vitals.cls : 0,
    textLength: text.length,
    rootChildCount: root ? root.children.length : 0,
    heading: h1 ? h1.textContent.trim().slice(0, 80) : '',
    visualElements: document.querySelectorAll('canvas, svg').length,
    isViteDev: scripts.some((s) => s.includes('@vite') || s.includes('/src/main')),
  };
})()`;

/**
 * Launches headless Chromium using Node 22 built-in WebSocket via CDP (zero npm deps).
 */
export async function launchCdpBrowser({ chromePath, viewport = { width: 1440, height: 900 } } = {}) {
  const resolvedChrome = chromePath || findChromeBinary();
  if (!resolvedChrome) {
    throw new Error('Chrome binary not found for headless browser checks.');
  }
  if (typeof globalThis.WebSocket !== 'function') {
    throw new Error('Node.js global WebSocket is required (Node >= 22).');
  }

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'core-quality-chrome-'));
  const proc = spawn(
    resolvedChrome,
    [
      '--headless=new',
      '--no-sandbox',
      '--disable-gpu',
      '--disable-dev-shm-usage',
      '--disable-extensions',
      '--disable-background-networking',
      '--disable-sync',
      '--no-first-run',
      '--mute-audio',
      `--window-size=${viewport.width},${viewport.height}`,
      '--remote-debugging-port=0',
      `--user-data-dir=${tmpDir}`,
      'about:blank',
    ],
    { stdio: ['ignore', 'pipe', 'pipe'] },
  );

  let ws;
  let closed = false;

  async function cleanup() {
    if (closed) return;
    closed = true;
    try {
      ws?.close();
    } catch {}
    if (!proc.killed) {
      try {
        proc.kill('SIGTERM');
      } catch {}
      await sleep(300);
      if (proc.exitCode === null) {
        try {
          proc.kill('SIGKILL');
        } catch {}
      }
    }
    try {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    } catch {}
  }

  try {
    const devToolsPort = await new Promise((resolve, reject) => {
      let stderrBuf = '';
      const timer = setTimeout(() => {
        reject(new Error(`Timed out waiting for headless Chrome DevTools (${stderrBuf.slice(0, 240)})`));
      }, 10000);

      proc.once('exit', (code) => {
        clearTimeout(timer);
        reject(new Error(`Chrome exited prematurely with code ${code}: ${stderrBuf.slice(0, 240)}`));
      });

      proc.stderr.on('data', (chunk) => {
        stderrBuf += chunk.toString();
        const match = stderrBuf.match(/DevTools listening on ws:\/\/127\.0\.0\.1:(\d+)\//);
        if (match) {
          clearTimeout(timer);
          resolve(Number(match[1]));
        }
      });
    });

    const targetsRes = await fetch(`http://127.0.0.1:${devToolsPort}/json/list`);
    const targets = await targetsRes.json();
    const pageTarget = targets.find((t) => t.type === 'page' && t.webSocketDebuggerUrl);
    if (!pageTarget) {
      throw new Error('Chrome did not expose a debuggable page target.');
    }

    ws = new globalThis.WebSocket(pageTarget.webSocketDebuggerUrl);
    await new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error('CDP WebSocket connection timeout.')), 8000);
      ws.addEventListener('open', () => {
        clearTimeout(timer);
        resolve();
      });
      ws.addEventListener('error', (err) => {
        clearTimeout(timer);
        reject(new Error(`CDP WebSocket error: ${err?.message ?? 'unknown'}`));
      });
    });

    let nextId = 0;
    const pending = new Map();
    const listeners = new Set();

    ws.addEventListener('message', (event) => {
      const msg = JSON.parse(String(event.data));
      if (typeof msg.id === 'number') {
        const entry = pending.get(msg.id);
        if (!entry) return;
        pending.delete(msg.id);
        clearTimeout(entry.timer);
        if (msg.error) {
          entry.reject(new Error(`CDP ${entry.method}: ${msg.error.message}`));
        } else {
          entry.resolve(msg.result ?? {});
        }
      } else if (msg.method) {
        for (const fn of listeners) fn(msg.method, msg.params ?? {});
      }
    });

    function send(method, params = {}, timeoutMs = 15000) {
      const id = ++nextId;
      return new Promise((resolve, reject) => {
        const timer = setTimeout(() => {
          pending.delete(id);
          reject(new Error(`CDP command timed out: ${method}`));
        }, timeoutMs);
        pending.set(id, { method, resolve, reject, timer });
        ws.send(JSON.stringify({ id, method, params }));
      });
    }

    function onEvent(handler) {
      listeners.add(handler);
      return () => listeners.delete(handler);
    }

    await send('Page.enable');
    await send('Runtime.enable');
    await send('Network.enable');
    await send('Log.enable');
    await send('Emulation.setDeviceMetricsOverride', {
      width: viewport.width,
      height: viewport.height,
      deviceScaleFactor: 1,
      mobile: false,
    });

    async function measurePage({
      url,
      origin,
      storageItems = null,
      clearKeys = [],
      settleMs = 600,
      maxSettleMs = 4500,
      navTimeoutMs = 15000,
    }) {
      await send('Page.navigate', { url: 'about:blank' });
      await sleep(50);

      const { identifier: scriptId } = await send('Page.addScriptToEvaluateOnNewDocument', {
        source: buildObserverAndStorageScript({ origin, storageItems, clearKeys }),
      });

      const consoleErrors = [];
      const pageErrors = [];
      const failedRequests = [];
      const thirdPartyFailures = [];
      const requestsById = new Map();
      const inFlightSameOrigin = new Set();
      let loadFiredAt = 0;

      const unsubscribe = onEvent((method, params) => {
        if (method === 'Page.loadEventFired') {
          loadFiredAt = Date.now();
        } else if (method === 'Runtime.consoleAPICalled' && params.type === 'error') {
          const text = (params.args ?? []).map((a) => a.value ?? a.description ?? '').join(' ').trim();
          if (text) consoleErrors.push(text.slice(0, 300));
        } else if (method === 'Log.entryAdded' && params.entry?.level === 'error') {
          const text = String(params.entry.text ?? '').trim();
          if (text) consoleErrors.push(text.slice(0, 300));
        } else if (method === 'Runtime.exceptionThrown') {
          const details = params.exceptionDetails;
          const text = details?.exception?.description ?? details?.text ?? 'Uncaught exception';
          pageErrors.push(String(text).slice(0, 300));
        } else if (method === 'Network.requestWillBeSent') {
          const reqUrl = String(params.request?.url ?? '');
          if (!reqUrl.startsWith('http://') && !reqUrl.startsWith('https://')) return;
          const sameOrigin = reqUrl.startsWith(origin);
          requestsById.set(params.requestId, {
            url: reqUrl,
            method: params.request?.method ?? 'GET',
            type: params.type ?? 'Other',
            sameOrigin,
          });
          if (sameOrigin) inFlightSameOrigin.add(params.requestId);
        } else if (method === 'Network.responseReceived') {
          const meta = requestsById.get(params.requestId);
          if (!meta) return;
          const status = Number(params.response?.status ?? 0);
          if (status >= 400) {
            const item = {
              url: meta.url.replace(origin, ''),
              method: meta.method,
              status,
              type: meta.type,
            };
            if (meta.sameOrigin) failedRequests.push(item);
            else thirdPartyFailures.push(item);
          }
        } else if (method === 'Network.loadingFinished') {
          inFlightSameOrigin.delete(params.requestId);
        } else if (method === 'Network.loadingFailed') {
          const meta = requestsById.get(params.requestId);
          inFlightSameOrigin.delete(params.requestId);
          if (meta && !params.canceled && params.errorText !== 'net::ERR_ABORTED') {
            const item = {
              url: meta.sameOrigin ? meta.url.replace(origin, '') : meta.url,
              method: meta.method,
              status: 0,
              error: params.errorText ?? 'loadingFailed',
            };
            if (meta.sameOrigin) failedRequests.push(item);
            else thirdPartyFailures.push(item);
          }
        }
      });

      try {
        await send('Page.navigate', { url });

        const navDeadline = Date.now() + navTimeoutMs;
        while (!loadFiredAt && Date.now() < navDeadline) {
          await sleep(40);
        }

        const settleDeadline = Date.now() + maxSettleMs;
        let idleSince = inFlightSameOrigin.size === 0 ? Date.now() : 0;
        while (Date.now() < settleDeadline) {
          if (inFlightSameOrigin.size === 0) {
            if (!idleSince) idleSince = Date.now();
            if (Date.now() - idleSince >= settleMs) break;
          } else {
            idleSince = 0;
          }
          await sleep(60);
        }

        const evalRes = await send('Runtime.evaluate', {
          expression: COLLECT_METRICS_EXPRESSION,
          returnByValue: true,
        });

        const domMetrics = evalRes.result?.value ?? {};
        return {
          ...domMetrics,
          consoleErrors,
          pageErrors,
          failedRequests,
          thirdPartyFailures,
          timedOutLoad: !loadFiredAt,
        };
      } finally {
        unsubscribe();
        try {
          await send('Page.removeScriptToEvaluateOnNewDocument', { identifier: scriptId });
        } catch {}
      }
    }

    return {
      chromePath: resolvedChrome,
      measurePage,
      close: cleanup,
    };
  } catch (err) {
    await cleanup();
    throw err;
  }
}

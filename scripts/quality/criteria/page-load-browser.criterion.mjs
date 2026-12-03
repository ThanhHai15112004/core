import { findChromeBinary, launchCdpBrowser } from '../lib/cdp-browser.mjs';
import { fetchWithTiming } from '../lib/http-client.mjs';
import { clampScore, round1, scoreLowerIsBetter, summarizeLatencies } from '../lib/scoring.mjs';

function scoreMeasuredPage(m, pageCfg) {
  const fcpScore = scoreLowerIsBetter(m.fcpMs ?? m.loadEventMs ?? 3000, { excellent: 800, good: 1800, poor: 3500 });
  const lcpScore = scoreLowerIsBetter(m.lcpMs ?? m.fcpMs ?? 3000, { excellent: 1200, good: 2500, poor: 4500 });
  const ttfbScore = scoreLowerIsBetter(m.ttfbMs ?? 500, { excellent: 150, good: 400, poor: 1200 });
  const clsScore = scoreLowerIsBetter(m.cls ?? 0, { excellent: 0.05, good: 0.1, poor: 0.25 });

  let score = fcpScore * 0.25 + lcpScore * 0.35 + ttfbScore * 0.2 + clsScore * 0.2;

  const consoleErrCount = m.consoleErrors?.length ?? 0;
  const pageErrCount = m.pageErrors?.length ?? 0;
  const apiFailCount = m.failedRequests?.length ?? 0;
  const expectedPrefix = pageCfg.expectedPathPrefix ?? pageCfg.path;
  const wrongRedirect = m.pathname && !String(m.pathname).startsWith(expectedPrefix);
  const tooEmpty = (m.textLength ?? 0) < 40 || (m.rootChildCount ?? 0) === 0;

  score -= Math.min(30, consoleErrCount * 10);
  score -= pageErrCount * 35;
  score -= Math.min(40, apiFailCount * 15);
  if (wrongRedirect) score -= 40;
  if (tooEmpty) score -= 50;

  return clampScore(score);
}

export async function runPageLoadBrowserCriterion({ profile, feUrl, auth }) {
  const weight = Number(profile.criteriaWeights?.pageLoad ?? 25);
  const pages = Array.isArray(profile.pages) ? profile.pages : [];

  if (!feUrl || pages.length === 0) {
    return {
      id: 'page-load-browser',
      name: 'Page Load & Web Vitals',
      weight,
      status: 'skipped',
      score: null,
      summary: !feUrl ? 'No --fe-url or --serve-dist target' : 'No pages configured',
      hardGates: [],
      metrics: {},
      details: { pages: [], engine: 'none' },
      findings: [],
    };
  }

  const origin = new URL(feUrl).origin;
  const chromePath = findChromeBinary();

  if (!chromePath) {
    const httpRes = await fetchWithTiming(`${origin}${pages[0].path}`, { method: 'GET' }, 10000);
    return {
      id: 'page-load-browser',
      name: 'Page Load & Web Vitals',
      weight,
      status: httpRes.ok ? 'passed' : 'failed',
      score: httpRes.ok ? 60 : 0,
      summary: `HTTP fallback only (Chrome not found): status=${httpRes.status}, ttfb=${httpRes.durationMs}ms`,
      hardGates: [
        {
          id: 'fe-reachable',
          label: 'Frontend URL reachable',
          passed: httpRes.ok,
          detail: `HTTP ${httpRes.status || httpRes.error}`,
        },
      ],
      metrics: { engine: 'http-fallback', pagesMeasured: 1 },
      details: { engine: 'http-fallback', pages: [] },
      findings: [{ severity: 'medium', message: 'Google Chrome binary not found; real Web Vitals measurement skipped.' }],
    };
  }

  const browser = await launchCdpBrowser({ chromePath });
  const findings = [];
  const pageResults = [];
  let authGuardResult = null;
  let viteDevDetected = false;

  const storageKeys = profile.auth?.storageKeys ?? {
    accessToken: 'core_iam_access_token',
    refreshToken: 'core_iam_refresh_token',
  };
  const clearKeys = Object.values(storageKeys).filter(Boolean);

  try {
    // 1. Optional unauthenticated redirect guard check
    if (profile.authGuardCheck?.protectedPath && profile.authGuardCheck?.expectedRedirectPrefix) {
      const guardProbe = await browser.measurePage({
        url: `${origin}${profile.authGuardCheck.protectedPath}`,
        origin,
        storageItems: null,
        clearKeys,
        settleMs: 350,
        maxSettleMs: 2500,
      });
      const redirected = String(guardProbe.pathname ?? '').startsWith(profile.authGuardCheck.expectedRedirectPrefix);
      authGuardResult = {
        protectedPath: profile.authGuardCheck.protectedPath,
        expectedRedirectPrefix: profile.authGuardCheck.expectedRedirectPrefix,
        finalPathname: guardProbe.pathname ?? '',
        passed: redirected,
      };
      if (!redirected) {
        findings.push({
          severity: 'high',
          message: `Unauthenticated access to ${profile.authGuardCheck.protectedPath} stayed on "${guardProbe.pathname}" instead of redirecting to ${profile.authGuardCheck.expectedRedirectPrefix}.`,
        });
      }
    }

    // 2. Crawl every configured route
    const authStorage = auth?.authenticated && auth?.accessToken
      ? {
          [storageKeys.accessToken]: auth.accessToken,
          ...(auth.refreshToken && storageKeys.refreshToken ? { [storageKeys.refreshToken]: auth.refreshToken } : {}),
        }
      : null;

    for (const pageCfg of pages) {
      const needsAuth = pageCfg.authRequired !== false;
      if (needsAuth && !authStorage) {
        pageResults.push({ id: pageCfg.id ?? pageCfg.path, path: pageCfg.path, skipped: true });
        continue;
      }

      const measurement = await browser.measurePage({
        url: `${origin}${pageCfg.path}`,
        origin,
        storageItems: needsAuth ? authStorage : null,
        clearKeys,
        settleMs: 550,
        maxSettleMs: 4500,
      });

      if (measurement.isViteDev) viteDevDetected = true;

      const score = scoreMeasuredPage(measurement, pageCfg);
      const entry = {
        id: pageCfg.id ?? pageCfg.path,
        path: pageCfg.path,
        skipped: false,
        ...measurement,
        score,
      };
      pageResults.push(entry);

      if ((measurement.pageErrors?.length ?? 0) > 0) {
        findings.push({
          severity: 'high',
          message: `Page ${pageCfg.path} threw uncaught runtime exception: ${measurement.pageErrors[0]}`,
        });
      }
      if ((measurement.failedRequests?.length ?? 0) > 0) {
        const summary = measurement.failedRequests.slice(0, 3).map((r) => `${r.method} ${r.url} -> ${r.status || r.error}`).join('; ');
        findings.push({
          severity: measurement.failedRequests.some((r) => r.status === 0 || r.status >= 500) ? 'high' : 'medium',
          message: `Page ${pageCfg.path} had ${measurement.failedRequests.length} failed same-origin request(s): ${summary}`,
        });
      }
      if ((measurement.consoleErrors?.length ?? 0) > 0) {
        findings.push({
          severity: 'medium',
          message: `Page ${pageCfg.path} logged ${measurement.consoleErrors.length} console.error(s): ${measurement.consoleErrors[0]}`,
        });
      }
      if ((measurement.textLength ?? 0) < 40) {
        findings.push({
          severity: 'high',
          message: `Page ${pageCfg.path} rendered blank/empty DOM (textLength=${measurement.textLength ?? 0}).`,
        });
      }
    }
  } finally {
    await browser.close();
  }

  const measured = pageResults.filter((p) => !p.skipped);
  if (measured.length === 0) {
    return {
      id: 'page-load-browser',
      name: 'Page Load & Web Vitals',
      weight,
      status: 'skipped',
      score: null,
      summary: 'No pages could be measured (missing auth session)',
      hardGates: [],
      metrics: {},
      details: { engine: 'headless-chrome-cdp', pages: pageResults, authGuard: authGuardResult },
      findings,
    };
  }

  const ttfbStats = summarizeLatencies(measured.map((p) => p.ttfbMs));
  const fcpStats = summarizeLatencies(measured.map((p) => p.fcpMs));
  const lcpStats = summarizeLatencies(measured.map((p) => p.lcpMs));
  const maxCls = Math.max(...measured.map((p) => Number(p.cls ?? 0)));
  const totalPageErrors = measured.reduce((sum, p) => sum + (p.pageErrors?.length ?? 0), 0);
  const totalConsoleErrors = measured.reduce((sum, p) => sum + (p.consoleErrors?.length ?? 0), 0);
  const totalSameOrigin5xx = measured.reduce(
    (sum, p) => sum + (p.failedRequests?.filter((r) => r.status === 0 || r.status >= 500).length ?? 0),
    0,
  );
  const totalSameOrigin4xx = measured.reduce(
    (sum, p) => sum + (p.failedRequests?.filter((r) => r.status >= 400 && r.status < 500).length ?? 0),
    0,
  );
  const blankPages = measured.filter((p) => (p.textLength ?? 0) < 40 || (p.rootChildCount ?? 0) === 0).length;

  const avgPageScore = measured.reduce((sum, p) => sum + p.score, 0) / measured.length;
  const authGuardPenalty = authGuardResult && !authGuardResult.passed ? 15 : 0;
  const finalScore = clampScore(avgPageScore - authGuardPenalty);

  if (viteDevDetected) {
    findings.push({
      severity: 'info',
      message: 'Measured against Vite dev server (unbundled modules). Use --serve-dist for production Web Vitals.',
    });
  }

  const hardGates = [
    {
      id: 'browser-zero-pageerror',
      label: 'Zero uncaught runtime page errors',
      passed: totalPageErrors === 0,
      detail: `${totalPageErrors} page error(s) across ${measured.length} page(s)`,
    },
    {
      id: 'browser-zero-blank-pages',
      label: 'Zero blank/empty rendered pages',
      passed: blankPages === 0,
      detail: `${blankPages} blank page(s)`,
    },
    {
      id: 'browser-zero-5xx',
      label: 'Zero HTTP 5xx/network failures during page render',
      passed: totalSameOrigin5xx === 0,
      detail: `${totalSameOrigin5xx} same-origin 5xx/network error(s)`,
    },
  ];
  if (authGuardResult) {
    hardGates.push({
      id: 'browser-auth-guard',
      label: 'Unauthenticated client route guard redirects to login',
      passed: authGuardResult.passed,
      detail: `${authGuardResult.protectedPath} -> ${authGuardResult.finalPathname}`,
    });
  }

  return {
    id: 'page-load-browser',
    name: 'Page Load & Web Vitals',
    weight,
    status: hardGates.every((g) => g.passed) ? 'passed' : 'failed',
    score: finalScore,
    summary: `${measured.length} pages | p95 LCP=${lcpStats.p95 ?? '-'}ms, FCP=${fcpStats.p95 ?? '-'}ms, CLS=${round1(maxCls)}`,
    hardGates,
    metrics: {
      engine: 'headless-chrome-cdp',
      pagesMeasured: measured.length,
      ttfbP95Ms: ttfbStats.p95,
      fcpP95Ms: fcpStats.p95,
      lcpP95Ms: lcpStats.p95,
      maxCls,
      totalPageErrors,
      totalConsoleErrors,
      totalSameOrigin5xx,
      totalSameOrigin4xx,
      blankPages,
      viteDevDetected,
    },
    details: {
      engine: 'headless-chrome-cdp',
      chromePath,
      authGuard: authGuardResult,
      pages: pageResults,
    },
    findings,
  };
}

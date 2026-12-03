import { fetchWithTiming, runConcurrentBurst } from '../lib/http-client.mjs';
import { clampScore, round1, scoreLowerIsBetter, summarizeLatencies } from '../lib/scoring.mjs';

const DEFAULT_COLD_BUDGET_MS = 300;
const DEFAULT_WARM_BUDGET_MS = 120;

export async function runApiPerformanceCriterion({ profile, apiUrl, auth, concurrency = 6 }) {
  const weight = Number(profile.criteriaWeights?.apiPerformance ?? 25);
  const endpoints = Array.isArray(profile.apiEndpoints) ? profile.apiEndpoints : [];

  if (!apiUrl || endpoints.length === 0) {
    return {
      id: 'api-performance',
      name: 'API Performance & SLA',
      weight,
      status: 'skipped',
      score: null,
      summary: !apiUrl ? 'No --api-url provided' : 'No apiEndpoints configured',
      hardGates: [],
      metrics: {},
      details: { endpoints: [] },
      findings: [],
    };
  }

  const cleanBase = `${apiUrl.replace(/\/+$/, '')}${profile.apiPrefix.replace(/\/+$/, '')}`;
  const results = [];
  const findings = [];
  let serverErrorCount = 0;
  let authMissingCount = 0;

  for (const ep of endpoints) {
    const method = (ep.method ?? 'GET').toUpperCase();
    const requiresAuth = ep.authRequired !== false;
    const budgetWarmMs = Number(ep.budgetWarmMs ?? DEFAULT_WARM_BUDGET_MS);
    const budgetColdMs = Number(ep.budgetColdMs ?? DEFAULT_COLD_BUDGET_MS);

    if (requiresAuth && !auth?.authenticated) {
      authMissingCount += 1;
      results.push({
        method,
        path: ep.path,
        skipped: true,
        budgetWarmMs,
        budgetColdMs,
        score: null,
      });
      continue;
    }

    const headers = {};
    if (requiresAuth && auth?.accessToken) {
      headers.authorization = `Bearer ${auth.accessToken}`;
    }

    const url = `${cleanBase}${ep.path}`;
    const coldRes = await fetchWithTiming(url, { method, headers }, 12000);
    const warmResponses = [];
    for (let i = 0; i < 3; i += 1) {
      warmResponses.push(await fetchWithTiming(url, { method, headers }, 12000));
    }

    const allResponses = [coldRes, ...warmResponses];
    const failures = allResponses.filter((r) => r.status === 0 || r.status >= 400);
    if (failures.length > 0) {
      serverErrorCount += failures.filter((r) => r.status === 0 || r.status >= 500).length;
      findings.push({
        severity: failures.some((r) => r.status === 0 || r.status >= 500) ? 'high' : 'medium',
        message: `${method} ${ep.path} returned ${failures.map((f) => f.status || f.error).join(', ')}`,
      });
    }

    const warmSummary = summarizeLatencies(warmResponses.map((r) => r.durationMs));
    const coldScore = scoreLowerIsBetter(coldRes.durationMs, {
      excellent: budgetColdMs * 0.6,
      good: budgetColdMs,
      poor: budgetColdMs * 4,
    });
    const warmScore = scoreLowerIsBetter(warmSummary.p95 ?? warmSummary.avg ?? coldRes.durationMs, {
      excellent: budgetWarmMs * 0.6,
      good: budgetWarmMs,
      poor: budgetWarmMs * 5,
    });
    const reliabilityScore = Math.round(((allResponses.length - failures.length) / allResponses.length) * 100);
    const epScore = clampScore(warmScore * 0.55 + coldScore * 0.2 + reliabilityScore * 0.25);

    if (warmSummary.p95 !== null && warmSummary.p95 > budgetWarmMs) {
      findings.push({
        severity: warmSummary.p95 > budgetWarmMs * 2 ? 'medium' : 'low',
        message: `${method} ${ep.path} warm p95=${warmSummary.p95}ms exceeds SLA ${budgetWarmMs}ms.`,
      });
    }

    results.push({
      method,
      path: ep.path,
      skipped: false,
      lastStatus: warmResponses[warmResponses.length - 1]?.status ?? coldRes.status,
      coldMs: coldRes.durationMs,
      warm: warmSummary,
      budgetWarmMs,
      budgetColdMs,
      failureCount: failures.length,
      score: epScore,
    });
  }

  let burst = null;
  if (profile.burstEndpoint) {
    const burstPath = profile.burstEndpoint.path ?? profile.burstEndpoint;
    const burstAuth = profile.burstEndpoint.authRequired !== false;
    if (!burstAuth || auth?.authenticated) {
      const headers = burstAuth && auth?.accessToken ? { authorization: `Bearer ${auth.accessToken}` } : {};
      const iterations = Math.max(concurrency * 2, 12);
      const burstRes = await runConcurrentBurst(
        () => fetchWithTiming(`${cleanBase}${burstPath}`, { method: 'GET', headers }, 12000),
        { concurrency, iterations },
      );
      const errorCount = burstRes.filter((r) => r.status === 0 || r.status >= 400).length;
      serverErrorCount += burstRes.filter((r) => r.status === 0 || r.status >= 500).length;
      const summary = summarizeLatencies(burstRes.map((r) => r.durationMs));
      burst = { path: burstPath, concurrency, iterations, errorCount, summary };
      if (errorCount > 0) {
        findings.push({
          severity: 'high',
          message: `Concurrency burst on ${burstPath} had ${errorCount}/${iterations} errors.`,
        });
      }
    }
  }

  const executed = results.filter((r) => !r.skipped);
  if (executed.length === 0) {
    return {
      id: 'api-performance',
      name: 'API Performance & SLA',
      weight,
      status: 'skipped',
      score: null,
      summary: 'Skipped (missing auth session for protected endpoints)',
      hardGates: [],
      metrics: {},
      details: { endpoints: results, burst },
      findings,
    };
  }

  const avgEndpointScore = executed.reduce((sum, r) => sum + r.score, 0) / executed.length;
  const burstScore = burst
    ? scoreLowerIsBetter(burst.summary.p95 ?? 0, { excellent: 100, good: 250, poor: 1000 }) *
      ((burst.iterations - burst.errorCount) / burst.iterations)
    : avgEndpointScore;

  let finalScore = clampScore(avgEndpointScore * 0.8 + burstScore * 0.2);
  if (authMissingCount > 0) {
    findings.push({
      severity: 'info',
      message: `${authMissingCount} authenticated endpoint(s) skipped due to missing session.`,
    });
  }

  const warmP95Values = executed.map((r) => r.warm?.p95).filter((v) => typeof v === 'number');
  const warmP95Summary = summarizeLatencies(warmP95Values);

  const hardGates = [
    {
      id: 'api-zero-5xx',
      label: 'Zero HTTP 5xx or network failures',
      passed: serverErrorCount === 0,
      detail: `${serverErrorCount} 5xx/network failure(s) across ${executed.length} endpoint(s)`,
    },
  ];

  const status = hardGates.every((g) => g.passed) ? 'passed' : 'failed';

  return {
    id: 'api-performance',
    name: 'API Performance & SLA',
    weight,
    status,
    score: finalScore,
    summary: `avg warm p95=${round1(warmP95Summary.avg ?? 0)}ms, burst p95=${burst?.summary?.p95 ?? '-'}ms`,
    hardGates,
    metrics: {
      measuredEndpoints: executed.length,
      skippedEndpoints: authMissingCount,
      avgWarmP95Ms: warmP95Summary.avg,
      maxWarmP95Ms: warmP95Summary.max,
      burstP95Ms: burst?.summary?.p95 ?? null,
      serverErrorCount,
    },
    details: { endpoints: results, burst },
    findings,
  };
}

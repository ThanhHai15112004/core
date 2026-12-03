import { fetchWithTiming } from '../lib/http-client.mjs';
import { clampScore } from '../lib/scoring.mjs';

export async function runCustomChecksCriterion({ profile, apiUrl, feUrl, auth }) {
  const weight = Number(profile.criteriaWeights?.custom ?? 10);
  const customChecks = Array.isArray(profile.customChecks) ? profile.customChecks : [];

  if (customChecks.length === 0) {
    return {
      id: 'custom-checks',
      name: 'Observability & Data Hygiene',
      weight,
      status: 'skipped',
      score: null,
      summary: 'No customChecks defined in profile',
      hardGates: [],
      metrics: {},
      details: { checks: [] },
      findings: [],
    };
  }

  const results = [];
  const findings = [];
  const hardGates = [];

  for (const check of customChecks) {
    if (check.requiresApi && !apiUrl) continue;
    if (check.requiresAuth && !auth?.authenticated) {
      results.push({
        id: check.id,
        name: check.name,
        skipped: true,
        passed: true,
        score: null,
        detail: 'Skipped (missing auth session)',
      });
      continue;
    }

    const authHeaders = auth?.accessToken ? { authorization: `Bearer ${auth.accessToken}` } : {};
    const out = await check.run({
      apiUrl: apiUrl ? apiUrl.replace(/\/+$/, '') : '',
      apiPrefix: profile.apiPrefix.replace(/\/+$/, ''),
      feUrl: feUrl ? feUrl.replace(/\/+$/, '') : '',
      authHeaders,
      fetchWithTiming,
    });

    if (out.skipped) {
      results.push({ id: check.id, name: check.name, skipped: true, passed: true, score: null, detail: out.detail ?? 'Skipped' });
      continue;
    }

    const itemScore = clampScore(out.score ?? (out.passed ? 100 : 0));
    results.push({
      id: check.id,
      name: check.name,
      skipped: false,
      passed: Boolean(out.passed),
      score: itemScore,
      detail: out.detail ?? '',
      metrics: out.metrics ?? {},
    });

    for (const f of out.findings ?? []) {
      findings.push(f);
    }
    if (out.hardGate) {
      hardGates.push(out.hardGate);
    }
  }

  const executed = results.filter((r) => !r.skipped);
  if (executed.length === 0) {
    return {
      id: 'custom-checks',
      name: profile.customSectionTitle || 'Observability & Data Hygiene',
      weight,
      status: 'skipped',
      score: null,
      summary: 'All custom checks skipped (missing prerequisites)',
      hardGates: [],
      metrics: {},
      details: { checks: results },
      findings,
    };
  }

  const avgScore = clampScore(executed.reduce((s, r) => s + r.score, 0) / executed.length);
  const allPassed = hardGates.every((g) => g.passed);

  return {
    id: 'custom-checks',
    name: profile.customSectionTitle || 'Observability & Data Hygiene',
    weight,
    status: allPassed ? 'passed' : 'failed',
    score: avgScore,
    summary: executed.map((r) => `${r.name}: ${r.score}/100`).join(' | '),
    hardGates,
    metrics: { executedCount: executed.length },
    details: { checks: results },
    findings,
  };
}

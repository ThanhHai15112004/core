import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { runBundleBudgetCriterion } from './criteria/bundle-budget.criterion.mjs';
import { parseScorecardArgs } from './lib/cli.mjs';
import { renderMarkdownReport } from './lib/reporters.mjs';
import {
  aggregateScorecard,
  gradeFromScore,
  percentile,
  scoreHigherIsBetter,
  scoreLowerIsBetter,
  summarizeLatencies,
  validateProfile,
} from './lib/scoring.mjs';
import monitoringProfile from './profiles/monitoring.profile.mjs';
import templateProfile from './profiles/template.profile.mjs';

test('percentile & summarizeLatencies calculate accurate distribution metrics', () => {
  assert.equal(percentile([], 95), null);
  assert.equal(percentile([42], 95), 42);
  assert.equal(percentile([10, 20, 30, 40, 50], 50), 30);
  assert.equal(percentile([10, 20, 30, 40, 100], 95), 88);

  const summary = summarizeLatencies([50, 10, 30, 20, 40]);
  assert.deepEqual(summary, {
    count: 5,
    min: 10,
    avg: 30,
    p50: 30,
    p95: 48,
    p99: 49.6,
    max: 50,
  });
});

test('scoreLowerIsBetter & scoreHigherIsBetter interpolate cleanly within bounds', () => {
  const latencyThresholds = { excellent: 100, good: 200, poor: 600 };
  assert.equal(scoreLowerIsBetter(50, latencyThresholds), 100);
  assert.equal(scoreLowerIsBetter(100, latencyThresholds), 100);
  assert.equal(scoreLowerIsBetter(150, latencyThresholds), 90);
  assert.equal(scoreLowerIsBetter(200, latencyThresholds), 80);
  assert.equal(scoreLowerIsBetter(400, latencyThresholds), 40);
  assert.equal(scoreLowerIsBetter(700, latencyThresholds), 0);

  const ratioThresholds = { excellent: 100, good: 95, poor: 70 };
  assert.equal(scoreHigherIsBetter(100, ratioThresholds), 100);
  assert.equal(scoreHigherIsBetter(95, ratioThresholds), 80);
  assert.equal(scoreHigherIsBetter(82.5, ratioThresholds), 40);
  assert.equal(scoreHigherIsBetter(60, ratioThresholds), 0);
});

test('gradeFromScore maps thresholds correctly', () => {
  assert.equal(gradeFromScore(96), 'A+');
  assert.equal(gradeFromScore(91), 'A');
  assert.equal(gradeFromScore(84), 'B');
  assert.equal(gradeFromScore(75), 'C');
  assert.equal(gradeFromScore(62), 'D');
  assert.equal(gradeFromScore(40), 'F');
});

test('aggregateScorecard re-normalizes skipped criteria and enforces hard gates', () => {
  const res = aggregateScorecard(
    [
      {
        id: 'api',
        name: 'API',
        weight: 40,
        status: 'passed',
        score: 90,
        hardGates: [{ id: 'g1', label: 'Zero 5xx', passed: true }],
      },
      {
        id: 'browser',
        name: 'Browser',
        weight: 40,
        status: 'skipped',
        score: null,
        hardGates: [],
      },
      {
        id: 'sec',
        name: 'Security',
        weight: 20,
        status: 'failed',
        score: 90,
        hardGates: [{ id: 'g2', label: 'RBAC', passed: false, detail: '1 bypass' }],
      },
    ],
    { minScore: 80 },
  );

  assert.equal(res.totalScore, 90);
  assert.equal(res.grade, 'A');
  assert.equal(res.passed, false);
  assert.equal(res.executedCount, 2);
  assert.equal(res.skippedCount, 1);
  assert.equal(res.hardGateFailures.length, 1);
  assert.equal(res.criteria[0].effectiveWeight, 66.7);
  assert.equal(res.criteria[1].effectiveWeight, 0);
  assert.equal(res.criteria[2].effectiveWeight, 33.3);
});

test('validateProfile accepts monitoring & template profiles and rejects broken objects', () => {
  assert.equal(validateProfile(monitoringProfile).id, 'monitoring');
  assert.equal(validateProfile(templateProfile).id, 'example-module');
  assert.throws(() => validateProfile({ id: 'bad id' }), /valid alphanumeric/i);
  assert.throws(() => validateProfile({ id: 'empty', name: 'Empty', apiPrefix: '/api/v1' }), /at least one entry/i);
});

test('parseScorecardArgs parses profile flags and defaults safely', () => {
  const parsed = parseScorecardArgs([
    '--profile',
    'monitoring',
    '--api-url',
    'http://localhost:3006',
    '--serve-dist',
    '--min-score',
    '85',
    '--strict',
  ]);
  assert.equal(parsed.profileName, 'monitoring');
  assert.equal(parsed.apiUrl, 'http://localhost:3006');
  assert.equal(parsed.serveDist, true);
  assert.equal(parsed.minScore, 85);
  assert.equal(parsed.strict, true);
});

test('runBundleBudgetCriterion computes gzip sizes and catches oversized chunks', async (t) => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'quality-bundle-test-'));
  t.after(() => fs.rmSync(tmpDir, { recursive: true, force: true }));

  fs.writeFileSync(path.join(tmpDir, 'index-abc.js'), 'console.log("shell");'.repeat(120));
  fs.writeFileSync(path.join(tmpDir, 'MonitoringApp-xyz.js'), 'export const app = 1;'.repeat(80));
  fs.writeFileSync(path.join(tmpDir, 'OverviewPage-123.js'), 'export function Page(){return 1;}'.repeat(60));

  const passRes = await runBundleBudgetCriterion({
    profile: {
      criteriaWeights: { bundleBudget: 10 },
      bundleBudget: {
        coreShellPrefix: 'index-',
        maxCoreShellGzipKb: 100,
        moduleEntryPrefix: 'MonitoringApp-',
        maxModuleEntryGzipKb: 40,
        pageChunkPrefixes: ['OverviewPage-'],
        maxPageGzipKb: 30,
        maxAvgPageGzipKb: 20,
      },
    },
    distAssetsDir: tmpDir,
  });

  assert.equal(passRes.status, 'passed');
  assert.equal(passRes.score, 100);
  assert.equal(passRes.metrics.pageChunkCount, 1);

  // Create high-entropy incompressible data exceeding 2x 0.1kB cap -> triggers hard gate failure
  const randomText = Array.from({ length: 800 }, (_, i) => `${i}_${Math.sin(i)}`).join('');
  fs.writeFileSync(path.join(tmpDir, 'HugePage-999.js'), randomText);

  const failRes = await runBundleBudgetCriterion({
    profile: {
      criteriaWeights: { bundleBudget: 10 },
      bundleBudget: {
        coreShellPrefix: 'index-',
        maxCoreShellGzipKb: 100,
        pageChunkPrefixes: ['HugePage-'],
        maxPageGzipKb: 0.2,
        maxAvgPageGzipKb: 0.2,
      },
    },
    distAssetsDir: tmpDir,
  });

  assert.equal(failRes.status, 'failed');
  assert.equal(failRes.hardGates[0].passed, false);
});

test('renderMarkdownReport formats full scorecard sections cleanly', () => {
  const md = renderMarkdownReport({
    generatedAt: '2026-12-03T07:00:00.000Z',
    profile: { id: 'monitoring', name: 'System Monitoring & DevOps Console' },
    targets: { apiUrl: 'http://localhost:3006', feUrl: 'http://127.0.0.1:1234', feMode: 'dist-preview' },
    auth: { authenticated: true, note: 'Authenticated' },
    totalScore: 92,
    grade: 'A',
    passed: true,
    minScore: 80,
    hardGateFailures: [],
    criteria: [
      {
        id: 'api-performance',
        name: 'API Performance & SLA',
        weight: 25,
        effectiveWeight: 100,
        score: 92,
        grade: 'A',
        status: 'passed',
        summary: 'avg warm p95=18ms',
        details: {
          endpoints: [{ method: 'GET', path: '/health', lastStatus: 200, coldMs: 12, warm: { p50: 4, p95: 8 }, budgetWarmMs: 50, score: 100, skipped: false }],
        },
        findings: [],
      },
    ],
  });

  assert.match(md, /Quality Scorecard — System Monitoring & DevOps Console/);
  assert.match(md, /\*\*92\/100 \(A\)\*\* — \*\*PASSED\*\*/);
  assert.match(md, /GET \| `\/health`/);
});

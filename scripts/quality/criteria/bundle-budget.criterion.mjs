import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { REPO_ROOT } from '../../security/common.mjs';
import { clampScore, round1, scoreLowerIsBetter } from '../lib/scoring.mjs';

function measureAsset(filePath) {
  const buf = fs.readFileSync(filePath);
  const gz = zlib.gzipSync(buf, { level: 9 });
  return {
    file: path.basename(filePath),
    rawKb: round1(buf.byteLength / 1024),
    gzipKb: round1(gz.byteLength / 1024),
  };
}

function sumByPrefix(assets, prefix) {
  if (!prefix) return { rawKb: 0, gzipKb: 0, files: [] };
  const matched = assets.filter((a) => a.file.startsWith(prefix) && (a.file.endsWith('.js') || a.file.endsWith('.css')));
  return {
    rawKb: round1(matched.reduce((s, a) => s + a.rawKb, 0)),
    gzipKb: round1(matched.reduce((s, a) => s + a.gzipKb, 0)),
    files: matched,
  };
}

export async function runBundleBudgetCriterion({ profile, distAssetsDir }) {
  const weight = Number(profile.criteriaWeights?.bundleBudget ?? 10);
  const assetsDir = distAssetsDir || path.join(REPO_ROOT, 'frontend', 'dist', 'assets');
  const budget = profile.bundleBudget;

  if (!budget || !fs.existsSync(assetsDir)) {
    return {
      id: 'bundle-budget',
      name: 'Bundle & Asset Budget',
      weight,
      status: 'skipped',
      score: null,
      summary: !budget ? 'No bundleBudget configured' : 'frontend/dist/assets missing (run npm run build:fe)',
      hardGates: [],
      metrics: {},
      details: { assetsDir, largestPages: [] },
      findings: [],
    };
  }

  const assetFiles = fs
    .readdirSync(assetsDir)
    .filter((f) => f.endsWith('.js') || f.endsWith('.css'))
    .map((f) => measureAsset(path.join(assetsDir, f)));

  const coreShell = sumByPrefix(assetFiles, budget.coreShellPrefix ?? 'index-');
  const moduleEntry = sumByPrefix(assetFiles, budget.moduleEntryPrefix ?? '');

  const prefixes = Array.isArray(budget.pageChunkPrefixes) ? budget.pageChunkPrefixes : [];
  const pageChunks = assetFiles
    .filter((a) => {
      if (prefixes.length > 0) {
        return prefixes.some((p) => a.file.startsWith(p)) && a.file.endsWith('.js');
      }
      return /Page-[A-Za-z0-9_-]+\.js$/.test(a.file);
    })
    .sort((a, b) => b.gzipKb - a.gzipKb);

  const sharedCharts = sumByPrefix(assetFiles, 'charts-');
  const sharedBlocks = sumByPrefix(assetFiles, 'blocks-');
  const sharedIcons = sumByPrefix(assetFiles, 'createLucideIcon-');

  const maxCoreShellGzipKb = Number(budget.maxCoreShellGzipKb ?? 110);
  const maxModuleEntryGzipKb = Number(budget.maxModuleEntryGzipKb ?? 45);
  const maxPageGzipKb = Number(budget.maxPageGzipKb ?? 35);
  const maxAvgPageGzipKb = Number(budget.maxAvgPageGzipKb ?? 22);

  const avgPageGzipKb =
    pageChunks.length > 0 ? round1(pageChunks.reduce((s, c) => s + c.gzipKb, 0) / pageChunks.length) : 0;
  const maxPageGzipKbFound = pageChunks.length > 0 ? pageChunks[0].gzipKb : 0;

  const coreScore = scoreLowerIsBetter(coreShell.gzipKb, {
    excellent: maxCoreShellGzipKb * 0.85,
    good: maxCoreShellGzipKb,
    poor: maxCoreShellGzipKb * 2.2,
  });
  const entryScore =
    budget.moduleEntryPrefix && moduleEntry.gzipKb > 0
      ? scoreLowerIsBetter(moduleEntry.gzipKb, {
          excellent: maxModuleEntryGzipKb * 0.75,
          good: maxModuleEntryGzipKb,
          poor: maxModuleEntryGzipKb * 2.5,
        })
      : 100;
  const avgPageScore =
    pageChunks.length > 0
      ? scoreLowerIsBetter(avgPageGzipKb, {
          excellent: maxAvgPageGzipKb * 0.75,
          good: maxAvgPageGzipKb,
          poor: maxAvgPageGzipKb * 2.5,
        })
      : 100;
  const maxPageScore =
    pageChunks.length > 0
      ? scoreLowerIsBetter(maxPageGzipKbFound, {
          excellent: maxPageGzipKb * 0.75,
          good: maxPageGzipKb,
          poor: maxPageGzipKb * 2.5,
        })
      : 100;

  const score = clampScore(coreScore * 0.25 + entryScore * 0.25 + avgPageScore * 0.25 + maxPageScore * 0.25);

  const findings = [];
  if (coreShell.gzipKb > maxCoreShellGzipKb) {
    findings.push({
      severity: 'low',
      message: `Core shell gzip ${coreShell.gzipKb}kB exceeds budget ${maxCoreShellGzipKb}kB.`,
    });
  }
  if (budget.moduleEntryPrefix && moduleEntry.gzipKb > maxModuleEntryGzipKb) {
    findings.push({
      severity: 'medium',
      message: `Module entry (${budget.moduleEntryPrefix}) gzip ${moduleEntry.gzipKb}kB exceeds budget ${maxModuleEntryGzipKb}kB.`,
    });
  }
  for (const c of pageChunks.filter((p) => p.gzipKb > maxPageGzipKb)) {
    findings.push({
      severity: c.gzipKb > maxPageGzipKb * 2 ? 'high' : 'low',
      message: `Page chunk ${c.file} gzip ${c.gzipKb}kB exceeds ${maxPageGzipKb}kB budget.`,
    });
  }

  const hardLimitPageKb = round1(maxPageGzipKb * 2);
  const hardGates = [
    {
      id: 'bundle-page-hard-cap',
      label: `No module page chunk exceeds 2x budget (${hardLimitPageKb} kB gzip)`,
      passed: maxPageGzipKbFound <= hardLimitPageKb,
      detail: `max page chunk = ${maxPageGzipKbFound} kB (${pageChunks[0]?.file ?? 'none'})`,
    },
  ];

  return {
    id: 'bundle-budget',
    name: 'Bundle & Asset Budget',
    weight,
    status: hardGates.every((g) => g.passed) ? 'passed' : 'failed',
    score,
    summary: `Shell=${coreShell.gzipKb}kB, ModuleEntry=${moduleEntry.gzipKb}kB, PageAvg=${avgPageGzipKb}kB gzip`,
    hardGates,
    metrics: {
      coreShellGzipKb: coreShell.gzipKb,
      maxCoreShellGzipKb,
      moduleEntryGzipKb: moduleEntry.gzipKb,
      maxModuleEntryGzipKb,
      pageChunkCount: pageChunks.length,
      avgPageGzipKb,
      maxAvgPageGzipKb,
      maxPageGzipKbFound,
      maxPageGzipKb,
      sharedChunksGzipKb: {
        charts: sharedCharts.gzipKb,
        blocks: sharedBlocks.gzipKb,
        icons: sharedIcons.gzipKb,
      },
    },
    details: {
      largestPages: pageChunks.slice(0, 8),
      moduleEntryFiles: moduleEntry.files,
      coreShellFiles: coreShell.files,
    },
    findings,
  };
}

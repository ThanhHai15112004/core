#!/usr/bin/env node
/**
 * Core Framework — Generic Web & API Quality Testing & Scoring Runner.
 *
 * Examples:
 *   npm run quality:monitoring -- --api-url http://localhost:3006 --serve-dist
 *   npm run quality:scorecard -- --profile <module> --api-url http://localhost:3006 --fe-url http://localhost:5173
 */
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { REPO_ROOT } from '../security/common.mjs';
import { runApiPerformanceCriterion } from './criteria/api-performance.criterion.mjs';
import { runBundleBudgetCriterion } from './criteria/bundle-budget.criterion.mjs';
import { runCodeHygieneCriterion } from './criteria/code-hygiene.criterion.mjs';
import { runCustomChecksCriterion } from './criteria/custom-checks.criterion.mjs';
import { runPageLoadBrowserCriterion } from './criteria/page-load-browser.criterion.mjs';
import { runSecurityRbacCriterion } from './criteria/security-rbac.criterion.mjs';
import { assertSafeTargets, loadProfile, parseScorecardArgs, printHelp } from './lib/cli.mjs';
import { startDistPreviewServer } from './lib/dist-preview-server.mjs';
import { resolveAuthSession } from './lib/http-client.mjs';
import { printTerminalSummary, writeScorecardReports } from './lib/reporters.mjs';
import { aggregateScorecard } from './lib/scoring.mjs';

function makeSkipped(id, name, weight, reason) {
  return {
    id,
    name,
    weight: Number(weight ?? 0),
    status: 'skipped',
    score: null,
    summary: reason,
    hardGates: [],
    metrics: {},
    details: {},
    findings: [],
  };
}

export async function executeScorecard(opts, env = process.env) {
  const profile = await loadProfile({ profileName: opts.profileName, profileFile: opts.profileFile });
  const safeTargets = assertSafeTargets({
    apiUrl: opts.apiUrl,
    feUrl: opts.feUrl,
    allowNonStandardStaging: opts.allowNonStandardStaging,
  });

  let previewServer = null;
  let feUrl = safeTargets.feUrl || '';
  let feMode = feUrl ? 'external-url' : 'none';

  if (opts.serveDist) {
    if (!safeTargets.apiUrl) {
      throw new Error('--serve-dist requires --api-url so /api/* proxies to the running backend.');
    }
    previewServer = await startDistPreviewServer({
      distDir: path.join(REPO_ROOT, 'frontend', 'dist'),
      apiUrl: safeTargets.apiUrl,
      apiPrefix: profile.apiPrefix,
    });
    feUrl = previewServer.url;
    feMode = 'dist-preview';
  }

  const auth = safeTargets.apiUrl
    ? await resolveAuthSession({
        apiUrl: safeTargets.apiUrl,
        apiPrefix: profile.apiPrefix,
        authConfig: profile.auth,
        env,
      })
    : { authenticated: false, accessToken: null, refreshToken: null, owned: false, note: 'No API URL', async logout() {} };

  const weights = profile.criteriaWeights ?? {};
  const criteriaResults = [];

  try {
    console.log(`\n▶ Running Quality Scorecard for "${profile.name}" (${profile.id})...`);
    console.log(`  API: ${safeTargets.apiUrl || 'N/A'} | FE: ${feUrl || 'N/A'} (${feMode}) | Auth: ${auth.authenticated ? 'Authenticated' : 'Unauthenticated'}`);

    criteriaResults.push(
      await runApiPerformanceCriterion({
        profile,
        apiUrl: safeTargets.apiUrl,
        auth,
        concurrency: opts.concurrency,
      }),
    );

    criteriaResults.push(
      opts.skipBrowser
        ? makeSkipped('page-load-browser', 'Page Load & Web Vitals', weights.pageLoad ?? 25, 'Skipped via --skip-browser')
        : await runPageLoadBrowserCriterion({ profile, feUrl, auth }),
    );

    criteriaResults.push(
      opts.skipSecurity
        ? makeSkipped('security-rbac', 'Security, Auth & RBAC', weights.security ?? 20, 'Skipped via --skip-security')
        : await runSecurityRbacCriterion({ profile, apiUrl: safeTargets.apiUrl, feUrl, env }),
    );

    criteriaResults.push(
      opts.skipBundle
        ? makeSkipped('bundle-budget', 'Bundle & Asset Budget', weights.bundleBudget ?? 10, 'Skipped via --skip-bundle')
        : await runBundleBudgetCriterion({ profile }),
    );

    criteriaResults.push(
      opts.skipCode
        ? makeSkipped('code-hygiene', 'Code, Architecture & i18n Hygiene', weights.codeHygiene ?? 10, 'Skipped via --skip-code')
        : await runCodeHygieneCriterion({ profile }),
    );

    criteriaResults.push(
      opts.skipCustom
        ? makeSkipped('custom-checks', profile.customSectionTitle || 'Observability & Data Hygiene', weights.custom ?? 10, 'Skipped via --skip-custom')
        : await runCustomChecksCriterion({ profile, apiUrl: safeTargets.apiUrl, feUrl, auth }),
    );
  } finally {
    await auth.logout();
    if (previewServer) {
      await previewServer.close();
    }
  }

  const aggregated = aggregateScorecard(criteriaResults, { minScore: opts.minScore });
  const report = {
    generatedAt: new Date().toISOString(),
    profile: {
      id: profile.id,
      name: profile.name,
      description: profile.description ?? '',
      apiPrefix: profile.apiPrefix,
    },
    targets: {
      apiUrl: safeTargets.apiUrl || null,
      feUrl: opts.serveDist ? 'http://127.0.0.1:<ephemeral-dist-preview>' : feUrl || null,
      feMode,
    },
    auth: {
      authenticated: auth.authenticated,
      note: auth.note,
    },
    ...aggregated,
  };

  const written = await writeScorecardReports(profile.id, report);
  printTerminalSummary(report);
  console.log(`Reports saved:\n  - ${written.jsonRelPath}\n  - ${written.mdRelPath}\n`);

  return report;
}

async function main() {
  const opts = parseScorecardArgs(process.argv.slice(2));
  if (opts.help) {
    printHelp();
    process.exit(0);
  }

  const report = await executeScorecard(opts, process.env);
  if (opts.strict && !report.passed) {
    process.exit(1);
  }
}

const isDirectRun = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isDirectRun) {
  main().catch((err) => {
    console.error(`✗ [quality:scorecard] ${err instanceof Error ? err.message : String(err)}`);
    process.exit(1);
  });
}

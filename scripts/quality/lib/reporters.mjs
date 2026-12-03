import path from 'node:path';
import { writeJsonReport, REPO_ROOT } from '../../security/common.mjs';
import fsp from 'node:fs/promises';

function fmtMs(val) {
  return typeof val === 'number' && Number.isFinite(val) ? `${val.toFixed(1)}ms` : '-';
}

function fmtNum(val, digits = 0) {
  return typeof val === 'number' && Number.isFinite(val) ? val.toFixed(digits) : '-';
}

function statusBadge(status) {
  if (status === 'passed') return 'PASS';
  if (status === 'skipped') return 'SKIP';
  return 'FAIL';
}

export function buildRecommendations(report) {
  const recs = [];
  for (const gate of report.hardGateFailures ?? []) {
    recs.push(`[HARD GATE] (${gate.criterionName}) ${gate.label}: ${gate.detail}`);
  }
  for (const criterion of report.criteria ?? []) {
    if (criterion.status === 'skipped') continue;
    for (const f of criterion.findings ?? []) {
      if (f.severity === 'high' || f.severity === 'medium') {
        recs.push(`[${criterion.name}] (${f.severity.toUpperCase()}) ${f.message}`);
      }
    }
  }
  return recs;
}

export function renderMarkdownReport(report) {
  const lines = [];
  lines.push(`# Quality Scorecard — ${report.profile.name} (\`${report.profile.id}\`)`);
  lines.push('');
  lines.push(`- **Generated at:** \`${report.generatedAt}\``);
  lines.push(`- **API target:** \`${report.targets.apiUrl || 'N/A'}\``);
  lines.push(`- **Frontend target:** \`${report.targets.feUrl || 'N/A'}\` (\`${report.targets.feMode}\`)`);
  lines.push(`- **Authenticated session:** ${report.auth.authenticated ? 'Yes' : `No (${report.auth.note})`}`);
  lines.push(`- **Overall Score:** **${report.totalScore}/100 (${report.grade})** — **${report.passed ? 'PASSED' : 'FAILED'}** (min ${report.minScore}, hard gates failed: ${report.hardGateFailures.length})`);
  lines.push('');

  lines.push('## 1. Score Summary by Criterion');
  lines.push('');
  lines.push('| Criterion | Weight (Eff.) | Score | Grade | Status | Key Metrics |');
  lines.push('| --- | ---: | ---: | :---: | :---: | --- |');
  for (const c of report.criteria) {
    const scoreCol = c.score === null ? 'SKIP' : `${c.score}/100`;
    const gradeCol = c.grade ?? '-';
    const summaryText = c.summary || '-';
    lines.push(`| ${c.name} | ${c.weight}% (${c.effectiveWeight}%) | ${scoreCol} | ${gradeCol} | ${statusBadge(c.status)} | ${summaryText} |`);
  }
  lines.push('');

  if (report.hardGateFailures.length > 0) {
    lines.push('## 2. Hard Gate Failures');
    lines.push('');
    for (const g of report.hardGateFailures) {
      lines.push(`- **${g.criterionName}** — \`${g.label}\`: ${g.detail}`);
    }
    lines.push('');
  }

  const byId = Object.fromEntries(report.criteria.map((c) => [c.id, c]));

  const api = byId['api-performance'];
  if (api && api.status !== 'skipped' && Array.isArray(api.details?.endpoints)) {
    lines.push('## 3. API Performance & SLA');
    lines.push('');
    lines.push('| Method | Endpoint | Status | Cold | Warm p50 | Warm p95 | Warm SLA | Score |');
    lines.push('| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: |');
    for (const ep of api.details.endpoints) {
      lines.push(
        `| ${ep.method} | \`${ep.path}\` | ${ep.lastStatus ?? '-'} | ${fmtMs(ep.coldMs)} | ${fmtMs(ep.warm?.p50)} | ${fmtMs(ep.warm?.p95)} | ${ep.budgetWarmMs}ms | ${ep.skipped ? 'SKIP' : ep.score} |`,
      );
    }
    if (api.details?.burst) {
      const b = api.details.burst;
      lines.push('');
      lines.push(`- **Concurrency Burst** (\`${b.path}\`, ${b.iterations} reqs @ concurrency ${b.concurrency}): p50 **${fmtMs(b.summary?.p50)}**, p95 **${fmtMs(b.summary?.p95)}**, max **${fmtMs(b.summary?.max)}**, errors **${b.errorCount}/${b.iterations}**`);
    }
    lines.push('');
  }

  const browser = byId['page-load-browser'];
  if (browser && browser.status !== 'skipped' && Array.isArray(browser.details?.pages)) {
    lines.push('## 4. Page Load & Browser Core Web Vitals');
    lines.push('');
    if (browser.details.authGuard) {
      const g = browser.details.authGuard;
      lines.push(`- **Client Auth Guard** (\`${g.protectedPath}\` -> \`${g.finalPathname}\`): **${g.passed ? 'PASS' : 'FAIL'}**`);
      lines.push('');
    }
    lines.push('| Route | Final Path | TTFB | FCP | LCP | CLS | Console Err | Page Err | API 4xx/5xx | DOM Chars | Score |');
    lines.push('| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |');
    for (const p of browser.details.pages) {
      if (p.skipped) {
        lines.push(`| \`${p.path}\` | SKIP | - | - | - | - | - | - | - | - | SKIP |`);
        continue;
      }
      lines.push(
        `| \`${p.path}\` | \`${p.pathname ?? '-'}\` | ${fmtMs(p.ttfbMs)} | ${fmtMs(p.fcpMs)} | ${fmtMs(p.lcpMs)} | ${fmtNum(p.cls, 3)} | ${p.consoleErrors?.length ?? 0} | ${p.pageErrors?.length ?? 0} | ${p.failedRequests?.length ?? 0} | ${p.textLength ?? 0} | ${p.score} |`,
      );
    }
    lines.push('');
  }

  const sec = byId['security-rbac'];
  if (sec && sec.status !== 'skipped') {
    lines.push('## 5. Security, Auth & RBAC');
    lines.push('');
    lines.push(`- **Unauthenticated RBAC Checks:** ${sec.metrics?.rbacPassed ?? 0}/${sec.metrics?.rbacTotal ?? 0} blocked with 401/403`);
    if (Array.isArray(sec.details?.scanners) && sec.details.scanners.length > 0) {
      lines.push('');
      lines.push('| Security Scanner | Passed | Exit Code | Detail |');
      lines.push('| --- | :---: | ---: | --- |');
      for (const s of sec.details.scanners) {
        lines.push(`| ${s.name} | ${s.passed ? 'PASS' : 'FAIL'} | ${s.exitCode} | ${s.detail || '-'} |`);
      }
    }
    if (Array.isArray(sec.details?.headers)) {
      lines.push('');
      lines.push('| Target | Missing Security Headers | Server Leaks |');
      lines.push('| --- | --- | --- |');
      for (const h of sec.details.headers) {
        lines.push(`| \`${h.target}\` | ${h.missing.join(', ') || 'None'} | ${h.leaks.join(', ') || 'None'} |`);
      }
    }
    lines.push('');
  }

  const bundle = byId['bundle-budget'];
  if (bundle && bundle.status !== 'skipped') {
    lines.push('## 6. Bundle & Asset Budget (gzip)');
    lines.push('');
    lines.push(`- **Core Shell (gzip):** ${fmtNum(bundle.metrics?.coreShellGzipKb, 1)} kB (budget <= ${bundle.metrics?.maxCoreShellGzipKb ?? '-'} kB)`);
    lines.push(`- **Module Entry (gzip):** ${fmtNum(bundle.metrics?.moduleEntryGzipKb, 1)} kB (budget <= ${bundle.metrics?.maxModuleEntryGzipKb ?? '-'} kB)`);
    lines.push(`- **Page Chunks Avg / Max (gzip):** ${fmtNum(bundle.metrics?.avgPageGzipKb, 1)} kB / ${fmtNum(bundle.metrics?.maxPageGzipKbFound, 1)} kB (budget <= ${bundle.metrics?.maxPageGzipKb ?? '-'} kB)`);
    if (Array.isArray(bundle.details?.largestPages)) {
      lines.push('');
      lines.push('| Top Page Chunks | Raw kB | Gzip kB |');
      lines.push('| --- | ---: | ---: |');
      for (const chunk of bundle.details.largestPages) {
        lines.push(`| \`${chunk.file}\` | ${fmtNum(chunk.rawKb, 1)} | ${fmtNum(chunk.gzipKb, 1)} |`);
      }
    }
    lines.push('');
  }

  const code = byId['code-hygiene'];
  if (code && code.status !== 'skipped' && Array.isArray(code.details?.gates)) {
    lines.push('## 7. Code, Architecture & i18n Hygiene');
    lines.push('');
    lines.push('| Gate | Passed | Duration | Detail |');
    lines.push('| --- | :---: | ---: | --- |');
    for (const g of code.details.gates) {
      lines.push(`| ${g.name} | ${g.passed ? 'PASS' : 'FAIL'} | ${fmtMs(g.durationMs)} | ${g.detail || '-'} |`);
    }
    lines.push('');
  }

  const custom = byId['custom-checks'];
  if (custom && custom.status !== 'skipped' && Array.isArray(custom.details?.checks)) {
    lines.push('## 8. Profile Observability & Data Hygiene');
    lines.push('');
    lines.push('| Check | Score | Status | Detail |');
    lines.push('| --- | ---: | :---: | --- |');
    for (const ch of custom.details.checks) {
      lines.push(`| ${ch.name} | ${ch.score}/100 | ${ch.passed ? 'PASS' : 'FAIL'} | ${ch.detail} |`);
    }
    lines.push('');
  }

  const recs = buildRecommendations(report);
  if (recs.length > 0) {
    lines.push('## 9. Findings & Recommendations');
    lines.push('');
    for (const r of recs) {
      lines.push(`- ${r}`);
    }
    lines.push('');
  }

  return `${lines.join('\n')}\n`;
}

export function printTerminalSummary(report) {
  console.log('\n================================================================================');
  console.log(`QUALITY SCORECARD: ${report.profile.name} (${report.profile.id})`);
  console.log(`Target API: ${report.targets.apiUrl || 'N/A'} | FE: ${report.targets.feUrl || 'N/A'} (${report.targets.feMode})`);
  console.log('================================================================================');
  for (const c of report.criteria) {
    const scoreStr = c.score === null ? 'SKIP   ' : `${String(c.score).padStart(3)}/100`;
    const gradeStr = (c.grade ?? '-').padEnd(2);
    console.log(
      `  [${statusBadge(c.status)}] ${c.name.padEnd(32)} | W:${String(c.effectiveWeight).padStart(5)}% | ${scoreStr} (${gradeStr}) | ${c.summary || ''}`,
    );
  }
  console.log('--------------------------------------------------------------------------------');
  console.log(
    `  OVERALL SCORE: ${report.totalScore}/100 (${report.grade}) | STATUS: ${report.passed ? 'PASSED' : 'FAILED'} | Hard Gate Failures: ${report.hardGateFailures.length}`,
  );
  if (report.hardGateFailures.length > 0) {
    for (const g of report.hardGateFailures) {
      console.log(`    ! [${g.criterionName}] ${g.label}: ${g.detail}`);
    }
  }
  console.log('================================================================================\n');
}

export async function writeScorecardReports(profileId, report) {
  const jsonRelPath = `reports/quality-scorecard-${profileId}.json`;
  const mdRelPath = `reports/quality-scorecard-${profileId}.md`;
  await writeJsonReport(jsonRelPath, report);

  const mdAbsPath = path.join(REPO_ROOT, mdRelPath);
  await fsp.mkdir(path.dirname(mdAbsPath), { recursive: true });
  await fsp.writeFile(mdAbsPath, renderMarkdownReport(report), 'utf8');

  return { jsonRelPath, mdRelPath };
}

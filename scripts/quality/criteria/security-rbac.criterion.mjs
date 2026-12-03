import { spawnSync } from 'node:child_process';
import { REPO_ROOT } from '../../security/common.mjs';
import { fetchWithTiming } from '../lib/http-client.mjs';
import { clampScore } from '../lib/scoring.mjs';

const CHECKED_HEADERS = [
  'x-content-type-options',
  'x-frame-options',
  'content-security-policy',
  'referrer-policy',
];

function inspectHeaders(targetName, headers) {
  const missing = CHECKED_HEADERS.filter((h) => !headers[h]);
  const leaks = [];
  if (headers['x-powered-by']) leaks.push(`x-powered-by=${headers['x-powered-by']}`);
  if (headers.server && /\d+\.\d+/.test(headers.server)) leaks.push(`server=${headers.server}`);
  return { target: targetName, missing, leaks };
}

function runRepoScanner(name, args) {
  const res = spawnSync(process.execPath, args, {
    cwd: REPO_ROOT,
    encoding: 'utf8',
    shell: false,
    env: process.env,
  });
  const combined = `${res.stdout ?? ''}\n${res.stderr ?? ''}`;
  const warnMatch = combined.match(/(\d+)\s+warn/i);
  return {
    name,
    passed: res.status === 0,
    exitCode: res.status ?? 1,
    warnings: warnMatch ? Number(warnMatch[1]) : 0,
    detail: res.status === 0 ? 'Passed' : combined.trim().split('\n').slice(-2).join(' | ').slice(0, 220),
  };
}

export async function runSecurityRbacCriterion({ profile, apiUrl, feUrl, env = process.env }) {
  const weight = Number(profile.criteriaWeights?.security ?? 20);
  const rbacChecks = Array.isArray(profile.rbacChecks) ? profile.rbacChecks : [];
  const findings = [];
  const rbacResults = [];
  let rbacBypassCount = 0;

  // 1. Unauthenticated RBAC probe
  if (apiUrl && rbacChecks.length > 0) {
    const cleanBase = `${apiUrl.replace(/\/+$/, '')}${profile.apiPrefix.replace(/\/+$/, '')}`;
    const lowPrivToken = String(env.QUALITY_LOW_PRIV_TOKEN ?? '').trim();

    for (const check of rbacChecks) {
      const method = (check.method ?? 'GET').toUpperCase();
      const url = `${cleanBase}${check.path}`;
      const res = await fetchWithTiming(url, { method }, 8000);
      const allowedStatuses = check.expectedUnauthStatuses ?? [401, 403];
      const blockedUnauth = allowedStatuses.includes(res.status);
      if (!blockedUnauth) {
        rbacBypassCount += 1;
        findings.push({
          severity: 'high',
          message: `RBAC unauthenticated check failed for ${method} ${check.path}: expected 401/403, got ${res.status || res.error}.`,
        });
      }

      let lowPrivBlocked = null;
      if (lowPrivToken && check.expectedLowPrivStatus) {
        const lowRes = await fetchWithTiming(
          url,
          { method, headers: { authorization: `Bearer ${lowPrivToken}` } },
          8000,
        );
        lowPrivBlocked = lowRes.status === check.expectedLowPrivStatus || lowRes.status === 403;
        if (!lowPrivBlocked) {
          rbacBypassCount += 1;
          findings.push({
            severity: 'high',
            message: `Low-privilege token bypassed RBAC on ${method} ${check.path}: got ${lowRes.status}.`,
          });
        }
      }

      rbacResults.push({
        method,
        path: check.path,
        unauthStatus: res.status,
        blockedUnauth,
        lowPrivBlocked,
      });
    }
  }

  // 2. Security headers on API & FE
  const headerAudits = [];
  if (apiUrl) {
    const cleanApi = apiUrl.replace(/\/+$/, '');
    const apiHealthRes = await fetchWithTiming(`${cleanApi}${profile.apiPrefix.replace(/\/+$/, '')}/health`, {}, 6000);
    headerAudits.push(inspectHeaders('API /health', apiHealthRes.headers));
  }
  if (feUrl) {
    const cleanFe = feUrl.replace(/\/+$/, '');
    const feRootRes = await fetchWithTiming(`${cleanFe}/`, {}, 6000);
    headerAudits.push(inspectHeaders('Frontend /', feRootRes.headers));
  }

  for (const h of headerAudits) {
    if (h.leaks.length > 0) {
      findings.push({ severity: 'medium', message: `${h.target} leaks server header: ${h.leaks.join(', ')}` });
    }
    if (h.missing.length > 0) {
      findings.push({ severity: 'low', message: `${h.target} missing security headers: ${h.missing.join(', ')}` });
    }
  }

  // 3. Reuse repo security scanners
  const scanners = [
    runRepoScanner('Secret Scanning', ['scripts/security/scan-secrets.mjs']),
    runRepoScanner('SAST Source Scan', ['scripts/security/scan-sast.mjs']),
    runRepoScanner('IaC Config Scan', ['scripts/security/scan-iac.mjs']),
  ];
  if (apiUrl) {
    scanners.push(runRepoScanner('DAST API Scan', ['scripts/security/run-dast.mjs', '--target', apiUrl]));
  }

  for (const s of scanners) {
    if (!s.passed) {
      findings.push({ severity: 'high', message: `${s.name} failed (exit ${s.exitCode}): ${s.detail}` });
    } else if (s.warnings > 0) {
      findings.push({ severity: 'low', message: `${s.name} passed with ${s.warnings} warning(s).` });
    }
  }

  const rbacTotal = rbacResults.length;
  const rbacPassed = rbacResults.filter((r) => r.blockedUnauth && r.lowPrivBlocked !== false).length;
  const scannersPassed = scanners.filter((s) => s.passed).length;
  const missingHeadersCount = headerAudits.reduce((sum, h) => sum + h.missing.length, 0);
  const headerLeaksCount = headerAudits.reduce((sum, h) => sum + h.leaks.length, 0);

  let score = 100;
  score -= rbacBypassCount * 35;
  score -= (scanners.length - scannersPassed) * 25;
  score -= Math.min(12, missingHeadersCount * 2);
  score -= headerLeaksCount * 8;
  score = clampScore(score);

  const hardGates = [
    {
      id: 'sec-rbac-no-bypass',
      label: 'All protected routes block unauthenticated requests (401/403)',
      passed: rbacBypassCount === 0,
      detail: `${rbacPassed}/${rbacTotal} protected routes blocked`,
    },
    ...scanners.map((s) => ({
      id: `sec-${s.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`,
      label: `${s.name} gate passes`,
      passed: s.passed,
      detail: s.detail,
    })),
  ];

  return {
    id: 'security-rbac',
    name: 'Security, Auth & RBAC',
    weight,
    status: hardGates.every((g) => g.passed) ? 'passed' : 'failed',
    score,
    summary: `RBAC ${rbacPassed}/${rbacTotal} | Scanners ${scannersPassed}/${scanners.length} | Missing headers: ${missingHeadersCount}`,
    hardGates,
    metrics: {
      rbacPassed,
      rbacTotal,
      rbacBypassCount,
      scannersPassed,
      scannersTotal: scanners.length,
      missingHeadersCount,
      headerLeaksCount,
    },
    details: { rbacResults, headers: headerAudits, scanners },
    findings,
  };
}

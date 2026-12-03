import { spawnSync } from 'node:child_process';
import { REPO_ROOT } from '../../security/common.mjs';
import { clampScore } from '../lib/scoring.mjs';

function runCommandGate(name, cmd, args) {
  const started = Date.now();
  const res = spawnSync(cmd, args, {
    cwd: REPO_ROOT,
    encoding: 'utf8',
    shell: false,
    env: process.env,
  });
  const durationMs = Date.now() - started;
  const output = `${res.stdout ?? ''}\n${res.stderr ?? ''}`.trim();
  const tail = output ? output.split('\n').slice(-2).join(' | ').slice(0, 220) : 'OK';
  return {
    name,
    passed: res.status === 0,
    exitCode: res.status ?? 1,
    durationMs,
    detail: res.status === 0 ? 'Passed' : tail,
  };
}

export async function runCodeHygieneCriterion({ profile }) {
  const weight = Number(profile.criteriaWeights?.codeHygiene ?? 10);
  const defaultGates = [
    { name: 'Backend Architecture Check', cmd: 'npm', args: ['--prefix', 'backend', 'run', 'arch:check'] },
    { name: 'Frontend Oxlint', cmd: 'npm', args: ['--prefix', 'frontend', 'exec', '--', 'oxlint'] },
    { name: 'Frontend Hardcode & i18n Check', cmd: process.execPath, args: ['frontend/scripts/check-hardcode.mjs'] },
  ];

  const gatesToRun = Array.isArray(profile.codeGates) && profile.codeGates.length > 0 ? profile.codeGates : defaultGates;
  const gates = gatesToRun.map((g) => runCommandGate(g.name, g.cmd, g.args));
  const passedCount = gates.filter((g) => g.passed).length;
  const score = clampScore((passedCount / gates.length) * 100);

  const findings = gates
    .filter((g) => !g.passed)
    .map((g) => ({
      severity: 'high',
      message: `Code gate "${g.name}" failed (exit ${g.exitCode}): ${g.detail}`,
    }));

  const hardGates = gates.map((g) => ({
    id: `code-${g.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`,
    label: `${g.name} passes`,
    passed: g.passed,
    detail: g.detail,
  }));

  return {
    id: 'code-hygiene',
    name: 'Code, Architecture & i18n Hygiene',
    weight,
    status: hardGates.every((g) => g.passed) ? 'passed' : 'failed',
    score,
    summary: `${passedCount}/${gates.length} gates passed`,
    hardGates,
    metrics: { passedCount, totalCount: gates.length },
    details: { gates },
    findings,
  };
}

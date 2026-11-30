import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, it, expect, afterEach } from '@jest/globals';
import { ModuleOwnershipService } from '@modules/system-ops/index.js';

describe('Unit: ModuleOwnershipService (Section 15.6)', () => {
  const tempDirs: string[] = [];

  afterEach(() => {
    while (tempDirs.length > 0) {
      const dir = tempDirs.pop();
      if (dir) rmSync(dir, { recursive: true, force: true });
    }
  });

  it('audits real repository with 100% ownership coverage, required docs and CODEOWNERS in sync', () => {
    const svc = new ModuleOwnershipService();
    const report = svc.auditOwnership();

    expect(report.totalApps).toBeGreaterThanOrEqual(4);
    expect(report.totalPackages).toBeGreaterThanOrEqual(16);
    expect(report.totalModules).toBeGreaterThanOrEqual(60);
    expect(report.unassignedItems).toEqual([]);
    expect(report.unknownTeamRefs).toEqual([]);
    expect(report.staleEntries).toEqual([]);
    expect(report.missingDocs).toEqual([]);
    expect(report.codeownersInSync).toBe(true);
    expect(report.passed).toBe(true);
  });

  it('prefers module.manifest.json ownership override over registry assignment and syncs CODEOWNERS', () => {
    const repoRoot = mkdtempSync(join(tmpdir(), 'core-ownership-test-'));
    tempDirs.push(repoRoot);
    const backendRoot = join(repoRoot, 'backend');

    mkdirSync(join(backendRoot, 'src', 'apps', 'api'), { recursive: true });
    mkdirSync(join(backendRoot, 'src', 'packages', 'kernel'), { recursive: true });
    mkdirSync(join(backendRoot, 'src', 'modules', 'users'), { recursive: true });
    mkdirSync(join(repoRoot, 'docs'), { recursive: true });

    writeFileSync(join(repoRoot, 'docs', 'architecture.md'), '# Arch\n', 'utf8');
    writeFileSync(
      join(backendRoot, 'src', 'modules', 'users', 'module.manifest.json'),
      JSON.stringify({
        name: 'users',
        displayName: 'Users',
        version: '1.0.0',
        type: 'core',
        entryModule: 'UsersModule',
        ownership: {
          team: '@core-iam-security',
          primaryOwner: '@iam-lead',
          reviewers: ['@iam-lead', '@core-iam-security'],
          tier: 'critical',
        },
      }),
      'utf8',
    );

    writeFileSync(
      join(backendRoot, 'module-ownership.json'),
      JSON.stringify({
        schemaVersion: '1.0.0',
        updatedAt: '2026-11-30T00:00:00.000Z',
        defaultOwners: ['@core-platform-team'],
        requiredDocs: ['docs/architecture.md'],
        teams: {
          '@core-platform-team': {
            handle: '@core-platform-team',
            name: 'Platform',
            domain: 'Core',
            primaryOwner: '@core-platform-team',
            reviewers: ['@core-platform-team'],
            escalationChannel: '#core-platform',
            reviewSla: '1d',
          },
          '@core-iam-security': {
            handle: '@core-iam-security',
            name: 'IAM',
            domain: 'Security',
            primaryOwner: '@core-iam-security',
            reviewers: ['@core-iam-security'],
            escalationChannel: '#core-security-iam',
            reviewSla: '1d',
          },
        },
        pathRules: [{ pattern: '/docs/', owners: ['@core-platform-team'] }],
        apps: { api: { team: '@core-platform-team', tier: 'critical' } },
        packages: { kernel: { team: '@core-platform-team', tier: 'critical' } },
        modules: { users: { team: '@core-platform-team', tier: 'standard' } },
      }),
      'utf8',
    );

    const svc = new ModuleOwnershipService(backendRoot);
    const beforeSync = svc.auditOwnership(backendRoot);
    expect(beforeSync.codeownersInSync).toBe(false);
    expect(beforeSync.passed).toBe(false);

    const usersMod = beforeSync.modules.find((m) => m.name === 'users');
    expect(usersMod?.ownership.source).toBe('manifest');
    expect(usersMod?.ownership.team).toBe('@core-iam-security');
    expect(usersMod?.ownership.primaryOwner).toBe('@iam-lead');
    expect(usersMod?.ownership.reviewers).toEqual(['@iam-lead', '@core-iam-security']);

    const { codeownersPath } = svc.syncCodeowners(backendRoot);
    const generated = readFileSync(codeownersPath, 'utf8');
    expect(generated).toContain('/backend/src/modules/users/ @iam-lead @core-iam-security');

    const afterSync = svc.auditOwnership(backendRoot);
    expect(afterSync.codeownersInSync).toBe(true);
    expect(afterSync.passed).toBe(true);
  });

  it('detects unassigned modules, stale entries, unknown teams and missing docs', () => {
    const repoRoot = mkdtempSync(join(tmpdir(), 'core-ownership-fail-'));
    tempDirs.push(repoRoot);
    const backendRoot = join(repoRoot, 'backend');

    mkdirSync(join(backendRoot, 'src', 'apps', 'api'), { recursive: true });
    mkdirSync(join(backendRoot, 'src', 'packages', 'kernel'), { recursive: true });
    mkdirSync(join(backendRoot, 'src', 'modules', 'orphan-mod'), { recursive: true });

    writeFileSync(
      join(backendRoot, 'module-ownership.json'),
      JSON.stringify({
        schemaVersion: '1.0.0',
        updatedAt: '2026-11-30T00:00:00.000Z',
        defaultOwners: ['@core-platform-team'],
        requiredDocs: ['docs/missing.md'],
        teams: {
          '@core-platform-team': {
            handle: '@core-platform-team',
            name: 'Platform',
            domain: 'Core',
            primaryOwner: '@core-platform-team',
            reviewers: ['@core-platform-team'],
            escalationChannel: '#core-platform',
            reviewSla: '1d',
          },
        },
        pathRules: [],
        apps: { api: { team: '@unknown-team' } },
        packages: { kernel: { team: '@core-platform-team' } },
        modules: { 'deleted-mod': { team: '@core-platform-team' } },
      }),
      'utf8',
    );

    const svc = new ModuleOwnershipService(backendRoot);
    const report = svc.auditOwnership(backendRoot);

    expect(report.passed).toBe(false);
    expect(report.unassignedItems).toContain('module:orphan-mod');
    expect(report.unknownTeamRefs).toContain('app:api -> @unknown-team');
    expect(report.staleEntries).toContain('module:deleted-mod');
    expect(report.missingDocs).toEqual(['docs/missing.md']);
  });
});

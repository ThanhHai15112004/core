import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, it, expect, beforeEach, afterEach } from '@jest/globals';
import { VersionCatalogService } from '@modules/system-ops/index.js';

function createTempWorkspace() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'core-version-cat-'));
  fs.mkdirSync(path.join(dir, 'src/modules/users'), { recursive: true });
  fs.mkdirSync(path.join(dir, 'src/modules/roles'), { recursive: true });

  fs.writeFileSync(
    path.join(dir, 'project.manifest.json'),
    JSON.stringify(
      {
        name: 'sample-app',
        version: '1.0.0',
        coreVersion: '1.0.0',
        enabledModules: ['users', 'roles'],
        moduleVersions: { users: '1.0.0', roles: '1.0.0' },
      },
      null,
      2,
    ),
  );

  fs.writeFileSync(
    path.join(dir, 'src/modules/users/module.manifest.json'),
    JSON.stringify(
      {
        name: 'users',
        displayName: 'Users',
        version: '1.0.0',
        compatibleCoreVersion: '^1.0.0',
        peerModuleVersions: { roles: '>=1.0.0' },
        type: 'core',
        entryModule: 'UsersModule',
        deprecations: [
          {
            code: 'USERS_OLD_FILTER',
            kind: 'feature',
            target: 'GET /users?legacy=1',
            since: '2026-10-01',
            sunsetAt: '2027-10-01T00:00:00.000Z',
            replacement: 'GET /users?filter=...',
            message: 'Legacy filter will be removed.',
          },
        ],
      },
      null,
      2,
    ),
  );

  fs.writeFileSync(
    path.join(dir, 'src/modules/roles/module.manifest.json'),
    JSON.stringify(
      {
        name: 'roles',
        displayName: 'Roles',
        version: '1.0.0',
        compatibleCoreVersion: '^2.0.0',
        type: 'core',
        entryModule: 'RolesModule',
      },
      null,
      2,
    ),
  );

  fs.writeFileSync(
    path.join(dir, 'core-release-catalog.json'),
    JSON.stringify(
      {
        schemaVersion: '1.0.0',
        generatedAt: '2026-11-30T00:00:00.000Z',
        latestCoreVersion: '1.1.0',
        coreReleases: [],
        compatibilityMatrix: [{ coreVersionRange: '^1.0.0', modules: { '*': '^1.0.0' } }],
        modules: {
          users: {
            latestVersion: '1.1.0',
            releases: [
              {
                version: '1.1.0',
                releasedAt: '2026-11-30T00:00:00.000Z',
                compatibleCoreVersion: '^1.0.0',
              },
            ],
          },
        },
        securityAdvisories: [],
      },
      null,
      2,
    ),
  );

  return dir;
}

describe('VersionCatalogService', () => {
  let tempDir: string;
  let service: VersionCatalogService;

  beforeEach(() => {
    tempDir = createTempWorkspace();
    service = new VersionCatalogService(tempDir);
  });

  afterEach(() => {
    fs.rmSync(tempDir, { recursive: true, force: true });
  });

  it('builds compatibility matrix identifying compatible vs incompatible modules and available updates', () => {
    const matrix = service.getCompatibilityMatrix({ backendRoot: tempDir });
    expect(matrix.coreVersion).toBe('1.0.0');
    expect(matrix.compatibleCount).toBe(1);
    expect(matrix.incompatibleCount).toBe(1);
    expect(matrix.updatableCount).toBe(1);

    const users = matrix.modules.find((m) => m.name === 'users')!;
    expect(users.compatibilityStatus).toBe('COMPATIBLE');
    expect(users.updateAvailable).toBe(true);
    expect(users.latestAvailableVersion).toBe('1.1.0');

    const roles = matrix.modules.find((m) => m.name === 'roles')!;
    expect(roles.compatibilityStatus).toBe('INCOMPATIBLE');
  });

  it('merges manifest deprecations and computes daysRemaining & status', () => {
    const deps = service.listDeprecations({ backendRoot: tempDir });
    const found = deps.find((d) => d.code === 'USERS_OLD_FILTER');
    expect(found).toBeDefined();
    expect(found?.source).toBe('manifest');
    expect(found?.status).toBe('ACTIVE_WARNING');
    expect(found?.daysRemaining).toBeGreaterThan(30);
  });
});

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, it, expect, beforeEach, afterEach, jest } from '@jest/globals';
import { UpgradeOrchestratorService, VersionCatalogService } from '@modules/system-ops/index.js';

type HistoryRepoParam = ConstructorParameters<typeof UpgradeOrchestratorService>[1];

function createUpgradeWorkspace() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'core-upgrade-'));
  fs.mkdirSync(path.join(dir, 'src/modules/users'), { recursive: true });
  fs.mkdirSync(path.join(dir, 'src/modules/roles'), { recursive: true });

  fs.writeFileSync(
    path.join(dir, 'package.json'),
    JSON.stringify(
      { name: 'test-core', version: '1.0.0', dependencies: { typeorm: '^0.3.17' } },
      null,
      2,
    ),
  );
  fs.writeFileSync(
    path.join(dir, 'project.manifest.json'),
    JSON.stringify(
      {
        name: 'test-core',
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
        type: 'core',
        entryModule: 'UsersModule',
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
        compatibleCoreVersion: '^1.0.0',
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
        coreReleases: [
          {
            version: '1.1.0',
            releasedAt: '2026-11-30T00:00:00.000Z',
            channel: 'stable',
            configChanges: [
              { key: 'NEW_FLAG', action: 'ADD', defaultValue: 'true', description: 'New flag' },
            ],
            migrations: ['1764400000000-CreateCoreVersioningTables'],
            packageUpdates: { typeorm: '^0.3.20' },
            rollbackStrategy: 'EXPAND_COMPATIBLE',
          },
        ],
        compatibilityMatrix: [{ coreVersionRange: '^1.0.0', modules: { '*': '^1.0.0' } }],
        modules: {
          users: {
            latestVersion: '2.0.0',
            releases: [
              {
                version: '1.1.0',
                releasedAt: '2026-11-28T00:00:00.000Z',
                compatibleCoreVersion: '^1.0.0',
                peerModuleVersions: { roles: '>=1.0.0' },
                configChanges: [
                  {
                    key: 'USERS_MAX_EXPORT',
                    action: 'ADD',
                    defaultValue: '5000',
                    description: 'Limit',
                  },
                ],
                packageUpdates: { typeorm: '^0.3.20' },
                rollbackStrategy: 'CODE_ONLY',
              },
              {
                version: '2.0.0',
                releasedAt: '2026-12-15T00:00:00.000Z',
                compatibleCoreVersion: '^2.0.0',
                breakingChanges: ['Drops legacy column'],
                migrations: ['1765000000000-DropLegacy'],
                rollbackStrategy: 'BACKUP_RESTORE_REQUIRED',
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

describe('UpgradeOrchestratorService', () => {
  let tempDir: string;
  let service: UpgradeOrchestratorService;
  const savedHistories: unknown[] = [];

  beforeEach(() => {
    savedHistories.length = 0;
    tempDir = createUpgradeWorkspace();
    const catalogSvc = new VersionCatalogService(tempDir);
    const repo = {
      saveSafe: jest.fn(async (data: unknown) => {
        savedHistories.push(data);
        return data;
      }),
      listRecentSafe: async () => [],
    } as unknown as HistoryRepoParam;
    service = new UpgradeOrchestratorService(catalogSvc, repo);
  });

  afterEach(() => {
    fs.rmSync(tempDir, { recursive: true, force: true });
  });

  it('previews upgrade with config, migrations, and blocks incompatible major version', async () => {
    const okPreview = await service.previewUpgrade({
      targetType: 'MODULE',
      targetName: 'users',
      toVersion: '1.1.0',
      backendRoot: tempDir,
    });
    expect(okPreview.canUpgrade).toBe(true);
    expect(okPreview.configChanges).toHaveLength(1);
    expect(okPreview.rollbackGuide.packageDowngradeSufficient).toBe(true);

    const blockedPreview = await service.previewUpgrade({
      targetType: 'MODULE',
      targetName: 'users',
      toVersion: '2.0.0',
      backendRoot: tempDir,
    });
    expect(blockedPreview.canUpgrade).toBe(false);
    expect(blockedPreview.compatible).toBe(false);
    expect(blockedPreview.rollbackGuide.strategy).toBe('BACKUP_RESTORE_REQUIRED');
    expect(blockedPreview.rollbackGuide.packageDowngradeSufficient).toBe(false);
  });

  it('applies compatible module upgrade updating module.manifest.json, project.manifest.json and package.json', async () => {
    const res = await service.applyUpgrade({
      targetType: 'MODULE',
      targetName: 'users',
      toVersion: '1.1.0',
      executedBy: 'tester',
      backendRoot: tempDir,
    });

    expect(res.toVersion).toBe('1.1.0');
    expect(res.updatedFiles).toHaveLength(3);
    expect(savedHistories).toHaveLength(1);

    const modManifest = JSON.parse(
      fs.readFileSync(path.join(tempDir, 'src/modules/users/module.manifest.json'), 'utf8'),
    ) as { version: string };
    expect(modManifest.version).toBe('1.1.0');

    const projManifest = JSON.parse(
      fs.readFileSync(path.join(tempDir, 'project.manifest.json'), 'utf8'),
    ) as { moduleVersions: Record<string, string> };
    expect(projManifest.moduleVersions['users']).toBe('1.1.0');

    const pkg = JSON.parse(fs.readFileSync(path.join(tempDir, 'package.json'), 'utf8')) as {
      dependencies: Record<string, string>;
    };
    expect(pkg.dependencies['typeorm']).toBe('^0.3.20');
  });

  it('rejects incompatible module upgrade on applyUpgrade', async () => {
    await expect(
      service.applyUpgrade({
        targetType: 'MODULE',
        targetName: 'users',
        toVersion: '2.0.0',
        backendRoot: tempDir,
      }),
    ).rejects.toThrow();
  });
});

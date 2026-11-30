import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from '@jest/globals';
import { ManifestService } from '@apps/cli/services/manifest.service.js';
import { ProjectScaffolderService } from '@apps/cli/services/project-scaffolder.service.js';
import { selectRuntimeFeatureModules } from '@apps/runtime-module.registry.js';

describe('ProjectScaffolderService & Selective Runtime Modules', () => {
  const createdDirs: string[] = [];

  afterEach(async () => {
    for (const dir of createdDirs.splice(0)) {
      await fs.rm(dir, { recursive: true, force: true });
    }
  });

  it('lists standard Core CLI project presets (minimal, admin-sample, pilot, full)', () => {
    const manifestService = new ManifestService();
    const scaffolder = new ProjectScaffolderService(manifestService);
    const presets = scaffolder.listPresets().map((p) => p.name);

    expect(presets).toEqual(['minimal', 'admin-sample', 'pilot', 'full']);
  });

  it('scaffolds an admin-sample project with foundation + shared services + internal-requests', async () => {
    const tmpRoot = await fs.mkdtemp(path.join(os.tmpdir(), 'core-cli-project-'));
    createdDirs.push(tmpRoot);
    const outDir = path.join(tmpRoot, 'sample-admin');

    const manifestService = new ManifestService();
    const scaffolder = new ProjectScaffolderService(manifestService);
    const result = await scaffolder.scaffoldProject({
      name: 'sample-admin',
      preset: 'admin-sample',
      outDir,
    });

    expect(result.projectCode).toBe('sample-admin');
    expect(result.unknownModules).toEqual([]);
    expect(result.enabledModules).toEqual(
      expect.arrayContaining([
        'auth',
        'users',
        'roles',
        'permissions',
        'audit',
        'files',
        'notifications',
        'imports',
        'exports',
        'internal-requests',
      ]),
    );
    expect(result.createdFiles).toEqual(
      expect.arrayContaining([
        'project.manifest.json',
        '.env.example',
        'pilot.config.json',
        'docker-compose.pilot.yml',
        'README.md',
      ]),
    );

    const manifestRaw = await fs.readFile(path.join(outDir, 'project.manifest.json'), 'utf8');
    const manifest = JSON.parse(manifestRaw) as {
      name: string;
      coreVersion: string;
      enabledModules: string[];
    };
    expect(manifest.name).toBe('sample-admin');
    expect(manifest.coreVersion).toBe('1.0.0');
    expect(manifest.enabledModules).toContain('internal-requests');
  });

  it('resolves transitive module dependencies via ManifestService.resolveDependencyClosure', async () => {
    const manifestService = new ManifestService();
    const closure = await manifestService.resolveDependencyClosure(['internal-requests']);

    expect(closure.unknown).toEqual([]);
    expect(closure.resolved).toEqual(
      expect.arrayContaining([
        'users',
        'roles',
        'organizations',
        'audit',
        'files',
        'notifications',
        'imports',
        'exports',
        'internal-requests',
      ]),
    );
  });

  it('selects smaller module sets for minimal profile compared to full runtime', () => {
    const minimal = selectRuntimeFeatureModules('api', [
      'health',
      'auth',
      'users',
      'roles',
      'audit',
    ]);
    const full = selectRuntimeFeatureModules('api', null);

    expect(minimal.loadedNames).toEqual(
      expect.arrayContaining(['health', 'auth', 'users', 'roles', 'audit']),
    );
    expect(minimal.loadedNames.length).toBe(5);
    expect(full.loadedNames.length).toBeGreaterThan(minimal.loadedNames.length * 4);
    expect(full.loadedNames).toContain('internal-requests');
  });
});

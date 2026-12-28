import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from '@jest/globals';
import { ManifestService } from '@apps/cli/services/manifest.service.js';
import {
  ProjectScaffolderService,
  type ProjectPresetName,
} from '@apps/cli/services/project-scaffolder.service.js';
import { loadRuntimeFeatureModulesAsync } from '@apps/runtime-module.loaders.js';
// Jest không nạp song song được nhiều module chưa từng nạp, nên nạp sẵn tất cả tại đây
import '@apps/api/api.module.js';

describe('ProjectScaffolderService & Selective Runtime Modules', () => {
  const createdDirs: string[] = [];

  /** Tạo thử một dự án theo preset rồi đọc lại các file đã sinh ra */
  async function scaffoldAndRead(preset: ProjectPresetName) {
    const outDir = await fs.mkdtemp(path.join(os.tmpdir(), 'core-cli-project-'));
    createdDirs.push(outDir);
    const { enabledModules } = await new ProjectScaffolderService(
      new ManifestService(),
    ).scaffoldProject({ name: 'my-shop', preset, outDir, force: true });
    const read = (name: string) => fs.readFile(path.join(outDir, name), 'utf8');
    return {
      enabledModules,
      env: await read('.env.example'),
      compose: await read('docker-compose.pilot.yml'),
      readme: await read('README.md'),
    };
  }

  afterEach(async () => {
    for (const dir of createdDirs.splice(0)) {
      await fs.rm(dir, { recursive: true, force: true });
    }
  });

  it('lists standard Core CLI project presets', () => {
    const manifestService = new ManifestService();
    const scaffolder = new ProjectScaffolderService(manifestService);
    const presets = scaffolder.listPresets().map((p) => p.name);

    expect(presets).toEqual(['minimal', 'web', 'web-worker', 'admin-sample', 'pilot', 'full']);
  });

  it('preset web: file sinh ra chỉ chạy API + database, không Redis và không worker', async () => {
    const files = await scaffoldAndRead('web');

    expect(files.env).toContain('\nCOMPOSE_PROFILES=frontend\n');
    for (const flag of [
      'REDIS_ENABLED',
      'QUEUE_ENABLED',
      'METRICS_ENABLED',
      'TRACING_ENABLED',
      'RUNTIME_AGENT_ENABLED',
      'LOG_STREAM_ENABLED',
    ]) {
      expect(files.env).toContain(`\n${flag}=false\n`);
      expect(files.compose).toContain(`      ${flag}: 'false'\n`);
    }
    expect(files.env).not.toContain('REDIS_HOST');
    expect(files.compose).not.toMatch(/^ {2}(worker|scheduler):$/m);
    expect(files.compose).toContain('--profile frontend up -d');
    expect(files.readme).not.toContain('start:worker');
    expect(files.enabledModules).toEqual(expect.arrayContaining(['payments', 'files', 'search']));
    expect(files.enabledModules).not.toContain('outbox');
  });

  it('preset web-worker: bật Redis, hàng đợi, worker và scheduler', async () => {
    const files = await scaffoldAndRead('web-worker');

    expect(files.env).toContain('\nCOMPOSE_PROFILES=worker,frontend\n');
    expect(files.env).toContain('\nREDIS_ENABLED=true\nQUEUE_ENABLED=true\n');
    expect(files.compose).toMatch(/^ {2}worker:$/m);
    expect(files.compose).toMatch(/^ {2}scheduler:$/m);
    expect(files.enabledModules).toEqual(
      expect.arrayContaining(['outbox', 'webhooks', 'imports', 'exports']),
    );
  });

  it('file compose đưa manifest vào đúng chỗ mà CORE_PROJECT_MANIFEST_PATH trỏ tới', async () => {
    const { compose } = await scaffoldAndRead('web');

    const pathInEnv = /CORE_PROJECT_MANIFEST_PATH: (\S+)/.exec(compose)?.[1];
    expect(pathInEnv).toBeDefined();
    expect(compose).toContain(`project.manifest.json:${pathInEnv}:ro`);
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
      expect.arrayContaining(['users', 'roles', 'organizations', 'internal-requests']),
    );
    // Đính kèm file, thông báo, nhập xuất là phụ thuộc tùy chọn nên không bị kéo theo
    expect(closure.resolved).not.toContain('imports');
  });

  it('selects smaller module sets for minimal profile compared to full runtime', async () => {
    const minimal = await loadRuntimeFeatureModulesAsync('api', [
      'health',
      'auth',
      'users',
      'roles',
      'audit',
    ]);
    const full = await loadRuntimeFeatureModulesAsync('api', null);

    expect(minimal.loadedNames).toEqual(
      expect.arrayContaining(['health', 'auth', 'users', 'roles', 'audit']),
    );
    expect(minimal.loadedNames.length).toBe(5);
    expect(full.loadedNames.length).toBeGreaterThan(minimal.loadedNames.length * 4);
    expect(full.loadedNames).toContain('internal-requests');
  });
});

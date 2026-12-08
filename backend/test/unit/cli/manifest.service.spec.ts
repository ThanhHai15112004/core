import { describe, it, expect, beforeEach, afterEach } from '@jest/globals';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { ManifestService } from '../../../src/apps/cli/services/manifest.service.js';

describe('ManifestService', () => {
  const service = new ManifestService();
  let tmpDir: string;

  beforeEach(async () => {
    tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'core-manifest-test-'));
  });

  afterEach(async () => {
    await fs.rm(tmpDir, { recursive: true, force: true });
  });

  /** Kiểm thử việc tìm đường dẫn gốc backend và đọc tệp project.manifest.json */
  it('locates backend root and reads project manifest', async () => {
    const root = service.getBackendRoot();
    expect(root).toBeDefined();

    const manifest = await service.loadProjectManifest();
    expect(manifest.name).toBe('core-backend');
    expect(manifest.enabledModules).toBeInstanceOf(Array);
    expect(manifest.enabledModules.length).toBeGreaterThan(0);
  });

  /** Kiểm thử việc tự động quét phát hiện tất cả các module và nạp module manifest */
  it('discovers modules and loads their manifests', async () => {
    const modules = await service.discoverAllModules();
    expect(modules.length).toBeGreaterThan(0);

    const healthModule = modules.find((m) => m.name === 'health');
    expect(healthModule).toBeDefined();
    expect(healthModule?.type).toBe('core');
    expect(healthModule?.isEnabled).toBe(true);
    expect(healthModule?.manifest.name).toBe('health');
  });

  /** Kiểm thử tắt/bật module trong project.manifest.json kèm bảo vệ locked core & dependents */
  it('disables non-core modules with dependency checks and cascade option', async () => {
    const manifestFile = path.join(tmpDir, 'project.manifest.json');
    await fs.writeFile(
      manifestFile,
      JSON.stringify({
        name: 'test-app',
        version: '1.0.0',
        coreVersion: '1.0.0',
        enabledModules: [
          'health',
          'auth',
          'users',
          'roles',
          'permissions',
          'settings',
          'workflows',
          'approvals',
        ],
      }),
    );

    const originalGetRoot = service.getBackendRoot.bind(service);
    service.getBackendRoot = () => tmpDir;
    const realDiscover = service.discoverAllModules.bind(service);
    service.discoverAllModules = async () => {
      service.getBackendRoot = originalGetRoot;
      const all = await realDiscover();
      service.getBackendRoot = () => tmpDir;
      const proj = await service.loadProjectManifest();
      const set = new Set(proj.enabledModules);
      return all.map((m) => ({ ...m, isEnabled: set.has(m.name) }));
    };

    try {
      const lockedRes = await service.disableModule('auth');
      expect(lockedRes.success).toBe(false);

      const blockedRes = await service.disableModule('approvals');
      expect(blockedRes.success).toBe(false);
      expect(blockedRes.activeDependents).toContain('workflows');

      const cascadeRes = await service.disableModule('approvals', { cascade: true });
      expect(cascadeRes.success).toBe(true);
      expect(cascadeRes.removedModules).toEqual(expect.arrayContaining(['workflows', 'approvals']));

      const updated = await service.loadProjectManifest();
      expect(updated.enabledModules).not.toContain('workflows');
      expect(updated.enabledModules).not.toContain('approvals');
    } finally {
      service.getBackendRoot = originalGetRoot;
      service.discoverAllModules = realDiscover;
    }
  });
});

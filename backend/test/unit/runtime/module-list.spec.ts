import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from '@jest/globals';
import type { DynamicModule, Type } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { ApiModule } from '@apps/api/api.module.js';
import { WorkerModule } from '@apps/worker/worker.module.js';
import {
  API_FEATURE_MODULE_LOADERS,
  WORKER_FEATURE_MODULE_LOADERS,
  resolveSelectiveModuleConfig,
} from '@apps/runtime-module.loaders.js';
import { SelectiveApiModule } from '@apps/api/selective-api.module.js';
import { WORKER_INFRASTRUCTURE_IMPORTS } from '@apps/worker/worker-infra.constants.js';
import { SystemOpsModule } from '@modules/system-ops/index.js';
import { SystemOverviewService } from '@modules/system-ops/services/system-overview.service.js';
import { REDIS_CLIENT_FACTORY } from '@packages/redis/index.js';
import {
  LOCKED_CORE_MODULES,
  MODULE_INFRA_REQUIREMENTS,
  addRequiredModules,
  defaultModuleStateRegistry,
  discoverInstalledModules,
  scanModuleManifests,
} from '@packages/kernel/index.js';
import { mockRedisFactory } from '../../concerns/test-app.concern.js';

/** Lấy lớp module, dù được khai báo dạng tĩnh hay dạng động */
function moduleClassOf(item: Type<unknown> | DynamicModule): Type<unknown> {
  return 'module' in item ? item.module : item;
}

/** Gom mọi lớp module nằm trong một module, tính cả module lồng bên trong */
function collectModuleClasses(root: Type<unknown> | DynamicModule): Set<Type<unknown>> {
  const found = new Set<Type<unknown>>();
  const visit = (item: Type<unknown> | DynamicModule | undefined): void => {
    if (!item) return;
    const moduleClass = moduleClassOf(item);
    const dynamicImports = 'module' in item ? (item.imports ?? []) : [];
    if (found.has(moduleClass) && dynamicImports.length === 0) return;
    found.add(moduleClass);
    const staticImports = (Reflect.getMetadata('imports', moduleClass) ?? []) as unknown[];
    for (const child of [...staticImports, ...dynamicImports]) {
      visit(child as Type<unknown> | DynamicModule);
    }
  };
  visit(root);
  return found;
}

describe('Danh sách module của dự án', () => {
  let folder: string;

  beforeAll(() => {
    folder = fs.mkdtempSync(path.join(os.tmpdir(), 'core-module-list-'));
  });

  afterAll(() => {
    fs.rmSync(folder, { recursive: true, force: true });
  });

  /** Ghi một file manifest tạm rồi trả về đường dẫn */
  function writeManifest(content: string): string {
    const filePath = path.join(folder, `${Math.random().toString(36).slice(2)}.json`);
    fs.writeFileSync(filePath, content);
    return filePath;
  }

  it('module nào trong source cũng chọn được và có mặt khi API nạp đủ', async () => {
    const names = scanModuleManifests().map((entry) => entry.moduleName);
    expect(names.filter((name) => !(name in API_FEATURE_MODULE_LOADERS))).toEqual([]);

    const loadedByApi = collectModuleClasses(ApiModule);
    for (const [name, load] of Object.entries(API_FEATURE_MODULE_LOADERS)) {
      const isLoaded = loadedByApi.has(moduleClassOf(await load()));
      expect({ name, isLoaded }).toEqual({ name, isLoaded: true });
    }
  });

  it('hai danh sách module của worker (nạp đủ và nạp chọn lọc) khớp nhau', async () => {
    const loadedByLoaders = await Promise.all(
      Object.values(WORKER_FEATURE_MODULE_LOADERS).map(async (load) => moduleClassOf(await load())),
    );
    const infrastructure: readonly unknown[] = WORKER_INFRASTRUCTURE_IMPORTS;
    const listedInWorker = (Reflect.getMetadata('imports', WorkerModule) as Type<unknown>[]).filter(
      (item) => !infrastructure.includes(item),
    );
    const namesOf = (classes: readonly Type<unknown>[]) => classes.map((item) => item.name).sort();

    expect(namesOf(listedInWorker)).toEqual(namesOf(loadedByLoaders));
  });

  it('worker tự khai báo các module mà việc nền cần, không trông chờ module khác kéo theo', () => {
    expect(Object.keys(WORKER_FEATURE_MODULE_LOADERS)).toEqual(
      expect.arrayContaining([
        'codes',
        'feature-flags',
        'incidents-ops',
        'federated-identity',
        'identity-provisioning',
      ]),
    );
  });

  it('tự thêm module lõi và module được module khác cần', () => {
    const { active, enabledModuleNames } = resolveSelectiveModuleConfig({
      enabledModules: 'payments',
    });

    expect(active).toBe(true);
    expect(enabledModuleNames).toEqual(
      expect.arrayContaining(['payments', ...LOCKED_CORE_MODULES]),
    );
    const manifests = scanModuleManifests();
    // Manifest còn ghi cả tên package (database, redis...), chỉ xét tên module
    const moduleNames = new Set(manifests.map((entry) => entry.moduleName));
    const stillMissing = manifests
      .filter((entry) => enabledModuleNames.includes(entry.moduleName))
      .flatMap((entry) => entry.raw.dependencies ?? [])
      .filter((name) => moduleNames.has(name) && !enabledModuleNames.includes(name));
    expect(stillMissing).toEqual([]);
  });

  it('module tự sinh mã thì bắt buộc có sequences, để mã không bị trùng sau khi khởi động lại', () => {
    const generatesCodes = (manifestPath: string) =>
      fs
        .readdirSync(path.dirname(manifestPath), { recursive: true, encoding: 'utf8' })
        .filter((file) => file.endsWith('.ts'))
        .some((file) =>
          fs
            .readFileSync(path.join(path.dirname(manifestPath), file), 'utf8')
            .includes('.nextCode('),
        );
    const modulesWithCodes = scanModuleManifests().filter(
      (entry) => entry.moduleName !== 'sequences' && generatesCodes(entry.manifestPath),
    );

    expect(modulesWithCodes.length).toBeGreaterThan(0);
    const missingSequences = modulesWithCodes
      .filter((entry) => !entry.raw.dependencies?.includes('sequences'))
      .map((entry) => entry.moduleName);
    expect(missingSequences).toEqual([]);
  });

  it('tên module không có thật thì dừng và chỉ ra tên sai', () => {
    expect(() => resolveSelectiveModuleConfig({ enabledModules: 'auth,paymentz' })).toThrow(
      /Không có module nào tên: paymentz .*CORE_ENABLED_MODULES/,
    );
  });

  it('đường dẫn manifest không có thật thì dừng, không âm thầm nạp đủ mọi module', () => {
    const missingPath = path.join(folder, 'khong-co.json');
    expect(() => resolveSelectiveModuleConfig({ manifestPath: missingPath })).toThrow(
      /Không tìm thấy file manifest .*CORE_PROJECT_MANIFEST_PATH/,
    );
  });

  it.each([
    ['không phải JSON', '{ enabledModules'],
    ['thiếu danh sách module', '{"name":"shop","version":"1.0.0","coreVersion":"1.0.0"}'],
  ])('manifest %s thì dừng và báo file không hợp lệ', (_case, content) => {
    const manifestPath = writeManifest(content);
    expect(() => resolveSelectiveModuleConfig({ manifestPath })).toThrow(/không hợp lệ/);
  });

  it('không nạp module giám sát nào mà dự án không chọn', () => {
    const loadedNames = (enabled?: readonly string[]) =>
      (SystemOpsModule.forEnabledModules(enabled).imports ?? []).map(
        (item) => (item as Type<unknown>).name,
      );

    expect(loadedNames()).toEqual(expect.arrayContaining(['RuntimesModule', 'BackupOpsModule']));
    const onlyRuntimes = loadedNames(['system-ops', 'runtimes']);
    expect(onlyRuntimes).toContain('RuntimesModule');
    expect(onlyRuntimes).not.toContain('BackupOpsModule');
    expect(onlyRuntimes).not.toContain('TrafficModule');
  });

  it('trang tổng quan vẫn chạy khi chỉ cài system-ops, không có module giám sát nào', async () => {
    const { enabledModuleNames } = resolveSelectiveModuleConfig({ enabledModules: 'system-ops' });
    const { dynamicModule } = await SelectiveApiModule.registerAsync(enabledModuleNames);
    const app = await Test.createTestingModule({ imports: [dynamicModule] })
      .overrideProvider(REDIS_CLIENT_FACTORY)
      .useValue(mockRedisFactory)
      .compile();

    const overview = await app.get(SystemOverviewService, { strict: false }).getOverview();
    expect(overview.healthMap.length).toBeGreaterThan(0);

    await app.close();
    defaultModuleStateRegistry.resetForTest();
  }, 30_000);

  it('module đã cài được tính theo đúng lựa chọn của dự án', () => {
    const installed = discoverInstalledModules({ enabledModules: 'payments' });
    expect(installed).toEqual(expect.arrayContaining(addRequiredModules(['payments'])));
    expect(installed).not.toContain('backup-ops');
  });

  it('webhook gửi đi và nhận về đều cần hàng đợi', () => {
    expect(MODULE_INFRA_REQUIREMENTS['webhooks']).toEqual(['queue']);
    expect(MODULE_INFRA_REQUIREMENTS['inbound-webhooks']).toEqual(['queue']);
  });

  describe('file manifest mặc định ở thư mục chạy', () => {
    const savedEnv = process.env['NODE_ENV'];
    const savedFolder = process.cwd();
    const allModules = Object.keys(API_FEATURE_MODULE_LOADERS);

    beforeAll(() => {
      fs.mkdirSync(path.join(folder, 'src'));
      fs.symlinkSync(
        path.join(savedFolder, 'src/modules'),
        path.join(folder, 'src/modules'),
        'junction',
      );
      process.chdir(folder);
      process.env['NODE_ENV'] = 'development';
    });

    afterAll(() => {
      process.chdir(savedFolder);
      process.env['NODE_ENV'] = savedEnv;
      fs.unlinkSync(path.join(folder, 'src/modules'));
    });

    /** Ghi file manifest mặc định với danh sách module cho trước */
    function writeDefaultManifest(enabledModules: string[]): void {
      fs.writeFileSync(
        path.join(folder, 'project.manifest.json'),
        JSON.stringify({ name: 'shop', version: '1.0.0', coreVersion: '1.0.0', enabledModules }),
      );
    }

    it('đủ mọi module thì nạp như bình thường', () => {
      writeDefaultManifest(allModules);
      expect(resolveSelectiveModuleConfig().active).toBe(false);
    });

    it('module mới tạo chưa bật trong manifest thì vẫn nạp đủ như trước', () => {
      const newModuleFolder = path.join(folder, 'src/project-modules/products');
      fs.mkdirSync(newModuleFolder, { recursive: true });
      fs.writeFileSync(path.join(newModuleFolder, 'module.manifest.json'), '{"name":"products"}');
      writeDefaultManifest(allModules);

      expect(resolveSelectiveModuleConfig().active).toBe(false);
      fs.rmSync(newModuleFolder, { recursive: true });
    });

    it('chỉ thiếu một module giám sát cũng chuyển sang nạp chọn lọc', () => {
      writeDefaultManifest(allModules.filter((name) => name !== 'metrics-ops'));

      const resolved = resolveSelectiveModuleConfig();
      expect(resolved.active).toBe(true);
      expect(resolved.enabledModuleNames).not.toContain('metrics-ops');
    });
  });
});

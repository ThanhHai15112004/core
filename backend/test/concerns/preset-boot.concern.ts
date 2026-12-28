import type { DynamicModule } from '@nestjs/common';
import { ModulesContainer } from '@nestjs/core';
import { Test } from '@nestjs/testing';
import {
  PROJECT_PRESETS,
  type ProjectPresetName,
} from '@apps/cli/services/project-scaffolder.service.js';

/** Đặt cờ hạ tầng của preset; phải gọi trước lần nạp module đầu tiên vì vài module đọc cờ lúc được nạp */
export function applyPresetFlags(presetName: ProjectPresetName): void {
  Object.assign(process.env, PROJECT_PRESETS[presetName].infraFlags);
}

/** Khởi tạo API hoặc worker theo đúng danh sách module của preset, trả về tên các module NestJS đã nạp */
export async function buildPreset(
  runtime: 'api' | 'worker',
  presetName: ProjectPresetName,
): Promise<string[]> {
  const { modules, includeSampleModule } = PROJECT_PRESETS[presetName];
  return buildWithModules(runtime, [
    ...modules,
    ...(includeSampleModule ? ['internal-requests'] : []),
  ]);
}

/** Khởi tạo API hoặc worker chỉ với các module được chọn (và module bắt buộc đi kèm) */
export async function buildWithModules(
  runtime: 'api' | 'worker',
  chosenModules: readonly string[],
): Promise<string[]> {
  // Jest không nạp song song được nhiều module chưa từng nạp, nên nạp sẵn bản đầy đủ
  await (runtime === 'api'
    ? import('@apps/api/api.module.js')
    : import('@apps/worker/worker.module.js'));
  const { resolveSelectiveModuleConfig } = await import('@apps/runtime-module.loaders.js');
  const { enabledModuleNames } = resolveSelectiveModuleConfig({
    enabledModules: chosenModules.join(','),
  });

  return compileAndListModules(await loadRootModule(runtime, enabledModuleNames));
}

/** Tạo module gốc chỉ gồm các module được chọn */
async function loadRootModule(
  runtime: 'api' | 'worker',
  enabledModuleNames: readonly string[],
): Promise<DynamicModule> {
  if (runtime === 'api') {
    const { SelectiveApiModule } = await import('@apps/api/selective-api.module.js');
    return (await SelectiveApiModule.registerAsync(enabledModuleNames)).dynamicModule;
  }
  const { SelectiveWorkerModule } = await import('@apps/worker/selective-worker.module.js');
  return (await SelectiveWorkerModule.registerAsync(enabledModuleNames)).dynamicModule;
}

/** Cho NestJS dựng thật với Redis giả; thiếu provider nào thì báo lỗi ngay ở đây */
async function compileAndListModules(rootModule: DynamicModule): Promise<string[]> {
  const { REDIS_CLIENT_FACTORY } = await import('@packages/redis/index.js');
  const { mockRedisFactory } = await import('./test-app.concern.js');
  const app = await Test.createTestingModule({ imports: [rootModule] })
    .overrideProvider(REDIS_CLIENT_FACTORY)
    .useValue(mockRedisFactory)
    .compile();
  const names = [...app.get(ModulesContainer).values()].map((module) => module.name);
  await app.close();
  return names;
}

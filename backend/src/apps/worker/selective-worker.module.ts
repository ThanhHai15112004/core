import { type DynamicModule, Module } from '@nestjs/common';
import { defaultModuleStateRegistry } from '@packages/kernel/index.js';
import { loadRuntimeFeatureModulesAsync } from '../runtime-module.loaders.js';
import {
  WORKER_INFRASTRUCTURE_IMPORTS,
  WORKER_PROCESSORS,
  WORKER_PROVIDERS,
} from './worker-infra.constants.js';

/**
 * Host module động cho phép Worker runtime chỉ nạp các module được bật trong `project.manifest.json`
 * qua dynamic `await import(...)`.
 */
@Module({})
export class SelectiveWorkerModule {
  public static async registerAsync(
    enabledModules?: readonly string[] | null,
  ): Promise<{ readonly dynamicModule: DynamicModule; readonly loadedNames: readonly string[] }> {
    const { modules, loadedNames } = await loadRuntimeFeatureModulesAsync('worker', enabledModules);
    // Tính cả module chỉ chạy ở API (vd: approvals), để worker không bỏ qua job của chúng
    defaultModuleStateRegistry.setBootEnabledModules(enabledModules ?? loadedNames);
    return {
      dynamicModule: {
        module: SelectiveWorkerModule,
        imports: [...WORKER_INFRASTRUCTURE_IMPORTS, ...modules],
        providers: WORKER_PROVIDERS,
        exports: [...WORKER_PROCESSORS],
      },
      loadedNames,
    };
  }
}

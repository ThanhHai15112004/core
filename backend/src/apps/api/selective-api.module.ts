import { type DynamicModule, Module } from '@nestjs/common';
import { defaultModuleStateRegistry } from '@packages/kernel/index.js';
import { loadRuntimeFeatureModulesAsync } from '../runtime-module.loaders.js';
import { API_GLOBAL_PROVIDERS, API_INFRASTRUCTURE_IMPORTS } from './api-infra.constants.js';

/**
 * Host module động cho phép khởi chạy API runtime chỉ với các module được khai báo trong
 * `project.manifest.json` hoặc `CORE_ENABLED_MODULES` qua dynamic `await import(...)`.
 */
@Module({})
export class SelectiveApiModule {
  public static async registerAsync(
    enabledModules?: readonly string[] | null,
  ): Promise<{ readonly dynamicModule: DynamicModule; readonly loadedNames: readonly string[] }> {
    const { modules, loadedNames } = await loadRuntimeFeatureModulesAsync('api', enabledModules);
    const bootNames = new Set(loadedNames);
    if (enabledModules) {
      for (const name of enabledModules) {
        const norm = name.trim().toLowerCase();
        if (norm) bootNames.add(norm);
      }
    }
    defaultModuleStateRegistry.setBootEnabledModules([...bootNames]);
    return {
      dynamicModule: {
        module: SelectiveApiModule,
        imports: [...API_INFRASTRUCTURE_IMPORTS, ...modules],
        providers: API_GLOBAL_PROVIDERS,
      },
      loadedNames,
    };
  }
}

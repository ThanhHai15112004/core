import { type DynamicModule, Module } from '@nestjs/common';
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

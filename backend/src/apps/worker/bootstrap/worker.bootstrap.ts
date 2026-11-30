import { NestFactory } from '@nestjs/core';
import { Logger } from '@nestjs/common';
import { CoreConfigService } from '@packages/config/index.js';
import { PinoNestLogger } from '@packages/logging/index.js';
import { RuntimeAgentService, installGracefulShutdown } from '@packages/runtime/index.js';
import { SelectiveWorkerModule, WorkerModule } from '../worker.module.js';
import {
  resolveSelectiveModuleConfig,
  selectRuntimeFeatureModules,
} from '../../runtime-module.registry.js';

/** Khởi tạo ApplicationContext và khởi chạy Background Worker runtime */
export async function bootstrapWorker(): Promise<void> {
  const logger = new Logger('WorkerBootstrap');
  const selective = resolveSelectiveModuleConfig();
  const rootModule = selective.active
    ? SelectiveWorkerModule.register(selective.enabledModuleNames)
    : WorkerModule;
  const app = await NestFactory.createApplicationContext(rootModule, { bufferLogs: true });
  app.useLogger(app.get(PinoNestLogger));
  if (selective.active) {
    const { loadedNames } = selectRuntimeFeatureModules('worker', selective.enabledModuleNames);
    logger.log(
      `Selective Worker boot active (source=${selective.source}, loadedModules=${loadedNames.length}): ${loadedNames.join(', ')}`,
    );
  }

  const configService = app.get(CoreConfigService);
  const agent = app.get(RuntimeAgentService);
  agent.installCrashHandlers();

  if (!configService.isTest) {
    installGracefulShutdown({
      app,
      agent,
      logger,
      drainDelayMs: 0,
      gracefulTimeoutMs: configService.runtime.gracefulTimeoutMs,
    });
  } else {
    app.enableShutdownHooks();
  }

  logger.log('Background Worker started, consuming queue jobs');
}

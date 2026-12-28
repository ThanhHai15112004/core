import { NestFactory } from '@nestjs/core';
import { Logger } from '@nestjs/common';
import { CoreConfigService, messagingConfig } from '@packages/config/index.js';
import { PinoNestLogger } from '@packages/logging/index.js';
import { RuntimeAgentService, installGracefulShutdown } from '@packages/runtime/index.js';
import { resolveSelectiveModuleConfig } from '../../runtime-module.loaders.js';

/** Khởi tạo ApplicationContext và khởi chạy Background Worker runtime */
export async function bootstrapWorker(): Promise<void> {
  const logger = new Logger('WorkerBootstrap');
  // Không có hàng đợi thì worker không có việc: không nạp gì cả, để process tự thoát với mã 0
  if (!messagingConfig().enabled) {
    logger.warn(
      'Worker không chạy vì hàng đợi đang tắt (QUEUE_ENABLED=false hoặc REDIS_ENABLED=false). Dự án không dùng worker thì bỏ profile "worker" khỏi COMPOSE_PROFILES.',
    );
    return;
  }

  const selective = resolveSelectiveModuleConfig();
  let loadedSelectiveNames: readonly string[] = [];
  const rootModule = selective.active
    ? await (async () => {
        const { SelectiveWorkerModule } = await import('../selective-worker.module.js');
        const resolved = await SelectiveWorkerModule.registerAsync(selective.enabledModuleNames);
        loadedSelectiveNames = resolved.loadedNames;
        return resolved.dynamicModule;
      })()
    : (await import('../worker.module.js')).WorkerModule;
  const app = await NestFactory.createApplicationContext(rootModule, { bufferLogs: true });
  app.useLogger(app.get(PinoNestLogger));
  if (selective.active) {
    logger.log(
      `Selective Worker boot active (source=${selective.source}, loadedModules=${loadedSelectiveNames.length}): ${loadedSelectiveNames.join(', ')}`,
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

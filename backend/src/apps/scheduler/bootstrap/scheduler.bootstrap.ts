import { NestFactory } from '@nestjs/core';
import { Logger } from '@nestjs/common';
import { CoreConfigService } from '@packages/config/index.js';
import { defaultModuleStateRegistry } from '@packages/kernel/index.js';
import { PinoNestLogger } from '@packages/logging/index.js';
import { RuntimeAgentService, installGracefulShutdown } from '@packages/runtime/index.js';
import { resolveSelectiveModuleConfig } from '../../runtime-module.loaders.js';
import { SchedulerModule } from '../scheduler.module.js';

/** Khởi tạo ApplicationContext và khởi chạy BullMQ Scheduler runtime */
export async function bootstrapScheduler(): Promise<void> {
  const logger = new Logger('SchedulerBootstrap');
  // Dự án chỉ cài một số module thì scheduler cũng chỉ đặt lịch cho các module đó.
  const selective = resolveSelectiveModuleConfig();
  if (selective.active) {
    defaultModuleStateRegistry.setBootEnabledModules(selective.enabledModuleNames);
  }
  const app = await NestFactory.createApplicationContext(SchedulerModule, { bufferLogs: true });
  app.useLogger(app.get(PinoNestLogger));

  const configService = app.get(CoreConfigService);
  if (!configService.messaging.enabled) {
    logger.warn('QUEUE_ENABLED=false or REDIS_ENABLED=false — Scheduler running in idle mode');
  }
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

  logger.log('Cron Scheduler started');
}

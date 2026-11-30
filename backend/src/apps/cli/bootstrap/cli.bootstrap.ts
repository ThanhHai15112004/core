import { NestFactory } from '@nestjs/core';
import { Logger } from '@nestjs/common';
import { DatabaseConnectionService } from '@packages/database/index.js';
import { PinoNestLogger } from '@packages/logging/index.js';
import { RedisService } from '@packages/redis/index.js';
import { CliHistoryService } from '@packages/runtime/index.js';
import { CliModule } from '../cli.module.js';
import { CliDispatcherService } from '../dispatcher/cli-dispatcher.service.js';

const REDIS_READY_TIMEOUT_MS = 2000;
const DB_READY_TIMEOUT_MS = 5000;

/** Khởi tạo ngữ cảnh NestJS CLI, cấu hình logger, nạp dispatcher và thực thi lệnh */
export async function bootstrapCli(args: string[] = process.argv.slice(2)): Promise<void> {
  const logger = new Logger('CliBootstrap');
  const commandName = args[0] ?? 'help';

  // Với các lệnh offline như help, arch:check, openapi:check, module:create, không cần đợi Redis/Database
  const isOfflineFriendly = [
    'help',
    '--help',
    '-h',
    'arch:check',
    'architecture:check',
    'governance:check',
    'governance:owners',
    'openapi:check',
    'openapi:export',
    'module:create',
    'module:list',
    'module:add',
    'project:presets',
    'project:init',
    'benchmark:runtime',
  ].includes(commandName);

  if (isOfflineFriendly) {
    process.env['DB_ENABLED'] = 'false';
  }

  const app = await NestFactory.createApplicationContext(CliModule, { bufferLogs: true });
  app.useLogger(app.get(PinoNestLogger));
  await app.init();

  const dispatcher = app.get(CliDispatcherService);
  const history = app.get(CliHistoryService);

  if (!isOfflineFriendly) {
    await Promise.all([
      waitForRedis(app.get(RedisService)),
      waitForDatabase(app.get(DatabaseConnectionService)),
    ]);
  }

  try {
    await history.track(commandName, args.slice(1), () => dispatcher.dispatch(args));
  } catch (error) {
    logger.error(`CLI execution failed: ${error instanceof Error ? error.message : String(error)}`);
    process.exitCode = 1;
  } finally {
    await Promise.race([app.close(), new Promise((resolve) => setTimeout(resolve, 1000))]);
  }
}

/** CLI chạy ngắn: đợi Redis sẵn sàng một chút để lịch sử lệnh được ghi lại nếu Redis khả dụng. */
async function waitForRedis(redis: RedisService): Promise<void> {
  const deadline = Date.now() + REDIS_READY_TIMEOUT_MS;
  while (!redis.isReady() && Date.now() < deadline) {
    await new Promise((r) => setTimeout(r, 100));
  }
}

/** Đợi DatabaseConnectionService hoàn tất lần initialize() đầu tiên (nạp xong entities & migrations). */
async function waitForDatabase(db: DatabaseConnectionService): Promise<void> {
  const deadline = Date.now() + DB_READY_TIMEOUT_MS;
  while (db.getStatus().state === 'connecting' && Date.now() < deadline) {
    await new Promise((r) => setTimeout(r, 50));
  }
}

import { KernelModule } from '@packages/kernel/index.js';
import { ConfigModule } from '@packages/config/index.js';
import { LoggingModule } from '@packages/logging/index.js';
import { SecurityModule } from '@packages/security/index.js';
import { I18nModule } from '@packages/i18n/index.js';
import { DatabaseModule } from '@packages/database/index.js';
import { MessagingModule } from '@packages/messaging/index.js';
import { QueueModule } from '@packages/queue/index.js';
import { CacheModule } from '@packages/cache/index.js';
import { StorageModule } from '@packages/storage/index.js';
import { HttpClientModule } from '@packages/http-client/index.js';
import { RedisModule } from '@packages/redis/index.js';
import { RuntimeAgentModule } from '@packages/runtime/index.js';
import { MetricsModule } from '@packages/metrics/index.js';
import { TracingModule } from '@packages/tracing/index.js';
import { SettingsModule } from '@modules/settings/index.js';
import { SystemProcessor } from './processors/system/system.processor.js';
import { CriticalProcessor } from './processors/critical/critical.processor.js';
import { NotificationsProcessor } from './processors/notifications/notifications.processor.js';
import { HeavyJobProcessor } from './processors/heavy/heavy-job.processor.js';
import { WorkerRuntimeContributor } from './runtime/worker-runtime.contributor.js';
import { OutboxRelayRunner } from './runtime/outbox-relay.runner.js';

export const WORKER_PROCESSORS = [
  SystemProcessor,
  CriticalProcessor,
  NotificationsProcessor,
  HeavyJobProcessor,
];

export const WORKER_INFRASTRUCTURE_IMPORTS = [
  KernelModule,
  ConfigModule,
  RedisModule,
  RuntimeAgentModule.forRuntime({ id: 'worker', kind: 'long-running' }),
  MetricsModule.forRuntime({ runtime: 'worker', port: 9101 }),
  I18nModule,
  TracingModule.forRuntime({ runtime: 'worker' }),
  LoggingModule.forRoot({ runtime: 'worker' }),
  DatabaseModule,
  SecurityModule,
  MessagingModule,
  QueueModule,
  CacheModule,
  StorageModule,
  HttpClientModule,
  // Để worker biết module nào đang bị tắt trong database.
  SettingsModule,
];

export const WORKER_PROVIDERS = [...WORKER_PROCESSORS, WorkerRuntimeContributor, OutboxRelayRunner];

import { APP_FILTER, APP_GUARD, APP_INTERCEPTOR } from '@nestjs/core';
import { KernelModule } from '@packages/kernel/index.js';
import { ConfigModule } from '@packages/config/index.js';
import {
  DeprecationHeaderInterceptor,
  GlobalExceptionFilter,
  HttpModule,
  IdempotencyInterceptor,
  ModuleEnabledGuard,
  RequestTimeoutInterceptor,
  TransformResponseInterceptor,
} from '@packages/http/index.js';
import { DatabaseModule } from '@packages/database/index.js';
import { HttpLoggingContextInterceptor, LoggingModule } from '@packages/logging/index.js';
import { AuthGuard, SecurityModule } from '@packages/security/index.js';
import { MessagingModule } from '@packages/messaging/index.js';
import { QueueModule } from '@packages/queue/index.js';
import { CacheModule } from '@packages/cache/index.js';
import { StorageModule } from '@packages/storage/index.js';
import { HttpClientModule } from '@packages/http-client/index.js';
import { I18nModule } from '@packages/i18n/index.js';
import { RedisModule } from '@packages/redis/index.js';
import { RuntimeAgentModule } from '@packages/runtime/index.js';
import { MetricsModule } from '@packages/metrics/index.js';
import { TracingModule } from '@packages/tracing/index.js';
import { ApiCleanupRunner } from './runtime/api-cleanup.runner.js';
import { ApiRuntimeContributor } from './runtime/api-runtime.contributor.js';

/**
 * Các module hạ tầng và global providers dùng chung cho cả `ApiModule` đầy đủ
 * và `SelectiveApiModule` (nạp chọn lọc không kéo static import các feature module).
 */
export const API_INFRASTRUCTURE_IMPORTS = [
  KernelModule,
  ConfigModule,
  RedisModule,
  RuntimeAgentModule.forRuntime({ id: 'api', kind: 'long-running' }),
  MetricsModule.forRuntime({ runtime: 'api' }),
  HttpModule,
  DatabaseModule,
  TracingModule.forRuntime({ runtime: 'api' }),
  LoggingModule.forRoot({ runtime: 'api' }),
  SecurityModule,
  MessagingModule,
  QueueModule,
  CacheModule,
  StorageModule,
  HttpClientModule,
  I18nModule,
];

export const API_GLOBAL_PROVIDERS = [
  ApiRuntimeContributor,
  ApiCleanupRunner,
  {
    provide: APP_FILTER,
    useClass: GlobalExceptionFilter,
  },
  {
    provide: APP_INTERCEPTOR,
    useExisting: RequestTimeoutInterceptor,
  },
  {
    provide: APP_INTERCEPTOR,
    useExisting: HttpLoggingContextInterceptor,
  },
  {
    provide: APP_INTERCEPTOR,
    useClass: TransformResponseInterceptor,
  },
  {
    provide: APP_INTERCEPTOR,
    useClass: IdempotencyInterceptor,
  },
  {
    provide: APP_INTERCEPTOR,
    useExisting: DeprecationHeaderInterceptor,
  },
  {
    provide: APP_GUARD,
    useClass: ModuleEnabledGuard,
  },
  {
    provide: APP_GUARD,
    useClass: AuthGuard,
  },
];

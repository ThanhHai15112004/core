import { describe, it, expect, beforeEach, afterEach } from '@jest/globals';
import {
  cacheConfig,
  CoreConfigService,
  logsConfig,
  metricsConfig,
  queueConfig,
  runtimeConfig,
  storageConfig,
} from '@packages/config/index.js';
import {
  defaultModuleStateRegistry,
  ServiceUnavailableAppException,
} from '@packages/kernel/index.js';
import { RedisService } from '@packages/redis/index.js';
import { BaseCacheProvider } from '@packages/cache/index.js';
import { BaseMessagePublisherProvider, QueueRegistry } from '@packages/messaging/index.js';
import { MetricsController } from '@packages/metrics/providers/metrics.controller.js';
import { MetricsRegistryService } from '@packages/metrics/providers/metrics-registry.service.js';
import { BaseStorageProvider } from '@packages/storage/providers/storage.provider.js';
import { StorageConnectionService } from '@packages/storage/providers/storage-connection.service.js';
import { LogLevelService } from '@packages/logging/providers/log-level.service.js';
import { LogStreamReader } from '@packages/logging/providers/log-stream.reader.js';
import { RedisStreamDestination } from '@packages/logging/providers/redis-stream.destination.js';
import { RuntimeAgentService } from '@packages/runtime/providers/runtime-agent.service.js';
import { HealthProbesService } from '@modules/health/services/health-probes.service.js';
import { HEALTH_INDICATOR_STATUS } from '@modules/health/enum/health.enum.js';

describe('Infrastructure capability toggles (all 8 infra capabilities)', () => {
  const savedEnv: Record<string, string | undefined> = {};

  beforeEach(() => {
    for (const k of [
      'REDIS_ENABLED',
      'QUEUE_ENABLED',
      'METRICS_ENABLED',
      'CACHE_ENABLED',
      'STORAGE_ENABLED',
      'RUNTIME_AGENT_ENABLED',
      'LOG_STREAM_ENABLED',
      'REDIS_HOST',
      'REDIS_PORT',
    ]) {
      savedEnv[k] = process.env[k];
    }
    defaultModuleStateRegistry.resetForTest();
  });

  afterEach(() => {
    for (const [k, v] of Object.entries(savedEnv)) {
      if (v === undefined) delete process.env[k];
      else process.env[k] = v;
    }
    defaultModuleStateRegistry.resetForTest();
  });

  it('cacheConfig switches to memory driver and skips REDIS_HOST requirement when REDIS_ENABLED=false', () => {
    process.env['REDIS_ENABLED'] = 'false';
    delete process.env['REDIS_HOST'];
    delete process.env['REDIS_PORT'];

    const cfg = cacheConfig();
    expect(cfg.redis.enabled).toBe(false);
    expect(cfg.driver).toBe('memory');
    expect(cfg.allowMemoryInProduction).toBe(true);
    expect(queueConfig().enabled).toBe(false);
  });

  it('RedisService operates cleanly in disabled mode without opening sockets', async () => {
    const fakeConfig = {
      cache: {
        redis: {
          enabled: false,
          mode: 'standalone',
          host: '127.0.0.1',
          port: 6379,
          prefix: 'core:',
          db: 0,
          sentinels: [],
          sentinelRole: 'master',
          clusterNodes: [],
          clusterScaleReads: 'master',
          clusterSlotsRefreshTimeoutMs: 2000,
          clusterSlotsRefreshIntervalMs: 5000,
          connectTimeoutMs: 5000,
          commandTimeoutMs: 3000,
          keepAliveMs: 30000,
          maxRetriesPerRequest: 1,
          retryBaseDelayMs: 500,
          retryMaxDelayMs: 5000,
          maxReconnectAttempts: 0,
        },
        driver: 'memory',
      },
    } as unknown as CoreConfigService;

    const redis = new RedisService(fakeConfig, () => {
      throw new Error('Should not invoke ioredis factory when REDIS_ENABLED=false');
    });

    expect(redis.isBootEnabled()).toBe(false);
    expect(redis.isEnabled()).toBe(false);
    expect(redis.isReady()).toBe(false);
    await expect(redis.waitUntilReady(100)).resolves.toBe(false);
    await expect(redis.client.ping()).rejects.toThrow('REDIS_ENABLED=false');
    await expect(redis.onApplicationShutdown()).resolves.toBeUndefined();
  });

  it('BaseCacheProvider bypasses get/set when cache runtime capability is turned off', async () => {
    const cfg = {
      isTest: true,
      app: { name: 'core', env: 'test' },
      cache: {
        ...cacheConfig(),
        driver: 'memory',
      },
    } as unknown as CoreConfigService;

    const cache = new BaseCacheProvider(cfg);
    await cache.set('sample:k1', { ok: true }, 60);
    await expect(cache.get('sample:k1')).resolves.toEqual({ ok: true });

    defaultModuleStateRegistry.setInfraRuntimeEnabled('cache', false, 'Bypass test');
    await expect(cache.get('sample:k1')).resolves.toBeNull();
  });

  it('BaseMessagePublisherProvider rejects with QUEUE_DISABLED when queue capability is off', async () => {
    const fakeConfig = { messaging: { enabled: false } } as unknown as CoreConfigService;
    const queueRegistry = new QueueRegistry({ get: () => undefined } as never, fakeConfig);
    expect(queueRegistry.isBootEnabled()).toBe(false);
    expect(queueRegistry.isEnabled()).toBe(false);

    const publisher = new BaseMessagePublisherProvider(queueRegistry);
    await expect(publisher.publish('test.topic', { a: 1 })).rejects.toThrow(
      ServiceUnavailableAppException,
    );
  });

  it('MetricsRegistryService and MetricsController respect METRICS_ENABLED=false and runtime toggle', async () => {
    process.env['METRICS_ENABLED'] = 'false';
    expect(metricsConfig().enabled).toBe(false);

    const fakeConfig = {
      app: { instanceId: 'test-1', version: '1.0.0' },
      metrics: { enabled: false },
    } as unknown as CoreConfigService;
    const registry = new MetricsRegistryService({ runtime: 'api' }, fakeConfig);
    expect(registry.isEnabled()).toBe(false);

    const controller = new MetricsController(registry);
    await expect(controller.scrape({} as never)).rejects.toThrow(ServiceUnavailableAppException);
  });

  it('HealthProbesService reports UP + state=disabled when Redis and Queue are intentionally disabled', async () => {
    const disabledRedis = {
      isEnabled: () => false,
      isReady: () => false,
    };
    const disabledMsgConn = {
      getStatus: () => ({
        state: 'disabled',
        since: new Date().toISOString(),
        lastSuccessAt: null,
        lastPingMs: null,
        lastError: null,
        lastPublishAt: null,
        failures: 0,
      }),
    };
    const probes = new HealthProbesService(
      undefined,
      undefined,
      disabledRedis as never,
      disabledMsgConn as never,
    );

    const res = await probes.checkRedisAndQueue({
      redisTimeoutMs: 1000,
      redisDegradedLatencyMs: 200,
      queueBacklogWarnThreshold: 100,
      queueFailedWarnThreshold: 10,
      queueRequireActiveWorkers: false,
    } as never);

    expect(res.redis.status).toBe(HEALTH_INDICATOR_STATUS.UP);
    expect(res.redis.state).toBe('disabled');
    expect(res.queue.status).toBe(HEALTH_INDICATOR_STATUS.UP);
    expect(res.queue.state).toBe('disabled');
  });

  it('CACHE_ENABLED=false disables cache at boot and bypasses read/write', async () => {
    process.env['CACHE_ENABLED'] = 'false';
    const cfg = {
      isTest: true,
      app: { name: 'core', env: 'test' },
      cache: {
        ...cacheConfig(),
        driver: 'memory',
      },
    } as unknown as CoreConfigService;

    const cache = new BaseCacheProvider(cfg);
    expect(cfg.cache.enabled).toBe(false);
    expect(defaultModuleStateRegistry.isInfraEnabled('cache')).toBe(false);

    await cache.set('boot:k1', { ok: true }, 60);
    await expect(cache.get('boot:k1')).resolves.toBeNull();
  });

  it('STORAGE_ENABLED=false disables storage operations, connection probe, and health check reports UP+disabled', async () => {
    process.env['STORAGE_ENABLED'] = 'false';
    const fakeConfig = {
      isTest: true,
      app: { name: 'core', env: 'test' },
      storage: {
        ...storageConfig(),
        driver: 'local',
        localPath: './uploads',
      },
    } as unknown as CoreConfigService;

    expect(fakeConfig.storage.enabled).toBe(false);

    const provider = new BaseStorageProvider(fakeConfig);
    expect(provider.isBootEnabled()).toBe(false);
    expect(provider.isEnabled()).toBe(false);
    await expect(provider.upload('docs/test.txt', Buffer.from('hi'))).rejects.toThrow(
      ServiceUnavailableAppException,
    );

    const conn = new StorageConnectionService(provider, fakeConfig);
    expect(conn.isEnabled()).toBe(false);
    expect(conn.getStatus().state).toBe('disabled');
    await conn.onApplicationBootstrap();
    expect((await conn.check()).state).toBe('disabled');
    conn.onModuleDestroy();

    const probes = new HealthProbesService(
      undefined,
      undefined,
      undefined,
      undefined,
      undefined,
      conn,
    );
    const probeRes = await probes.checkStorage({
      storageTimeoutMs: 1000,
      storageWriteProbeEnabled: false,
    } as never);
    expect(probeRes.indicator.status).toBe(HEALTH_INDICATOR_STATUS.UP);
    expect(probeRes.indicator.state).toBe('disabled');
  });

  it('RUNTIME_AGENT_ENABLED=false skips Redis registration and heartbeat timers safely', async () => {
    process.env['RUNTIME_AGENT_ENABLED'] = 'false';
    const fakeConfig = {
      app: { env: 'test', instanceId: 'api-test-1' },
      runtime: runtimeConfig(),
    } as unknown as CoreConfigService;
    expect(fakeConfig.runtime.agentEnabled).toBe(false);

    let touchedRedis = false;
    const fakeRedis = {
      key: (k: string) => `core:${k}`,
      isBootEnabled: () => true,
      isReady: () => {
        touchedRedis = true;
        return true;
      },
      waitUntilReady: async () => {
        touchedRedis = true;
        return true;
      },
    } as unknown as RedisService;

    const agent = new RuntimeAgentService(
      { id: 'api', kind: 'long-running' },
      fakeRedis,
      fakeConfig,
    );
    expect(agent.isAgentEnabled()).toBe(false);
    await agent.onApplicationBootstrap();
    expect(agent.getState()).toBe('running');
    expect(touchedRedis).toBe(false);
    await agent.beforeApplicationShutdown();
    expect(touchedRedis).toBe(false);
  });

  it('LOG_STREAM_ENABLED=false disables Redis stream attachment, reader availability, and writes cleanly', async () => {
    process.env['LOG_STREAM_ENABLED'] = 'false';
    const fakeConfig = {
      app: { env: 'test' },
      logs: logsConfig(),
    } as unknown as CoreConfigService;
    expect(fakeConfig.logs.streamEnabled).toBe(false);

    const fakeRedis = {
      key: (k: string) => `core:${k}`,
      isBootEnabled: () => true,
      isEnabled: () => true,
      isReady: () => true,
      client: { xadd: async () => '0-1' },
    } as unknown as RedisService;

    const levelService = new LogLevelService({ runtime: 'api' }, fakeRedis, fakeConfig);
    levelService.onApplicationBootstrap();
    expect(defaultModuleStateRegistry.isInfraEnabled('log-stream')).toBe(false);

    const reader = new LogStreamReader(fakeRedis, fakeConfig);
    expect(reader.isAvailable()).toBe(false);

    const dest = new RedisStreamDestination();
    dest.attach(fakeRedis, 'core:logs:test');
    dest.write(JSON.stringify({ level: 30, msg: 'should be skipped' }));
    await dest.flush();
    expect(dest.written).toBe(0);
    await levelService.onApplicationShutdown();
  });
});

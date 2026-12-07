import { describe, it, expect, jest } from '@jest/globals';
import {
  HealthCheckService,
  HealthIndicatorService,
  MemoryHealthIndicator,
} from '@nestjs/terminus';
import { Test } from '@nestjs/testing';
import { TerminusModule } from '@nestjs/terminus';
import { HealthService } from '@modules/health/services/health.service.js';
import { DatabaseConnectionService } from '@packages/database/index.js';
import { RedisService } from '@packages/redis/index.js';
import { StorageConnectionService } from '@packages/storage/index.js';

type DbState = 'connected' | 'unavailable' | 'disabled';
type StorageState = 'connected' | 'unavailable';

async function serviceWith(
  db: DbState,
  redisUp: boolean,
  storage: StorageState = 'connected',
): Promise<HealthService> {
  const moduleRef = await Test.createTestingModule({
    imports: [TerminusModule],
    providers: [
      HealthService,
      {
        provide: DatabaseConnectionService,
        useValue: {
          getStatus: () => ({ state: db }),
          ping: () =>
            Promise.resolve(
              db === 'connected'
                ? { ok: true, latencyMs: 1.2, error: null }
                : {
                    ok: false,
                    latencyMs: null,
                    error: { code: 'ECONNREFUSED', message: 'refused' },
                  },
            ),
        },
      },
      {
        provide: RedisService,
        useValue: {
          client: {
            ping: () =>
              redisUp ? Promise.resolve('PONG') : Promise.reject(new Error('Connection is closed')),
          },
        },
      },
      {
        provide: StorageConnectionService,
        useValue: {
          check: () =>
            Promise.resolve({
              state: storage,
              since: new Date().toISOString(),
              lastSuccessAt: storage === 'connected' ? new Date().toISOString() : null,
              lastPingMs: storage === 'connected' ? 0.8 : null,
              lastError: storage === 'connected' ? null : 'ENOENT: storage root missing',
            }),
        },
      },
    ],
  }).compile();
  // Bảo đảm terminus thật được dùng (không mock indicator).
  expect(moduleRef.get(HealthCheckService)).toBeDefined();
  expect(moduleRef.get(HealthIndicatorService)).toBeDefined();
  expect(moduleRef.get(MemoryHealthIndicator)).toBeDefined();
  return moduleRef.get(HealthService);
}

describe('HealthService', () => {
  it('mọi phụ thuộc up → ok, có chi tiết từng indicator (database, redis, storage, heap)', async () => {
    const result = await (await serviceWith('connected', true, 'connected')).check();
    expect(result.status).toBe('ok');
    expect(result.checks).toMatchObject({
      database: { status: 'up', state: 'connected', latencyMs: 1.2 },
      redis: { status: 'up' },
      storage: { status: 'up', state: 'connected', latencyMs: 0.8 },
      heap: { status: 'up' },
    });
    expect(result.uptime).toBeGreaterThanOrEqual(0);
    expect(new Date(result.timestamp).getTime()).not.toBeNaN();
  });

  it('database không kết nối được → degraded (không báo ok giả)', async () => {
    const result = await (await serviceWith('unavailable', true)).check();
    expect(result.status).toBe('degraded');
    expect(result.checks['database']).toMatchObject({ status: 'down', error: 'refused' });
  });

  it('Redis không trả lời PING → degraded', async () => {
    const result = await (await serviceWith('connected', false)).check();
    expect(result.status).toBe('degraded');
    expect(result.checks['redis']).toMatchObject({ status: 'down', error: 'Connection is closed' });
  });

  it('Storage không kết nối được → degraded (Mục 6.4.5)', async () => {
    const result = await (await serviceWith('connected', true, 'unavailable')).check();
    expect(result.status).toBe('degraded');
    expect(result.checks['storage']).toMatchObject({
      status: 'down',
      state: 'unavailable',
      error: 'ENOENT: storage root missing',
    });
  });

  it('DB_ENABLED=false → database không làm health hỏng', async () => {
    const result = await (await serviceWith('disabled', true)).check();
    expect(result.status).toBe('ok');
    expect(result.checks['database']).toMatchObject({ status: 'up', state: 'disabled' });
  });

  it('gộp concurrent probes cho check(), readiness() và getDetailedHealth() nhưng không cache sau khi xong', async () => {
    let pingCount = 0;
    const dbPing = jest.fn(async () => {
      pingCount += 1;
      await new Promise((r) => setTimeout(r, 15));
      return { ok: true, latencyMs: 1.5, error: null };
    });
    const redisPing = jest.fn(async () => {
      await new Promise((r) => setTimeout(r, 15));
      return 'PONG';
    });
    const storageCheck = jest.fn(async () => {
      await new Promise((r) => setTimeout(r, 15));
      return {
        state: 'connected' as const,
        since: new Date().toISOString(),
        lastSuccessAt: new Date().toISOString(),
        lastPingMs: 0.9,
        lastError: null,
      };
    });

    const moduleRef = await Test.createTestingModule({
      imports: [TerminusModule],
      providers: [
        HealthService,
        {
          provide: DatabaseConnectionService,
          useValue: { getStatus: () => ({ state: 'connected' }), ping: dbPing },
        },
        {
          provide: RedisService,
          useValue: { client: { ping: redisPing } },
        },
        {
          provide: StorageConnectionService,
          useValue: { check: storageCheck },
        },
      ],
    }).compile();

    const healthService = moduleRef.get(HealthService);
    await Promise.all([
      healthService.check(),
      healthService.readiness(),
      healthService.getDetailedHealth(),
    ]);

    expect(pingCount).toBe(1);
    expect(redisPing).toHaveBeenCalledTimes(1);
    expect(storageCheck).toHaveBeenCalledTimes(1);

    await healthService.check();
    expect(pingCount).toBe(2);
  });
});

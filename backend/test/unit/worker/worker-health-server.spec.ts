import { createServer, type AddressInfo } from 'node:net';
import { afterEach, describe, expect, it, jest } from '@jest/globals';
import { OutboxRelayRunner } from '@apps/worker/runtime/outbox-relay.runner.js';
import type { CoreConfigService } from '@packages/config/index.js';
import { MetricsServer, type MetricsRegistryService } from '@packages/metrics/index.js';

/** Xin hệ điều hành một cổng đang trống */
async function findFreePort(): Promise<number> {
  const probe = createServer();
  await new Promise<void>((resolve) => probe.listen(0, '127.0.0.1', resolve));
  const { port } = probe.address() as AddressInfo;
  await new Promise((resolve) => probe.close(resolve));
  return port;
}

describe('Cổng kiểm tra sức khỏe của worker và scheduler', () => {
  let server: MetricsServer | null = null;

  afterEach(async () => {
    await server?.onApplicationShutdown();
    server = null;
  });

  /** Mở server trên một cổng trống, trả về hàm gọi thử theo đường dẫn */
  async function startServer(metricsEnabled: boolean) {
    const port = await findFreePort();
    server = new MetricsServer(
      {
        isEnabled: () => metricsEnabled,
        metrics: async () => 'core_up 1',
        contentType: 'text/plain',
      } as unknown as MetricsRegistryService,
      { metrics: { enabled: metricsEnabled, port } } as unknown as CoreConfigService,
      { runtime: 'worker', port },
    );
    server.onApplicationBootstrap();
    return (path: string) => fetch(`http://127.0.0.1:${port}${path}`);
  }

  it('tắt metrics thì /health vẫn trả 200, chỉ /metrics không có số liệu', async () => {
    const get = await startServer(false);

    expect((await get('/health')).status).toBe(200);
    expect((await get('/metrics')).status).toBe(503);
    expect((await get('/khac')).status).toBe(404);
  });

  it('bật metrics thì /metrics trả số liệu như trước', async () => {
    const get = await startServer(true);

    const response = await get('/metrics');
    expect(response.status).toBe(200);
    expect(await response.text()).toBe('core_up 1');
  });

  it('đang tắt dần thì /health trả 503', async () => {
    const get = await startServer(true);
    server?.markStopping();

    expect((await get('/health')).status).toBe(503);
  });
});

describe('Worker không cài module outbox', () => {
  it('khởi động và tắt bình thường, không có gì để gửi', async () => {
    const config = {
      isTest: false,
      database: { enabled: true },
      runtime: { gracefulTimeoutMs: 1000 },
    } as unknown as CoreConfigService;
    const runner = new OutboxRelayRunner(config);

    expect(() => runner.onApplicationBootstrap()).not.toThrow();
    await expect(runner.beforeApplicationShutdown()).resolves.toBeUndefined();
  });

  it('có cài outbox thì vẫn gửi sự kiện như trước', () => {
    const startPolling = jest.fn();
    const config = { isTest: false, database: { enabled: true } } as unknown as CoreConfigService;
    new OutboxRelayRunner(config, { startPolling } as never).onApplicationBootstrap();

    expect(startPolling).toHaveBeenCalledTimes(1);
  });
});

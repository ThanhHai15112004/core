import { afterEach, describe, expect, it, jest } from '@jest/globals';
import type { CoreConfigService } from '@packages/config/index.js';
import { PrometheusQueryClient } from '@packages/metrics/index.js';

function createClient(): PrometheusQueryClient {
  const config = {
    metrics: {
      prometheusUrl: 'http://prometheus.local:9090',
      queryTimeoutMs: 2000,
    },
  } as unknown as CoreConfigService;
  return new PrometheusQueryClient(config);
}

describe('PrometheusQueryClient cache & in-flight deduplication', () => {
  const originalFetch = globalThis.fetch;

  afterEach(() => {
    globalThis.fetch = originalFetch;
    jest.restoreAllMocks();
  });

  it('cache kết quả query trong TTL, gộp request song song, xóa được qua clearCache và không cache lỗi', async () => {
    let resolvePending!: (value: Response) => void;
    const pendingFetch = new Promise<Response>((resolve) => {
      resolvePending = resolve;
    });

    const fetchMock = jest
      .fn<typeof fetch>()
      .mockReturnValueOnce(pendingFetch)
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            status: 'success',
            data: { resultType: 'vector', result: [{ metric: {}, value: [1700000001, '99'] }] },
          }),
          { status: 200 },
        ),
      )
      .mockRejectedValueOnce(new Error('network down'))
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            status: 'success',
            data: {
              resultType: 'matrix',
              result: [{ metric: { route: '/health' }, values: [[1700000000, '12.5']] }],
            },
          }),
          { status: 200 },
        ),
      );
    globalThis.fetch = fetchMock;

    const client = createClient();

    // Hai request song song cùng PromQL → chỉ gọi fetch 1 lần
    const p1 = client.query('up');
    const p2 = client.query('up');
    resolvePending(
      new Response(
        JSON.stringify({
          status: 'success',
          data: { resultType: 'vector', result: [{ metric: {}, value: [1700000000, '42'] }] },
        }),
        { status: 200 },
      ),
    );
    const [r1, r2] = await Promise.all([p1, p2]);
    expect(r1).toEqual([{ labels: {}, value: 42 }]);
    expect(r2).toEqual([{ labels: {}, value: 42 }]);
    expect(fetchMock).toHaveBeenCalledTimes(1);

    // Gọi lại trong TTL → hit cache
    const cached = await client.query('up');
    expect(cached).toEqual([{ labels: {}, value: 42 }]);
    expect(fetchMock).toHaveBeenCalledTimes(1);

    // Xóa cache → gọi fetch lại
    client.clearCache();
    const afterClear = await client.query('up');
    expect(afterClear).toEqual([{ labels: {}, value: 99 }]);
    expect(fetchMock).toHaveBeenCalledTimes(2);

    // Lỗi fetch không bị cache, lần gọi tiếp theo vẫn thực hiện fetch
    await expect(client.range('http_requests', 15, 30)).rejects.toThrow();
    expect(fetchMock).toHaveBeenCalledTimes(3);

    const recovered = await client.range('http_requests', 15, 30);
    expect(recovered).toHaveLength(1);
    expect(recovered[0]?.points).toEqual([{ t: 1700000000 * 1000, v: 12.5 }]);
    expect(fetchMock).toHaveBeenCalledTimes(4);

    // Gọi lại range với cùng tham số trong TTL → hit cache
    const cachedRange = await client.range('http_requests', 15, 30);
    expect(cachedRange).toEqual(recovered);
    expect(fetchMock).toHaveBeenCalledTimes(4);
  });
});

import { buildLogsOps } from './build-logs-ops.js';
import { describe, it, expect, jest, afterEach } from '@jest/globals';
import { LogsStoreService, type LogAuditService } from '@modules/logs-ops/index.js';
import { EMPTY_LOG_FILTER } from '@modules/logs-ops/helpers/log-query.helper.js';
import type { CoreConfigService } from '@packages/config/index.js';

const NOW = new Date(2026, 8, 30, 12, 0, 0).getTime();
const at = (sec: number) => new Date(NOW - sec * 1000).toISOString();

function entries() {
  const list: Record<string, unknown>[] = [];
  for (let i = 0; i < 60; i++) {
    const lv = ['info', 'error', 'warn', 'debug', 'fatal', 'verbose', 'error'][i % 7]!;
    list.push({
      id: `id-${String(100 - i)}`,
      t: at(i < 40 ? i * 20 : 86_400 + (i - 40) * 100),
      level: lv,
      message: i % 3 ? `database timeout ${i}` : `GET /x "a,b" ${i}`,
      runtime: i % 4 ? 'api' : 'worker',
      instance: `n${i % 2}`,
      context: i % 5 ? `Mod${i % 5}` : undefined,
      fingerprint: lv === 'error' || lv === 'fatal' ? `fp${i % 3}` : undefined,
      errorType: i % 2 ? 'QueryError' : undefined,
      requestId: i % 2 ? `req-${i % 4}` : undefined,
      jobId: i % 6 === 0 ? 'job-1' : undefined,
      executionId: i % 9 === 0 ? 'exec-1' : undefined,
      correlationId: i % 3 === 0 ? 'corr-1' : undefined,
      traceId: i % 8 === 0 ? 'trace-1' : undefined,
      messageId: i % 10 === 0 ? 'msg-1' : undefined,
      route: 'GET /x',
      slowRequest: i % 11 === 0,
      durationMs: i,
      stack: 'st',
      metadata: { status: 500, queue: 'q1', method: 'GET' },
    });
  }
  return list;
}

const spans = [
  {
    traceId: 'tr-s',
    spanId: '1',
    name: 'root',
    runtime: 'api',
    category: 'api',
    status: 'ok',
    startTimeMs: NOW - 500,
    endTimeMs: NOW - 100,
    durationMs: 400,
  },
  {
    traceId: 'tr-s',
    spanId: '2',
    parentSpanId: '1',
    name: 'job',
    runtime: 'worker',
    category: 'job',
    status: 'error',
    statusMessage: 'bad',
    startTimeMs: NOW - 400,
    endTimeMs: NOW - 50,
    durationMs: 350,
  },
];

function build(ready = true) {
  const ops: unknown[] = [];
  const overrides: Record<string, string> = {
    api: JSON.stringify({
      runtime: 'api',
      level: 'DEBUG',
      previous: 'INFO',
      until: NOW + 60_000,
      modules: ['A'],
      setAt: NOW,
      actor: 'x',
    }),
  };
  const ingest = [
    JSON.stringify({
      runtime: 'api',
      instance: 'a1',
      level: 'DEBUG',
      baseLevel: 'INFO',
      dropped: 3,
      written: 9,
      updatedAt: NOW,
      lastSuccessAt: NOW - 1000,
      lastErrorAt: NOW,
      lastError: 'e',
    }),
  ];
  const redis = {
    isReady: () => ready,
    key: (...p: string[]) => p.join(':'),
    client: {
      hvals: async () => ingest,
      hgetall: async () => ({ ...overrides }),
      hset: async (_k: string, f: string, v: string) => ((overrides[f] = v), 1),
      hdel: async (_k: string, f: string) => (delete overrides[f], 1),
      multi: () => {
        const m = {
          lpush: (_k: string, v: string) => (ops.push({ ...JSON.parse(v), id: 0 }), m),
          ltrim: () => m,
          exec: async () => [],
        };
        return m;
      },
    },
  };
  const stream = {
    isAvailable: () => true,
    recent: async () => entries(),
    recentAfter: async () => ({ entries: [], contiguous: true }),
    get: async () => null,
    length: async () => 123,
  };
  const config = {
    app: { env: 'test' },
    logs: {
      audit: true,
      format: 'json',
      serviceName: 's',
      slowRequestMs: 10,
      export: true,
      exportMax: 30,
      details: false,
      levelChange: true,
      levelPermanent: false,
      requestBody: { enabled: false, allowlist: ['a'], maxBytes: 1 },
      rules: { newErrorMin: 5, spikeFactor: 2, spikeMinPerMin: 0.1, errorRateWarnPercent: 5 },
    },
  };
  const audit = { all: async () => ({ items: [1, 2, 3, 4, 5, 6, 7], domains: [] }) };
  const tracing = {
    getRecentTraces: async (n: number) => [n],
    getSpansByTraceId: async (id: string) => (id === 'tr-s' || id === 'trace-1' ? spans : []),
    getStats: () => ({ a: 1 }),
  };
  const config_ = config as unknown as CoreConfigService;
  const store = new LogsStoreService(redis as never, stream as never);
  const service = buildLogsOps(
    config_,
    store,
    audit as unknown as LogAuditService,
    tracing as never,
  );
  return { service, ops, config };
}

describe('LogsOpsService: hành vi từng màn', () => {
  const ctx = { actor: 'u', ip: '1' };

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('tổng quan, biểu đồ, nhóm lỗi và báo cáo', async () => {
    const { service } = build();

    const overview = await service.getOverview('1h', NOW);
    expect(overview.status).toBe('degraded');
    expect(overview.kpis).toMatchObject({ errors: 17, warnings: 6, fatal: 6, dropped: 3 });
    expect(overview.issues.map((i) => i.key)).toContain('logs.issue.dropped');
    expect(overview.recentAudit).toHaveLength(6);

    const series = await service.getSeries('15m', NOW);
    expect(series.bucketSec).toBe(30);
    expect(series.points).toHaveLength(30);

    const errors = await service.getErrors('1h', null, NOW);
    const first = errors.items[0]!;
    const group = await service.getErrorGroup(first.fingerprint, '1h', NOW);
    expect(group.count).toBe(first.count);
    expect(group.samples).toHaveLength(first.count);
    await expect(service.getErrorGroup('none', '1h', NOW)).rejects.toThrow();

    const report = await service.getReport(NOW);
    expect(report.current.logs).toBe(40);
    expect(report.previous.logs).toBeGreaterThan(0);
  });

  it('tìm kiếm, chi tiết, request chậm, trace và xuất tệp', async () => {
    jest.spyOn(Date, 'now').mockReturnValue(NOW);
    const { service, ops } = build();

    const page = await service.search({ ...EMPTY_LOG_FILTER, anyId: 'job-1' }, null, 3);
    expect(page.items).toHaveLength(3);
    expect(page.nextCursor).not.toBeNull();
    expect(page.resolved).toEqual({ id: 'job-1', kinds: ['job'], queue: 'q1' });

    const entry = await service.getEntry('id-95');
    expect(entry.detailsHidden).toBe(true);
    expect(entry.stack).toBeNull();
    await expect(service.getEntry('nope')).rejects.toThrow();

    expect((await service.getSlowRequests('1h', 3)).items).toHaveLength(3);
    expect(await service.getRecentTraces()).toEqual([20]);
    expect((await service.getTrace('job-1')).counts.logs).toBeGreaterThan(0);
    expect(await service.getTrace('tr-s')).toMatchObject({ status: 'failed', events: [] });
    await expect(service.getTrace('zzz')).rejects.toThrow();

    const csv = await service.exportLogs(EMPTY_LOG_FILTER, 'csv', 5, 'f', ctx);
    expect(csv.count).toBe(5);
    expect(csv.body.split('\n')[0]).toContain('at,level,service');
    expect(ops).toEqual([expect.objectContaining({ action: 'export', detail: 'rows=5 · f' })]);
  });

  it('cấu hình, đổi và trả lại mức log', async () => {
    const { service, ops } = build();

    const config = await service.getConfig(NOW);
    expect(config.retention[0]).toEqual({ key: 'stream', value: 123 });

    const input = { runtime: 'api', level: 'WARN' as const, durationMin: 15, modules: ['m'] };
    const changed = await service.setLevel(input, ctx, NOW);
    expect(changed.override).toMatchObject({ level: 'WARN', previous: 'DEBUG' });
    await expect(service.setLevel({ ...input, durationMin: null }, ctx, NOW)).rejects.toThrow();
    await expect(service.setLevel({ ...input, runtime: 'worker' }, ctx, NOW)).rejects.toThrow();

    expect((await service.revertLevel('api', ctx, NOW)).override).toBeNull();
    await expect(service.revertLevel('api', ctx, NOW)).rejects.toThrow();
    expect(ops).toHaveLength(2);
  });

  it('Redis mất kết nối: màn đọc trả rỗng, thao tác báo lỗi', async () => {
    const { service } = build(false);

    expect((await service.getOverview('1h', NOW)).status).toBe('unavailable');
    expect(await service.getErrors('1h', null, NOW)).toEqual({ items: [], otherCount: 0 });
    await expect(service.search(EMPTY_LOG_FILTER, null, 1)).rejects.toThrow();
  });
});

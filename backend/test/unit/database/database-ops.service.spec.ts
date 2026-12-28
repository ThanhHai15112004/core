import { describe, expect, it, jest } from '@jest/globals';
import { DatabaseOperationError } from '@packages/database/index.js';
import { CoreI18nService } from '@packages/i18n/index.js';
import {
  DatabaseActionRejectedException,
  DatabaseNotFoundException,
} from '@modules/database-ops/exceptions/database-ops.exceptions.js';
import { createDatabaseOpsService } from '../../fixtures/database-ops.fixture.js';

const HOUR_MS = 3_600_000;

const SESSIONS = [
  { id: '1', isSelf: true, state: 'active', query: 'console', queryMs: 1, runtime: 'api' },
  { id: '2', isSelf: false, state: 'active', query: 'SELECT 1', queryMs: 5, runtime: 'api' },
  { id: '3', isSelf: false, state: 'blocked', query: 'UPDATE a', queryMs: 90, runtime: 'api' },
  { id: '4', isSelf: false, state: 'idle', query: null, queryMs: null, runtime: 'worker' },
];
const LOCK_WAIT = {
  waitingSession: '3',
  waitingRuntime: 'api',
  waitingQuery: 'UPDATE a',
  blockingSession: '2',
  blockingRuntime: 'api',
  blockingQuery: 'SELECT 1',
  waitMs: 90,
  object: 'a',
  lockMode: 'X',
};

/** Service giám sát DB chạy trên dữ liệu giả; `actionError` làm mọi thao tác vận hành báo lỗi */
function buildService(options: { actionError?: Error } = {}) {
  const now = Date.now();
  const provider = {
    capabilities: ['sessions'],
    serverInfo: async () => ({ version: '8.0', maxConnections: 151 }),
    sessions: async () => SESSIONS,
    transactions: async () => [{ sessionId: '3', ageSec: 12 }],
    lockWaits: async () => [LOCK_WAIT],
    tables: jest.fn(async () => [{ name: 'orders', totalBytes: 150 }]),
    tableDetail: async (_ctx: unknown, name: string) =>
      name === 'orders' ? { name, totalBytes: 150, columns: [] } : null,
    storage: async () => ({ totalBytes: 1024 ** 3 / 2 }),
    digestStats: async () => [
      { id: 'slow', avgMs: 800.456, totalMs: 1600, maxMs: 900, lastSeen: null },
      { id: 'fast', avgMs: 1, totalMs: 2, maxMs: 2, lastSeen: null },
    ],
    explain: async (_ctx: unknown, digest: string) =>
      digest === 'slow' ? { steps: ['scan'] } : null,
  };
  const read = async (_cap: string, load: (ctx: unknown) => Promise<unknown>) => ({
    available: true,
    data: await load({}),
  });
  const act = <T>(result: T) =>
    jest.fn(async () => {
      if (options.actionError) throw options.actionError;
      return result;
    });
  const store = {
    isAvailable: () => true,
    events: async () => [
      { id: 'e1', at: now, type: 'deadlock', severity: 'warning', params: {}, runtime: 'api' },
      { id: 'e2', at: now - 30 * HOUR_MS, type: 'deadlock', params: {}, runtime: null },
    ],
    errors: async () => [
      { at: now, kind: 'deadlock', code: '1213', message: 'Deadlock found', sql: 'UPDATE a' },
      { at: now - 30 * HOUR_MS, kind: 'deadlock', code: '1213', message: 'old', sql: null },
    ],
    storageSnapshots: async () => [
      { at: now - 24 * HOUR_MS, totalBytes: 100, tables: [{ name: 'orders', bytes: 100 }] },
    ],
    tableIo: async () => new Map([['orders', { readsPerSec: 1.234, writesPerSec: 2 }]]),
    getReplicationStatus: async () => ({ available: true, lagMs: 250, pingMs: 3 }),
  };
  const operations = {
    migrations: act({
      items: [{ status: 'applied' }, { status: 'pending' }, { status: 'pending' }],
      lastRun: null,
    }),
    runMigrations: act({ status: 'completed' }),
    testConnection: act({ ok: true }),
    sessionAction: act(undefined),
  };

  const service = createDatabaseOpsService({
    connection: {
      driver: 'mysql',
      getStatus: () => ({ state: 'connected' }),
      connected: () => undefined,
      hasReadReplica: () => true,
    } as never,
    monitoring: {
      provider,
      supports: () => true,
      section: read,
      batch: async (load: (part: typeof read) => Promise<unknown>) => load(read),
    } as never,
    operations: operations as never,
    metrics: {
      stats: async () => ({ poolPeak: 6 }),
      series: async (_minutes: number, defs: { id: string; unit: string }[]) =>
        defs.map((def) => ({ id: def.id, unit: def.unit, points: [{ t: 1, value: 2 }] })),
    } as never,
    store: store as never,
    config: {
      app: { env: 'test' },
      database: {
        host: 'db.local',
        port: 3306,
        database: 'core_test',
        password: 'top-secret',
        maxConnections: 10,
        readReplicas: [],
        slowQueryMs: 500,
        longTransactionSec: 30,
        actionsEnabled: true,
        migrationsEnabled: true,
        storageLimitGb: 1,
        replicationLagWarnMs: 200,
      },
    } as never,
    i18n: new CoreI18nService(),
    routing: { getSnapshot: () => ({ circuitState: 'closed', lagMs: null }) } as never,
  });
  return { service, provider };
}

describe('DatabaseOpsService: each part of the Database page', () => {
  it('queries: chart, running queries, statistics, detail and plan', async () => {
    const { service } = buildService();

    const chart = await service.getMetrics('1h', 'connections');
    expect(chart.series.map((s) => s.id)).toEqual(['poolUsed', 'sessions', 'poolWaiting']);

    const { sessions } = await service.getLiveQueries();
    expect(sessions.available && sessions.data.map((s) => s.id)).toEqual(['3', '2']);

    const { stats } = await service.getQueryStats('1h', 100);
    expect(stats.available && stats.data).toMatchObject([
      { id: 'slow', avgMs: 800.46, slow: true },
    ]);

    expect((await service.getQueryDetail('fast')).stat.slow).toBe(false);
    await expect(service.getQueryDetail('missing')).rejects.toThrow(DatabaseNotFoundException);

    expect(await service.getExplain('slow')).toMatchObject({ available: true, reason: null });
    expect(await service.getExplain('fast')).toMatchObject({ reason: 'notExplainable' });
  });

  it('connections and transactions: counts per runtime, waits and blocking chains', async () => {
    const { service } = buildService();

    const connections = await service.getConnections();
    expect(connections.byRuntime).toEqual([
      { runtime: 'api', count: 2, active: 2 },
      { runtime: 'worker', count: 1, active: 0 },
    ]);
    expect(connections).toMatchObject({ maxConnections: 151, pool: { limit: 10, peakToday: 6 } });

    expect(await service.getConnectionDetail('3')).toMatchObject({
      session: { id: '3' },
      transaction: { ageSec: 12 },
      waits: [{ blockingSession: '2' }],
    });
    await expect(service.getConnectionDetail('99')).rejects.toThrow(DatabaseNotFoundException);

    expect(await service.getTransactions()).toMatchObject({
      stats: { active: 1, longestSec: 12 },
      blockingChains: [{ session: '2', children: [{ session: '3' }] }],
      deadlocks: { last24h: 1, recent: [{ code: '1213' }] },
    });
  });

  it('tables and storage: growth, read/write rate and share of the limit, cached for a while', async () => {
    const { service, provider } = buildService();
    const orders = { name: 'orders', growthPercent: 50, readsPerSec: 1.23, writesPerSec: 2 };

    const { tables } = await service.getTables();
    expect(tables.available && tables.data).toMatchObject([orders]);
    await service.getTables();
    expect(provider.tables).toHaveBeenCalledTimes(1);

    expect(await service.getTableDetail('orders')).toMatchObject(orders);
    await expect(service.getTableDetail('no_such_table')).rejects.toThrow(
      DatabaseNotFoundException,
    );
    await expect(service.getTableDetail('a; DROP TABLE b')).rejects.toThrow(
      DatabaseNotFoundException,
    );

    expect(await service.getStorage()).toMatchObject({ limitBytes: 1024 ** 3, percent: 50 });
  });

  it('migrations and actions: clears the cache after an action and explains a refused one', async () => {
    const { service, provider } = buildService();
    expect(await service.getMigrations()).toMatchObject({ applied: 1, pending: 2 });

    await service.getTables();
    expect(await service.runMigrations()).toEqual({ status: 'completed' });
    await service.getTables();
    expect(await service.testConnection()).toEqual({ ok: true });
    await service.getTables();
    expect(provider.tables).toHaveBeenCalledTimes(3);

    const busy = buildService({ actionError: new DatabaseOperationError('BUSY', 'busy') }).service;
    await expect(busy.getMigrations()).rejects.toThrow(DatabaseActionRejectedException);
    await expect(busy.runMigrations()).rejects.toThrow(DatabaseActionRejectedException);
    await expect(busy.sessionAction('cancel', '2')).rejects.toThrow(
      DatabaseActionRejectedException,
    );
  });

  it('events, errors, replication and configuration', async () => {
    const { service } = buildService();

    expect(await service.getEvents('24h')).toMatchObject([{ id: 'e1', tab: 'transactions' }]);
    expect(await service.getErrors('24h')).toMatchObject({
      counts: { deadlock: 1, timeout: 0 },
      items: [{ message: 'Deadlock found' }],
    });
    expect(await service.getReplicationOverview()).toMatchObject({
      configured: true,
      status: 'lagging',
      lagMs: 250,
    });

    const { items } = service.getConfig();
    expect(items).toContainEqual({ key: 'host', value: 'db.local' });
    expect(items).toContainEqual({ key: 'password', value: true, sensitive: true });
    expect(JSON.stringify(items)).not.toContain('top-secret');
  });
});

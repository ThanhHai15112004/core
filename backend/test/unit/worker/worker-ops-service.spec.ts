import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { WorkerMetricsService, WorkerOpsService } from '@modules/worker-ops/index.js';
import { WorkerAlertsService } from '@modules/worker-ops/services/worker-alerts.service.js';
import { WorkerConfigService } from '@modules/worker-ops/services/worker-config.service.js';
import { WorkerEventsService } from '@modules/worker-ops/services/worker-events.service.js';
import { WorkerFailuresService } from '@modules/worker-ops/services/worker-failures.service.js';
import { WorkerInstancesService } from '@modules/worker-ops/services/worker-instances.service.js';
import { WorkerLiveService } from '@modules/worker-ops/services/worker-live.service.js';
import { WorkerOverviewService } from '@modules/worker-ops/services/worker-overview.service.js';
import { WorkerQueuesService } from '@modules/worker-ops/services/worker-queues.service.js';

const NOW = Date.parse('2026-01-15T10:00:00.000Z');
const AT = new Date(NOW - 60_000).toISOString();

// Nguồn dữ liệu giả: một queue có job lỗi, một worker đang nghe, một cảnh báo đang bật
function buildService() {
  const job = (state: string, patch: object = {}) => ({
    id: `${state}-1`,
    queue: 'reports',
    name: 'export',
    state,
    attempts: 1,
    maxAttempts: 3,
    createdAt: NOW - 3_600_000,
    processedAt: NOW - 1_800_000,
    finishedAt: state === 'failed' ? NOW - 60_000 : null,
    runAt: state === 'delayed' ? NOW + 60_000 : null,
    durationMs: null,
    error: state === 'failed' ? 'TimeoutError: slow' : null,
    processedBy: null,
    delayReason: state === 'delayed' ? 'delay' : null,
    ...patch,
  });
  const queue = {
    name: 'reports',
    counts: { waiting: 4, prioritized: 1, active: 1, delayed: 2, failed: 3 },
    paused: false,
    workers: [{ name: 'w', addr: '1.1.1.1:1' }],
    oldestWaitingAt: NOW - 120_000,
    oldestWaitingId: 'old-1',
  };
  const monitoring = {
    supports: () => true,
    usable: () => true,
    section: async (_cap: unknown, fn: () => Promise<unknown>) => ({
      available: true,
      data: await fn(),
    }),
    queues: async () => [queue],
    status: () => ({ state: 'connected', lastPingMs: 2 }),
    provider: {
      capabilities: new Set(['jobs']),
      info: () => ({
        driver: 'bullmq',
        product: 'BullMQ',
        backend: 'Redis',
        endpoint: 'r:1',
        prefix: 'p',
      }),
      defaults: () => ({ attempts: 3, backoff: null, removeOnComplete: 10, removeOnFail: 20 }),
      isKnown: (name: string) => name === 'reports',
      jobs: async (_queue: unknown, states: string[]) => states.map((s) => job(s)),
    },
  };
  const operation = { id: 'op1', at: NOW, action: 'pause', target: 'reports' };
  const operations = {
    pause: async () => operation,
    resume: async () => operation,
    drain: async () => operation,
    retryFailed: async () => ({ requested: 5, retried: 2 }),
  };
  const messaging = {
    consumers: async () => [
      {
        instance: '1.1.1.1:1',
        runtime: 'worker',
        queue: 'reports',
        consumer: 'ReportProcessor',
        concurrency: 5,
        paused: false,
        startedAt: NOW - 90_000,
      },
    ],
  };
  const sample = [{ labels: { queue: 'reports', result: 'success', final: 'false' }, value: 30 }];
  const prom = {
    configured: true,
    safeQuery: async () => sample,
    safeRange: async () => [{ points: [{ t: NOW, v: 1.23456 }] }],
  };
  const gauge = { set: () => undefined };
  const metrics = new WorkerMetricsService(prom as never, { gauge: () => gauge } as never);
  const store = {
    activeAlerts: async () =>
      new Map([
        [
          'BACKLOG:reports',
          {
            severity: 'warning',
            value: 5,
            threshold: 1,
            since: NOW - 1000,
            extra: { target: 'reports' },
          },
        ],
      ]),
    events: async () => [
      {
        id: 'e1',
        at: NOW - 1000,
        type: 'alert_started',
        severity: 'warning',
        params: { rule: 'BACKLOG:reports', target: 'reports' },
      },
    ],
    operations: async () => [operation],
  };
  const runtimes = {
    getDetail: async () => ({
      restartHistory: [{ at: AT, reasonCode: 'crash', reason: 'x', downtimeMs: 5 }],
    }),
    getEvents: async () => [{ id: 7, at: AT, type: 'crashed', message: 'boom' }],
  };
  const config = {
    app: { env: 'test' },
    runtime: { thresholds: { memoryPercent: 90, cpuPercent: 90 }, worker: { concurrency: 5 } },
    queue: {
      pause: true,
      retryFailed: true,
      retryFailedMax: 100,
      drain: false,
      rules: {
        backlogWarn: 1000,
        backlogCrit: 5000,
        oldestWaitingMin: 10,
        failureRatePercent: 5,
        minOps: 20,
        processingP95Ms: 5000,
        stalledMin: 10,
        retryStormPerMin: 100,
        concurrencyPercent: 90,
      },
    },
  };
  const redis = { isReady: () => false };
  const i18n = { t: (key: string, params?: object) => `${key}${JSON.stringify(params ?? {})}` };
  const live = new WorkerLiveService(
    monitoring as never,
    messaging as never,
    metrics,
    config as never,
    redis as never,
  );
  const alerts = new WorkerAlertsService(monitoring as never, store as never, i18n as never);
  const events = new WorkerEventsService(store as never, runtimes as never, i18n as never, alerts);
  const service = new WorkerOpsService(
    monitoring as never,
    operations as never,
    new WorkerOverviewService(monitoring as never, metrics, config as never, live, alerts, events),
    new WorkerInstancesService(metrics, runtimes as never, live),
    new WorkerQueuesService(
      monitoring as never,
      metrics,
      config as never,
      i18n as never,
      live,
      alerts,
    ),
    new WorkerFailuresService(monitoring as never, metrics, config as never, live, alerts),
    events,
    new WorkerConfigService(monitoring as never, messaging as never, config as never),
  );
  return service;
}

describe('WorkerOpsService', () => {
  beforeEach(() => {
    jest.spyOn(Date, 'now').mockReturnValue(NOW);
  });
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('trả đủ dữ liệu cho từng phần màn hình Worker & Queue', async () => {
    const service = buildService();
    const ctx = { actorId: 1 } as never;
    const out = {
      signal: await service.getSidebarSignal(),
      overview: await service.getOverview('15m'),
      metrics: await service.getMetrics('1h', 'throughput', 'reports'),
      duration: await service.getMetrics('1h', 'duration', null),
      workers: await service.getWorkers(),
      worker: await service.getWorker('1.1.1.1:1'),
      queues: await service.getQueues('1h'),
      queue: await service.getQueue('reports', '1h'),
      jobs: await service.getQueueJobs('reports', ['failed'], 10),
      failures: await service.getFailures('1h', null),
      delayed: await service.getDelayed(),
      events: await service.getEvents('1h'),
      operations: await service.getOperations(),
      config: await service.getConfig(),
      pause: await service.pause('reports', ctx),
      resume: await service.resume('reports', ctx),
      drain: await service.drain('reports', false, ctx),
      retry: await service.retryFailed('reports', 5, ctx),
    };
    service.clearCache();

    expect(out.overview.kpis).toMatchObject({ workers: 1, waiting: 5, failed: 3, delayed: 2 });
    expect(out.signal.noConsumerCount).toBe(0);
    expect(out.metrics.series.map((s) => s.id)).toEqual(['incoming', 'completed', 'failed']);
    expect(out.workers.workers[0]).toMatchObject({ concurrency: 5, active: 1 });
    expect(out.worker.distribution).toHaveLength(1);
    expect(out.queue.capacity.waiting).toBe(5);
    expect(out.failures.reasons.map((r) => r.reason)).toContain('TimeoutError');
    expect(out.delayed.byReason.delay).toBe(1);
    expect(out.events.map((e) => e.type).sort()).toEqual(['alert_started', 'worker_crashed']);
    expect(out.retry).toEqual({ requested: 5, retried: 2 });
  });
});

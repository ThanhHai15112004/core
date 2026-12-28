import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { MessagingMetricsService, MessagingOpsService } from '@modules/messaging-ops/index.js';
import { MessagingAlertsService } from '@modules/messaging-ops/services/messaging-alerts.service.js';
import { MessagingBrokerService } from '@modules/messaging-ops/services/messaging-broker.service.js';
import { MessagingChannelsService } from '@modules/messaging-ops/services/messaging-channels.service.js';
import { MessagingConsumersService } from '@modules/messaging-ops/services/messaging-consumers.service.js';
import { MessagingDomainEventsService } from '@modules/messaging-ops/services/messaging-domain-events.service.js';
import { MessagingErrorsService } from '@modules/messaging-ops/services/messaging-errors.service.js';
import { MessagingEventsService } from '@modules/messaging-ops/services/messaging-events.service.js';
import { MessagingLiveService } from '@modules/messaging-ops/services/messaging-live.service.js';
import { MessagingMessagesService } from '@modules/messaging-ops/services/messaging-messages.service.js';
import { MessagingOverviewService } from '@modules/messaging-ops/services/messaging-overview.service.js';
import { MessagingRetriesService } from '@modules/messaging-ops/services/messaging-retries.service.js';
import { WorkerMetricsService } from '@modules/worker-ops/index.js';

const NOW = Date.parse('2026-01-15T10:00:00.000Z');

// Nguồn dữ liệu giả: một queue, một channel có lưu lượng, một consumer, một cảnh báo đang bật
function buildService() {
  const message = {
    id: 'm1',
    queue: 'reports',
    channel: 'report.export',
    producer: 'api',
    size: 200_000,
    publishedAt: NOW - 120_000,
    processedAt: NOW - 90_000,
    finishedAt: NOW - 60_000,
    nextAttemptAt: null,
  };
  const failure = { at: NOW - 1000, kind: 'timeout', channel: 'report.export', queue: 'reports' };
  const monitoring = {
    supports: () => true,
    usable: () => true,
    capabilities: new Set(['browse']),
    info: () => ({
      driver: 'bullmq',
      product: 'BullMQ',
      broker: 'Redis',
      endpoint: 'r:1',
      prefix: 'p',
    }),
    invalidate: () => undefined,
    section: async (_cap: unknown, fn: () => Promise<unknown>) => ({
      available: true,
      data: await fn(),
    }),
    queues: async () => [
      {
        name: 'reports',
        counts: { waiting: 4, prioritized: 1, active: 1, delayed: 2, failed: 3 },
        paused: false,
        workers: [{}],
        oldestWaitingAt: NOW - 120_000,
      },
    ],
    consumers: async () => [
      {
        instance: 'i1',
        runtime: 'worker',
        queue: 'reports',
        consumer: 'ReportProcessor',
        concurrency: 5,
        paused: false,
        idempotent: true,
        startedAt: NOW - 90_000,
      },
    ],
    backlog: async () => ({
      channels: [
        { channel: 'report.export', queue: 'reports', waiting: 5, oldestAt: NOW - 30_000 },
      ],
      sampled: 5,
      truncated: false,
    }),
    deadLetters: async () => [message],
    retrying: async () => [message],
    failures: async () => [failure],
    broker: async () => ({ version: '7' }),
    listMessages: async () => ({ messages: [message], examined: 1, truncated: false }),
    message: async () => ({
      ...message,
      payload: { secret: 1 },
      lifecycle: [{ at: NOW - 90_000, type: 'processing' }],
      stacktrace: [],
      backoff: null,
      malformed: false,
    }),
  };
  const operations = {
    test: async () => ({ ok: true }),
    retryMessage: async () => ({ ok: 'retry' }),
    replayDeadLetter: async () => ({ ok: 'replay' }),
    discardDeadLetter: async () => ({ ok: 'discard' }),
    payload: async () => ({ ok: 'payload' }),
  };
  const sample = [
    {
      labels: { queue: 'reports', channel: 'report.export', result: 'success', final: 'false' },
      value: 30,
    },
  ];
  const prom = {
    configured: true,
    query: async () => sample,
    safeQuery: async () => sample,
    safeRange: async () => [{ points: [{ t: NOW, v: 1.23456 }] }],
    value: async () => 2,
  };
  const gauge = { set: () => undefined };
  const worker = new WorkerMetricsService(prom as never, { gauge: () => gauge } as never);
  const metrics = new MessagingMetricsService(prom as never, worker);
  const store = {
    activeAlerts: async () =>
      new Map([
        [
          'LAG:reports',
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
        runtime: 'worker',
        params: { rule: 'LAG:reports', target: 'reports' },
      },
      {
        id: 'e2',
        at: NOW - 1000,
        type: 'dead_lettered',
        severity: 'warning',
        runtime: 'worker',
        params: { messageId: 'm1' },
      },
    ],
    operations: async () => [{ id: 'op1', at: NOW, action: 'retry' }],
  };
  const config = {
    cache: { redis: { password: 'x' } },
    runtime: { worker: { concurrency: 5 } },
    messaging: {
      retry: true,
      replay: true,
      discard: false,
      payload: true,
      largeMessageKb: 100,
      maxAttempts: 3,
      backoff: 'exponential',
      backoffDelayMs: 1000,
      timeoutMs: 5000,
      keepCompleted: 10,
      keepDeadLetter: 20,
      keepLifecycle: 30,
      rules: {
        lagWarn: 100,
        lagCrit: 500,
        failureRatePercent: 5,
        minOps: 20,
        processingP95Ms: 5000,
        deadLetterWarn: 10,
        oldestWaitingMin: 10,
      },
    },
  };
  const connection = {
    getStatus: () => ({ state: 'connected', lastPingMs: 2, failures: 0, lastError: null }),
  };
  const i18n = { t: (key: string, params?: object) => `${key}${JSON.stringify(params ?? {})}` };
  const bus = {
    getSnapshot: () => ({
      handlers: [{ eventPattern: '*', name: 'h' }],
      recentDispatches: [],
      totalPublished: 1,
      totalHandlerInvocations: 1,
      totalRequiredFailures: 0,
      totalOptionalFailures: 0,
    }),
  };
  const m = monitoring as never;
  const live = new MessagingLiveService(m, metrics, config as never, i18n as never);
  const alerts = new MessagingAlertsService(connection as never, m, store as never, i18n as never);
  const service = new MessagingOpsService(
    connection as never,
    m,
    operations as never,
    new MessagingOverviewService(m, metrics, live, alerts),
    new MessagingChannelsService(m, live),
    new MessagingConsumersService(metrics, live),
    new MessagingMessagesService(m, live),
    new MessagingRetriesService(m, metrics, config as never, live),
    new MessagingErrorsService(m, metrics, live),
    new MessagingEventsService(store as never, i18n as never, alerts),
    new MessagingBrokerService(m, config as never),
    new MessagingDomainEventsService(bus as never),
  );
  return service;
}

describe('MessagingOpsService', () => {
  beforeEach(() => {
    jest.spyOn(Date, 'now').mockReturnValue(NOW);
  });
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('trả đủ dữ liệu cho từng phần màn hình Messaging Monitor', async () => {
    const service = buildService();
    const ctx = { actorId: 1 } as never;
    const filter = { queue: null, channel: null, status: null, producer: null, search: '' };
    const out = {
      overview: await service.getOverview('15m'),
      metrics: await service.getMetrics('1h', 'lag'),
      channels: await service.getChannels('1h'),
      channel: await service.getChannelDetail('report.export', '1h'),
      consumers: await service.getConsumers('1h'),
      consumer: await service.getConsumerDetail('ReportProcessor', '1h'),
      messages: await service.getMessages(filter, 10),
      message: await service.getMessageDetail('m1', null),
      retries: await service.getRetries(),
      deadLetter: await service.getDeadLetter(),
      broker: await service.getBroker(),
      errors: await service.getErrors('1h'),
      events: await service.getEvents('1h'),
      operations: await service.getOperations(),
      config: service.getConfig(),
      domainEvents: service.getDomainEvents(),
      test: await service.test(ctx),
      retry: await service.retry('reports', 'm1', ctx),
      replay: await service.replay('reports', 'm1', ctx),
      discard: await service.discard('reports', 'm1', ctx),
      payload: await service.payload('m1', 'reports', ctx),
    };

    expect(out.overview.kpis).toMatchObject({ lag: 5, deadLetter: 3, retrying: 2, channels: 1 });
    expect(out.metrics.series.map((s) => s.id)).toEqual(['lag', 'deadLetterSize']);
    expect(out.channel.recentErrors).toHaveLength(1);
    expect(out.consumer.consumer.idempotent).toBe(true);
    expect(out.message.lifecycle.map((l) => l.type)).toEqual(['published', 'processing']);
    expect(out.message).not.toHaveProperty('payload');
    expect(out.retries.policy.maxDelayMs).toBe(2000);
    expect(out.deadLetter.bySource).toEqual([{ channel: 'report.export', count: 1 }]);
    expect(out.events.map((e) => e.tab)).toEqual([null, 'dead-letter']);
    expect(out.domainEvents.stats.handlerCount).toBe(1);
    expect(out.discard).toEqual({ ok: 'discard' });
  });
});

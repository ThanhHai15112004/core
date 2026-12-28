import type { CoreConfigService } from '@packages/config/index.js';
import type { BacklogSample, QueueSnapshot } from '@packages/messaging/index.js';
import type {
  MessagingMetricsService,
  MetricWindow,
} from '../services/messaging-metrics.service.js';
import type { LiveState } from './message-rows.js';
import { secondsSince } from './messaging-time.js';
import type { ChannelRowDto, ChannelStatus } from '../responses/messaging-ops.response.js';

type MessagingRules = CoreConfigService['messaging']['rules'];

/** Channel = nhãn `channel` có lưu lượng trong Prometheus ∪ channel có message đang chờ trong broker. */
export function channelRows(
  metrics: MessagingMetricsService,
  rules: MessagingRules,
  win: MetricWindow | null,
  backlog: BacklogSample | null,
  liveState: LiveState,
  now: number,
): ChannelRowDto[] {
  const names = new Set<string>([
    ...(backlog?.channels.map((c) => c.channel) ?? []),
    ...(win?.channels.keys() ?? []),
  ]);
  const queues = liveState.queues.available ? liveState.queues.data : null;
  const rows = [...names].map((name) =>
    channelRow(metrics, rules, name, win, backlog, queues, now),
  );
  const rank: Record<ChannelStatus, number> = {
    no_consumer: 0,
    high_failure: 1,
    lagging: 2,
    healthy: 3,
    idle: 4,
  };
  return rows
    .sort(
      (a, b) =>
        rank[a.row.status] - rank[b.row.status] ||
        b.traffic - a.traffic ||
        a.row.channel.localeCompare(b.row.channel),
    )
    .map((x) => x.row);
}

/** Một dòng channel kèm tổng lưu lượng để sắp xếp */
function channelRow(
  metrics: MessagingMetricsService,
  rules: MessagingRules,
  name: string,
  win: MetricWindow | null,
  backlog: BacklogSample | null,
  queues: QueueSnapshot[] | null,
  now: number,
) {
  const m = metrics.channel(win, name);
  const waiting = backlog?.channels.filter((c) => c.channel === name) ?? [];
  const queue = waiting[0]?.queue ?? win?.channelQueue.get(name) ?? null;
  const lag = backlog ? waiting.reduce((s, c) => s + c.waiting, 0) : null;
  const oldest = waiting.reduce<number | null>(
    (min, c) => (c.oldestAt !== null && (min === null || c.oldestAt < min) ? c.oldestAt : min),
    null,
  );
  const q = queues?.find((x) => x.name === queue) ?? null;
  const published = m?.published ?? null;
  const consumed = m?.consumed ?? null;
  const row: Omit<ChannelRowDto, 'status'> = {
    channel: name,
    queue,
    failed: m?.failed ?? null,
    retried: m?.retried ?? null,
    deadLettered: m?.deadLettered ?? null,
    publishPerSec: metrics.perSec(win, published),
    consumePerSec: metrics.perSec(win, consumed),
    failureRatePercent: metrics.failureRate(m),
    lag,
    oldestWaitingSec: secondsSince(oldest, now),
    avgMs: m?.processing.avgMs ?? null,
    p95Ms: m?.processing.p95Ms ?? null,
  };
  return {
    row: { ...row, status: channelStatus(rules, row, published, consumed, q) },
    traffic: (published ?? 0) + (consumed ?? 0),
  };
}

/** Xác định trạng thái hoạt động của kênh truyền tin */
function channelStatus(
  r: MessagingRules,
  row: Omit<ChannelRowDto, 'status'>,
  published: number | null,
  consumed: number | null,
  q: QueueSnapshot | null,
): ChannelStatus {
  const ops = (consumed ?? 0) + (row.failed ?? 0);
  if ((row.lag ?? 0) > 0 && q && q.workers !== null && q.workers.length === 0) return 'no_consumer';
  if (ops >= r.minOps && (row.failureRatePercent ?? 0) >= r.failureRatePercent)
    return 'high_failure';
  if ((row.lag ?? 0) >= r.lagWarn) return 'lagging';
  if (published === 0 && ops === 0 && !row.lag) return 'idle';
  return 'healthy';
}

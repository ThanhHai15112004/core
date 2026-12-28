import { Injectable } from '@nestjs/common';
import { CoreConfigService } from '@packages/config/index.js';
import { MessagingMonitoringService } from '@packages/messaging/index.js';
import { MessagingLiveService } from './messaging-live.service.js';
import { MessagingMetricsService } from './messaging-metrics.service.js';
import { secondsSince, startOfDay } from '../helpers/messaging-time.js';
import type {
  MessagingDeadLetterDto,
  MessagingRetriesDto,
} from '../responses/messaging-ops.response.js';

const DEAD_LETTER_LIMIT = 200;
const RETRY_LIMIT = 200;

/** Màn hình Retry và Dead Letter. */
@Injectable()
export class MessagingRetriesService {
  constructor(
    private readonly monitoring: MessagingMonitoringService,
    private readonly metrics: MessagingMetricsService,
    private readonly config: CoreConfigService,
    private readonly liveService: MessagingLiveService,
  ) {}

  /** Message đang chờ thử lại và chính sách retry */
  public async getRetries(): Promise<MessagingRetriesDto> {
    const now = Date.now();
    const [list, todayWin] = await Promise.all([
      this.monitoring.section('retry', () => this.monitoring.retrying(RETRY_LIMIT)),
      this.metrics.window(startOfDay(now), now, now, false),
    ]);
    const d = this.metrics.delivery(todayWin);
    const c = this.config.messaging;
    return {
      retrying: list.available
        ? { available: true, data: list.data.map((m) => this.liveService.messageRow(m)) }
        : list,
      stats: {
        retryingNow: list.available ? list.data.length : null,
        retriedToday: d?.retried ?? null,
        recoveredToday: d?.recovered ?? null,
        deadLetteredToday: d?.deadLettered ?? null,
      },
      policy: {
        maxAttempts: c.maxAttempts,
        backoff: c.maxAttempts > 1 && c.backoffDelayMs > 0 ? c.backoff : 'none',
        initialDelayMs: c.maxAttempts > 1 ? c.backoffDelayMs : 0,
        // Độ trễ của lần retry cuối (exponential: delay × 2^(attempts−2)).
        maxDelayMs:
          c.maxAttempts > 1
            ? c.backoff === 'exponential'
              ? c.backoffDelayMs * 2 ** (c.maxAttempts - 2)
              : c.backoffDelayMs
            : 0,
      },
      retryEnabled: this.liveService.settings().retry,
    };
  }

  /** Lấy danh sách các tin nhắn trong hàng đợi Dead Letter Queue */
  public async getDeadLetter(): Promise<MessagingDeadLetterDto> {
    const now = Date.now();
    const [items, liveState, todayWin] = await Promise.all([
      this.monitoring.section('deadLetter', () => this.monitoring.deadLetters(DEAD_LETTER_LIMIT)),
      this.liveService.readLiveState(),
      this.metrics.window(startOfDay(now), now, now, false),
    ]);
    const bySource = new Map<string, number>();
    if (items.available)
      for (const m of items.data) bySource.set(m.channel, (bySource.get(m.channel) ?? 0) + 1);
    const oldest = items.available
      ? items.data.reduce<number | null>((min, m) => {
          const t = m.finishedAt ?? m.publishedAt;
          return min === null || t < min ? t : min;
        }, null)
      : null;
    return {
      items: items.available
        ? { available: true, data: items.data.map((m) => this.liveService.messageRow(m)) }
        : items,
      total: liveState.queues.available
        ? liveState.queues.data.reduce((s, q) => s + q.counts.failed, 0)
        : null,
      addedToday: this.metrics.delivery(todayWin)?.deadLettered ?? null,
      oldestSec: secondsSince(oldest, now),
      bySource: [...bySource.entries()]
        .map(([channel, count]) => ({ channel, count }))
        .sort((a, b) => b.count - a.count),
      settings: this.liveService.settings(),
    };
  }
}

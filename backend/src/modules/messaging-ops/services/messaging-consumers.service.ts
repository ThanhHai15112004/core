import { Injectable } from '@nestjs/common';
import { QUEUE_JOBS_METRIC } from '@modules/worker-ops/index.js';
import { MessagingLiveService, RECENT_LIMIT } from './messaging-live.service.js';
import { MessagingMetricsService, labelValue } from './messaging-metrics.service.js';
import { chartQueries } from '../helpers/chart-queries.js';
import { errorDto, queueRows } from '../helpers/message-rows.js';
import { MessagingNotFoundException } from '../exceptions/messaging-ops.exceptions.js';
import type {
  ConsumerDetailDto,
  MessagingConsumersDto,
  MessagingRange,
} from '../responses/messaging-ops.response.js';

/** Màn hình Consumers: danh sách và chi tiết. */
@Injectable()
export class MessagingConsumersService {
  constructor(
    private readonly metrics: MessagingMetricsService,
    private readonly liveService: MessagingLiveService,
  ) {}

  /** Lấy danh sách các consumer đang lắng nghe tin nhắn */
  public async getConsumers(range: MessagingRange): Promise<MessagingConsumersDto> {
    const now = Date.now();
    const [win, liveState] = await Promise.all([
      this.liveService.rangeWindow(range, now),
      this.liveService.readLiveState(),
    ]);
    const queues = queueRows(liveState, now);
    return {
      consumers: this.liveService.consumerRows(win, liveState),
      unconsumed: queues.available
        ? queues.data.filter((q) => q.waiting > 0 && q.consumers.length === 0 && !q.workers)
        : [],
    };
  }

  /** Lấy thông tin chi tiết về một consumer chỉ định */
  public async getConsumerDetail(name: string, range: MessagingRange): Promise<ConsumerDetailDto> {
    const now = Date.now();
    const [win, liveState] = await Promise.all([
      this.liveService.rangeWindow(range, now),
      this.liveService.readLiveState(),
    ]);
    const row = this.liveService.consumerRows(win, liveState).find((c) => c.consumer === name);
    if (!row) throw new MessagingNotFoundException('messaging.error.consumerNotFound', { name });
    const queue = labelValue(row.queue);
    const e = chartQueries(`queue="${queue}"`);
    const [processing, throughput, lag, errors, recent] = await Promise.all([
      this.liveService.series(range, [
        { id: 'processingAvg', unit: 'ms', expr: e.processingAvg },
        { id: 'processingP95', unit: 'ms', expr: e.processingP95 },
      ]),
      this.liveService.series(range, [
        { id: 'consumedPerMin', unit: '/min', expr: e.consumedPerMin },
        { id: 'failedPerMin', unit: '/min', expr: e.failedPerMin },
      ]),
      this.liveService.series(range, [
        {
          id: 'lag',
          unit: 'msgs',
          expr: `max(${QUEUE_JOBS_METRIC}{queue="${queue}",state="waiting"})`,
        },
      ]),
      this.liveService.recentFailures(),
      this.liveService.recentMessages({
        queue: row.queue,
        channel: null,
        status: null,
        producer: null,
        search: '',
      }),
    ]);
    const m = this.metrics.queue(win, row.queue);
    return {
      consumer: row,
      processing,
      throughput,
      lag,
      recentErrors: errors
        .filter((x) => x.queue === row.queue)
        .slice(0, RECENT_LIMIT)
        .map((x) => errorDto(x)),
      recentMessages: recent,
      retry: m
        ? { retried: m.retried, recovered: m.recovered, deadLettered: m.deadLettered }
        : null,
    };
  }
}

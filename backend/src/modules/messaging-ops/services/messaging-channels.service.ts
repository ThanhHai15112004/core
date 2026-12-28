import { Injectable } from '@nestjs/common';
import { MessagingMonitoringService } from '@packages/messaging/index.js';
import { MessagingLiveService, RECENT_LIMIT } from './messaging-live.service.js';
import { labelValue } from './messaging-metrics.service.js';
import { chartQueries } from '../helpers/chart-queries.js';
import { errorDto, queueRows } from '../helpers/message-rows.js';
import { MessagingNotFoundException } from '../exceptions/messaging-ops.exceptions.js';
import type {
  ChannelDetailDto,
  MessagingChannelsDto,
  MessagingRange,
} from '../responses/messaging-ops.response.js';

/** Màn hình Channels: danh sách và chi tiết. */
@Injectable()
export class MessagingChannelsService {
  constructor(
    private readonly monitoring: MessagingMonitoringService,
    private readonly liveService: MessagingLiveService,
  ) {}

  /** Đọc số liệu, queue và message đang chờ theo channel */
  private async channelContext(range: MessagingRange, now: number) {
    const [win, liveState, backlog] = await Promise.all([
      this.liveService.rangeWindow(range, now),
      this.liveService.readLiveState(),
      this.monitoring.usable()
        ? this.monitoring.backlog().catch(() => null)
        : Promise.resolve(null),
    ]);
    return { win, liveState, backlog };
  }

  /** Lấy danh sách các kênh truyền tin nhắn */
  public async getChannels(range: MessagingRange): Promise<MessagingChannelsDto> {
    const now = Date.now();
    const { win, liveState, backlog } = await this.channelContext(range, now);
    return {
      channels: this.liveService.channelRows(win, backlog, liveState, now),
      queues: queueRows(liveState, now),
      backlogSampled: backlog?.sampled ?? null,
      backlogTruncated: backlog?.truncated ?? false,
    };
  }

  /** Lấy thông tin chi tiết của một kênh truyền tin nhắn */
  public async getChannelDetail(name: string, range: MessagingRange): Promise<ChannelDetailDto> {
    const now = Date.now();
    const { win, liveState, backlog } = await this.channelContext(range, now);
    const row = this.liveService
      .channelRows(win, backlog, liveState, now)
      .find((c) => c.channel === name);
    if (!row) throw new MessagingNotFoundException('messaging.error.channelNotFound', { name });
    const e = chartQueries(`channel="${labelValue(name)}"`);
    const [throughput, processing, errors, recent] = await Promise.all([
      this.liveService.series(range, [
        { id: 'published', unit: '/s', expr: e.published },
        { id: 'consumed', unit: '/s', expr: e.consumed },
        { id: 'failed', unit: '/s', expr: e.failed },
      ]),
      this.liveService.series(range, [
        { id: 'processingAvg', unit: 'ms', expr: e.processingAvg },
        { id: 'processingP95', unit: 'ms', expr: e.processingP95 },
      ]),
      this.liveService.recentFailures(),
      this.liveService.recentMessages({
        queue: row.queue,
        channel: name,
        status: null,
        producer: null,
        search: '',
      }),
    ]);
    return {
      channel: row,
      throughput,
      processing,
      consumers: this.liveService.consumerRows(win, liveState).filter((c) => c.queue === row.queue),
      recentErrors: errors
        .filter((x) => x.channel === name)
        .slice(0, RECENT_LIMIT)
        .map((x) => errorDto(x)),
      recentMessages: recent,
    };
  }
}

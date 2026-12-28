import { Injectable } from '@nestjs/common';
import { CoreConfigService } from '@packages/config/index.js';
import { CoreI18nService } from '@packages/i18n/index.js';
import {
  MessagingMonitoringService,
  type BacklogSample,
  type ConsumerRegistration,
  type MessageFilter,
  type MessageSummary,
  type MessagingErrorRecord,
} from '@packages/messaging/index.js';
import { MessagingMetricsService, type MetricWindow } from './messaging-metrics.service.js';
import { channelRows } from '../helpers/channel-rows.js';
import { consumerRows } from '../helpers/consumer-rows.js';
import { messageRow, type LiveState } from '../helpers/message-rows.js';
import { MESSAGING_RANGES } from '../helpers/messaging-ranges.js';
import { MINUTE } from '../helpers/messaging-time.js';
import type {
  ChannelRowDto,
  ConsumerRowDto,
  MessageRowDto,
  MessagingRange,
  MessagingSeriesDto,
  MessagingSettingsDto,
  SectionDto,
} from '../responses/messaging-ops.response.js';

export const ERROR_LIST_LIMIT = 200;
export const RECENT_LIMIT = 20;

type SeriesDef = { id: string; unit: string; expr: string };

/** Số liệu đang chạy mà nhiều màn hình cùng dùng: queue, channel, consumer, message, biểu đồ. */
@Injectable()
export class MessagingLiveService {
  constructor(
    private readonly monitoring: MessagingMonitoringService,
    private readonly metrics: MessagingMetricsService,
    private readonly config: CoreConfigService,
    private readonly i18n: CoreI18nService,
  ) {}

  /** Lấy phần cấu hình dành cho việc theo dõi hệ thống tin nhắn (messaging) */
  private get cfg() {
    return this.config.messaging;
  }

  /** Lấy ngưỡng dung lượng (byte) để coi một tin nhắn là quá lớn */
  private get largeBytes() {
    return this.cfg.largeMessageKb * 1024;
  }

  /** Lấy các thao tác quản trị được phép làm trên message */
  public settings(): MessagingSettingsDto {
    const c = this.cfg;
    /** Broker có hỗ trợ thao tác này không */
    const s = (cap: Parameters<MessagingMonitoringService['supports']>[0]) =>
      this.monitoring.supports(cap);
    return {
      retry: c.retry && s('retry'),
      replay: c.replay && s('replay'),
      discard: c.discard && s('discard'),
      payload: c.payload && s('browse'),
    };
  }

  /** Xác định khoảng thời gian đầu và cuối theo dải thời gian yêu cầu */
  public rangeWindow(range: MessagingRange, now: number) {
    return this.metrics.window(now - MESSAGING_RANGES[range] * MINUTE, now, now);
  }

  /** Đọc cùng lúc queue và consumer đang nghe */
  public async readLiveState(): Promise<LiveState> {
    const [queues, consumers] = await Promise.all([
      this.monitoring.section('queueDepth', () => this.monitoring.queues()),
      this.monitoring.consumers().catch(() => [] as ConsumerRegistration[]),
    ]);
    return { queues, consumers };
  }

  /** Các dòng của bảng channel */
  public channelRows(
    win: MetricWindow | null,
    backlog: BacklogSample | null,
    liveState: LiveState,
    now: number,
  ): ChannelRowDto[] {
    return channelRows(this.metrics, this.cfg.rules, win, backlog, liveState, now);
  }

  /** Các dòng của bảng consumer */
  public consumerRows(win: MetricWindow | null, liveState: LiveState): ConsumerRowDto[] {
    return consumerRows(this.metrics, this.cfg.rules, win, liveState);
  }

  /** Một dòng của bảng message */
  public messageRow(m: MessageSummary): MessageRowDto {
    return messageRow(m, this.largeBytes);
  }

  /** Dữ liệu biểu đồ kèm tên hiển thị */
  public async series(range: MessagingRange, defs: SeriesDef[]): Promise<MessagingSeriesDto[]> {
    const { series } = await this.metrics.series(MESSAGING_RANGES[range], defs);
    return series.map((d) => ({
      id: d.id,
      label: this.i18n.t(`messaging.series.${d.id}`),
      unit: d.unit,
      points: d.points,
    }));
  }

  /** Lấy danh sách các tin nhắn được phát hành gần đây */
  public recentMessages(filter: MessageFilter): Promise<SectionDto<MessageRowDto[]>> {
    return this.monitoring.section('browse', async () => {
      const page = await this.monitoring.listMessages(filter, RECENT_LIMIT);
      return page.messages.slice(0, RECENT_LIMIT).map((m) => this.messageRow(m));
    });
  }

  /** Job lỗi còn trong broker; broker mất kết nối → rỗng (trang chi tiết đã báo mất kết nối ở phần khác). */
  public recentFailures(): Promise<MessagingErrorRecord[]> {
    return this.monitoring.usable()
      ? this.monitoring.failures(ERROR_LIST_LIMIT).catch(() => [] as MessagingErrorRecord[])
      : Promise.resolve([]);
  }
}

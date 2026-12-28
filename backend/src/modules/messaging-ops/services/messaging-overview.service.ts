import { Injectable } from '@nestjs/common';
import { MessagingMonitoringService, type MessageSummary } from '@packages/messaging/index.js';
import { QUEUE_JOBS_METRIC } from '@modules/worker-ops/index.js';
import { MessagingAlertsService } from './messaging-alerts.service.js';
import { MessagingLiveService } from './messaging-live.service.js';
import { MessagingMetricsService } from './messaging-metrics.service.js';
import { queueRows } from '../helpers/message-rows.js';
import { chartQueries } from '../helpers/chart-queries.js';
import { DAY, startOfDay } from '../helpers/messaging-time.js';
import { dayReport, lagTrend, publishConsumeBalance } from '../helpers/overview-numbers.js';
import type {
  MessagingMetric,
  MessagingMetricsDto,
  MessagingOverviewDto,
  MessagingRange,
  SectionDto,
} from '../responses/messaging-ops.response.js';

const OVERVIEW_CHANNELS = 8;
const LAG_TREND_MIN = 15;

type SeriesDef = { id: string; unit: string; expr: string };

/** Trang tổng quan Messaging Monitor và biểu đồ của nó. */
@Injectable()
export class MessagingOverviewService {
  constructor(
    private readonly monitoring: MessagingMonitoringService,
    private readonly metrics: MessagingMetricsService,
    private readonly liveService: MessagingLiveService,
    private readonly alerts: MessagingAlertsService,
  ) {}

  /** Trang tổng quan: tình trạng broker, các con số chính, channel nhiều lưu lượng, dead letter, cảnh báo */
  public async getOverview(range: MessagingRange): Promise<MessagingOverviewDto> {
    const now = Date.now();
    // Bước 1: đọc hết số liệu cần dùng
    const data = await this.loadOverviewData(range, now);
    const { win, ago, todayWin, yesterdayWin, liveState, backlog, alerts, dlq } = data;
    // Bước 2: tính tốc độ, lượng đang chờ và các bảng
    const delivery = this.metrics.delivery(win);
    const queues = queueRows(liveState, now);
    const channels = this.liveService.channelRows(win, backlog, liveState, now);
    const lagNow = queues.available ? queues.data.reduce((s, q) => s + q.waiting, 0) : null;
    const pub = this.metrics.perSec(win, delivery?.published ?? null);
    const con = this.metrics.perSec(win, delivery?.consumed ?? null);
    /** Tính tổng các giá trị trong mảng số liệu */
    const sum = (k: 'delayed' | 'failed' | 'workers') =>
      queues.available ? queues.data.reduce((s, q) => s + (q[k] ?? 0), 0) : null;
    // Bước 3: trả kết quả
    return {
      provider: this.monitoring.info(),
      capabilities: [...this.monitoring.capabilities],
      health: this.alerts.health(alerts),
      kpis: {
        publishedPerSec: pub,
        consumedPerSec: con,
        lag: lagNow,
        failed: delivery ? delivery.failed + delivery.publishFailures : null,
        retrying: sum('delayed'),
        deadLetter: sum('failed'),
        consumers: sum('workers'),
        channels: channels.length,
      },
      balance: publishConsumeBalance(pub, con, delivery, lagNow),
      lagTrend: lagTrend(lagNow, ago),
      processing: this.metrics.processing(win),
      delivery: delivery && {
        published: delivery.published,
        consumed: delivery.consumed,
        retried: delivery.retried,
        deadLettered: delivery.deadLettered,
        recovered: delivery.recovered,
        failureRatePercent: delivery.failureRatePercent,
      },
      queues,
      topChannels: channels.slice(0, OVERVIEW_CHANNELS),
      deadLetter: this.latestDeadLetters(dlq, sum('failed')),
      alerts,
      report: {
        today: dayReport(this.metrics, todayWin),
        yesterday: dayReport(this.metrics, yesterdayWin),
      },
    };
  }

  /** Đọc cùng lúc số liệu các khoảng thời gian, queue, backlog, cảnh báo và dead letter */
  private async loadOverviewData(range: MessagingRange, now: number) {
    const today = startOfDay(now);
    const [win, ago, todayWin, yesterdayWin, liveState, backlog, alerts, dlq] = await Promise.all([
      this.liveService.rangeWindow(range, now),
      this.metrics.lagAgo(LAG_TREND_MIN),
      this.metrics.window(today, now, now, false),
      this.metrics.window(today - DAY, today, now, false),
      this.liveService.readLiveState(),
      this.monitoring.usable()
        ? this.monitoring.backlog().catch(() => null)
        : Promise.resolve(null),
      this.alerts.alerts(),
      this.monitoring.section('deadLetter', () => this.monitoring.deadLetters(3)),
    ]);
    return { win, ago, todayWin, yesterdayWin, liveState, backlog, alerts, dlq };
  }

  /** Tổng số và 3 message mới nhất trong Dead Letter */
  private latestDeadLetters(
    dlq: SectionDto<MessageSummary[]>,
    total: number | null,
  ): MessagingOverviewDto['deadLetter'] {
    return dlq.available
      ? {
          available: true,
          data: {
            total: total ?? dlq.data.length,
            latest: dlq.data.slice(0, 3).map((m) => this.liveService.messageRow(m)),
          },
        }
      : dlq;
  }

  /** Lấy các chỉ số đo lường hiệu năng và vận hành của hệ thống */
  public async getMetrics(
    range: MessagingRange,
    metric: MessagingMetric,
  ): Promise<MessagingMetricsDto> {
    const e = chartQueries();
    /** Lấy danh sách hoặc số lượng tin nhắn đang chờ xử lý */
    const waiting = (state: string) =>
      `sum(max by (queue) (${QUEUE_JOBS_METRIC}{state="${state}"}))`;
    const defs: Record<MessagingMetric, SeriesDef[]> = {
      throughput: [
        { id: 'published', unit: '/s', expr: e.published },
        { id: 'consumed', unit: '/s', expr: e.consumed },
        { id: 'failed', unit: '/s', expr: e.failed },
      ],
      lag: [
        { id: 'lag', unit: 'msgs', expr: waiting('waiting') },
        { id: 'deadLetterSize', unit: 'msgs', expr: waiting('failed') },
      ],
      failures: [
        { id: 'failedPerMin', unit: '/min', expr: e.failedPerMin },
        { id: 'retriedPerMin', unit: '/min', expr: e.retriedPerMin },
        { id: 'deadLetteredPerMin', unit: '/min', expr: e.deadLetteredPerMin },
        { id: 'publishFailedPerMin', unit: '/min', expr: e.publishFailedPerMin },
      ],
      processing: [
        { id: 'processingAvg', unit: 'ms', expr: e.processingAvg },
        { id: 'processingP95', unit: 'ms', expr: e.processingP95 },
        { id: 'processingP99', unit: 'ms', expr: e.processingP99 },
      ],
    };
    const series = await this.liveService.series(range, defs[metric]);
    return { series: series.filter((s, i) => i === 0 || s.points.length > 0) };
  }
}

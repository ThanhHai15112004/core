import { Injectable } from '@nestjs/common';
import { CoreConfigService } from '@packages/config/index.js';
import { LocaleContext } from '@packages/i18n/index.js';
import { QueueMonitoringService } from '@packages/queue/index.js';
import { WorkerAlertsService } from './worker-alerts.service.js';
import { WorkerEventsService } from './worker-events.service.js';
import { WorkerLiveService } from './worker-live.service.js';
import { WorkerMetricsService, type MetricWindow } from './worker-metrics.service.js';
import { stalledJobs } from './worker-monitor.service.js';
import { DAY, secondsSince, startOfDay } from './worker-utils.js';
import {
  brokerWorkerCount,
  completedDistribution,
  dayReport,
  oldestWaitingQueue,
} from '../helpers/overview-numbers.js';
import { concurrency, rates, type LiveState } from '../helpers/queue-rows.js';
import type {
  BackgroundStatus,
  QueueRowDto,
  RateBalanceDto,
  SectionDto,
  WorkerOverviewDto,
  WorkerRange,
} from '../responses/worker-ops.response.js';

const STALLED_SCAN = 200;
const RETRYING_SCAN = 500;
const OVERVIEW_CACHE_TTL_MS = 5_000;
const DAILY_METRIC_BUCKET_MS = 15_000;

/** Màn hình Tổng quan Worker & Queue và tín hiệu cho sidebar. */
@Injectable()
export class WorkerOverviewService {
  private readonly cachedOverviewByKey = new Map<
    string,
    { value: WorkerOverviewDto; expiresAt: number }
  >();
  private readonly inflightOverviewByKey = new Map<string, Promise<WorkerOverviewDto>>();

  constructor(
    private readonly monitoring: QueueMonitoringService,
    private readonly metrics: WorkerMetricsService,
    private readonly config: CoreConfigService,
    private readonly liveService: WorkerLiveService,
    private readonly alerts: WorkerAlertsService,
    private readonly events: WorkerEventsService,
  ) {}

  /** Xóa số liệu tổng quan worker đang nhớ tạm trong RAM để lần sau tính lại */
  public clearCache(): void {
    this.cachedOverviewByKey.clear();
  }

  /** Tín hiệu gọn cho sidebar monitoring — bỏ qua 42 query báo cáo ngày và scan job retry. */
  public async getSidebarSignal(range: WorkerRange = '15m'): Promise<{
    healthStatus: BackgroundStatus;
    noConsumerCount: number;
    stalled: number;
    failed: number;
    ratesState: RateBalanceDto['state'];
  }> {
    const now = Date.now();
    const [win, liveState, alerts, events, active] = await Promise.all([
      this.liveService.rangeWindow(range, now),
      this.liveService.readLiveState(),
      this.alerts.alerts(),
      this.events.eventsSince(now - DAY),
      this.monitoring.usable()
        ? this.monitoring.provider.jobs(null, ['active'], STALLED_SCAN).catch(() => null)
        : Promise.resolve(null),
    ]);
    const queues = this.liveService.queueRows(liveState, win, now);
    const workers = this.liveService.workerRows(liveState, now);
    const waiting = queues.available ? queues.data.reduce((s, q) => s + q.waiting, 0) : null;
    const failed = queues.available ? queues.data.reduce((s, q) => s + q.failed, 0) : 0;

    return {
      healthStatus: this.alerts.health(liveState, alerts, events, workers.length).status,
      noConsumerCount: queues.available
        ? queues.data.filter((q) => q.status === 'no_consumer').length
        : 0,
      stalled: active ? stalledJobs(active, this.config.queue.rules.stalledMin, now).length : 0,
      failed,
      ratesState: rates(this.metrics, win, null, waiting).state,
    };
  }

  /** Lấy số liệu tổng quan worker và hàng đợi; nhớ tạm 5 giây, nhiều người hỏi cùng lúc chỉ tính một lần */
  public async getOverview(range: WorkerRange): Promise<WorkerOverviewDto> {
    const key = `${range}:${LocaleContext.get() ?? 'default'}`;
    const now = Date.now();
    const cached = this.cachedOverviewByKey.get(key);
    if (cached && cached.expiresAt > now) {
      return cached.value;
    }
    const existing = this.inflightOverviewByKey.get(key);
    if (existing) {
      return existing;
    }

    const task = this.buildOverview(range).then((overview) => {
      this.cachedOverviewByKey.set(key, {
        value: overview,
        expiresAt: Date.now() + OVERVIEW_CACHE_TTL_MS,
      });
      return overview;
    });
    this.inflightOverviewByKey.set(key, task);
    try {
      return await task;
    } finally {
      if (this.inflightOverviewByKey.get(key) === task) {
        this.inflightOverviewByKey.delete(key);
      }
    }
  }

  /** Gom số liệu tổng quan worker và hàng đợi: việc đang chờ, lỗi, tốc độ, cảnh báo, hôm nay và hôm qua */
  private async buildOverview(range: WorkerRange): Promise<WorkerOverviewDto> {
    const now = Date.now();
    // Bước 1: đọc hết số liệu cần dùng
    const data = await this.loadOverviewData(range, now);
    const { win, todayWin, yesterdayWin, liveState, alerts, events, retrying, active } = data;
    // Bước 2: dựng bảng queue, bảng worker và các con số đầu trang
    const queues = this.liveService.queueRows(liveState, win, now);
    const workers = this.liveService.workerRows(liveState, now);
    const kpis = this.overviewKpis(
      win,
      liveState,
      queues,
      workers.length,
      retrying?.length ?? null,
    );
    const oldest = liveState.queues.available ? oldestWaitingQueue(liveState.queues.data) : null;
    const { product, backend, endpoint } = this.monitoring.provider.info();
    return {
      generatedAt: new Date(now).toISOString(),
      range,
      provider: { product, backend, endpoint },
      environment: this.config.app.env,
      capabilities: [...this.monitoring.provider.capabilities],
      health: this.alerts.health(liveState, alerts, events, workers.length),
      kpis,
      rates: rates(this.metrics, win, null, kpis.waiting),
      processing: this.metrics.processing(win),
      wait: {
        ...this.metrics.wait(win),
        oldestSec: secondsSince(oldest?.oldestWaitingAt ?? null, now),
        oldestJobId: oldest?.oldestWaitingId ?? null,
      },
      concurrency: concurrency(liveState, null),
      queues,
      distribution: completedDistribution(this.metrics, win, queues),
      failures: {
        stalled: active
          ? stalledJobs(active, this.config.queue.rules.stalledMin, now).length
          : null,
      },
      alerts,
      report: {
        today: dayReport(this.metrics, todayWin),
        yesterday: dayReport(this.metrics, yesterdayWin),
      },
      settings: this.liveService.settings(),
    };
  }

  /** Đọc cùng lúc số liệu các khoảng thời gian, queue, cảnh báo, sự kiện và job */
  private async loadOverviewData(range: WorkerRange, now: number) {
    const today = startOfDay(now);
    const metricNow = Math.max(
      today + 1_000,
      Math.floor(now / DAILY_METRIC_BUCKET_MS) * DAILY_METRIC_BUCKET_MS,
    );
    const [win, todayWin, yesterdayWin, liveState, alerts, events, retrying, active] =
      await Promise.all([
        this.liveService.rangeWindow(range, now),
        this.metrics.window(today, metricNow, metricNow),
        this.metrics.window(today - DAY, today, metricNow),
        this.liveService.readLiveState(),
        this.alerts.alerts(),
        this.events.eventsSince(now - DAY),
        this.monitoring.usable()
          ? this.monitoring.provider.jobs(null, ['retrying'], RETRYING_SCAN).catch(() => null)
          : Promise.resolve(null),
        this.monitoring.usable()
          ? this.monitoring.provider.jobs(null, ['active'], STALLED_SCAN).catch(() => null)
          : Promise.resolve(null),
      ]);
    return { win, todayWin, yesterdayWin, liveState, alerts, events, retrying, active };
  }

  /** Các con số lớn ở đầu trang tổng quan */
  private overviewKpis(
    win: MetricWindow | null,
    liveState: LiveState,
    queues: SectionDto<QueueRowDto[]>,
    workerCount: number,
    retrying: number | null,
  ): WorkerOverviewDto['kpis'] {
    const counts = this.metrics.counts(win);
    /** Tính tổng các giá trị trong mảng số liệu */
    const sum = (k: 'waiting' | 'active' | 'delayed' | 'failed') =>
      queues.available ? queues.data.reduce((s, q) => s + q[k], 0) : null;
    return {
      workers: workerCount,
      brokerWorkers: liveState.queues.available ? brokerWorkerCount(liveState.queues.data) : null,
      waiting: sum('waiting'),
      active: sum('active'),
      failed: sum('failed'),
      delayed: sum('delayed'),
      retrying,
      throughputPerMin: this.metrics.perMin(win, counts.completed),
      avgDurationMs: this.metrics.processing(win).avgMs,
      failedInRange: counts.failed,
    };
  }
}

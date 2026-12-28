import { Injectable } from '@nestjs/common';
import { CoreConfigService } from '@packages/config/index.js';
import { CoreI18nService } from '@packages/i18n/index.js';
import { round } from '@packages/metrics/index.js';
import { QueueMonitoringService, type JobState } from '@packages/queue/index.js';
import { WorkerAlertsService } from './worker-alerts.service.js';
import { WorkerLiveService } from './worker-live.service.js';
import { WorkerMetricsService } from './worker-metrics.service.js';
import { concurrency, rates } from '../helpers/queue-rows.js';
import { workerChartSeries } from '../helpers/chart-series.js';
import { sectionError } from '../helpers/queue-action-errors.js';
import { WORKER_RANGES } from '../helpers/worker-ranges.js';
import { WorkerNotFoundException } from '../exceptions/worker-ops.exceptions.js';
import type {
  JobRowDto,
  QueueDetailDto,
  QueueJobsDto,
  QueuesListDto,
  WorkerMetric,
  WorkerMetricsDto,
  WorkerRange,
  WorkerSeriesDto,
} from '../responses/worker-ops.response.js';

const RECENT_JOBS = 20;

/** Màn hình Queues: danh sách, chi tiết, job và biểu đồ. */
@Injectable()
export class WorkerQueuesService {
  constructor(
    private readonly monitoring: QueueMonitoringService,
    private readonly metrics: WorkerMetricsService,
    private readonly config: CoreConfigService,
    private readonly i18n: CoreI18nService,
    private readonly liveService: WorkerLiveService,
    private readonly alerts: WorkerAlertsService,
  ) {}

  /** Dữ liệu biểu đồ theo loại đang chọn */
  public async getMetrics(
    range: WorkerRange,
    metric: WorkerMetric,
    queue: string | null,
  ): Promise<WorkerMetricsDto> {
    if (queue) this.liveService.assertQueue(queue);
    // `assertQueue` đã kiểm tra tên queue có thật — vẫn bỏ dấu nháy để PromQL an toàn.
    const q = queue?.replaceAll('"', '') ?? null;
    const res = await this.metrics.series(WORKER_RANGES[range], workerChartSeries(q)[metric]);
    const series = res.series.map((s): WorkerSeriesDto => ({
      id: s.id,
      label: this.i18n.t(`worker.series.${s.id}`),
      unit: s.unit,
      points: s.points,
    }));
    const list = series.filter((s, i) => i === 0 || s.points.length > 0);
    return { unit: list[0]?.unit ?? '', series: list };
  }

  /** Danh sách queue kèm số liệu trong khoảng thời gian và ngưỡng cảnh báo */
  public async getQueues(range: WorkerRange): Promise<QueuesListDto> {
    const now = Date.now();
    const [win, liveState] = await Promise.all([
      this.liveService.rangeWindow(range, now),
      this.liveService.readLiveState(),
    ]);
    const r = this.config.queue.rules;
    return {
      range,
      queues: this.liveService.queueRows(liveState, win, now),
      thresholds: { backlogWarn: r.backlogWarn, backlogCrit: r.backlogCrit },
    };
  }

  /** Chi tiết một queue: số liệu, worker đang nghe, job gần đây và cảnh báo */
  public async getQueue(name: string, range: WorkerRange): Promise<QueueDetailDto> {
    this.liveService.assertQueue(name);
    const now = Date.now();
    const [win, liveState, alerts, recent] = await Promise.all([
      this.liveService.rangeWindow(range, now),
      this.liveService.readLiveState(),
      this.alerts.alerts(),
      this.liveService.jobs(
        name,
        ['active', 'waiting', 'prioritized', 'delayed', 'retrying', 'completed', 'failed'],
        10,
        now,
      ),
    ]);
    if (!liveState.queues.available) throw sectionError(liveState.queues);
    const info = liveState.queues.data.find((q) => q.name === name);
    if (!info) throw new WorkerNotFoundException('worker.error.queueNotFound', { name });
    const row = this.liveService.queueRow(info, win, liveState, now);
    const r = this.config.queue.rules;
    /** Mốc hoạt động gần nhất của một job, dùng để sắp xếp */
    const activity = (j: JobRowDto) =>
      Date.parse(j.finishedAt ?? j.processedAt ?? j.runAt ?? j.createdAt);
    return {
      queue: row,
      wait: {
        ...this.metrics.wait(win, name),
        oldestSec: row.oldestWaitingSec,
        oldestJobId: row.oldestWaitingId,
      },
      processing: this.metrics.processing(win, name),
      rates: rates(this.metrics, win, name, row.waiting),
      capacity: {
        waiting: row.waiting,
        warn: r.backlogWarn,
        crit: r.backlogCrit,
        percentOfWarn: r.backlogWarn > 0 ? round((row.waiting / r.backlogWarn) * 100, 1) : 0,
      },
      concurrency: concurrency(liveState, name),
      workers: this.liveService.workerRows(liveState, now).filter((w) => w.queues.includes(name)),
      brokerWorkers: info.workers,
      recentJobs: recent.available
        ? {
            available: true,
            data: [...recent.data].sort((a, b) => activity(b) - activity(a)).slice(0, RECENT_JOBS),
          }
        : recent,
      defaults: this.monitoring.provider.defaults(),
      alerts: alerts.filter((a) => a.queue === name),
      settings: this.liveService.settings(),
    };
  }

  /** Lấy danh sách các job trong hàng đợi theo trạng thái lọc */
  public async getQueueJobs(
    name: string,
    states: JobState[],
    limit: number,
  ): Promise<QueueJobsDto> {
    this.liveService.assertQueue(name);
    return { limit, jobs: await this.liveService.jobs(name, states, limit, Date.now()) };
  }
}

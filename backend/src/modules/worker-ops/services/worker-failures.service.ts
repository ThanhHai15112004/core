import { Injectable } from '@nestjs/common';
import { CoreConfigService } from '@packages/config/index.js';
import { QueueMonitoringService, type DelayReason, type QueueInfo } from '@packages/queue/index.js';
import { WorkerAlertsService } from './worker-alerts.service.js';
import { WorkerLiveService } from './worker-live.service.js';
import { WorkerMetricsService, type MetricWindow } from './worker-metrics.service.js';
import { stalledJobs } from './worker-monitor.service.js';
import { MINUTE, iso, secondsSince, startOfDay } from './worker-utils.js';
import { failureReasons, failureSpike } from '../helpers/failure-summary.js';
import { jobRow } from '../helpers/job-rows.js';
import type {
  DelayedDto,
  FailuresDto,
  JobRowDto,
  SectionDto,
  WorkerRange,
} from '../responses/worker-ops.response.js';

const JOB_SAMPLE = 100;
const STALLED_SCAN = 200;
const DELAYED_LIMIT = 200;
/** Cửa sổ ngắn để phát hiện failure spike, so với baseline 1 giờ trước đó. */
const SPIKE_WINDOW_MS = 5 * MINUTE;

/** Màn hình Lỗi và Job bị trì hoãn. */
@Injectable()
export class WorkerFailuresService {
  constructor(
    private readonly monitoring: QueueMonitoringService,
    private readonly metrics: WorkerMetricsService,
    private readonly config: CoreConfigService,
    private readonly liveService: WorkerLiveService,
    private readonly alerts: WorkerAlertsService,
  ) {}

  /** Màn hình Lỗi: số lỗi, nguyên nhân, job đang thử lại / lỗi / treo và dấu hiệu lỗi tăng vọt */
  public async getFailures(range: WorkerRange, queue: string | null): Promise<FailuresDto> {
    if (queue) this.liveService.assertQueue(queue);
    const now = Date.now();
    // Bước 1: đọc số liệu và các job lỗi
    const data = await this.loadFailureData(range, queue, now);
    const { win, todayWin, spikeWin, baseWin, liveState, alerts, retrying, failed, active } = data;
    const infos = liveState.queues.available
      ? liveState.queues.data.filter((q) => !queue || q.name === queue)
      : null;
    // Bước 2: gộp nguyên nhân lỗi từ các job lấy mẫu
    const sample = [
      ...(retrying.available ? retrying.data : []),
      ...(failed.available ? failed.data : []),
    ];
    const r = this.config.queue.rules;
    // Bước 3: trả kết quả
    return {
      stats: this.failureStats(win, todayWin, queue, infos, retrying),
      byQueue: this.failuresByQueue(win, infos ?? []),
      reasons: failureReasons(sample),
      sampled: sample.length,
      retrying,
      failedJobs: failed,
      stalled: active.available
        ? {
            available: true,
            data: stalledJobs(active.data, r.stalledMin, now).map((j) => jobRow(j, now)),
          }
        : active,
      spike: failureSpike(
        this.metrics.counts(spikeWin, queue),
        this.metrics.counts(baseWin, queue),
        r,
        SPIKE_WINDOW_MS,
      ),
      alerts: alerts.filter(
        (a) =>
          ['FAILURE_RATE', 'RETRY_STORM', 'STALLED_JOBS'].includes(a.rule) &&
          (!queue || a.queue === queue),
      ),
      settings: this.liveService.settings(),
    };
  }

  /** Đọc cùng lúc số liệu các khoảng thời gian, cảnh báo và job lỗi / đang chạy */
  private async loadFailureData(range: WorkerRange, queue: string | null, now: number) {
    const [win, todayWin, spikeWin, baseWin, liveState, alerts, retrying, failed, active] =
      await Promise.all([
        this.liveService.rangeWindow(range, now),
        this.metrics.window(startOfDay(now), now, now),
        this.metrics.window(now - SPIKE_WINDOW_MS, now, now),
        this.metrics.window(now - SPIKE_WINDOW_MS - 60 * MINUTE, now - SPIKE_WINDOW_MS, now),
        this.liveService.readLiveState(),
        this.alerts.alerts(),
        this.liveService.jobs(queue, ['retrying'], JOB_SAMPLE, now),
        this.liveService.jobs(queue, ['failed'], JOB_SAMPLE, now),
        this.monitoring.section('stalled', () =>
          this.monitoring.provider.jobs(queue, ['active'], STALLED_SCAN),
        ),
      ]);
    return { win, todayWin, spikeWin, baseWin, liveState, alerts, retrying, failed, active };
  }

  /** Các con số lỗi trong khoảng đang chọn và trong hôm nay */
  private failureStats(
    win: MetricWindow | null,
    todayWin: MetricWindow | null,
    queue: string | null,
    infos: QueueInfo[] | null,
    retrying: SectionDto<JobRowDto[]>,
  ): FailuresDto['stats'] {
    const c = this.metrics.counts(win, queue);
    const t = this.metrics.counts(todayWin, queue);
    return {
      failed: c.failed,
      failureRatePercent: c.failureRatePercent,
      retryingNow: retrying.available ? retrying.data.length : null,
      retried: c.retried,
      recovered: c.recovered,
      exhausted: c.exhausted,
      deadLetter: infos ? infos.reduce((s, q) => s + q.counts.failed, 0) : null,
      failedToday: t.failed,
      retriedToday: t.retried,
      recoveredToday: t.recovered,
      exhaustedToday: t.exhausted,
    };
  }

  /** Những queue có lỗi, nhiều nhất đứng đầu */
  private failuresByQueue(win: MetricWindow | null, infos: QueueInfo[]) {
    return infos
      .map((q) => ({
        queue: q.name,
        failures: this.metrics.counts(win, q.name).failed,
        failed: q.counts.failed,
      }))
      .filter((q) => q.failures + q.failed > 0)
      .sort((a, b) => b.failures - a.failures || b.failed - a.failed);
  }

  /** Lấy danh sách các job đang bị trì hoãn trong hàng đợi */
  public async getDelayed(): Promise<DelayedDto> {
    const now = Date.now();
    const [liveState, jobs] = await Promise.all([
      this.liveService.readLiveState(),
      this.liveService.jobs(null, ['delayed', 'retrying'], DELAYED_LIMIT, now),
    ]);
    const byReason: Record<DelayReason, number> = { retry: 0, repeat: 0, delay: 0 };
    let next: number | null = null;
    let oldest: number | null = null;
    if (jobs.available)
      for (const j of jobs.data) {
        if (j.delayReason) byReason[j.delayReason]++;
        const runAt = j.runAt ? Date.parse(j.runAt) : null;
        if (runAt !== null && (next === null || runAt < next)) next = runAt;
        const created = Date.parse(j.createdAt);
        if (oldest === null || created < oldest) oldest = created;
      }
    return {
      total: liveState.queues.available
        ? liveState.queues.data.reduce((s, q) => s + q.counts.delayed, 0)
        : null,
      nextDueAt: iso(next),
      oldestSec: secondsSince(oldest, now),
      byReason,
      jobs: jobs.available
        ? {
            available: true,
            data: [...jobs.data].sort(
              (a, b) => Date.parse(a.runAt ?? a.createdAt) - Date.parse(b.runAt ?? b.createdAt),
            ),
          }
        : jobs,
    };
  }
}

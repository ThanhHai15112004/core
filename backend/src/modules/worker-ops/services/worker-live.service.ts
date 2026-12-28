import { Injectable } from '@nestjs/common';
import { CoreConfigService } from '@packages/config/index.js';
import {
  MessagingMonitoringService,
  type ConsumerRegistration,
} from '@packages/messaging/index.js';
import { QueueMonitoringService, type JobState, type QueueInfo } from '@packages/queue/index.js';
import { RedisService } from '@packages/redis/index.js';
import { WorkerMetricsService, type MetricWindow } from './worker-metrics.service.js';
import { MINUTE, readWorkerHeartbeat } from './worker-utils.js';
import { jobRow } from '../helpers/job-rows.js';
import { queueRow, queueRows, type LiveState } from '../helpers/queue-rows.js';
import { workerRows } from '../helpers/worker-instance-rows.js';
import { WORKER_RANGES } from '../helpers/worker-ranges.js';
import { WorkerNotFoundException } from '../exceptions/worker-ops.exceptions.js';
import type {
  QueueRowDto,
  SectionDto,
  WorkerRange,
  WorkerRowDto,
  WorkerSettingsDto,
} from '../responses/worker-ops.response.js';

/** Số liệu đang chạy mà nhiều màn hình cùng dùng: queue, worker, job, thao tác được phép. */
@Injectable()
export class WorkerLiveService {
  constructor(
    private readonly monitoring: QueueMonitoringService,
    private readonly messaging: MessagingMonitoringService,
    private readonly metrics: WorkerMetricsService,
    private readonly config: CoreConfigService,
    private readonly redis: RedisService,
  ) {}

  /** Trả về phần cấu hình hàng đợi (queue) */
  private get cfg() {
    return this.config.queue;
  }

  /** Lấy các thao tác quản trị được phép làm trên queue */
  public settings(): WorkerSettingsDto {
    const c = this.cfg;
    /** Nhà cung cấp queue có hỗ trợ thao tác này không */
    const s = (cap: Parameters<QueueMonitoringService['supports']>[0]) =>
      this.monitoring.supports(cap);
    return {
      pause: c.pause && s('pause'),
      retryFailed: c.retryFailed && s('retryFailed'),
      retryFailedMax: c.retryFailedMax,
      drain: c.drain && s('drain'),
    };
  }

  /** Xác định khoảng thời gian đầu và cuối theo dải thời gian yêu cầu */
  public rangeWindow(range: WorkerRange, now: number) {
    return this.metrics.window(now - WORKER_RANGES[range] * MINUTE, now, now);
  }

  /** Đọc cùng lúc queue, consumer đang nghe và heartbeat của worker */
  public async readLiveState(): Promise<LiveState> {
    const [queues, consumers, hb] = await Promise.all([
      this.monitoring.section(null, () => this.monitoring.queues()),
      this.messaging.consumers().catch(() => [] as ConsumerRegistration[]),
      readWorkerHeartbeat(this.redis),
    ]);
    return { queues, consumers, hb };
  }

  /** Một dòng của bảng queue */
  public queueRow(
    q: QueueInfo,
    w: MetricWindow | null,
    liveState: LiveState,
    now: number,
  ): QueueRowDto {
    return queueRow(this.metrics, this.cfg.rules, q, w, liveState, now);
  }

  /** Các dòng của bảng queue, queue có vấn đề đứng trước */
  public queueRows(
    liveState: LiveState,
    w: MetricWindow | null,
    now: number,
  ): SectionDto<QueueRowDto[]> {
    return queueRows(this.metrics, this.cfg.rules, liveState, w, now);
  }

  /** Các dòng của bảng worker */
  public workerRows(liveState: LiveState, now: number): WorkerRowDto[] {
    const th = this.config.runtime.thresholds;
    return workerRows(liveState, th, this.cfg.rules.concurrencyPercent, now);
  }

  /** Lấy danh sách các job trong hàng đợi */
  public jobs(queue: string | null, states: JobState[], limit: number, now: number) {
    return this.monitoring.section('jobs', async () =>
      (await this.monitoring.provider.jobs(queue, states, limit)).map((j) => jobRow(j, now)),
    );
  }

  /** Chặn tên queue không có thật */
  public assertQueue(name: string): void {
    if (!this.monitoring.provider.isKnown(name))
      throw new WorkerNotFoundException('worker.error.queueNotFound', { name });
  }
}

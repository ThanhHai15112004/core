import { Injectable } from '@nestjs/common';
import { round } from '@packages/metrics/index.js';
import { RuntimesService, type RuntimeDetailDto } from '@modules/runtimes/index.js';
import { WorkerLiveService } from './worker-live.service.js';
import { WorkerMetricsService } from './worker-metrics.service.js';
import { startOfDay, waitingOf } from './worker-utils.js';
import { concurrency } from '../helpers/queue-rows.js';
import { brokerWorkerCount } from '../helpers/overview-numbers.js';
import { WorkerNotFoundException } from '../exceptions/worker-ops.exceptions.js';
import type {
  WorkerDetailDto,
  WorkerStabilityDto,
  WorkersListDto,
} from '../responses/worker-ops.response.js';

/** Màn hình Workers: danh sách worker, chi tiết và độ ổn định. */
@Injectable()
export class WorkerInstancesService {
  constructor(
    private readonly metrics: WorkerMetricsService,
    private readonly runtimes: RuntimesService,
    private readonly liveService: WorkerLiveService,
  ) {}

  /** Số lần worker khởi động lại và bị sập trong hôm nay, kèm 10 lần gần nhất */
  private async stability(now: number): Promise<WorkerStabilityDto> {
    const detail = await this.runtimes
      .getDetail('worker')
      .catch(() => null as RuntimeDetailDto | null);
    const today = startOfDay(now);
    const history = detail?.restartHistory ?? [];
    return {
      restartsToday: history.filter((h) => Date.parse(h.at) >= today).length,
      crashesToday: history.filter((h) => h.reasonCode === 'crash' && Date.parse(h.at) >= today)
        .length,
      history: history.slice(0, 10).map((h) => ({
        at: h.at,
        reasonCode: h.reasonCode,
        reason: h.reason,
        downtimeMs: h.downtimeMs,
      })),
    };
  }

  /** Đọc số liệu hôm nay và danh sách worker đang chạy */
  private async workerContext(now: number) {
    const [todayWin, liveState] = await Promise.all([
      this.metrics.window(startOfDay(now), now, now),
      this.liveService.readLiveState(),
    ]);
    return { todayWin, liveState, rows: this.liveService.workerRows(liveState, now) };
  }

  /** Lấy danh sách các worker đang kết nối và xử lý job */
  public async getWorkers(): Promise<WorkersListDto> {
    const now = Date.now();
    const [{ liveState, rows }, stability] = await Promise.all([
      this.workerContext(now),
      this.stability(now),
    ]);
    const queues = liveState.queues.available ? liveState.queues.data : null;
    return {
      workers: rows,
      brokerWorkers: queues ? brokerWorkerCount(queues) : null,
      concurrency: concurrency(liveState, null),
      stability,
      unconsumed: queues
        ? queues
            .filter((q) => waitingOf(q) > 0 && (q.workers?.length ?? 0) === 0)
            .map((q) => q.name)
        : [],
    };
  }

  /** Lấy thông tin chi tiết một worker cụ thể */
  public async getWorker(id: string): Promise<WorkerDetailDto> {
    const now = Date.now();
    const [{ todayWin, liveState, rows }, stability] = await Promise.all([
      this.workerContext(now),
      this.stability(now),
    ]);
    const worker = rows.find((w) => w.id === id);
    if (!worker) throw new WorkerNotFoundException('worker.error.workerNotFound', { id });
    // Prometheus đếm theo queue (không theo kết nối) — phân bổ là của các queue worker này tiêu thụ.
    const perQueue = worker.queues.map((q) => {
      const c = this.metrics.counts(todayWin, q);
      return { queue: q, completed: c.completed, failed: c.failed };
    });
    const total = perQueue.reduce((s, q) => s + q.completed, 0);
    const own =
      liveState.hb && worker.pid !== null && liveState.hb.process.pid === worker.pid
        ? liveState.hb
        : null;
    return {
      worker,
      distribution: perQueue.map((q) => ({
        ...q,
        percent: total > 0 ? round((q.completed / total) * 100, 1) : 0,
      })),
      processing: this.metrics.processing(todayWin),
      runtimeAlerts: own
        ? own.alerts.map((a) => ({ key: a.key, value: a.value, threshold: a.threshold }))
        : [],
      stability,
    };
  }
}

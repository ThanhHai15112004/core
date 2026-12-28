import { Injectable } from '@nestjs/common';
import { QueueMonitoringService, QueueOperationsService } from '@packages/queue/index.js';
import type { JobState, QueueOperationContext } from '@packages/queue/index.js';
import { WorkerConfigService } from './worker-config.service.js';
import { WorkerEventsService } from './worker-events.service.js';
import { WorkerFailuresService } from './worker-failures.service.js';
import { WorkerInstancesService } from './worker-instances.service.js';
import { WorkerOverviewService } from './worker-overview.service.js';
import { WorkerQueuesService } from './worker-queues.service.js';
import { operationDto } from '../helpers/job-rows.js';
import { operationError } from '../helpers/queue-action-errors.js';
import type { QueueRetryDto, WorkerMetric, WorkerRange } from '../responses/worker-ops.response.js';

export { WORKER_METRICS, WORKER_RANGES } from '../helpers/worker-ranges.js';

/**
 * Worker & Queue: công việc nền có được worker thực thi kịp và thành công không — worker online, backlog,
 * throughput nhận vào vs xử lý, thời gian chờ/xử lý, lỗi & retry, job treo, concurrency, sự kiện, và thao tác
 * queue có kiểm soát. Không có số liệu giả: phần provider không hỗ trợ / không kết nối trả lý do.
 * Đây là cửa vào; mỗi màn hình có một service riêng cùng thư mục.
 */
@Injectable()
export class WorkerOpsService {
  constructor(
    private readonly monitoring: QueueMonitoringService,
    private readonly operations: QueueOperationsService,
    private readonly overview: WorkerOverviewService,
    private readonly instances: WorkerInstancesService,
    private readonly queues: WorkerQueuesService,
    private readonly failures: WorkerFailuresService,
    private readonly events: WorkerEventsService,
    private readonly configScreen: WorkerConfigService,
  ) {}

  /** Xóa số liệu tổng quan worker đang nhớ tạm trong RAM để lần sau tính lại */
  public clearCache(): void {
    this.overview.clearCache();
  }

  /** Tín hiệu gọn cho sidebar monitoring */
  public getSidebarSignal(range: WorkerRange = '15m') {
    return this.overview.getSidebarSignal(range);
  }

  /** Số liệu trang tổng quan */
  public getOverview(range: WorkerRange) {
    return this.overview.getOverview(range);
  }

  /** Dữ liệu biểu đồ */
  public getMetrics(range: WorkerRange, metric: WorkerMetric, queue: string | null) {
    return this.queues.getMetrics(range, metric, queue);
  }

  /** Danh sách worker */
  public getWorkers() {
    return this.instances.getWorkers();
  }

  /** Chi tiết một worker */
  public getWorker(id: string) {
    return this.instances.getWorker(id);
  }

  /** Danh sách queue */
  public getQueues(range: WorkerRange) {
    return this.queues.getQueues(range);
  }

  /** Chi tiết một queue */
  public getQueue(name: string, range: WorkerRange) {
    return this.queues.getQueue(name, range);
  }

  /** Job trong một queue */
  public getQueueJobs(name: string, states: JobState[], limit: number) {
    return this.queues.getQueueJobs(name, states, limit);
  }

  /** Trang lỗi */
  public getFailures(range: WorkerRange, queue: string | null) {
    return this.failures.getFailures(range, queue);
  }

  /** Job đang bị trì hoãn */
  public getDelayed() {
    return this.failures.getDelayed();
  }

  /** Sự kiện */
  public getEvents(range: WorkerRange) {
    return this.events.getEvents(range);
  }

  /** Lịch sử thao tác */
  public getOperations() {
    return this.events.getOperations();
  }

  /** Cấu hình đang áp dụng */
  public getConfig() {
    return this.configScreen.getConfig();
  }

  /** Tạm dừng queue */
  public pause(queue: string, ctx: QueueOperationContext) {
    return this.act(async () => operationDto(await this.operations.pause(queue, ctx)));
  }

  /** Tiếp tục tiếp nhận và xử lý tác vụ sau khi tạm dừng */
  public resume(queue: string, ctx: QueueOperationContext) {
    return this.act(async () => operationDto(await this.operations.resume(queue, ctx)));
  }

  /** Thực hiện thử lại toàn bộ các job đang ở trạng thái lỗi */
  public retryFailed(
    queue: string,
    count: number,
    ctx: QueueOperationContext,
  ): Promise<QueueRetryDto> {
    return this.act(async () => {
      const r = await this.operations.retryFailed(queue, count, ctx);
      return { requested: r.requested, retried: r.retried };
    });
  }

  /** Đóng và dọn sạch các tác vụ trong hàng đợi khi kết thúc */
  public drain(queue: string, includeDelayed: boolean, ctx: QueueOperationContext) {
    return this.act(async () =>
      operationDto(await this.operations.drain(queue, includeDelayed, ctx)),
    );
  }

  /** Chạy một thao tác rồi xóa số liệu nhớ tạm; lỗi thì đổi sang lỗi trả cho người dùng */
  private async act<T>(fn: () => Promise<T>): Promise<T> {
    try {
      const result = await fn();
      this.clearCache();
      return result;
    } catch (err) {
      throw operationError(err, this.monitoring);
    }
  }
}

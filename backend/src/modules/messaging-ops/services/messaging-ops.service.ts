import { Injectable } from '@nestjs/common';
import {
  MessagingConnectionService,
  MessagingMonitoringService,
  MessagingOperationsService,
  type MessageFilter,
  type OperationContext,
} from '@packages/messaging/index.js';
import { MessagingBrokerService } from './messaging-broker.service.js';
import { MessagingChannelsService } from './messaging-channels.service.js';
import { MessagingConsumersService } from './messaging-consumers.service.js';
import { MessagingDomainEventsService } from './messaging-domain-events.service.js';
import { MessagingErrorsService } from './messaging-errors.service.js';
import { MessagingEventsService } from './messaging-events.service.js';
import { MessagingMessagesService } from './messaging-messages.service.js';
import { MessagingOverviewService } from './messaging-overview.service.js';
import { MessagingRetriesService } from './messaging-retries.service.js';
import { operationError } from '../helpers/messaging-action-errors.js';
import type {
  MessagingMetric,
  MessagingRange,
  MessagingTestDto,
} from '../responses/messaging-ops.response.js';

export { MESSAGING_METRICS, MESSAGING_RANGES } from '../helpers/messaging-ranges.js';

/**
 * Messaging Monitor: health broker, throughput publish/consume, lag, channel/consumer, message explorer + vòng đời,
 * retry, Dead Letter, lỗi & sự kiện, thao tác có kiểm soát. Trạng thái hiện tại đọc từ BullMQ, lịch sử từ
 * Prometheus. Không có số liệu giả: thiếu nguồn → `null` hoặc lý do.
 * Đây là cửa vào; mỗi màn hình có một service riêng cùng thư mục.
 */
@Injectable()
export class MessagingOpsService {
  constructor(
    private readonly connection: MessagingConnectionService,
    private readonly monitoring: MessagingMonitoringService,
    private readonly operations: MessagingOperationsService,
    private readonly overview: MessagingOverviewService,
    private readonly channels: MessagingChannelsService,
    private readonly consumers: MessagingConsumersService,
    private readonly messages: MessagingMessagesService,
    private readonly retries: MessagingRetriesService,
    private readonly errors: MessagingErrorsService,
    private readonly events: MessagingEventsService,
    private readonly brokerScreen: MessagingBrokerService,
    private readonly domainEvents: MessagingDomainEventsService,
  ) {}

  /** Số liệu trang tổng quan */
  public getOverview(range: MessagingRange) {
    return this.overview.getOverview(range);
  }

  /** Dữ liệu biểu đồ */
  public getMetrics(range: MessagingRange, metric: MessagingMetric) {
    return this.overview.getMetrics(range, metric);
  }

  /** Danh sách channel */
  public getChannels(range: MessagingRange) {
    return this.channels.getChannels(range);
  }

  /** Chi tiết một channel */
  public getChannelDetail(name: string, range: MessagingRange) {
    return this.channels.getChannelDetail(name, range);
  }

  /** Danh sách consumer */
  public getConsumers(range: MessagingRange) {
    return this.consumers.getConsumers(range);
  }

  /** Chi tiết một consumer */
  public getConsumerDetail(name: string, range: MessagingRange) {
    return this.consumers.getConsumerDetail(name, range);
  }

  /** Tìm message */
  public getMessages(filter: MessageFilter, perState: number) {
    return this.messages.getMessages(filter, perState);
  }

  /** Chi tiết một message */
  public getMessageDetail(id: string, queue: string | null) {
    return this.messages.getMessageDetail(id, queue);
  }

  /** Message đang chờ thử lại */
  public getRetries() {
    return this.retries.getRetries();
  }

  /** Message trong Dead Letter */
  public getDeadLetter() {
    return this.retries.getDeadLetter();
  }

  /** Thông tin broker */
  public getBroker() {
    return this.brokerScreen.getBroker();
  }

  /** Lỗi gần đây */
  public getErrors(range: MessagingRange) {
    return this.errors.getErrors(range);
  }

  /** Sự kiện */
  public getEvents(range: MessagingRange) {
    return this.events.getEvents(range);
  }

  /** Lịch sử thao tác */
  public getOperations() {
    return this.events.getOperations();
  }

  /** Cấu hình đang áp dụng */
  public getConfig() {
    return this.brokerScreen.getConfig();
  }

  /** Domain Events */
  public getDomainEvents() {
    return this.domainEvents.getDomainEvents();
  }

  /** Gửi thử một message để kiểm tra broker */
  public async test(ctx: OperationContext): Promise<MessagingTestDto> {
    const result = await this.operations.test(ctx);
    this.monitoring.invalidate();
    return result;
  }

  /** Thực hiện thử lại một tác vụ hoặc job thất bại */
  public retry(queue: string, id: string, ctx: OperationContext) {
    return this.act(() => this.operations.retryMessage(queue, id, ctx));
  }

  /** Phát lại một tin nhắn trong hàng đợi để xử lý lại */
  public replay(queue: string, id: string, ctx: OperationContext) {
    return this.act(() => this.operations.replayDeadLetter(queue, id, ctx));
  }

  /** Hủy bỏ và loại bỏ tin nhắn khỏi hàng đợi */
  public discard(queue: string, id: string, ctx: OperationContext) {
    return this.act(() => this.operations.discardDeadLetter(queue, id, ctx));
  }

  /** Xử lý và che giấu dữ liệu nhạy cảm trong payload trước khi trả về */
  public payload(id: string, queue: string | null, ctx: OperationContext) {
    return this.act(() => this.operations.payload(id, queue, ctx));
  }

  /** Chạy một thao tác; lỗi thì đổi sang lỗi trả cho người dùng */
  private async act<T>(fn: () => Promise<T>): Promise<T> {
    try {
      return await fn();
    } catch (err) {
      throw operationError(err, this.connection, this.monitoring);
    }
  }
}

import { Injectable } from '@nestjs/common';
import type { PaginatedResult } from '@packages/kernel/index.js';
import type { UserIdentity } from '@packages/security/index.js';
import type { IWebhooksPublicService } from '../contracts/index.js';
import type {
  CreateWebhookEndpointRequest,
  ListWebhookDeliveriesQuery,
  ListWebhookEndpointsQuery,
  ReactivateWebhookEndpointRequest,
  ReplayWebhookDeliveryRequest,
  SendWebhookTestEventRequest,
  UpdateWebhookEndpointRequest,
} from '../requests/webhooks.requests.js';
import type {
  DispatchWebhookEventInput,
  DispatchWebhookEventResult,
  ProcessQueuedWebhookDeliveryContext,
  ProcessQueuedWebhookDeliveryResult,
  QueuedWebhookDeliveryJobPayload,
  WebhookDeliveryView,
  WebhookEndpointView,
  WebhookEndpointWithSecretView,
  WebhookEventCatalogItem,
} from '../types/webhooks.types.js';
import { WebhooksDeliveryService } from './webhooks-delivery.service.js';
import { WebhooksEndpointsService } from './webhooks-endpoints.service.js';

@Injectable()
export class WebhooksService implements IWebhooksPublicService {
  constructor(
    private readonly endpointsService: WebhooksEndpointsService,
    private readonly deliveryService: WebhooksDeliveryService,
  ) {}

  /** Liệt kê các sự kiện hệ thống có thể đăng ký nhận qua webhook */
  public listEventCatalog(): WebhookEventCatalogItem[] {
    return this.endpointsService.listEventCatalog();
  }

  /** Lấy danh sách địa chỉ nhận webhook có phân trang, lọc theo trạng thái và từ khóa */
  public async listEndpoints(
    query: ListWebhookEndpointsQuery,
  ): Promise<PaginatedResult<WebhookEndpointView>> {
    return this.endpointsService.listEndpoints(query);
  }

  /** Xem chi tiết một địa chỉ nhận webhook; không có thì báo lỗi */
  public async getEndpointById(id: number): Promise<WebhookEndpointView> {
    return this.endpointsService.getEndpointById(id);
  }

  /** Thêm địa chỉ nhận webhook và trả khóa ký đầy đủ một lần; URL mạng nội bộ thì báo lỗi */
  public async createEndpoint(
    input: CreateWebhookEndpointRequest,
    actor?: UserIdentity,
  ): Promise<WebhookEndpointWithSecretView> {
    return this.endpointsService.createEndpoint(input, actor);
  }

  /** Sửa địa chỉ nhận webhook; bật lại thì xóa số lần lỗi, URL mạng nội bộ thì báo lỗi */
  public async updateEndpoint(
    id: number,
    input: UpdateWebhookEndpointRequest,
    actor?: UserIdentity,
  ): Promise<WebhookEndpointView> {
    return this.endpointsService.updateEndpoint(id, input, actor);
  }

  /** Xóa mềm một địa chỉ nhận webhook và ghi nhật ký kiểm toán */
  public async deleteEndpoint(
    id: number,
    actor?: UserIdentity,
  ): Promise<{ readonly deleted: true; readonly id: number }> {
    return this.endpointsService.deleteEndpoint(id, actor);
  }

  /** Tạo khóa ký mới thay khóa cũ và trả khóa đầy đủ một lần; khóa cũ hết dùng ngay */
  public async rotateSecret(
    id: number,
    actor?: UserIdentity,
  ): Promise<WebhookEndpointWithSecretView> {
    return this.endpointsService.rotateSecret(id, actor);
  }

  /** Bật lại địa chỉ nhận webhook đang tắt và xóa số lần lỗi; đang bật sẵn thì báo lỗi */
  public async reactivateEndpoint(
    id: number,
    input: ReactivateWebhookEndpointRequest,
    actor?: UserIdentity,
  ): Promise<WebhookEndpointView> {
    return this.endpointsService.reactivateEndpoint(id, input, actor);
  }

  /** Lấy danh sách lượt gửi webhook có phân trang, kèm tên và URL nơi nhận */
  public async listDeliveries(
    query: ListWebhookDeliveriesQuery,
  ): Promise<PaginatedResult<WebhookDeliveryView>> {
    return this.deliveryService.listDeliveries(query);
  }

  /** Xem chi tiết một lượt gửi webhook kèm từng lần thử; không có thì báo lỗi */
  public async getDeliveryById(id: number): Promise<WebhookDeliveryView> {
    return this.deliveryService.getDeliveryById(id);
  }

  /** Gửi thử một sự kiện tới địa chỉ nhận webhook, chỉ thử một lần; địa chỉ đang tắt thì báo lỗi */
  public async sendTestEvent(
    endpointId: number,
    input: SendWebhookTestEventRequest,
    actor?: UserIdentity,
  ): Promise<WebhookDeliveryView> {
    return this.deliveryService.sendTestEvent(endpointId, input, actor);
  }

  /** Gửi lại một lượt webhook cũ bằng lượt gửi mới; lượt cũ còn đang chờ gửi thì báo lỗi */
  public async replayDelivery(
    deliveryId: number,
    input: ReplayWebhookDeliveryRequest,
    actor?: UserIdentity,
  ): Promise<WebhookDeliveryView> {
    return this.deliveryService.replayDelivery(deliveryId, input, actor);
  }

  /** Tìm các nơi đăng ký nhận sự kiện này, tạo một lượt gửi cho mỗi nơi và đưa vào hàng đợi */
  public async dispatchEvent(
    input: DispatchWebhookEventInput,
  ): Promise<DispatchWebhookEventResult> {
    return this.deliveryService.dispatchEvent(input);
  }

  /** Worker gửi một webhook: ký nội dung, gọi URL, lưu kết quả; lỗi tạm thời thì báo để job thử lại */
  public async processQueuedDelivery(
    payload: QueuedWebhookDeliveryJobPayload,
    context?: ProcessQueuedWebhookDeliveryContext,
  ): Promise<ProcessQueuedWebhookDeliveryResult> {
    return this.deliveryService.processQueuedDelivery(payload, context);
  }
}

import { Injectable } from '@nestjs/common';
import type { PaginatedResult } from '@packages/kernel/index.js';
import type { UserIdentity } from '@packages/security/index.js';
import type { IInboundWebhooksPublicService } from '../contracts/index.js';
import type {
  CreateInboundWebhookProviderRequest,
  ListInboundWebhookEventsQuery,
  ListInboundWebhookProvidersQuery,
  ReprocessInboundWebhookEventRequest,
  RotateInboundWebhookSecretRequest,
  SimulateInboundWebhookRequest,
  UpdateInboundWebhookProviderRequest,
} from '../requests/inbound-webhooks.requests.js';
import type {
  InboundWebhookEventView,
  InboundWebhookProviderView,
  InboundWebhookProviderWithSecretView,
  ProcessQueuedInboundWebhookContext,
  ProcessQueuedInboundWebhookResult,
  QueuedInboundWebhookJobPayload,
  ReceiveInboundWebhookInput,
  ReceiveInboundWebhookResult,
  SimulateInboundWebhookResult,
} from '../types/inbound-webhooks.types.js';
import { InboundWebhooksProcessingService } from './inbound-webhooks-processing.service.js';
import { InboundWebhooksProvidersService } from './inbound-webhooks-providers.service.js';
import { InboundWebhooksReceiveService } from './inbound-webhooks-receive.service.js';

@Injectable()
export class InboundWebhooksService implements IInboundWebhooksPublicService {
  constructor(
    private readonly providersService: InboundWebhooksProvidersService,
    private readonly receiveService: InboundWebhooksReceiveService,
    private readonly processingService: InboundWebhooksProcessingService,
  ) {}

  /** Lấy danh sách nguồn gửi webhook có lọc và phân trang */
  public async listProviders(
    query: ListInboundWebhookProvidersQuery,
  ): Promise<PaginatedResult<InboundWebhookProviderView>> {
    return this.providersService.listProviders(query);
  }

  /** Lấy thông tin một nguồn gửi webhook theo id; không có thì báo lỗi 404 */
  public async getProviderById(id: number): Promise<InboundWebhookProviderView> {
    return this.providersService.getProviderById(id);
  }

  /** Tạo nguồn gửi webhook mới, trả về kèm khóa bí mật đầy đủ */
  public async createProvider(
    input: CreateInboundWebhookProviderRequest,
    actor?: UserIdentity,
  ): Promise<InboundWebhookProviderWithSecretView> {
    return this.providersService.createProvider(input, actor);
  }

  /** Sửa cấu hình một nguồn gửi webhook, chỉ đổi các trường được gửi lên */
  public async updateProvider(
    id: number,
    input: UpdateInboundWebhookProviderRequest,
    actor?: UserIdentity,
  ): Promise<InboundWebhookProviderView> {
    return this.providersService.updateProvider(id, input, actor);
  }

  /** Xóa mềm một nguồn gửi webhook */
  public async deleteProvider(
    id: number,
    actor?: UserIdentity,
  ): Promise<{ readonly deleted: true; readonly id: number }> {
    return this.providersService.deleteProvider(id, actor);
  }

  /** Đổi khóa bí mật của nguồn gửi webhook và trả về khóa mới đầy đủ */
  public async rotateSecret(
    id: number,
    input: RotateInboundWebhookSecretRequest,
    actor?: UserIdentity,
  ): Promise<InboundWebhookProviderWithSecretView> {
    return this.providersService.rotateSecret(id, input, actor);
  }

  /** Tự gửi thử một webhook có ký đúng để kiểm tra cấu hình nguồn gửi */
  public async simulateProviderWebhook(
    id: number,
    input: SimulateInboundWebhookRequest,
    actor?: UserIdentity,
  ): Promise<SimulateInboundWebhookResult> {
    return this.receiveService.simulateProviderWebhook(id, input, actor);
  }

  /** Nhận một webhook từ bên ngoài: xác thực, chống trùng rồi đưa vào hàng đợi xử lý */
  public async receiveWebhook(
    input: ReceiveInboundWebhookInput,
  ): Promise<ReceiveInboundWebhookResult> {
    return this.receiveService.receiveWebhook(input);
  }

  /** Lấy danh sách sự kiện webhook đã nhận, có lọc và phân trang */
  public async listEvents(
    query: ListInboundWebhookEventsQuery,
  ): Promise<PaginatedResult<InboundWebhookEventView>> {
    return this.processingService.listEvents(query);
  }

  /** Lấy chi tiết một sự kiện webhook kèm các lần thử xử lý; không có thì báo lỗi 404 */
  public async getEventById(id: number): Promise<InboundWebhookEventView> {
    return this.processingService.getEventById(id);
  }

  /** Cho chạy lại một sự kiện webhook đang ở trạng thái lỗi */
  public async reprocessEvent(
    eventId: number,
    input: ReprocessInboundWebhookEventRequest,
    actor?: UserIdentity,
  ): Promise<InboundWebhookEventView> {
    return this.processingService.reprocessEvent(eventId, input, actor);
  }

  /** Xử lý một sự kiện webhook lấy từ hàng đợi; đã xong hoặc đã bị từ chối thì bỏ qua */
  public async processQueuedEvent(
    payload: QueuedInboundWebhookJobPayload,
    context?: ProcessQueuedInboundWebhookContext,
  ): Promise<ProcessQueuedInboundWebhookResult> {
    return this.processingService.processQueuedEvent(payload, context);
  }
}

import { Injectable } from '@nestjs/common';
import { Traced } from '@packages/tracing/index.js';
import type { PaginatedResult } from '@packages/kernel/index.js';
import type { UserIdentity } from '@packages/security/index.js';
import type { IPaymentsPublicService } from '../contracts/index.js';
import type {
  CreatePaymentProviderRequest,
  GetReconciliationDetailQuery,
  ListPaymentCallbacksQuery,
  ListPaymentProvidersQuery,
  ListPaymentReconciliationsQuery,
  ListPaymentRefundsQuery,
  ListPaymentTransactionsQuery,
  ResolveReconciliationItemRequest,
  UpdatePaymentProviderRequest,
} from '../requests/payments.requests.js';
import type {
  CreatePaymentInput,
  CreatePaymentResult,
  ListPaymentTransactionsInput,
  PaymentCallbackView,
  PaymentDriverMetadata,
  PaymentProviderView,
  PaymentReconciliationItemView,
  PaymentReconciliationView,
  PaymentRefundView,
  PaymentTransactionView,
  ReceivePaymentCallbackInput,
  ReceivePaymentCallbackResult,
  RefundPaymentInput,
  RefundPaymentResult,
  RunReconciliationInput,
  SimulatePaymentCallbackInput,
} from '../types/payments.types.js';
import { PaymentAdapterRegistryService } from './payment-adapter-registry.service.js';
import { PaymentCallbacksService } from './payment-callbacks.service.js';
import { PaymentProvidersService } from './payment-providers.service.js';
import { PaymentReconciliationService } from './payment-reconciliation.service.js';
import { PaymentRefundsService } from './payment-refunds.service.js';
import { PaymentTransactionsService } from './payment-transactions.service.js';

@Injectable()
export class PaymentsService implements IPaymentsPublicService {
  constructor(
    private readonly adapterRegistry: PaymentAdapterRegistryService,
    private readonly providersService: PaymentProvidersService,
    private readonly transactionsService: PaymentTransactionsService,
    private readonly callbacksService: PaymentCallbacksService,
    private readonly refundsService: PaymentRefundsService,
    private readonly reconciliationService: PaymentReconciliationService,
  ) {}

  /** Liệt kê các loại cổng thanh toán hệ thống hỗ trợ */
  public listDrivers(): PaymentDriverMetadata[] {
    return this.adapterRegistry.listDrivers();
  }

  /** Lấy tất cả cổng thanh toán đã khai báo */
  public async listProviders(): Promise<PaymentProviderView[]> {
    return this.providersService.listAllProviders();
  }

  /** Lấy danh sách cổng thanh toán có lọc và phân trang */
  public async listProvidersPaginated(
    query: ListPaymentProvidersQuery,
  ): Promise<PaginatedResult<PaymentProviderView>> {
    return this.providersService.listProvidersPaginated(query);
  }

  /** Lấy thông tin một cổng thanh toán; không tìm thấy thì báo lỗi */
  public async getProviderById(id: number): Promise<PaymentProviderView> {
    return this.providersService.getProviderById(id);
  }

  /** Thêm một cổng thanh toán mới; trùng mã thì báo lỗi */
  public async createProvider(
    input: CreatePaymentProviderRequest,
    actor?: UserIdentity,
  ): Promise<PaymentProviderView> {
    return this.providersService.createProvider(input, actor);
  }

  /** Sửa thông tin, cấu hình hoặc khóa của một cổng thanh toán */
  public async updateProvider(
    id: number,
    input: UpdatePaymentProviderRequest,
    actor?: UserIdentity,
  ): Promise<PaymentProviderView> {
    return this.providersService.updateProvider(id, input, actor);
  }

  /** Xóa mềm một cổng thanh toán */
  public async deleteProvider(
    id: number,
    actor?: UserIdentity,
  ): Promise<{ readonly deleted: true; readonly id: number }> {
    return this.providersService.deleteProvider(id, actor);
  }

  /** Tạo giao dịch thanh toán và trả về link để khách trả tiền */
  @Traced('usecase.payments.create')
  public async createPayment(
    input: CreatePaymentInput,
    actor?: UserIdentity,
    headerIdempotencyKey?: string,
  ): Promise<CreatePaymentResult> {
    return this.transactionsService.createPayment(input, { actor, headerIdempotencyKey });
  }

  /** Lấy danh sách giao dịch thanh toán có lọc và phân trang */
  public async listTransactions(
    query: ListPaymentTransactionsInput | ListPaymentTransactionsQuery = {},
  ): Promise<PaginatedResult<PaymentTransactionView>> {
    return this.transactionsService.listTransactions(query);
  }

  /** Lấy chi tiết một giao dịch theo ID; không tìm thấy thì báo lỗi */
  public async getTransactionById(id: number): Promise<PaymentTransactionView> {
    return this.transactionsService.getTransactionDetail(id);
  }

  /** Lấy chi tiết một giao dịch theo mã thanh toán; không tìm thấy thì báo lỗi */
  public async getTransactionByCode(paymentCode: string): Promise<PaymentTransactionView> {
    return this.transactionsService.getTransactionByCode(paymentCode);
  }

  /** Hoàn tiền toàn phần hoặc một phần cho một giao dịch đã trả */
  @Traced('usecase.payments.refund')
  public async refundPayment(
    transactionId: number,
    input: RefundPaymentInput,
    actor?: UserIdentity,
    headerIdempotencyKey?: string,
  ): Promise<RefundPaymentResult> {
    return this.refundsService.refundPayment(transactionId, input, { actor, headerIdempotencyKey });
  }

  /** Lấy danh sách yêu cầu hoàn tiền có lọc và phân trang */
  public async listRefunds(
    query: ListPaymentRefundsQuery,
  ): Promise<PaginatedResult<PaymentRefundView>> {
    return this.refundsService.listRefunds(query);
  }

  /** Nhận thông báo kết quả từ cổng thanh toán, kiểm tra rồi cập nhật giao dịch */
  public async receiveCallback(
    input: ReceivePaymentCallbackInput,
  ): Promise<ReceivePaymentCallbackResult> {
    return this.callbacksService.receiveCallback(input);
  }

  /** Giả lập thông báo kết quả thanh toán để kiểm thử, chỉ dùng với cổng thử nghiệm */
  public async simulateSandboxCallback(
    transactionId: number,
    input: SimulatePaymentCallbackInput,
    actor?: UserIdentity,
  ): Promise<ReceivePaymentCallbackResult> {
    return this.callbacksService.simulateSandboxCallback(transactionId, input, actor);
  }

  /** Lấy danh sách thông báo đã nhận từ cổng thanh toán */
  public async listCallbacks(
    query: ListPaymentCallbacksQuery,
  ): Promise<PaginatedResult<PaymentCallbackView>> {
    return this.callbacksService.listCallbacks(query);
  }

  /** Lấy chi tiết một thông báo từ cổng thanh toán */
  public async getCallbackById(id: number): Promise<PaymentCallbackView> {
    return this.callbacksService.getCallbackById(id);
  }

  /** Chạy đối soát giao dịch với một cổng thanh toán trong khoảng thời gian chọn */
  public async runReconciliation(
    input: RunReconciliationInput,
    actor?: UserIdentity,
  ): Promise<PaymentReconciliationView> {
    return this.reconciliationService.runReconciliation(input, actor);
  }

  /** Lấy danh sách các đợt đối soát có phân trang */
  public async listReconciliations(
    query: ListPaymentReconciliationsQuery,
  ): Promise<PaginatedResult<PaymentReconciliationView>> {
    return this.reconciliationService.listReconciliations(query);
  }

  /** Lấy chi tiết một đợt đối soát kèm từng dòng kết quả */
  public async getReconciliationDetail(
    id: number,
    query?: GetReconciliationDetailQuery,
  ): Promise<PaymentReconciliationView> {
    return this.reconciliationService.getReconciliationDetail(id, query);
  }

  /** Xử lý một dòng lệch khi đối soát thanh toán: đồng bộ theo cổng, đánh dấu xong hoặc bỏ qua; đã xử lý thì báo lỗi */
  public async resolveReconciliationItem(
    reconciliationId: number,
    itemId: number,
    input: ResolveReconciliationItemRequest,
    actor?: UserIdentity,
  ): Promise<PaymentReconciliationItemView> {
    return this.reconciliationService.resolveReconciliationItem(
      reconciliationId,
      itemId,
      input,
      actor,
    );
  }
}

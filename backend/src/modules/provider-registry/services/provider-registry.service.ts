import { Injectable, Optional } from '@nestjs/common';
import {
  ProviderRegistryService as KernelProviderRegistryService,
  defaultProviderRegistry,
  type PaginatedResult,
  type ProviderTypeName,
} from '@packages/kernel/index.js';
import type { UserIdentity } from '@packages/security/index.js';
import type { IProviderRegistryPublicService } from '../contracts/index.js';
import { ALL_PROVIDER_TYPES, PROVIDER_DRIVER_CATALOG } from '../enum/provider-registry.enum.js';
import type {
  CreateProviderEntryRequest,
  ListProviderConfigHistoriesQuery,
  ListProviderEntriesQuery,
  ListProviderHealthChecksQuery,
  ListProviderUnitAssignmentsQuery,
  PauseProviderRequest,
  RecordProviderObservationRequest,
  ResolveProviderPreviewRequest,
  RunHealthCheckAllRequest,
  SetPrimaryProviderRequest,
  UpdateProviderEntryRequest,
  UpsertProviderUnitAssignmentRequest,
} from '../requests/provider-registry.requests.js';
import type {
  ProviderCatalogView,
  ProviderConfigHistoryView,
  ProviderDashboardView,
  ProviderHealthCheckView,
  ProviderRegistryEntryView,
  ProviderResolvePreviewView,
  ProviderUnitAssignmentView,
} from '../types/provider-registry.types.js';
import { ProviderEntriesService } from './provider-entries.service.js';
import { ProviderHealthTelemetryService } from './provider-health-telemetry.service.js';
import { ProviderHistoryService } from './provider-history.service.js';
import { ProviderUnitAssignmentsService } from './provider-unit-assignments.service.js';

@Injectable()
export class ProviderRegistryService implements IProviderRegistryPublicService {
  private readonly kernelRegistry: KernelProviderRegistryService;

  constructor(
    private readonly entriesService: ProviderEntriesService,
    private readonly unitAssignmentsService: ProviderUnitAssignmentsService,
    private readonly healthTelemetryService: ProviderHealthTelemetryService,
    private readonly historyService: ProviderHistoryService,
    @Optional() kernelRegistry?: KernelProviderRegistryService,
  ) {
    this.kernelRegistry = kernelRegistry ?? defaultProviderRegistry;
  }

  /** Trả về các loại nhà cung cấp hệ thống hỗ trợ và những kiểu kết nối có sẵn của từng loại */
  public getCatalog(): ProviderCatalogView {
    return {
      types: ALL_PROVIDER_TYPES,
      driversByType: PROVIDER_DRIVER_CATALOG,
    };
  }

  /** Lấy danh sách phân trang nhà cung cấp dịch vụ (email, SMS, thanh toán…), đã che khóa bí mật */
  public async listProviders(
    query: Partial<ListProviderEntriesQuery> = {},
  ): Promise<PaginatedResult<ProviderRegistryEntryView>> {
    return this.entriesService.listProviders(query);
  }

  /** Lấy chi tiết một nhà cung cấp theo id, đã che khóa bí mật */
  public async getProviderById(id: number): Promise<ProviderRegistryEntryView> {
    return this.entriesService.getProviderById(id);
  }

  /** Đăng ký nhà cung cấp dịch vụ mới; trùng loại và mã thì báo lỗi */
  public async createProvider(
    input: CreateProviderEntryRequest,
    actor?: UserIdentity,
  ): Promise<ProviderRegistryEntryView> {
    return this.entriesService.createProvider(input, actor);
  }

  /** Sửa thông tin, cấu hình hoặc khóa bí mật của một nhà cung cấp */
  public async updateProvider(
    id: number,
    input: UpdateProviderEntryRequest,
    actor?: UserIdentity,
  ): Promise<ProviderRegistryEntryView> {
    return this.entriesService.updateProvider(id, input, actor);
  }

  /** Tắt và xóa mềm một nhà cung cấp */
  public async deleteProvider(
    id: number,
    reason?: string,
    actor?: UserIdentity,
  ): Promise<{ readonly deleted: true; readonly id: number }> {
    return this.entriesService.deleteProvider(id, reason, actor);
  }

  /** Đặt một nhà cung cấp làm chính cho loại dịch vụ của nó; phải đang hoạt động mới được */
  public async setPrimary(
    id: number,
    input?: SetPrimaryProviderRequest,
    actor?: UserIdentity,
  ): Promise<ProviderRegistryEntryView> {
    return this.entriesService.setPrimary(id, input?.reason, actor);
  }

  /** Tạm dừng một nhà cung cấp kèm lý do */
  public async pauseProvider(
    id: number,
    input?: PauseProviderRequest,
    actor?: UserIdentity,
  ): Promise<ProviderRegistryEntryView> {
    return this.entriesService.pauseProvider(id, input?.reason, actor);
  }

  /** Cho nhà cung cấp đang tạm dừng hoạt động lại */
  public async resumeProvider(
    id: number,
    reason?: string,
    actor?: UserIdentity,
  ): Promise<ProviderRegistryEntryView> {
    return this.entriesService.resumeProvider(id, reason, actor);
  }

  /** Xem thử hệ thống sẽ chọn nhà cung cấp nào cho một đơn vị và vì sao, không gọi dịch vụ thật */
  public async resolveProviderPreview(
    input: ResolveProviderPreviewRequest,
  ): Promise<ProviderResolvePreviewView> {
    await this.entriesService.syncKernelSnapshot();
    const resolved = this.kernelRegistry.resolveProvider({
      providerType: input.providerType,
      organizationUnitId: input.organizationUnitId ?? null,
      allowFallbackOverride: input.allowFallbackOverride,
    });

    const providerView = resolved.provider
      ? await this.entriesService.getProviderById(resolved.provider.id).catch(() => null)
      : null;

    return {
      resolved: resolved.resolved,
      providerType: input.providerType,
      organizationUnitId: input.organizationUnitId ?? null,
      usedFallback: resolved.usedFallback,
      blockedByPolicy: resolved.blockedByPolicy,
      resolutionSource: resolved.resolutionSource,
      reason: resolved.reason,
      primaryProviderCode: resolved.primaryProviderCode,
      provider: providerView,
    };
  }

  /** Lấy danh sách phân trang nhà cung cấp được gán riêng cho từng đơn vị */
  public async listUnitAssignments(
    query: Partial<ListProviderUnitAssignmentsQuery> = {},
  ): Promise<PaginatedResult<ProviderUnitAssignmentView>> {
    return this.unitAssignmentsService.listUnitAssignments(query);
  }

  /** Gán hoặc đổi nhà cung cấp chính và dự phòng riêng cho một đơn vị */
  public async upsertUnitAssignment(
    input: UpsertProviderUnitAssignmentRequest,
    actor?: UserIdentity,
  ): Promise<ProviderUnitAssignmentView> {
    return this.unitAssignmentsService.upsertUnitAssignment(input, actor);
  }

  /** Bỏ nhà cung cấp gán riêng của một đơn vị */
  public async deleteUnitAssignment(
    id: number,
    reason?: string,
    actor?: UserIdentity,
  ): Promise<{ readonly deleted: true; readonly id: number }> {
    return this.unitAssignmentsService.deleteUnitAssignment(id, reason, actor);
  }

  /** Kiểm tra ngay sức khỏe của một nhà cung cấp và lưu kết quả */
  public async checkProviderHealth(
    id: number,
    actor?: UserIdentity,
  ): Promise<ProviderHealthCheckView> {
    return this.healthTelemetryService.checkProviderHealth(id, { actor });
  }

  /** Kiểm tra sức khỏe tất cả nhà cung cấp chưa bị tắt, có thể chỉ một loại */
  public async checkAllProvidersHealth(
    input: RunHealthCheckAllRequest = {},
    actor?: UserIdentity,
  ): Promise<readonly ProviderHealthCheckView[]> {
    return this.healthTelemetryService.checkAllProvidersHealth(input, actor);
  }

  /** Lấy danh sách phân trang các lần kiểm tra sức khỏe của một nhà cung cấp */
  public async listHealthChecks(
    providerId: number,
    query: Partial<ListProviderHealthChecksQuery> = {},
  ): Promise<PaginatedResult<ProviderHealthCheckView>> {
    return this.healthTelemetryService.listHealthChecks(providerId, query);
  }

  /** Ghi tay kết quả một lượt gọi nhà cung cấp vào số liệu theo dõi */
  public async recordManualObservation(
    providerId: number,
    input: RecordProviderObservationRequest,
  ): Promise<{ readonly recorded: true; readonly providerId: number }> {
    return this.healthTelemetryService.recordManualObservation(providerId, input);
  }

  /** Lấy số liệu tổng quan sức khỏe và lượt gọi của các nhà cung cấp trong một khoảng thời gian */
  public async getDashboard(query?: {
    readonly providerType?: ProviderTypeName | undefined;
    readonly windowMinutes?: number | undefined;
  }): Promise<ProviderDashboardView> {
    return this.healthTelemetryService.getDashboard(query);
  }

  /** Lấy danh sách phân trang lịch sử thay đổi cấu hình nhà cung cấp */
  public async listHistories(
    query: Partial<ListProviderConfigHistoriesQuery> = {},
  ): Promise<PaginatedResult<ProviderConfigHistoryView>> {
    return this.historyService.listHistories(query);
  }
}

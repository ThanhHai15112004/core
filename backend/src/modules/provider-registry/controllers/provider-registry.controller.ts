import {
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Patch,
  Post,
  Put,
  UseGuards,
} from '@nestjs/common';
import {
  ApiDoc,
  ApiGroup,
  RequireAnyPermission,
  ValidatedBody,
  ValidatedParams,
  ValidatedQuery,
  intIdParamSchema,
} from '@packages/http/index.js';
import type { PaginatedResult } from '@packages/kernel/index.js';
import { AuthGuard, CurrentUser, type UserIdentity } from '@packages/security/index.js';
import {
  CreateProviderEntryRequestSchema,
  ListProviderConfigHistoriesQuerySchema,
  ListProviderEntriesQuerySchema,
  ListProviderHealthChecksQuerySchema,
  ListProviderUnitAssignmentsQuerySchema,
  PauseProviderRequestSchema,
  ProviderDashboardQuerySchema,
  RecordProviderObservationRequestSchema,
  ResolveProviderPreviewRequestSchema,
  ResumeProviderRequestSchema,
  RunHealthCheckAllRequestSchema,
  SetPrimaryProviderRequestSchema,
  UpdateProviderEntryRequestSchema,
  UpsertProviderUnitAssignmentRequestSchema,
  type CreateProviderEntryRequest,
  type ListProviderConfigHistoriesQuery,
  type ListProviderEntriesQuery,
  type ListProviderHealthChecksQuery,
  type ListProviderUnitAssignmentsQuery,
  type PauseProviderRequest,
  type ProviderDashboardQuery,
  type RecordProviderObservationRequest,
  type ResolveProviderPreviewRequest,
  type ResumeProviderRequest,
  type RunHealthCheckAllRequest,
  type SetPrimaryProviderRequest,
  type UpdateProviderEntryRequest,
  type UpsertProviderUnitAssignmentRequest,
} from '../requests/provider-registry.requests.js';
import { PROVIDER_REGISTRY_ROUTES } from '../routes/provider-registry.routes.js';
import { ProviderRegistryService } from '../services/provider-registry.service.js';
import type {
  ProviderCatalogView,
  ProviderConfigHistoryView,
  ProviderDashboardView,
  ProviderHealthCheckView,
  ProviderRegistryEntryView,
  ProviderResolvePreviewView,
  ProviderUnitAssignmentView,
} from '../types/provider-registry.types.js';

@ApiGroup(
  'Provider Registry (10.6)',
  'Quản lý nhà cung cấp theo loại (Email, SMS, Payment, Storage, Identity), định tuyến Primary/Fallback/Đơn vị, kiểm tra sức khỏe (Healthy/Degraded/Down), theo dõi độ trễ & tỷ lệ lỗi, tạm dừng runtime và audit thay đổi.',
)
@Controller(PROVIDER_REGISTRY_ROUTES.PREFIX)
@UseGuards(AuthGuard)
export class ProviderRegistryController {
  constructor(private readonly providerRegistryService: ProviderRegistryService) {}

  /** Danh sách loại Provider và Driver tham khảo theo từng loại */
  @Get(PROVIDER_REGISTRY_ROUTES.CATALOG)
  @RequireAnyPermission(
    'provider-registry.read',
    'provider-registry.manage',
    'settings.read',
    'settings.manage',
  )
  @ApiDoc({ summary: 'Danh sách loại Provider và Driver tham khảo theo từng loại' })
  public getCatalog(): ProviderCatalogView {
    return this.providerRegistryService.getCatalog();
  }

  /** Dashboard sức khỏe, độ trễ và tỷ lệ lỗi của các nhà cung cấp */
  @Get(PROVIDER_REGISTRY_ROUTES.DASHBOARD)
  @RequireAnyPermission(
    'provider-registry.read',
    'provider-registry.manage',
    'settings.read',
    'settings.manage',
  )
  @ApiDoc({ summary: 'Dashboard sức khỏe, độ trễ và tỷ lệ lỗi của các nhà cung cấp' })
  public async getDashboard(
    @ValidatedQuery(ProviderDashboardQuerySchema) query: ProviderDashboardQuery,
  ): Promise<ProviderDashboardView> {
    return this.providerRegistryService.getDashboard(query);
  }

  /** Danh sách nhà cung cấp đã đăng ký (phân trang & lọc) */
  @Get(PROVIDER_REGISTRY_ROUTES.PROVIDERS)
  @RequireAnyPermission(
    'provider-registry.read',
    'provider-registry.manage',
    'settings.read',
    'settings.manage',
  )
  @ApiDoc({ summary: 'Danh sách nhà cung cấp đã đăng ký (phân trang & lọc)' })
  public async listProviders(
    @ValidatedQuery(ListProviderEntriesQuerySchema) query: ListProviderEntriesQuery,
  ): Promise<PaginatedResult<ProviderRegistryEntryView>> {
    return this.providerRegistryService.listProviders(query);
  }

  /** Chi tiết một nhà cung cấp trong Registry */
  @Get(PROVIDER_REGISTRY_ROUTES.PROVIDER_BY_ID)
  @RequireAnyPermission(
    'provider-registry.read',
    'provider-registry.manage',
    'settings.read',
    'settings.manage',
  )
  @ApiDoc({ summary: 'Chi tiết một nhà cung cấp trong Registry' })
  public async getProviderById(
    @ValidatedParams(intIdParamSchema) params: { id: number },
  ): Promise<ProviderRegistryEntryView> {
    return this.providerRegistryService.getProviderById(params.id);
  }

  /** Đăng ký nhà cung cấp mới theo loại (Email/SMS/Payment/Storage/Identity) */
  @Post(PROVIDER_REGISTRY_ROUTES.PROVIDERS)
  @RequireAnyPermission('provider-registry.manage', 'settings.manage')
  @ApiDoc({ summary: 'Đăng ký nhà cung cấp mới theo loại (Email/SMS/Payment/Storage/Identity)' })
  public async createProvider(
    @ValidatedBody(CreateProviderEntryRequestSchema) body: CreateProviderEntryRequest,
    @CurrentUser() actor?: UserIdentity,
  ): Promise<ProviderRegistryEntryView> {
    return this.providerRegistryService.createProvider(body, actor);
  }

  /** Cập nhật cấu hình nhà cung cấp và ghi lịch sử audit */
  @Patch(PROVIDER_REGISTRY_ROUTES.PROVIDER_BY_ID)
  @RequireAnyPermission('provider-registry.manage', 'settings.manage')
  @ApiDoc({ summary: 'Cập nhật cấu hình nhà cung cấp và ghi lịch sử audit' })
  public async updateProvider(
    @ValidatedParams(intIdParamSchema) params: { id: number },
    @ValidatedBody(UpdateProviderEntryRequestSchema) body: UpdateProviderEntryRequest,
    @CurrentUser() actor?: UserIdentity,
  ): Promise<ProviderRegistryEntryView> {
    return this.providerRegistryService.updateProvider(params.id, body, actor);
  }

  /** Xóa mềm nhà cung cấp khỏi Registry */
  @Delete(PROVIDER_REGISTRY_ROUTES.PROVIDER_BY_ID)
  @RequireAnyPermission('provider-registry.manage', 'settings.manage')
  @ApiDoc({ summary: 'Xóa mềm nhà cung cấp khỏi Registry' })
  public async deleteProvider(
    @ValidatedParams(intIdParamSchema) params: { id: number },
    @CurrentUser() actor?: UserIdentity,
  ): Promise<{ readonly deleted: true; readonly id: number }> {
    return this.providerRegistryService.deleteProvider(params.id, undefined, actor);
  }

  /** Đặt nhà cung cấp làm Primary mặc định cho loại tương ứng */
  @Post(PROVIDER_REGISTRY_ROUTES.PROVIDER_SET_PRIMARY)
  @RequireAnyPermission('provider-registry.manage', 'settings.manage')
  @HttpCode(HttpStatus.OK)
  @ApiDoc({ summary: 'Đặt nhà cung cấp làm Primary mặc định cho loại tương ứng' })
  public async setPrimary(
    @ValidatedParams(intIdParamSchema) params: { id: number },
    @ValidatedBody(SetPrimaryProviderRequestSchema) body: SetPrimaryProviderRequest,
    @CurrentUser() actor?: UserIdentity,
  ): Promise<ProviderRegistryEntryView> {
    return this.providerRegistryService.setPrimary(params.id, body, actor);
  }

  /** Tạm dừng nhà cung cấp ngay tại runtime không cần sửa code */
  @Post(PROVIDER_REGISTRY_ROUTES.PROVIDER_PAUSE)
  @RequireAnyPermission('provider-registry.manage', 'settings.manage')
  @HttpCode(HttpStatus.OK)
  @ApiDoc({ summary: 'Tạm dừng nhà cung cấp ngay tại runtime không cần sửa code' })
  public async pauseProvider(
    @ValidatedParams(intIdParamSchema) params: { id: number },
    @ValidatedBody(PauseProviderRequestSchema) body: PauseProviderRequest,
    @CurrentUser() actor?: UserIdentity,
  ): Promise<ProviderRegistryEntryView> {
    return this.providerRegistryService.pauseProvider(params.id, body, actor);
  }

  /** Khôi phục hoạt động nhà cung cấp đang tạm dừng */
  @Post(PROVIDER_REGISTRY_ROUTES.PROVIDER_RESUME)
  @RequireAnyPermission('provider-registry.manage', 'settings.manage')
  @HttpCode(HttpStatus.OK)
  @ApiDoc({ summary: 'Khôi phục hoạt động nhà cung cấp đang tạm dừng' })
  public async resumeProvider(
    @ValidatedParams(intIdParamSchema) params: { id: number },
    @ValidatedBody(ResumeProviderRequestSchema) body: ResumeProviderRequest,
    @CurrentUser() actor?: UserIdentity,
  ): Promise<ProviderRegistryEntryView> {
    return this.providerRegistryService.resumeProvider(params.id, body.reason, actor);
  }

  /** Xem thử hệ thống sẽ chọn nhà cung cấp chính hay dự phòng nào cho một loại dịch vụ và một đơn vị */
  @Post(PROVIDER_REGISTRY_ROUTES.RESOLVE)
  @RequireAnyPermission(
    'provider-registry.read',
    'provider-registry.manage',
    'settings.read',
    'settings.manage',
  )
  @HttpCode(HttpStatus.OK)
  @ApiDoc({ summary: 'Kiểm thử phân giải Provider chính/dự phòng theo loại và đơn vị' })
  public async resolvePreview(
    @ValidatedBody(ResolveProviderPreviewRequestSchema) body: ResolveProviderPreviewRequest,
  ): Promise<ProviderResolvePreviewView> {
    return this.providerRegistryService.resolveProviderPreview(body);
  }

  /** Danh sách cấu hình chọn nhà cung cấp theo đơn vị */
  @Get(PROVIDER_REGISTRY_ROUTES.UNIT_ASSIGNMENTS)
  @RequireAnyPermission(
    'provider-registry.read',
    'provider-registry.manage',
    'settings.read',
    'settings.manage',
  )
  @ApiDoc({ summary: 'Danh sách cấu hình chọn nhà cung cấp theo đơn vị' })
  public async listUnitAssignments(
    @ValidatedQuery(ListProviderUnitAssignmentsQuerySchema) query: ListProviderUnitAssignmentsQuery,
  ): Promise<PaginatedResult<ProviderUnitAssignmentView>> {
    return this.providerRegistryService.listUnitAssignments(query);
  }

  /** Tạo hoặc cập nhật cấu hình chọn nhà cung cấp cho đơn vị */
  @Put(PROVIDER_REGISTRY_ROUTES.UNIT_ASSIGNMENTS)
  @RequireAnyPermission('provider-registry.manage', 'settings.manage')
  @ApiDoc({ summary: 'Tạo hoặc cập nhật cấu hình chọn nhà cung cấp cho đơn vị' })
  public async upsertUnitAssignment(
    @ValidatedBody(UpsertProviderUnitAssignmentRequestSchema)
    body: UpsertProviderUnitAssignmentRequest,
    @CurrentUser() actor?: UserIdentity,
  ): Promise<ProviderUnitAssignmentView> {
    return this.providerRegistryService.upsertUnitAssignment(body, actor);
  }

  /** Gỡ bỏ cấu hình nhà cung cấp riêng của đơn vị */
  @Delete(PROVIDER_REGISTRY_ROUTES.UNIT_ASSIGNMENT_BY_ID)
  @RequireAnyPermission('provider-registry.manage', 'settings.manage')
  @ApiDoc({ summary: 'Gỡ bỏ cấu hình nhà cung cấp riêng của đơn vị' })
  public async deleteUnitAssignment(
    @ValidatedParams(intIdParamSchema) params: { id: number },
    @CurrentUser() actor?: UserIdentity,
  ): Promise<{ readonly deleted: true; readonly id: number }> {
    return this.providerRegistryService.deleteUnitAssignment(params.id, undefined, actor);
  }

  /** Chạy kiểm tra sức khỏe cho một nhà cung cấp (Healthy/Degraded/Down) */
  @Post(PROVIDER_REGISTRY_ROUTES.PROVIDER_HEALTH_CHECK)
  @RequireAnyPermission('provider-registry.health', 'provider-registry.manage', 'settings.manage')
  @HttpCode(HttpStatus.OK)
  @ApiDoc({ summary: 'Chạy kiểm tra sức khỏe cho một nhà cung cấp (Healthy/Degraded/Down)' })
  public async checkProviderHealth(
    @ValidatedParams(intIdParamSchema) params: { id: number },
    @CurrentUser() actor?: UserIdentity,
  ): Promise<ProviderHealthCheckView> {
    return this.providerRegistryService.checkProviderHealth(params.id, actor);
  }

  /** Chạy kiểm tra sức khỏe mọi nhà cung cấp chưa bị tắt, kể cả nhà cung cấp đang tạm dừng */
  @Post(PROVIDER_REGISTRY_ROUTES.HEALTH_CHECK_ALL)
  @RequireAnyPermission('provider-registry.health', 'provider-registry.manage', 'settings.manage')
  @HttpCode(HttpStatus.OK)
  @ApiDoc({ summary: 'Chạy kiểm tra sức khỏe toàn bộ nhà cung cấp đang kích hoạt' })
  public async checkAllProvidersHealth(
    @ValidatedBody(RunHealthCheckAllRequestSchema) body: RunHealthCheckAllRequest,
    @CurrentUser() actor?: UserIdentity,
  ): Promise<readonly ProviderHealthCheckView[]> {
    return this.providerRegistryService.checkAllProvidersHealth(body, actor);
  }

  /** Lịch sử kiểm tra sức khỏe của một nhà cung cấp */
  @Get(PROVIDER_REGISTRY_ROUTES.PROVIDER_HEALTH_CHECKS)
  @RequireAnyPermission(
    'provider-registry.read',
    'provider-registry.manage',
    'settings.read',
    'settings.manage',
  )
  @ApiDoc({ summary: 'Lịch sử kiểm tra sức khỏe của một nhà cung cấp' })
  public async listHealthChecks(
    @ValidatedParams(intIdParamSchema) params: { id: number },
    @ValidatedQuery(ListProviderHealthChecksQuerySchema) query: ListProviderHealthChecksQuery,
  ): Promise<PaginatedResult<ProviderHealthCheckView>> {
    return this.providerRegistryService.listHealthChecks(params.id, query);
  }

  /** Ghi nhận mẫu đo độ trễ/lỗi vận hành cho nhà cung cấp */
  @Post(PROVIDER_REGISTRY_ROUTES.PROVIDER_OBSERVATIONS)
  @RequireAnyPermission('provider-registry.health', 'provider-registry.manage', 'settings.manage')
  @HttpCode(HttpStatus.OK)
  @ApiDoc({ summary: 'Ghi nhận mẫu đo độ trễ/lỗi vận hành cho nhà cung cấp' })
  public async recordManualObservation(
    @ValidatedParams(intIdParamSchema) params: { id: number },
    @ValidatedBody(RecordProviderObservationRequestSchema) body: RecordProviderObservationRequest,
  ): Promise<{ readonly recorded: true; readonly providerId: number }> {
    return this.providerRegistryService.recordManualObservation(params.id, body);
  }

  /** Lịch sử audit thay đổi cấu hình nhà cung cấp */
  @Get(PROVIDER_REGISTRY_ROUTES.HISTORIES)
  @RequireAnyPermission(
    'provider-registry.read',
    'provider-registry.manage',
    'settings.read',
    'settings.manage',
  )
  @ApiDoc({ summary: 'Lịch sử audit thay đổi cấu hình nhà cung cấp' })
  public async listHistories(
    @ValidatedQuery(ListProviderConfigHistoriesQuerySchema) query: ListProviderConfigHistoriesQuery,
  ): Promise<PaginatedResult<ProviderConfigHistoryView>> {
    return this.providerRegistryService.listHistories(query);
  }
}

import { Injectable, Optional } from '@nestjs/common';
import {
  DataGovernanceHookRegistry,
  FeatureFlagRegistryService,
  SettingRegistryService,
  defaultDataGovernanceHookRegistry,
  defaultFeatureFlagRegistry,
  defaultSettingRegistry,
  type LegalHoldCheckDecision,
  type LegalHoldCheckQuery,
  type PaginatedResult,
} from '@packages/kernel/index.js';
import type { UserIdentity } from '@packages/security/index.js';
import type { IDataGovernancePublicService } from '../contracts/index.js';
import { resolveDataGovernanceRuntimeConfig } from '../helpers/data-governance-config.helper.js';
import type {
  ApproveDsarRequest,
  CreateDsarRequest,
  CreateLegalHoldRequest,
  EvaluateSensitivePayloadRequest,
  GrantConsentRequest,
  ListConsentDefinitionsQuery,
  ListDataClassificationsQuery,
  ListDsarRequestsQuery,
  ListLegalHoldsQuery,
  ListSensitiveFieldsQuery,
  ListUserConsentsQuery,
  RejectDsarRequest,
  ReleaseLegalHoldRequest,
  UpdateDataClassificationRequest,
  UpdateSensitiveFieldRequest,
  UpsertConsentDefinitionRequest,
  UpsertDataClassificationRequest,
  UpsertSensitiveFieldRequest,
  WithdrawConsentRequest,
} from '../requests/data-governance.requests.js';
import type {
  ConsentDefinitionView,
  DataClassificationView,
  DataGovernanceOverviewView,
  DsarDownloadPayloadView,
  DsarRequestView,
  GovernanceExpirationSweepResult,
  LegalHoldView,
  RetentionSweepSummaryView,
  SensitiveFieldView,
  UserConsentView,
} from '../types/data-governance.types.js';
import { ConsentManagementService } from './consent-management.service.js';
import { DataClassificationService } from './data-classification.service.js';
import { DsarService } from './dsar.service.js';
import { LegalHoldService } from './legal-hold.service.js';

@Injectable()
export class DataGovernanceService implements IDataGovernancePublicService {
  private readonly hookRegistry: DataGovernanceHookRegistry;
  private readonly settingRegistry: SettingRegistryService;
  private readonly featureFlagRegistry: FeatureFlagRegistryService;

  constructor(
    private readonly classificationService: DataClassificationService,
    private readonly dsarService: DsarService,
    private readonly consentService: ConsentManagementService,
    private readonly legalHoldService: LegalHoldService,
    @Optional() hookRegistry?: DataGovernanceHookRegistry,
    @Optional() settingRegistry?: SettingRegistryService,
    @Optional() featureFlagRegistry?: FeatureFlagRegistryService,
  ) {
    this.hookRegistry = hookRegistry ?? defaultDataGovernanceHookRegistry;
    this.settingRegistry = settingRegistry ?? defaultSettingRegistry;
    this.featureFlagRegistry = featureFlagRegistry ?? defaultFeatureFlagRegistry;
  }

  /** Lấy số liệu trang tổng quan quản trị dữ liệu: tính năng đang bật, việc chờ xử lý và các con số chính */
  public async getOverview(): Promise<DataGovernanceOverviewView> {
    const cfg = resolveDataGovernanceRuntimeConfig(this.settingRegistry, this.featureFlagRegistry);
    const [classSummary, sensitiveStats, dsarCounts, activePurposes, activeHolds] =
      await Promise.all([
        this.classificationService.getClassificationSummaryCounts(),
        this.classificationService.getSensitiveFieldStats(),
        this.dsarService.getPendingCounts(),
        this.consentService.countActiveDefinitions(),
        this.legalHoldService.countActiveHolds(),
      ]);

    return {
      moduleEnabled: cfg.moduleEnabled,
      dsarEnabled: cfg.dsarEnabled,
      consentEnabled: cfg.consentEnabled,
      legalHoldEnabled: cfg.legalHoldEnabled,
      dsarSlaDays: cfg.dsarSlaDays,
      exportTtlMinutes: cfg.exportTtlMinutes,
      erasureRequireApproval: cfg.erasureRequireApproval,
      counts: {
        classificationsTotal: classSummary.total,
        classificationsByLevel: classSummary.byLevel,
        sensitiveFieldsTotal: sensitiveStats.total,
        logRedactedFieldsCount: sensitiveStats.logRedacted,
        exportMaskedFieldsCount: sensitiveStats.exportMasked,
        pendingDsarCount: dsarCounts.pending,
        pendingApprovalErasureCount: dsarCounts.pendingApprovalErasure,
        activeConsentPurposesCount: activePurposes,
        activeLegalHoldsCount: activeHolds,
        registeredContributorsCount: this.hookRegistry.listPersonalDataContributors().length,
      },
    };
  }

  /** Xem danh sách phân loại dữ liệu theo bộ lọc, có phân trang */
  public listClassifications(
    query: ListDataClassificationsQuery,
  ): Promise<PaginatedResult<DataClassificationView>> {
    return this.classificationService.listClassifications(query);
  }

  /** Thêm phân loại dữ liệu mới, hoặc cập nhật nếu mã loại dữ liệu đã có */
  public upsertClassification(
    dto: UpsertDataClassificationRequest,
    actor?: UserIdentity,
  ): Promise<DataClassificationView> {
    return this.classificationService.upsertClassification(dto, actor);
  }

  /** Sửa một phân loại dữ liệu theo id; không có thì báo lỗi */
  public updateClassification(
    id: number,
    dto: UpdateDataClassificationRequest,
    actor?: UserIdentity,
  ): Promise<DataClassificationView> {
    return this.classificationService.updateClassification(id, dto, actor);
  }

  /** Xem danh sách quy tắc trường nhạy cảm theo bộ lọc, có phân trang */
  public listSensitiveFields(
    query: ListSensitiveFieldsQuery,
  ): Promise<PaginatedResult<SensitiveFieldView>> {
    return this.classificationService.listSensitiveFields(query);
  }

  /** Thêm quy tắc che trường nhạy cảm, hoặc cập nhật nếu trường đó đã có quy tắc */
  public upsertSensitiveField(
    dto: UpsertSensitiveFieldRequest,
    actor?: UserIdentity,
  ): Promise<SensitiveFieldView> {
    return this.classificationService.upsertSensitiveField(dto, actor);
  }

  /** Sửa một quy tắc che trường nhạy cảm theo id; không có thì báo lỗi */
  public updateSensitiveField(
    id: number,
    dto: UpdateSensitiveFieldRequest,
    actor?: UserIdentity,
  ): Promise<SensitiveFieldView> {
    return this.classificationService.updateSensitiveField(id, dto, actor);
  }

  /** Chạy thử việc che dữ liệu nhạy cảm trên một mẫu gửi lên và trả về kết quả đã che */
  public async evaluateSensitivePayload(
    dto: EvaluateSensitivePayloadRequest,
    actor?: UserIdentity,
  ): Promise<{
    readonly resourceType: string;
    readonly context: 'read' | 'export';
    readonly sanitizedPayload: Record<string, unknown>;
  }> {
    const sanitizedPayload = await this.classificationService.sanitizeRecordForActor(
      dto.resourceType,
      dto.payload,
      actor,
      dto.context,
    );
    return {
      resourceType: dto.resourceType,
      context: dto.context,
      sanitizedPayload,
    };
  }

  /** Dọn dữ liệu quá thời hạn lưu theo chính sách phân loại; chạy thử thì chỉ đếm, không xóa */
  public runRetentionSweep(options?: {
    readonly dataTypeCode?: string | undefined;
    readonly dryRun?: boolean | undefined;
    readonly now?: Date | undefined;
    readonly actor?: UserIdentity | undefined;
  }): Promise<RetentionSweepSummaryView> {
    return this.classificationService.runRetentionSweep(options);
  }

  /** Xem danh sách yêu cầu dữ liệu cá nhân (DSAR); không đủ quyền thì chỉ thấy yêu cầu của mình */
  public listDsarRequests(
    query: ListDsarRequestsQuery,
    actor: UserIdentity,
  ): Promise<PaginatedResult<DsarRequestView>> {
    return this.dsarService.listRequests(query, actor);
  }

  /** Lấy 50 yêu cầu dữ liệu cá nhân gần nhất của chính người đang gọi */
  public listMyDsarRequests(actor: UserIdentity): Promise<DsarRequestView[]> {
    return this.dsarService.listMyRequests(actor);
  }

  /** Xem chi tiết một yêu cầu dữ liệu cá nhân; của người khác mà không đủ quyền thì báo lỗi */
  public getDsarRequestById(id: number, actor: UserIdentity): Promise<DsarRequestView> {
    return this.dsarService.getRequestById(id, actor);
  }

  /** Tạo yêu cầu xem, xuất hoặc xóa dữ liệu cá nhân; xem và xuất thì có kết quả ngay */
  public createDsarRequest(dto: CreateDsarRequest, actor: UserIdentity): Promise<DsarRequestView> {
    return this.dsarService.createRequest(dto, actor);
  }

  /** Duyệt yêu cầu xóa dữ liệu cá nhân và thực hiện xóa ngay */
  public approveDsarRequest(
    id: number,
    dto: ApproveDsarRequest,
    actor: UserIdentity,
  ): Promise<DsarRequestView> {
    return this.dsarService.approveErasureRequest(id, dto, actor);
  }

  /** Từ chối yêu cầu xóa dữ liệu cá nhân kèm lý do */
  public rejectDsarRequest(
    id: number,
    dto: RejectDsarRequest,
    actor: UserIdentity,
  ): Promise<DsarRequestView> {
    return this.dsarService.rejectErasureRequest(id, dto, actor);
  }

  /** Tải file dữ liệu cá nhân đã xuất theo token; hết hạn hoặc không đủ quyền thì báo lỗi */
  public downloadDsarExport(token: string, actor: UserIdentity): Promise<DsarDownloadPayloadView> {
    return this.dsarService.downloadPersonalDataExport(token, actor);
  }

  /** Xem danh sách mục đích xin đồng ý, có phân trang */
  public listConsentDefinitions(
    query: ListConsentDefinitionsQuery,
  ): Promise<PaginatedResult<ConsentDefinitionView>> {
    return this.consentService.listDefinitions(query);
  }

  /** Thêm mục đích xin đồng ý, hoặc cập nhật nếu đã có cùng mã và phiên bản */
  public upsertConsentDefinition(
    dto: UpsertConsentDefinitionRequest,
    actor: UserIdentity,
  ): Promise<ConsentDefinitionView> {
    return this.consentService.upsertDefinition(dto, actor);
  }

  /** Xem bản ghi đồng ý của mọi người dùng theo bộ lọc, có phân trang */
  public listUserConsents(query: ListUserConsentsQuery): Promise<PaginatedResult<UserConsentView>> {
    return this.consentService.listUserConsents(query);
  }

  /** Lấy lịch sử đồng ý của chính người đang gọi */
  public listMyConsents(actor: UserIdentity): Promise<UserConsentView[]> {
    return this.consentService.listMyConsents(actor);
  }

  /** Ghi nhận người dùng đồng ý một mục đích, kèm IP và thiết bị; làm thay người khác cần quyền */
  public grantConsent(
    dto: GrantConsentRequest,
    actor: UserIdentity,
    meta?: { readonly ipAddress?: string | null; readonly userAgent?: string | null },
  ): Promise<UserConsentView> {
    return this.consentService.grantConsent(dto, actor, meta);
  }

  /** Rút lại sự đồng ý của người dùng cho một mục đích; mục đích bắt buộc thì không cho rút */
  public withdrawConsent(
    dto: WithdrawConsentRequest,
    actor: UserIdentity,
  ): Promise<UserConsentView> {
    return this.consentService.withdrawConsent(dto, actor);
  }

  /** Xem danh sách lệnh tạm giữ pháp lý theo bộ lọc, có phân trang */
  public listLegalHolds(query: ListLegalHoldsQuery): Promise<PaginatedResult<LegalHoldView>> {
    return this.legalHoldService.listLegalHolds(query);
  }

  /** Kiểm tra người dùng, loại dữ liệu hoặc bản ghi có đang bị tạm giữ pháp lý không, kèm các lệnh liên quan */
  public checkLegalHold(query: LegalHoldCheckQuery): Promise<LegalHoldCheckDecision> {
    return this.legalHoldService.checkLegalHold(query);
  }

  /** Tạo lệnh tạm giữ pháp lý để chặn xóa dữ liệu của một đối tượng */
  public createLegalHold(dto: CreateLegalHoldRequest, actor: UserIdentity): Promise<LegalHoldView> {
    return this.legalHoldService.createLegalHold(dto, actor);
  }

  /** Gỡ một lệnh tạm giữ pháp lý đang hiệu lực, kèm lý do */
  public releaseLegalHold(
    id: number,
    dto: ReleaseLegalHoldRequest,
    actor: UserIdentity,
  ): Promise<LegalHoldView> {
    return this.legalHoldService.releaseLegalHold(id, dto, actor);
  }

  /** Dọn định kỳ những thứ quá hạn: lệnh tạm giữ, sự đồng ý và link tải dữ liệu cá nhân; trả về số lượng */
  public async runExpirationSweep(
    now: Date = new Date(),
  ): Promise<GovernanceExpirationSweepResult> {
    const [expiredHoldsCount, expiredConsentsCount, purgedExportTokensCount] = await Promise.all([
      this.legalHoldService.expireElapsedHolds(now),
      this.consentService.expireElapsedConsents(now),
      this.dsarService.purgeExpiredExportTokens(now),
    ]);
    return {
      expiredHoldsCount,
      expiredConsentsCount,
      purgedExportTokensCount,
      sweptAt: now.toISOString(),
    };
  }
}

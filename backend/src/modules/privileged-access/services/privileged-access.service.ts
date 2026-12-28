import { Injectable, Optional } from '@nestjs/common';
import {
  FeatureFlagRegistryService,
  type PaginatedResult,
  SettingRegistryService,
  defaultFeatureFlagRegistry,
  defaultSettingRegistry,
} from '@packages/kernel/index.js';
import type { UserIdentity } from '@packages/security/index.js';
import { PRIVILEGED_GRANT_STATUS } from '../enum/privileged-access.enum.js';
import { resolvePrivilegedAccessRuntimeConfig } from '../helpers/privileged-config.helper.js';
import { PrivilegedAccessGrantRepository } from '../repositories/privileged-access-grant.repository.js';
import { PrivilegedAccessReviewRepository } from '../repositories/privileged-access-review.repository.js';
import { PrivilegedAccessTargetRepository } from '../repositories/privileged-access-target.repository.js';
import { PrivilegedBreakGlassAccountRepository } from '../repositories/privileged-break-glass-account.repository.js';
import type {
  AcknowledgeAlertRequest,
  ActivateBreakGlassRequest,
  CreateBreakGlassAccountRequest,
  CreatePrivilegedGrantRequest,
  CreatePrivilegedReviewRequest,
  DecideReviewItemRequest,
  GrantDecisionRequest,
  ListBreakGlassAccountsQuery,
  ListDirectoryUsersQuery,
  ListPrivilegedAlertsQuery,
  ListPrivilegedGrantsQuery,
  ListPrivilegedReviewsQuery,
  ListPrivilegedTargetsQuery,
  SealBreakGlassRequest,
  UpdatePrivilegedTargetRequest,
  UpsertPrivilegedTargetRequest,
} from '../requests/privileged-access.requests.js';
import type {
  BreakGlassAccountView,
  PrivilegedAccessOverviewView,
  PrivilegedAccessReviewDetailView,
  PrivilegedAccessReviewView,
  PrivilegedExpirationSweepResult,
  PrivilegedGrantView,
  PrivilegedReviewScheduleResult,
  PrivilegedTargetView,
  PrivilegedUsageAlertView,
  PrivilegedUserDirectoryItemView,
} from '../types/privileged-access.types.js';
import type { IPrivilegedAccessPublicService } from '../contracts/index.js';
import { PrivilegedAlertsService } from './privileged-alerts.service.js';
import { PrivilegedBreakGlassService } from './privileged-break-glass.service.js';
import { PrivilegedGrantsService } from './privileged-grants.service.js';
import { PrivilegedReviewsService } from './privileged-reviews.service.js';
import { PrivilegedTargetsService } from './privileged-targets.service.js';

@Injectable()
export class PrivilegedAccessService implements IPrivilegedAccessPublicService {
  constructor(
    private readonly targetsService: PrivilegedTargetsService,
    private readonly grantsService: PrivilegedGrantsService,
    private readonly breakGlassService: PrivilegedBreakGlassService,
    private readonly alertsService: PrivilegedAlertsService,
    private readonly reviewsService: PrivilegedReviewsService,
    private readonly targetRepository: PrivilegedAccessTargetRepository,
    private readonly grantRepository: PrivilegedAccessGrantRepository,
    private readonly breakGlassRepository: PrivilegedBreakGlassAccountRepository,
    private readonly reviewRepository: PrivilegedAccessReviewRepository,
    @Optional()
    private readonly settingRegistry: SettingRegistryService = defaultSettingRegistry,
    @Optional()
    private readonly featureFlagRegistry: FeatureFlagRegistryService = defaultFeatureFlagRegistry,
  ) {}

  /** Tổng hợp số liệu màn hình quyền đặc biệt: lượt chờ duyệt, đang mở, tài khoản khẩn cấp, cảnh báo, rà soát */
  public async getOverview(): Promise<PrivilegedAccessOverviewView> {
    const runtimeConfig = resolvePrivilegedAccessRuntimeConfig(
      this.settingRegistry,
      this.featureFlagRegistry,
    );
    const [
      allTargets,
      pendingGrantsCount,
      activeGrantsCount,
      allBreakGlass,
      unacknowledgedAlertsCount,
      openReviewsCount,
      standingUsers,
    ] = await Promise.all([
      this.targetRepository.findAll(),
      this.grantRepository.countByStatus(PRIVILEGED_GRANT_STATUS.PENDING_APPROVAL),
      this.grantRepository.countByStatus(PRIVILEGED_GRANT_STATUS.ACTIVE),
      this.breakGlassRepository.findAll(),
      this.alertsService.countUnacknowledged(),
      this.reviewRepository.countOpen(),
      this.targetsService.listStandingPrivilegedUsers().catch(() => []),
    ]);

    return {
      runtimeConfig,
      targetsTotal: allTargets.length,
      targetsEnabled: allTargets.filter((t) => t.isEnabled).length,
      pendingGrantsCount,
      activeGrantsCount,
      breakGlassTotal: allBreakGlass.length,
      breakGlassActiveCount: allBreakGlass.filter((b) => Number(b.status) === 2).length,
      unacknowledgedAlertsCount,
      openReviewsCount,
      standingPrivilegedUsersCount: standingUsers.length,
    };
  }

  /** Liệt kê người dùng có phân trang, đánh dấu ai giữ vai trò đặc biệt hoặc gắn tài khoản khẩn cấp */
  public async listExistingUsersDirectory(
    query: ListDirectoryUsersQuery,
  ): Promise<PaginatedResult<PrivilegedUserDirectoryItemView>> {
    return this.targetsService.listExistingUsersDirectory(query);
  }

  /** Liệt kê người dùng đang giữ cố định vai trò đặc biệt, trừ tài khoản đã lưu trữ */
  public async listStandingPrivilegedUsers(): Promise<PrivilegedUserDirectoryItemView[]> {
    return this.targetsService.listStandingPrivilegedUsers();
  }

  /** Lấy danh sách phân trang vai trò/quyền đặc biệt cần kiểm soát, dạng trả về API */
  public async listTargets(
    query: ListPrivilegedTargetsQuery,
  ): Promise<PaginatedResult<PrivilegedTargetView>> {
    return this.targetsService.listTargets(query);
  }

  /** Khai báo vai trò/quyền đặc biệt cần kiểm soát, đã có thì cập nhật; mã không tồn tại thì báo lỗi */
  public async upsertTarget(
    dto: UpsertPrivilegedTargetRequest,
    actor?: UserIdentity,
  ): Promise<PrivilegedTargetView> {
    return this.targetsService.upsertTarget(dto, actor);
  }

  /** Sửa các quy định kiểm soát của một vai trò/quyền đặc biệt; chỉ đổi trường được gửi lên */
  public async updateTarget(
    id: number,
    dto: UpdatePrivilegedTargetRequest,
    actor?: UserIdentity,
  ): Promise<PrivilegedTargetView> {
    return this.targetsService.updateTarget(id, dto, actor);
  }

  /** Xóa mềm một vai trò/quyền khỏi danh sách đặc biệt cần kiểm soát; không tìm thấy thì báo lỗi */
  public async deleteTarget(
    id: number,
    actor?: UserIdentity,
  ): Promise<{ readonly deleted: true; readonly id: number }> {
    return this.targetsService.deleteTarget(id, actor);
  }

  /** Lấy danh sách phân trang các lượt cấp quyền tạm thời, kèm tên người được cấp */
  public async listGrants(
    query: ListPrivilegedGrantsQuery,
  ): Promise<PaginatedResult<PrivilegedGrantView>> {
    return this.grantsService.listGrants(query);
  }

  /** Gửi yêu cầu xin quyền đặc biệt tạm thời; quyền không cần duyệt thì có hiệu lực ngay */
  public async requestGrant(
    dto: CreatePrivilegedGrantRequest,
    actor?: UserIdentity,
    stepUpVerified = false,
  ): Promise<PrivilegedGrantView> {
    return this.grantsService.requestGrant(dto, actor, { stepUpVerified });
  }

  /** Duyệt yêu cầu xin quyền tạm, bắt đầu tính giờ hết hạn; không cho tự duyệt yêu cầu của mình */
  public async approveGrant(
    id: number,
    dto: GrantDecisionRequest,
    actor: UserIdentity,
  ): Promise<PrivilegedGrantView> {
    return this.grantsService.approveGrant(id, dto, actor);
  }

  /** Từ chối yêu cầu xin quyền tạm đang chờ duyệt; không cho tự xử lý yêu cầu của mình */
  public async rejectGrant(
    id: number,
    dto: GrantDecisionRequest,
    actor: UserIdentity,
  ): Promise<PrivilegedGrantView> {
    return this.grantsService.rejectGrant(id, dto, actor);
  }

  /** Thu hồi sớm một lượt cấp quyền tạm đang hoạt động, trước khi tự hết hạn */
  public async revokeGrant(
    id: number,
    dto: GrantDecisionRequest,
    actor?: UserIdentity,
  ): Promise<PrivilegedGrantView> {
    return this.grantsService.revokeGrant(id, dto, actor);
  }

  /** Hủy yêu cầu xin quyền tạm còn chờ duyệt; chỉ người liên quan hoặc quản trị mới hủy được */
  public async cancelGrant(id: number, actor: UserIdentity): Promise<PrivilegedGrantView> {
    return this.grantsService.cancelGrant(id, actor);
  }

  /** Dọn quyền quá hạn: thu hồi lượt cấp quyền tạm và niêm phong lại tài khoản khẩn cấp hết giờ */
  public async sweepExpiredAccess(
    now: Date = new Date(),
  ): Promise<PrivilegedExpirationSweepResult> {
    const [grantRes, bgRes] = await Promise.all([
      this.grantsService.sweepExpiredGrants(now),
      this.breakGlassService.sweepExpiredBreakGlassAccounts(now),
    ]);
    return {
      expiredGrantsCount: grantRes.expiredCount,
      expiredGrantIds: grantRes.expiredGrantIds,
      autoSealedBreakGlassCount: bgRes.autoSealedCount,
      autoSealedBreakGlassIds: bgRes.autoSealedIds,
    };
  }

  /** Lấy danh sách phân trang tài khoản khẩn cấp, kèm thông tin người dùng liên kết */
  public async listBreakGlassAccounts(
    query: ListBreakGlassAccountsQuery,
  ): Promise<PaginatedResult<BreakGlassAccountView>> {
    return this.breakGlassService.listBreakGlassAccounts(query);
  }

  /** Đăng ký tài khoản khẩn cấp từ người dùng có sẵn hoặc tạo mới, mặc định khóa niêm phong ngay */
  public async createBreakGlassAccount(
    dto: CreateBreakGlassAccountRequest,
    actor?: UserIdentity,
  ): Promise<BreakGlassAccountView> {
    return this.breakGlassService.createBreakGlassAccount(dto, actor);
  }

  /** Mở khóa tài khoản khẩn cấp trong số phút giới hạn và gửi cảnh báo mức nghiêm trọng */
  public async activateBreakGlass(
    id: number,
    dto: ActivateBreakGlassRequest,
    actor?: UserIdentity,
  ): Promise<BreakGlassAccountView> {
    return this.breakGlassService.activateBreakGlass(id, dto, actor);
  }

  /** Niêm phong lại tài khoản khẩn cấp: khóa người dùng và đăng xuất mọi phiên đang mở */
  public async sealBreakGlass(
    id: number,
    dto: SealBreakGlassRequest,
    actor?: UserIdentity,
  ): Promise<BreakGlassAccountView> {
    return this.breakGlassService.sealBreakGlass(id, dto, actor);
  }

  /** Lấy danh sách phân trang các cảnh báo về việc dùng quyền đặc biệt */
  public async listAlerts(
    query: ListPrivilegedAlertsQuery,
  ): Promise<PaginatedResult<PrivilegedUsageAlertView>> {
    return this.alertsService.listAlerts(query);
  }

  /** Đánh dấu một cảnh báo dùng quyền đặc biệt là đã có người xem, kèm ghi chú */
  public async acknowledgeAlert(
    id: number,
    dto: AcknowledgeAlertRequest,
    actor?: UserIdentity,
  ): Promise<PrivilegedUsageAlertView> {
    return this.alertsService.acknowledgeAlert(id, dto, actor);
  }

  /** Lấy danh sách phân trang các đợt rà soát quyền đặc biệt */
  public async listReviews(
    query: ListPrivilegedReviewsQuery,
  ): Promise<PaginatedResult<PrivilegedAccessReviewView>> {
    return this.reviewsService.listReviews(query);
  }

  /** Lấy chi tiết một đợt rà soát quyền cùng tất cả các dòng cần quyết định */
  public async getReviewDetail(id: number): Promise<PrivilegedAccessReviewDetailView> {
    return this.reviewsService.getReviewDetail(id);
  }

  /** Mở đợt rà soát quyền đặc biệt do người dùng tạo tay, gom mọi người đang giữ quyền để xét lại */
  public async createReviewCampaign(
    dto: CreatePrivilegedReviewRequest,
    actor?: UserIdentity,
  ): Promise<PrivilegedAccessReviewDetailView> {
    return this.reviewsService.createReviewCampaign(dto, actor, 'MANUAL');
  }

  /** Quyết định giữ hay thu hồi quyền của một người khi rà soát; thu hồi thì gỡ quyền ngay */
  public async decideReviewItem(
    reviewId: number,
    itemId: number,
    dto: DecideReviewItemRequest,
    actor: UserIdentity,
  ): Promise<PrivilegedAccessReviewDetailView> {
    return this.reviewsService.decideReviewItem(reviewId, itemId, dto, actor);
  }

  /** Đóng đợt rà soát quyền đang mở, kể cả khi còn dòng chưa quyết định */
  public async closeReview(
    id: number,
    actor?: UserIdentity,
  ): Promise<PrivilegedAccessReviewDetailView> {
    return this.reviewsService.closeReview(id, actor);
  }

  /** Tự mở đợt rà soát quyền mới khi đến chu kỳ; bỏ qua nếu đang tắt hoặc còn đợt chưa xong */
  public async runScheduledReviewCheck(
    now: Date = new Date(),
  ): Promise<PrivilegedReviewScheduleResult> {
    return this.reviewsService.runScheduledReviewCheck(now);
  }

  /** Liệt kê các dòng rà soát quyền còn chép tên đăng nhập, email của một người */
  public async listReviewItemsNamingUser(userId: number): Promise<Record<string, unknown>[]> {
    return this.reviewsService.listItemsNamingUser(userId);
  }

  /** Bỏ tên đăng nhập, email của một người khỏi các dòng rà soát quyền khi xóa dữ liệu cá nhân */
  public async anonymizeReviewItemsOfUser(userId: number): Promise<number> {
    return this.reviewsService.anonymizeItemsOfUser(userId);
  }

  /** Đếm cảnh báo dùng quyền đặc biệt do một người gây ra, là bằng chứng bảo mật phải giữ */
  public async countUsageAlertsOfUser(userId: number): Promise<number> {
    const page = await this.alertsService.listAlerts({ actorUserId: userId, page: 1, limit: 1 });
    return page.meta.total ?? page.data.length;
  }
}

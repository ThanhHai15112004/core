import { Inject, Injectable, Optional } from '@nestjs/common';
import { createPaginatedResult } from '@packages/http/index.js';
import { type PaginatedResult, safeJsonParseObject } from '@packages/kernel/index.js';
import type { UserIdentity } from '@packages/security/index.js';
import { type IUsersPublicService, USERS_PUBLIC_SERVICE } from '@modules/users/contracts/index.js';
import type { IIdentityProvisioningPublicService } from '../contracts/index.js';
import { ScimGroupMemberRepository } from '../repositories/scim-group-member.repository.js';
import { ScimGroupRepository } from '../repositories/scim-group.repository.js';
import { ScimUserLinkRepository } from '../repositories/scim-user-link.repository.js';
import type {
  CreateScimClientRequest,
  ListScimDirectoryQuery,
  ListScimReconciliationsQuery,
  ListScimSyncLogsQuery,
  RunScimReconciliationRequest,
  UpdateScimClientRequest,
} from '../requests/identity-provisioning.requests.js';
import type {
  ScimClientCreatedView,
  ScimClientView,
  ScimGroupSummaryView,
  ScimReconciliationRunView,
  ScimSyncLogView,
  ScimUserLinkView,
} from '../types/identity-provisioning.types.js';
import { ScimClientsService } from './scim-clients.service.js';
import { ScimReconciliationService } from './scim-reconciliation.service.js';
import { ScimSyncLogService } from './scim-sync-log.service.js';

@Injectable()
export class IdentityProvisioningService implements IIdentityProvisioningPublicService {
  constructor(
    private readonly clientsService: ScimClientsService,
    private readonly userLinkRepository: ScimUserLinkRepository,
    private readonly groupRepository: ScimGroupRepository,
    private readonly memberRepository: ScimGroupMemberRepository,
    private readonly syncLogService: ScimSyncLogService,
    private readonly reconciliationService: ScimReconciliationService,
    @Optional()
    @Inject(USERS_PUBLIC_SERVICE)
    private readonly usersPublicService?: IUsersPublicService,
  ) {}

  /** Lấy tất cả client SCIM cho màn quản trị, không kèm token gốc */
  public async listClients(): Promise<ScimClientView[]> {
    return this.clientsService.listClients();
  }

  /** Lấy thông tin một client SCIM theo id; không có thì báo lỗi 404 */
  public async getClientById(clientId: number): Promise<ScimClientView> {
    return this.clientsService.getClientById(clientId);
  }

  /** Tạo client SCIM mới, trả về token gốc đúng một lần */
  public async createClient(
    dto: CreateScimClientRequest,
    actor?: UserIdentity,
  ): Promise<ScimClientCreatedView> {
    return this.clientsService.createClient(dto, actor);
  }

  /** Sửa cấu hình một client SCIM, chỉ đổi các trường được gửi lên */
  public async updateClient(
    clientId: number,
    dto: UpdateScimClientRequest,
    actor?: UserIdentity,
  ): Promise<ScimClientView> {
    return this.clientsService.updateClient(clientId, dto, actor);
  }

  /** Cấp token mới cho client SCIM, token cũ hết dùng ngay; token gốc chỉ trả về một lần */
  public async rotateClientToken(
    clientId: number,
    actor?: UserIdentity,
  ): Promise<ScimClientCreatedView> {
    return this.clientsService.rotateClientToken(clientId, actor);
  }

  /** Xóa mềm một client SCIM, có ghi nhật ký kiểm toán */
  public async deleteClient(
    clientId: number,
    actor?: UserIdentity,
  ): Promise<{ readonly deleted: true; readonly id: number }> {
    return this.clientsService.deleteClient(clientId, actor);
  }

  /** Lấy danh sách người dùng đồng bộ qua SCIM, kèm email, họ tên và trạng thái tài khoản */
  public async listUserLinks(
    query: ListScimDirectoryQuery = {},
  ): Promise<PaginatedResult<ScimUserLinkView>> {
    const paged = await this.userLinkRepository.listPaginated(query);
    const items: ScimUserLinkView[] = [];

    for (const link of paged.data) {
      const user = await this.usersPublicService?.getProvisionedUserById?.(link.userId);
      items.push({
        id: Number(link.id),
        clientId: Number(link.clientId),
        userId: Number(link.userId),
        externalId: link.externalId,
        scimUsername: link.scimUsername,
        scimVersion: Number(link.scimVersion),
        active: Boolean(link.active),
        lastSyncedAt: link.lastSyncedAt
          ? new Date(link.lastSyncedAt).toISOString()
          : new Date().toISOString(),
        deprovisionedAt: link.deprovisionedAt ? new Date(link.deprovisionedAt).toISOString() : null,
        deprovisionReason: link.deprovisionReason ?? null,
        userStatus: user?.status ?? null,
        userStatusName: user?.statusName ?? null,
        userEmail: user?.email ?? null,
        userFullName: user?.fullName ?? null,
      });
    }

    return createPaginatedResult(items, paged.meta.total, paged.meta.page, paged.meta.limit);
  }

  /** Liệt kê liên kết SCIM và nhật ký đồng bộ còn giữ thông tin cá nhân của một người */
  public async listPersonalDataOfUser(userId: number): Promise<Record<string, unknown>[]> {
    const links = await this.userLinkRepository.findByUserId(userId);
    const logs = await this.syncLogService.listAboutUser(userId, links);
    return [
      ...links.map((link) => ({
        kind: 'scim_link',
        clientId: Number(link.clientId),
        externalId: link.externalId,
        scimUsername: link.scimUsername,
        attributes: safeJsonParseObject(link.rawAttributesJson),
        lastSyncedAt: link.lastSyncedAt,
      })),
      ...logs.map((log) => ({
        kind: 'scim_sync_log',
        id: Number(log.id),
        operation: log.operation,
        externalId: log.externalId,
        outcome: log.outcome,
        createdAt: log.createdAt,
      })),
    ];
  }

  /** Xóa liên kết SCIM của một người, để hệ thống ngoài không ghi lại tên và email lên tài khoản đã xóa */
  public async erasePersonalDataOfUser(
    userId: number,
  ): Promise<{ readonly erasedCount: number; readonly anonymizedCount: number }> {
    // Liên kết xóa sau cùng: bước trước bị lỗi thì lần chạy lại vẫn còn mã để tìm nhật ký
    const links = await this.userLinkRepository.findByUserId(userId);
    const anonymizedCount = await this.syncLogService.clearAboutUser(userId, links);
    await this.memberRepository.deleteByUserId(userId);
    const erasedCount = await this.userLinkRepository.deleteByUserId(userId);
    return { erasedCount, anonymizedCount };
  }

  /** Lấy danh sách nhóm SCIM có phân trang, kèm số lượng và id thành viên của từng nhóm */
  public async listGroups(
    query: ListScimDirectoryQuery = {},
  ): Promise<PaginatedResult<ScimGroupSummaryView>> {
    const paged = await this.groupRepository.listPaginated({
      clientId: query.clientId,
      search: query.search,
      page: query.page,
      limit: query.limit,
    });
    const groupIds = paged.data.map((g) => Number(g.id));
    const allMembers = await this.memberRepository.findByGroupIds(groupIds);
    const membersByGroup = new Map<number, number[]>();
    for (const m of allMembers) {
      const list = membersByGroup.get(Number(m.scimGroupId)) ?? [];
      list.push(Number(m.userId));
      membersByGroup.set(Number(m.scimGroupId), list);
    }

    const items: ScimGroupSummaryView[] = paged.data.map((group) => {
      const memberUserIds = membersByGroup.get(Number(group.id)) ?? [];
      return {
        id: Number(group.id),
        clientId: Number(group.clientId),
        externalId: group.externalId ?? null,
        displayName: group.displayName,
        mappedRoleCode: group.mappedRoleCode ?? null,
        scimVersion: Number(group.scimVersion),
        active: Boolean(group.active),
        memberCount: memberUserIds.length,
        memberUserIds,
        lastSyncedAt: group.lastSyncedAt
          ? new Date(group.lastSyncedAt).toISOString()
          : new Date().toISOString(),
      };
    });

    return createPaginatedResult(items, paged.meta.total, paged.meta.page, paged.meta.limit);
  }

  /** Lấy nhật ký đồng bộ SCIM cho màn quản trị, có lọc và phân trang */
  public async listSyncLogs(
    query: ListScimSyncLogsQuery = {},
  ): Promise<PaginatedResult<ScimSyncLogView>> {
    return this.syncLogService.listPaginated(query);
  }

  /** So người dùng và nhóm với danh sách của hệ thống định danh ngoài, có thể tự sửa chỗ lệch */
  public async reconcileWithIdp(
    clientId: number,
    input: RunScimReconciliationRequest,
    actor?: UserIdentity,
  ): Promise<ScimReconciliationRunView> {
    return this.reconciliationService.reconcileWithIdp(clientId, input, actor);
  }

  /** Lấy lịch sử các lần đối soát SCIM, có phân trang */
  public async listReconciliationRuns(
    query: ListScimReconciliationsQuery = {},
  ): Promise<PaginatedResult<ScimReconciliationRunView>> {
    return this.reconciliationService.listRuns(query);
  }

  /** Lấy kết quả một lần đối soát SCIM theo id; không có thì báo lỗi 404 */
  public async getReconciliationRunById(runId: number): Promise<ScimReconciliationRunView> {
    return this.reconciliationService.getRunById(runId);
  }
}

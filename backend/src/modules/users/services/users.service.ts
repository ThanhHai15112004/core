import { Inject, Injectable, Logger, Optional } from '@nestjs/common';
import { Traced } from '@packages/tracing/index.js';
import {
  BadRequestAppException,
  DataGovernanceHookRegistry,
  DomainEventBusService,
  NotFoundAppException,
  OutboxPublisherService,
  type PaginatedResult,
  defaultCustomFieldRegistry,
  defaultDataGovernanceHookRegistry,
  defaultDomainEventBus,
  defaultOutboxPublisher,
  defaultSearchRegistry,
  parseCustomFieldFiltersParam,
  resolvePagination,
} from '@packages/kernel/index.js';
import { createPaginatedResult } from '@packages/http/index.js';
import { TransactionManager } from '@packages/database/index.js';
import {
  AuditLogService,
  DataScopeService,
  FieldEncryptionService,
  PasswordHasherService,
  PlatformSecurityService,
  type ResolvedDataScopeFilter,
  TokenService,
  type UserIdentity,
  createDefaultDataScopeService,
} from '@packages/security/index.js';
import { RedisService } from '@packages/redis/index.js';
import {
  type IOrganizationsPublicService,
  ORGANIZATIONS_PUBLIC_SERVICE,
} from '@modules/organizations/contracts/index.js';
import { type IRolesPublicService, ROLES_PUBLIC_SERVICE } from '@modules/roles/contracts/index.js';
import {
  type CreateProvisionedUserInput,
  type IUsersPublicService,
  type ListProvisionedUsersInput,
  type ProvisionedUserView,
  type SelfRegisterUserInput,
  USER_IDENTITY_CACHE_PREFIX,
  USER_STATUS,
  USERS_AUDIT_META,
  USERS_SETTING_KEYS,
  type UpdateProvisionedUserInput,
  type UpdateUserPreferencesInput,
  type UserAuthCredentialsView,
  type UserAuthIdentityView,
  type UserApproverSummaryView,
  type UserNotificationContactView,
  type UserPreferencesView,
  type UserStatusCode,
  type UserSubordinateSummaryView,
} from '../contracts/index.js';
import type {
  PreparedCreateUserContext,
  UserStatusTransitionAction,
} from '../types/users.types.js';
import {
  USERS_SEARCH_ENTITY_CODE,
  executeGetStatusHistoryFlow,
  registerUsersCrossModuleDelegates,
  syncUserSearchDocumentSafe,
} from '../helpers/user-crud-orchestrator.helper.js';
import {
  hydrateUsersResponseList,
  validateAndApplyUserUpdateFields,
  validateAndPrepareCreateUserContext,
} from '../helpers/user-profile-hydration.helper.js';
import {
  buildFirstOrganizationHistories,
  buildNewUser,
  buildNewUserProfile,
  buildUpdatedUserProfile,
  checkUserCustomFields,
  pickUserAuditFields,
  saveUserCustomFields,
  showSavedCustomFields,
} from '../helpers/user-record.helper.js';
import {
  executeAssignUserOrganizationsFlow,
  executeAssignUserRolesFlow,
  executeUserStatusTransition,
} from '../helpers/user-lifecycle-assignment.helper.js';
import {
  resolveUserApproverChain,
  resolveUserOrganizationHistoryList,
  resolveUserSubordinatesList,
} from '../helpers/user-subordinates-approval.helper.js';
import {
  type IOrganizationMembersHistoryPersistenceContract,
  type IOrganizationMembersPublicService,
  type IOrganizationMembersUnitPersistenceContract,
  ORGANIZATION_MEMBERS_PUBLIC_SERVICE,
} from '@modules/organization-members/index.js';
import type { UserEntity } from '../entities/user.entity.js';
import { UserRepository, type SearchUsersFilter } from '../repositories/user.repository.js';
import { UserProfileRepository } from '../repositories/user-profile.repository.js';
import { UserStatusHistoryRepository } from '../repositories/user-status-history.repository.js';
import { UsersMapper } from '../mappers/users.mapper.js';
import type {
  AssignUserOrganizationsRequest,
  AssignUserRolesRequest,
  ChangeUserStatusRequest,
  CreateUserRequest,
  ListUserSubordinatesQuery,
  ListUsersQuery,
  LockUserRequest,
  UpdateUserRequest,
} from '../requests/users.requests.js';
import type {
  UserOrganizationHistoryItemResponse,
  UserResponse,
  UserStatusHistoryItemResponse,
  UserSubordinatesOverviewResponse,
} from '../responses/users.response.js';
import { UserIdentityBridgeService } from './user-identity-bridge.service.js';
import {
  buildUserCreatedEventInput,
  buildUserUpdatedEventInput,
} from '../events/user-domain.events.js';

export { USER_IDENTITY_CACHE_PREFIX };

@Injectable()
export class UsersService implements IUsersPublicService {
  private readonly logger = new Logger(UsersService.name);
  private readonly effectiveDataScopeService: DataScopeService;
  private readonly identityBridge: UserIdentityBridgeService;

  constructor(
    private readonly userRepository: UserRepository,
    @Inject(ORGANIZATION_MEMBERS_PUBLIC_SERVICE)
    private readonly userOrgRepository: IOrganizationMembersUnitPersistenceContract &
      Partial<IOrganizationMembersPublicService>,
    private readonly mapper: UsersMapper,
    private readonly passwordHasher: PasswordHasherService,
    @Inject(ROLES_PUBLIC_SERVICE)
    private readonly rolesPublicService: IRolesPublicService,
    @Optional()
    @Inject(ORGANIZATIONS_PUBLIC_SERVICE)
    private readonly organizationsPublicService: IOrganizationsPublicService | null = null,
    @Optional()
    @Inject(UserStatusHistoryRepository)
    private readonly statusHistoryRepository: UserStatusHistoryRepository | null = null,
    @Optional()
    @Inject(FieldEncryptionService)
    private readonly fieldEncryption: FieldEncryptionService | null = null,
    @Optional()
    @Inject(TransactionManager)
    private readonly transactionManager: TransactionManager | null = null,
    @Optional()
    @Inject(RedisService)
    private readonly redis: RedisService | null = null,
    @Optional()
    @Inject(UserProfileRepository)
    private readonly userProfileRepository: UserProfileRepository | null = null,
    @Optional()
    @Inject(DataScopeService)
    private readonly dataScopeService: DataScopeService | null = null,
    @Optional()
    @Inject(AuditLogService)
    private readonly auditLogService: AuditLogService | null = null,
    @Optional()
    @Inject(PlatformSecurityService)
    private readonly platformSecurityService: PlatformSecurityService | null = null,
    @Optional()
    @Inject(ORGANIZATION_MEMBERS_PUBLIC_SERVICE)
    private readonly orgHistoryRepository: IOrganizationMembersHistoryPersistenceContract | null = null,
    @Optional()
    @Inject(TokenService)
    private readonly tokenService: TokenService | null = null,
    @Optional()
    identityBridge?: UserIdentityBridgeService,
    @Optional()
    private readonly domainEventBus: DomainEventBusService = defaultDomainEventBus,
    @Optional()
    private readonly outboxPublisher: OutboxPublisherService = defaultOutboxPublisher,
  ) {
    this.effectiveDataScopeService = this.dataScopeService ?? createDefaultDataScopeService();
    this.identityBridge =
      identityBridge ??
      new UserIdentityBridgeService(
        this.userRepository,
        this.userOrgRepository,
        this.passwordHasher,
        this.rolesPublicService,
        this.statusHistoryRepository,
        this.fieldEncryption,
        this.redis,
        this.userProfileRepository,
        this.auditLogService,
        this.tokenService,
        this.transactionManager,
      );
    if (typeof this.userOrgRepository?.registerMemberUsersDelegate === 'function') {
      this.userOrgRepository.registerMemberUsersDelegate({
        listPaginated: (query, actor) =>
          this.listPaginated(
            {
              q: query.q,
              organizationUnitId: query.organizationUnitId,
              managerId: query.managerId,
              status: query.status,
              page: query.page,
              limit: query.limit,
              sortBy: query.sortBy ?? 'id',
              sortOrder: query.sortOrder ?? 'ASC',
            },
            actor,
          ),
        getById: (uid, includeRelations = true, actor) =>
          this.getById(uid, includeRelations, actor),
        assignOrganizations: (uid, dto, aid, act) =>
          this.assignOrganizations(
            uid,
            {
              organizationUnits: dto.organizationUnits.map((u) => ({
                organizationUnitId: u.organizationUnitId,
                isPrimary: Boolean(u.isPrimary),
                positionTitle: u.positionTitle ?? null,
                startDate: u.startDate ?? null,
                endDate: u.endDate ?? null,
              })),
              reason: dto.reason ?? null,
            },
            aid,
            act,
          ),
        update: (uid, dto, aid, act) =>
          this.update(
            uid,
            {
              ...(dto.managerId !== undefined ? { managerId: dto.managerId } : {}),
              ...(dto.temporaryManagerId !== undefined
                ? { temporaryManagerId: dto.temporaryManagerId }
                : {}),
              ...(dto.temporaryManagerFrom !== undefined
                ? { temporaryManagerFrom: dto.temporaryManagerFrom }
                : {}),
              ...(dto.temporaryManagerUntil !== undefined
                ? { temporaryManagerUntil: dto.temporaryManagerUntil }
                : {}),
            },
            aid,
            act,
          ),
        getOrganizationHistory: (uid, act) => this.getOrganizationHistory(uid, act),
        getSubordinatesOverview: (uid, q, act) => this.getSubordinatesOverview(uid, q ?? {}, act),
        listSubordinates: (mid, opts, act) => this.listSubordinates(mid, opts, act),
        resolveSubordinateUserIds: (mid, opts) => this.resolveSubordinateUserIds(mid, opts),
        resolveApproverChain: (uid, maxLevels) => this.resolveApproverChain(uid, maxLevels),
      });
    }
    registerUsersCrossModuleDelegates({
      rolesPublicService: this.rolesPublicService,
      organizationsPublicService: this.organizationsPublicService,
      effectiveDataScopeService: this.effectiveDataScopeService,
      userRepository: this.userRepository,
      userProfileRepository: this.userProfileRepository,
      userOrgRepository: this.userOrgRepository,
      countUsersByRoleIds: (rids) => this.identityBridge.countUsersByRoleIds(rids),
      listUsersByRoleId: (rid) => this.identityBridge.listUsersByRoleId(rid),
      assignRoles: (uid, dto, aid, act) =>
        this.assignRoles(
          uid,
          {
            roleIds: [...dto.roleIds],
            ...(dto.stepUpToken !== undefined ? { stepUpToken: dto.stepUpToken } : {}),
            ...(dto.requireStepUp !== undefined ? { requireStepUp: dto.requireStepUp } : {}),
          },
          aid,
          act,
        ),
      resolveSubordinateUserIds: (mid) => this.resolveSubordinateUserIds(mid),
      findAuthUserByIdentifier: (ident) => this.findAuthUserByIdentifier(ident),
      findUserContactsByIds: (uids) => this.findUserContactsByIds(uids),
    });
  }

  /** Trả về bộ tính phạm vi dữ liệu mà phần quản lý người dùng đang dùng */
  public getDataScopeService(): DataScopeService {
    return this.effectiveDataScopeService;
  }

  /** Lấy id cấp dưới của một quản lý, mặc định gồm cả cấp dưới gián tiếp và tạm thời */
  public async resolveSubordinateUserIds(
    managerId: number,
    options?: { readonly directOnly?: boolean; readonly includeTemporary?: boolean },
  ): Promise<number[]> {
    if (typeof this.userRepository.findSubordinateUserIds === 'function') {
      return this.userRepository.findSubordinateUserIds(managerId, options);
    }
    return [];
  }

  /** Liệt kê cấp dưới của một quản lý kèm đơn vị, chức danh; không được xem quản lý đó thì báo lỗi */
  public async listSubordinates(
    managerId: number,
    options?: { readonly directOnly?: boolean; readonly includeTemporary?: boolean },
    actor?: UserIdentity,
  ): Promise<UserSubordinateSummaryView[]> {
    await this.getById(managerId, true, actor);
    return resolveUserSubordinatesList({
      managerId,
      options,
      userRepository: this.userRepository,
      userOrgRepository: this.userOrgRepository,
      findProfilesByUserIds: (uids) => this.identityBridge.findProfilesByUserIds(uids),
      organizationsPublicService: this.organizationsPublicService,
    });
  }

  /** Lấy lần lượt các cấp quản lý phía trên để duyệt, mặc định 5 cấp; gặp người không hoạt động thì dừng */
  public async resolveApproverChain(
    userId: number,
    maxLevels = 5,
    actor?: UserIdentity,
  ): Promise<UserApproverSummaryView[]> {
    await this.getById(userId, true, actor);
    return resolveUserApproverChain({
      userId,
      maxLevels,
      userRepository: this.userRepository,
      userOrgRepository: this.userOrgRepository,
      findProfilesByUserIds: (uids) => this.identityBridge.findProfilesByUserIds(uids),
    });
  }

  /** Tổng hợp cho một người: số cấp dưới từng loại, danh sách cấp dưới và chuỗi người duyệt */
  public async getSubordinatesOverview(
    userId: number,
    query?: ListUserSubordinatesQuery,
    actor?: UserIdentity,
  ): Promise<UserSubordinatesOverviewResponse> {
    const userResp = await this.getById(userId, true, actor);
    const options = {
      ...(query?.directOnly !== undefined ? { directOnly: query.directOnly } : {}),
      ...(query?.includeTemporary !== undefined
        ? { includeTemporary: query.includeTemporary }
        : {}),
    };
    const [subordinates, approverChain] = await Promise.all([
      resolveUserSubordinatesList({
        managerId: userResp.id,
        options,
        userRepository: this.userRepository,
        userOrgRepository: this.userOrgRepository,
        findProfilesByUserIds: (uids) => this.identityBridge.findProfilesByUserIds(uids),
        organizationsPublicService: this.organizationsPublicService,
      }),
      resolveUserApproverChain({
        userId: userResp.id,
        maxLevels: 5,
        userRepository: this.userRepository,
        userOrgRepository: this.userOrgRepository,
        findProfilesByUserIds: (uids) => this.identityBridge.findProfilesByUserIds(uids),
      }),
    ]);

    return {
      userId: userResp.id,
      managerId: userResp.id,
      directCount: subordinates.filter((s) => s.relationType === 'DIRECT').length,
      temporaryCount: subordinates.filter((s) => s.relationType === 'TEMPORARY').length,
      indirectCount: subordinates.filter((s) => s.relationType === 'INDIRECT').length,
      totalSubordinates: subordinates.length,
      subordinates,
      approverChain,
    };
  }

  /** Lấy lịch sử vào, chuyển, rời đơn vị của một người dùng, kèm tên đơn vị */
  public async getOrganizationHistory(
    userId: number,
    actor?: UserIdentity,
  ): Promise<UserOrganizationHistoryItemResponse[]> {
    const userResp = await this.getById(userId, true, actor);
    return resolveUserOrganizationHistoryList({
      userId: userResp.id,
      userOrgHistoryRepository: this.orgHistoryRepository,
      organizationsPublicService: this.organizationsPublicService,
    });
  }

  /** Tính những người dùng mà người gọi được thao tác, gồm cả thành viên các đơn vị họ được phép */
  public async resolveUserScopeFilter(
    actor?: UserIdentity,
    action = 'read',
  ): Promise<ResolvedDataScopeFilter | undefined> {
    if (!actor) return undefined;
    const scopeFilter = await this.effectiveDataScopeService.resolveScopeFilter(
      actor,
      'users',
      action,
    );
    if (
      scopeFilter &&
      !scopeFilter.isUnrestricted &&
      scopeFilter.allowedOrganizationUnitIds.length > 0 &&
      typeof this.userOrgRepository?.findUserIdsByOrganizationUnitIds === 'function'
    ) {
      const orgMemberIds = await this.userOrgRepository.findUserIdsByOrganizationUnitIds(
        scopeFilter.allowedOrganizationUnitIds,
      );
      if (orgMemberIds.length > 0) {
        return {
          ...scopeFilter,
          allowedUserIds: [...new Set([...scopeFilter.allowedUserIds, ...orgMemberIds])],
        };
      }
    }
    return scopeFilter;
  }

  /** Đổi điều kiện lọc theo vai trò, đơn vị thành danh sách id người dùng để tìm trong DB */
  public async enrichSearchUsersFilter(filter: SearchUsersFilter): Promise<SearchUsersFilter> {
    let roleMemberUserIds = filter.roleMemberUserIds;
    if (filter.roleId !== undefined && roleMemberUserIds === undefined) {
      if (typeof this.rolesPublicService?.findUserIdsByRoleIds === 'function') {
        roleMemberUserIds = await this.rolesPublicService.findUserIdsByRoleIds([filter.roleId]);
      } else if (typeof this.rolesPublicService?.findUserRoleLinksByRoleIds === 'function') {
        const links = await this.rolesPublicService.findUserRoleLinksByRoleIds([filter.roleId]);
        roleMemberUserIds = [...new Set(links.map((l) => Number(l.userId)))];
      }
    }

    let organizationMemberUserIds = filter.organizationMemberUserIds;
    if (
      filter.organizationUnitId !== undefined &&
      organizationMemberUserIds === undefined &&
      typeof this.userOrgRepository?.findUserIdsByOrganizationUnitIds === 'function'
    ) {
      organizationMemberUserIds = await this.userOrgRepository.findUserIdsByOrganizationUnitIds([
        filter.organizationUnitId,
      ]);
    }

    return {
      ...filter,
      ...(roleMemberUserIds !== undefined ? { roleMemberUserIds } : {}),
      ...(organizationMemberUserIds !== undefined ? { organizationMemberUserIds } : {}),
    };
  }

  /** Báo lỗi nếu người gọi không có phạm vi dữ liệu với người dùng này; gọi nội bộ thì bỏ qua */
  public async assertCanAccessUserRecord(
    targetUser: UserResponse,
    actor?: UserIdentity,
    action = 'read',
  ): Promise<void> {
    if (!actor) return;
    const orgIds = [
      ...(targetUser.primaryOrganizationUnitId ? [targetUser.primaryOrganizationUnitId] : []),
      ...targetUser.organizationUnits.map((o) => Number(o.organizationUnitId)),
    ];
    await this.effectiveDataScopeService.assertCanAccessRecord(
      actor,
      'users',
      {
        id: targetUser.id,
        ownerId: targetUser.id,
        primaryOrganizationUnitId: targetUser.primaryOrganizationUnitId,
        organizationUnitIds: [...new Set(orgIds)],
        managerId: targetUser.effectiveManagerId ?? targetUser.managerId ?? null,
      },
      action,
    );
  }

  /** Tìm người dùng có phân trang trong phạm vi dữ liệu của người gọi, lọc được cả trường tùy chỉnh */
  public async listPaginated(
    query: ListUsersQuery,
    actor?: UserIdentity,
  ): Promise<PaginatedResult<UserResponse>> {
    const actorOrgUnitId = query.organizationUnitId ?? actor?.organizationUnitIds?.[0];
    const { page, limit, countMode } = resolvePagination(query, {
      settingPrefix: USERS_SETTING_KEYS.PAGINATION_PREFIX,
      defaultLimit: 20,
      maxLimit: 500,
      context: actorOrgUnitId ? { organizationUnitId: actorOrgUnitId } : undefined,
    });
    const scopeFilter = await this.resolveUserScopeFilter(actor, 'read');
    let allowedUserIds: number[] | undefined;
    if (query.customFieldFilters) {
      const cfFilters = parseCustomFieldFiltersParam(query.customFieldFilters);
      if (cfFilters.length > 0) {
        const matchedIds = await defaultCustomFieldRegistry.filterRecordIdsByCustomFieldsAsync({
          entityCode: 'users.user',
          filters: cfFilters,
          actor: actor
            ? {
                id: actor.id,
                roles: actor.roles,
                permissions: actor.permissions,
                bypassPermissionCheck: actor.roles?.includes('super_admin'),
              }
            : { bypassPermissionCheck: true },
        });
        allowedUserIds = matchedIds
          .map((id) => Number(id))
          .filter((id) => Number.isInteger(id) && id > 0);
      }
    }

    const searchFilter = await this.enrichSearchUsersFilter({
      ...query,
      page,
      limit,
      countMode,
      ...(allowedUserIds !== undefined ? { allowedUserIds } : {}),
      ...(scopeFilter ? { scopeFilter } : {}),
    });
    const { items, total } = await this.userRepository.searchPaginated(searchFilter);
    const enriched = await this.hydrateUsersList(items, { viewMode: 'list', actor });
    return createPaginatedResult(
      enriched,
      countMode === 'none' ? null : total,
      page,
      limit,
      query.fields ? { fields: query.fields } : undefined,
    );
  }

  /** Alias chuẩn cho `listPaginated` để tương thích với các bộ nạp dữ liệu đồng bộ/tìm kiếm */
  public async findAll(
    query: ListUsersQuery = { sortBy: 'id', sortOrder: 'ASC' },
    actor?: UserIdentity,
  ): Promise<PaginatedResult<UserResponse>> {
    return this.listPaginated(query, actor);
  }

  /** Lấy chi tiết một người dùng, kể cả đã lưu trữ; không có hoặc ngoài phạm vi thì báo lỗi */
  public async getById(
    id: number,
    includeArchived = true,
    actor?: UserIdentity,
  ): Promise<UserResponse> {
    const user = await this.userRepository.findByIdWithArchived(id, includeArchived);
    if (!user) {
      throw new NotFoundAppException('users.notFound', { id });
    }
    const [hydrated] = await this.hydrateUsersList([user], { viewMode: 'detail', actor });
    if (actor) {
      await this.assertCanAccessUserRecord(hydrated!, actor, 'read');
    }
    return hydrated!;
  }

  /** Lấy lịch sử đổi trạng thái của một người dùng, mới nhất trước */
  public async getStatusHistory(
    userId: number,
    actor?: UserIdentity,
  ): Promise<UserStatusHistoryItemResponse[]> {
    const userResp = await this.getById(userId, true, actor);
    return executeGetStatusHistoryFlow({
      userId: userResp.id,
      statusHistoryRepository: this.statusHistoryRepository,
    });
  }

  /** Tạo user: kiểm tra trước, lưu tất cả trong một transaction, rồi mới báo cho nơi khác biết. */
  @Traced('usecase.users.create')
  public async create(
    dto: CreateUserRequest,
    actorId?: number,
    actor?: UserIdentity,
  ): Promise<UserResponse> {
    // 1. Kiểm tra dữ liệu, chưa ghi gì
    const checked = await validateAndPrepareCreateUserContext({
      dto,
      userRepository: this.userRepository,
      passwordHasher: this.passwordHasher,
      rolesPublicService: this.rolesPublicService,
      organizationsPublicService: this.organizationsPublicService,
    });
    const customFields = { values: dto.customFields, mode: 'create', actor, actorId } as const;
    checkUserCustomFields(customFields);
    const encryptedPhone = this.identityBridge.encryptPhone(checked.normalizedPhone ?? dto.phone);
    const newUser = buildNewUser(dto, checked, encryptedPhone);
    const newProfile = buildNewUserProfile(dto);
    const passwordHash = await this.passwordHasher.hash(dto.password);

    // 2. Lưu tất cả cùng nhau: lỗi ở bất kỳ bước nào thì không để lại gì
    const { userId, savedFields, event, eventSaved } = await this.runInTransaction(async () => {
      const userId = Number((await this.userRepository.saveEntity(newUser)).id);
      await this.identityBridge.saveUserPasswordHash(userId, passwordHash, {
        recordHistory: false,
      });
      await this.identityBridge.upsertUserProfile(userId, newProfile);
      await this.assignFirstRolesAndUnits(userId, checked, actorId);
      await this.identityBridge.recordStatusHistory(
        userId,
        null,
        dto.status,
        'Initial account creation',
        actorId,
      );
      const savedFields = await saveUserCustomFields(userId, customFields);

      // Người tạo không có quyền với user này thì báo lỗi ở đây, và mọi thứ ở trên bị hủy
      const user = await this.getById(userId, true, actor);
      const event = buildUserCreatedEventInput(user, actorId ?? actor?.id ?? null);
      const { persisted } = await this.outboxPublisher.enqueue(event);
      return { userId, savedFields, event, eventSaved: persisted };
    });

    // 3. Đã lưu xong: ghi nhật ký, cập nhật tìm kiếm, phát sự kiện
    showSavedCustomFields(savedFields);
    const created = await this.getById(userId, true, actor);
    await this.auditLogService?.record({
      actorUserId: actorId ?? null,
      module: USERS_AUDIT_META.MODULE,
      feature: USERS_AUDIT_META.FEATURES.MANAGEMENT,
      action: 'user.create',
      resourceType: USERS_AUDIT_META.RESOURCE_TYPES.USER,
      resourceId: created.id,
      beforeData: null,
      afterData: {
        id: created.id,
        username: created.username,
        email: created.email,
        status: created.status,
        roleCodes: created.roles.map((r) => r.code),
        organizationUnitIds: created.organizationUnits.map((o) => o.organizationUnitId),
      },
      reason: 'Initial account creation',
    });
    await this.syncUserSearchDocumentSafe(created, actorId);
    if (!eventSaved) {
      await this.domainEventBus.publish(event);
    }
    return created;
  }

  /** Sửa user: cùng ba bước như `create`. Trường nào không gửi lên thì giữ nguyên. */
  public async update(
    id: number,
    dto: UpdateUserRequest,
    actorId?: number,
    actor?: UserIdentity,
  ): Promise<UserResponse> {
    const updatedBy = actorId ?? actor?.id;

    // 1. Tìm user, kiểm tra quyền và dữ liệu mới, chưa ghi gì
    const user = await this.userRepository.findByIdWithArchived(id, true);
    if (!user) {
      throw new NotFoundAppException('users.notFound', { id });
    }
    if (actor) {
      await this.ensureAccessUserEntity(user, actor, 'update');
    }
    const oldProfile = await this.identityBridge.getUserProfile(id, user);
    const beforeData = pickUserAuditFields(user, oldProfile.fullName);
    const names = await validateAndApplyUserUpdateFields({
      id,
      user,
      dto,
      currentProfile: oldProfile,
      userRepository: this.userRepository,
      passwordHasher: this.passwordHasher,
      encryptPhone: (phone) => this.identityBridge.encryptPhone(phone),
      resolveSubordinateUserIds: (managerId) => this.resolveSubordinateUserIds(managerId),
    });
    const newProfile = buildUpdatedUserProfile(dto, oldProfile, names);
    const customFields = { values: dto.customFields, mode: 'update', actor, actorId } as const;
    checkUserCustomFields(customFields);

    // 2. Lưu tất cả cùng nhau: lỗi ở bất kỳ bước nào thì giữ nguyên dữ liệu cũ
    const changedFields = Object.entries(dto)
      .filter(([, value]) => value !== undefined)
      .map(([field]) => field);
    const event = buildUserUpdatedEventInput(
      { id, username: user.username, status: user.status },
      changedFields,
      updatedBy ?? null,
    );
    const { savedFields, eventSaved } = await this.runInTransaction(async () => {
      await this.saveChangedUser(user, dto.expectedVersion);
      await this.identityBridge.upsertUserProfile(id, newProfile);
      const savedFields = await saveUserCustomFields(id, customFields);
      const { persisted } = await this.outboxPublisher.enqueue(event);
      return { savedFields, eventSaved: persisted };
    });

    // 3. Đã lưu xong: xóa cache, ghi nhật ký, cập nhật tìm kiếm, phát sự kiện
    showSavedCustomFields(savedFields);
    await this.identityBridge.invalidateIdentityCache(id);
    const updated = await this.getById(id, true);
    await this.auditLogService?.record({
      actorUserId: updatedBy ?? null,
      module: USERS_AUDIT_META.MODULE,
      feature: USERS_AUDIT_META.FEATURES.MANAGEMENT,
      action: 'user.update',
      resourceType: USERS_AUDIT_META.RESOURCE_TYPES.USER,
      resourceId: id,
      beforeData,
      afterData: pickUserAuditFields(updated, updated.fullName),
    });
    await this.syncUserSearchDocumentSafe(updated, updatedBy);
    if (!eventSaved) {
      await this.domainEventBus.publish(event);
    }
    return updated;
  }

  /** Gán vai trò và đơn vị ban đầu cho user mới. */
  private async assignFirstRolesAndUnits(
    userId: number,
    { roleIds, orgInputs }: PreparedCreateUserContext,
    actorId?: number,
  ): Promise<void> {
    if (roleIds.length > 0) {
      await this.rolesPublicService.replaceUserRoles?.(userId, roleIds, actorId);
    }
    if (orgInputs.length > 0) {
      await this.userOrgRepository.replaceUserOrganizations(userId, orgInputs);
      await this.orgHistoryRepository?.recordHistories(
        buildFirstOrganizationHistories(userId, orgInputs, actorId),
      );
    }
  }

  /** Lưu dòng `users`. Có `expectedVersion` thì chỉ lưu khi chưa ai sửa user này trước mình. */
  private async saveChangedUser(user: UserEntity, expectedVersion?: number): Promise<void> {
    if (expectedVersion === undefined) {
      await this.userRepository.saveEntity(user);
      return;
    }
    await this.userRepository.updateWithOptimisticLock(user.id, expectedVersion, {
      email: user.email,
      emailVerifiedAt: user.emailVerifiedAt ?? null,
      phone: user.phone ?? null,
      phoneHash: user.phoneHash ?? null,
      phoneVerifiedAt: user.phoneVerifiedAt ?? null,
      managerId: user.managerId ?? null,
      temporaryManagerId: user.temporaryManagerId ?? null,
      temporaryManagerFrom: user.temporaryManagerFrom ?? null,
      temporaryManagerUntil: user.temporaryManagerUntil ?? null,
    });
  }

  /** Chạy công việc trong một transaction; không có trình quản lý transaction thì chạy thẳng */
  private runInTransaction<T>(work: () => Promise<T>): Promise<T> {
    return this.transactionManager ? this.transactionManager.runInTransaction(work) : work();
  }

  /** Khóa tài khoản kèm lý do, có thể đặt ngày tự mở; ngày đã qua hoặc sai thì báo lỗi */
  public async lockUser(
    id: number,
    dto: LockUserRequest,
    actorId?: number,
    actor?: UserIdentity,
  ): Promise<UserResponse> {
    let lockedUntilDate: Date | null = null;
    if (dto.lockedUntil) {
      lockedUntilDate = new Date(dto.lockedUntil);
      if (Number.isNaN(lockedUntilDate.getTime()) || lockedUntilDate.getTime() <= Date.now()) {
        throw new BadRequestAppException('users.invalidLockedUntilDate');
      }
    }

    const reason = dto.reason.trim();
    return this.runStatusTransition({
      id,
      toStatus: USER_STATUS.LOCKED,
      action: 'user.lock',
      reason,
      actorId,
      actor,
      lockedUntil: lockedUntilDate,
      lockReason: reason,
      archiveTimestamp: null,
    });
  }

  /** Mở khóa tài khoản: về trạng thái hoạt động, xóa lý do khóa và số lần đăng nhập sai */
  public async unlockUser(
    id: number,
    actorId?: number,
    actor?: UserIdentity,
  ): Promise<UserResponse> {
    return this.runStatusTransition({
      id,
      toStatus: USER_STATUS.ACTIVE,
      action: 'user.unlock',
      reason: 'Account unlocked',
      actorId,
      actor,
      lockedUntil: null,
      lockReason: null,
      resetFailedAttempts: true,
      archiveTimestamp: null,
    });
  }

  /** Ngưng hoạt động một tài khoản, có thể kèm lý do */
  public async deactivateUser(
    id: number,
    reason?: string | null,
    actorId?: number,
    actor?: UserIdentity,
  ): Promise<UserResponse> {
    return this.runStatusTransition({
      id,
      toStatus: USER_STATUS.INACTIVE,
      action: 'user.deactivate',
      reason: reason ?? 'Account deactivated',
      actorId,
      actor,
      ...(reason !== undefined
        ? { lockReason: reason ? reason.trim() : null }
        : { preserveLockReason: true }),
      archiveTimestamp: null,
    });
  }

  /** Kích hoạt tài khoản: xóa hạn khóa, lý do khóa và số lần đăng nhập sai */
  public async activateUser(
    id: number,
    actorId?: number,
    actor?: UserIdentity,
  ): Promise<UserResponse> {
    return this.runStatusTransition({
      id,
      toStatus: USER_STATUS.ACTIVE,
      action: 'user.activate',
      reason: 'Account activated',
      actorId,
      actor,
      lockedUntil: null,
      lockReason: null,
      resetFailedAttempts: true,
      archiveTimestamp: null,
    });
  }

  /** Đổi trạng thái tài khoản theo lựa chọn: khóa, ngưng, lưu trữ hoặc kích hoạt */
  public async changeStatus(
    id: number,
    dto: ChangeUserStatusRequest,
    actorId?: number,
    actor?: UserIdentity,
  ): Promise<UserResponse> {
    if (dto.status === USER_STATUS.LOCKED) {
      return this.lockUser(
        id,
        {
          reason: dto.reason || 'Locked by administrator',
          lockedUntil: dto.lockedUntil ?? null,
        },
        actorId,
        actor,
      );
    }
    if (dto.status === USER_STATUS.INACTIVE) {
      return this.deactivateUser(id, dto.reason ?? null, actorId, actor);
    }
    if (dto.status === USER_STATUS.ARCHIVED) {
      return this.archiveUser(id, actorId, actor);
    }
    return this.activateUser(id, actorId, actor);
  }

  /** Lưu trữ (xóa mềm) người dùng; dữ liệu đang bị giữ vì lý do pháp lý thì báo lỗi */
  public async archiveUser(
    id: number,
    actorId?: number,
    actor?: UserIdentity,
  ): Promise<UserResponse> {
    const legalHoldGuard = defaultDataGovernanceHookRegistry.getLegalHoldGuard();
    if (legalHoldGuard) {
      await legalHoldGuard.assertNotOnLegalHold({ userId: id });
    }
    return this.runStatusTransition({
      id,
      toStatus: USER_STATUS.ARCHIVED,
      action: 'user.archive',
      reason: 'Account archived',
      actorId,
      actor,
      preserveLockReason: true,
      archiveTimestamp: new Date(),
    });
  }

  /** Khôi phục người dùng đã lưu trữ, để ở trạng thái ngưng hoạt động chứ chưa kích hoạt */
  public async restoreUser(
    id: number,
    actorId?: number,
    actor?: UserIdentity,
  ): Promise<UserResponse> {
    return this.runStatusTransition({
      id,
      toStatus: USER_STATUS.INACTIVE,
      action: 'user.restore',
      reason: 'Account restored from archive',
      actorId,
      actor,
      preserveLockReason: true,
      archiveTimestamp: null,
    });
  }

  /** Thay toàn bộ vai trò của người dùng; bắt buộc xác thực lại, trừ tác vụ nội bộ hệ thống */
  public async assignRoles(
    id: number,
    dto: AssignUserRolesRequest,
    actorId?: number,
    actor?: UserIdentity,
    options?: { readonly bypassStepUpForInternalSystem?: boolean },
  ): Promise<UserResponse> {
    const updated = await executeAssignUserRolesFlow({
      id,
      dto,
      actorId,
      actor,
      bypassStepUpForInternalSystem: options?.bypassStepUpForInternalSystem,
      userRepository: this.userRepository,
      rolesPublicService: this.rolesPublicService,
      verifySensitiveActionStepUp: (aid, tok, req, act) =>
        this.verifySensitiveActionStepUp(aid, tok, req, act),
      ensureAccessUserEntity: (u, act, action) => this.ensureAccessUserEntity(u, act, action),
      invalidateIdentityCache: (uid) => this.identityBridge.invalidateIdentityCache(uid),
      getById: (uid) => this.getById(uid),
      auditLogService: this.auditLogService,
      platformSecurityService: this.platformSecurityService,
    });
    await this.syncUserSearchDocumentSafe(updated, actorId ?? actor?.id);
    return updated;
  }

  /** Thay toàn bộ đơn vị của người dùng và lưu lịch sử điều chuyển; đơn vị không tồn tại thì báo lỗi */
  public async assignOrganizations(
    id: number,
    dto: AssignUserOrganizationsRequest,
    actorId?: number,
    actor?: UserIdentity,
  ): Promise<UserResponse> {
    const updated = await executeAssignUserOrganizationsFlow({
      id,
      dto,
      actorId,
      actor,
      userRepository: this.userRepository,
      userOrgRepository: this.userOrgRepository,
      userOrgHistoryRepository: this.orgHistoryRepository,
      organizationsPublicService: this.organizationsPublicService,
      transactionManager: this.transactionManager,
      ensureAccessUserEntity: (u, act, action) => this.ensureAccessUserEntity(u, act, action),
      invalidateIdentityCache: (uid) => this.identityBridge.invalidateIdentityCache(uid),
      getById: (uid) => this.getById(uid),
      auditLogService: this.auditLogService,
    });
    await this.syncUserSearchDocumentSafe(updated, actorId ?? actor?.id);
    return updated;
  }

  /** Tìm tài khoản để đăng nhập theo email, username hoặc số điện thoại; không có thì trả null */
  public async findAuthUserByIdentifier(
    identifier: string,
  ): Promise<UserAuthCredentialsView | null> {
    return this.identityBridge.findAuthUserByIdentifier(identifier);
  }

  /** Lấy thông tin đăng nhập (mật khẩu đã băm, trạng thái khóa) theo id, kể cả người đã lưu trữ */
  public async findAuthCredentialsByUserId(
    userId: number,
  ): Promise<UserAuthCredentialsView | null> {
    return this.identityBridge.findAuthCredentialsByUserId(userId);
  }

  /** Lấy danh tính người dùng kèm vai trò, quyền, đơn vị, phạm vi dữ liệu; đã lưu trữ thì trả null */
  public async findAuthUserById(userId: number): Promise<UserAuthIdentityView | null> {
    return this.identityBridge.findAuthUserById(userId);
  }

  /** Lấy ngôn ngữ và múi giờ của người dùng; chưa chọn thì dùng mặc định của hệ thống */
  public async getUserPreferences(userId: number): Promise<UserPreferencesView> {
    return this.identityBridge.getUserPreferences(userId);
  }

  /** Lưu ngôn ngữ và múi giờ người dùng chọn, có ghi nhật ký kiểm toán; giá trị sai thì báo lỗi */
  public async updateUserPreferences(
    userId: number,
    input: UpdateUserPreferencesInput,
  ): Promise<UserPreferencesView> {
    return this.identityBridge.updateUserPreferences(userId, input);
  }

  /** Tạo tài khoản khi khách tự đăng ký; trùng email, username hoặc số điện thoại thì báo lỗi */
  public async registerSelfUser(input: SelfRegisterUserInput): Promise<UserAuthIdentityView> {
    return this.identityBridge.registerSelfUser(input);
  }

  /** Đánh dấu email đã xác minh; tài khoản chưa hoạt động thì kích hoạt luôn */
  public async markEmailVerified(userId: number): Promise<void> {
    await this.identityBridge.markEmailVerified(userId);
  }

  /** Đánh dấu số điện thoại đã xác minh; tài khoản chưa hoạt động thì kích hoạt luôn */
  public async markPhoneVerified(userId: number): Promise<void> {
    await this.identityBridge.markPhoneVerified(userId);
  }

  /** Ghi nhận đăng nhập đúng: đưa số lần sai về 0, lưu giờ đăng nhập, mở khóa nếu đã hết hạn khóa */
  public async recordLoginSuccess(userId: number): Promise<void> {
    await this.identityBridge.recordLoginSuccess(userId);
  }

  /** Cộng thêm một lần đăng nhập sai; đủ số lần cho phép thì khóa tạm (mặc định 5 lần, khóa 15 phút) */
  public async recordLoginFailure(
    userId: number,
    maxAttempts = 5,
    lockDurationMinutes = 15,
  ): Promise<{ failedAttempts: number; locked: boolean; lockedUntil: Date | null }> {
    return this.identityBridge.recordLoginFailure(userId, maxAttempts, lockDurationMinutes);
  }

  /** Mở khóa tài khoản và đưa số lần sai về 0; nơi gọi phải tự kiểm tra đã hết hạn khóa chưa */
  public async autoUnlockExpiredLock(userId: number): Promise<void> {
    await this.identityBridge.autoUnlockExpiredLock(userId);
  }

  /** Lưu mật khẩu mới (đã băm) và xóa cache danh tính; không có người dùng thì báo lỗi */
  public async updatePasswordHash(
    userId: number,
    newPasswordHash: string,
    options?: { recordHistory?: boolean; maxHistory?: number },
  ): Promise<void> {
    await this.identityBridge.updatePasswordHash(userId, newPasswordHash, options);
  }

  /** Kiểm tra token xác thực lại; bắt buộc mà thiếu token, hoặc token sai hay hết hạn, thì báo lỗi 403 */
  public async verifySensitiveActionStepUp(
    actorId?: number,
    stepUpToken?: string,
    requireStepUp?: boolean,
    action?: string,
  ): Promise<void> {
    await this.identityBridge.verifySensitiveActionStepUp(
      actorId,
      stepUpToken,
      requireStepUp,
      action,
    );
  }

  /** Báo lỗi nếu người gọi không có phạm vi dữ liệu để thao tác trên người dùng này */
  private async ensureAccessUserEntity(
    user: UserEntity,
    actor: UserIdentity,
    action: string,
  ): Promise<void> {
    const [hydratedTarget] = await this.hydrateUsersList([user]);
    await this.assertCanAccessUserRecord(hydratedTarget!, actor, action);
  }

  /** Đổi trạng thái tài khoản, lưu lịch sử, ghi nhật ký kiểm toán rồi cập nhật phần tìm kiếm */
  private async runStatusTransition(params: {
    id: number;
    toStatus: UserStatusCode;
    action: UserStatusTransitionAction;
    reason: string;
    actorId?: number | undefined;
    actor?: UserIdentity | undefined;
    lockedUntil?: Date | null | undefined;
    lockReason?: string | null | undefined;
    preserveLockReason?: boolean | undefined;
    archiveTimestamp?: Date | null | undefined;
    resetFailedAttempts?: boolean | undefined;
  }): Promise<UserResponse> {
    const result = await executeUserStatusTransition({
      ...params,
      userRepository: this.userRepository,
      runInTransaction: (work) => this.runInTransaction(work),
      ensureAccessUserRecord: (u, act, action) => this.ensureAccessUserEntity(u, act, action),
      recordStatusHistory: (uid, from, to, r, by) =>
        this.identityBridge.recordStatusHistory(uid, from, to, r, by),
      invalidateIdentityCache: (uid) => this.identityBridge.invalidateIdentityCache(uid),
      getById: (uid, inc) => this.getById(uid, inc),
      auditLogService: this.auditLogService,
    });
    if (params.toStatus === USER_STATUS.ARCHIVED) {
      await defaultSearchRegistry.removeDocuments('users.account', [result.id]).catch((err) => {
        this.logger.warn(
          `Failed to remove archived user #${result.id} from search index: ${err instanceof Error ? err.message : String(err)}`,
        );
      });
    } else {
      await this.syncUserSearchDocumentSafe(result, params.actorId ?? params.actor?.id);
    }
    return result;
  }

  /** Cập nhật người dùng trong chỉ mục tìm kiếm; lỗi thì bỏ qua, không làm hỏng việc lưu */
  private async syncUserSearchDocumentSafe(user: UserResponse, actorId?: number): Promise<void> {
    await syncUserSearchDocumentSafe(user, actorId);
  }

  /** Bật hoặc tắt xác thực hai lớp cho người dùng rồi xóa cache danh tính */
  public async setMfaEnabled(userId: number, enabled: boolean): Promise<void> {
    await this.identityBridge.setMfaEnabled(userId, enabled);
  }

  /** Ghép hồ sơ, vai trò, đơn vị, trường tùy chỉnh vào danh sách user để trả về cho API */
  public async hydrateUsersList(
    users: readonly UserEntity[],
    options?: { viewMode?: 'list' | 'detail' | undefined; actor?: UserIdentity | undefined },
  ): Promise<UserResponse[]> {
    return hydrateUsersResponseList({
      users,
      userOrgRepository: this.userOrgRepository,
      findProfilesByUserIds: (uids) => this.identityBridge.findProfilesByUserIds(uids),
      findCredentialsByUserIds: (uids) => this.identityBridge.findCredentialsByUserIds(uids),
      rolesPublicService: this.rolesPublicService,
      organizationsPublicService: this.organizationsPublicService,
      mapper: this.mapper,
      decryptPhone: (p) => this.identityBridge.decryptPhone(p),
      viewMode: options?.viewMode,
      actor: options?.actor,
    });
  }

  /** Lọc lấy id của người đang hoạt động, bỏ người bị khóa, bị ngưng hoặc đã lưu trữ */
  public async findActiveUserIdsByIds(userIds: readonly number[]): Promise<number[]> {
    return this.identityBridge.findActiveUserIdsByIds(userIds);
  }

  /** Lấy id những người đang hoạt động có ít nhất một trong các vai trò đã cho */
  public async findActiveUserIdsByRoleIds(roleIds: readonly number[]): Promise<number[]> {
    return this.identityBridge.findActiveUserIdsByRoleIds(roleIds);
  }

  /** Lấy id những người đang hoạt động thuộc một trong các đơn vị đã cho */
  public async findActiveUserIdsByOrganizationUnitIds(
    unitIds: readonly number[],
  ): Promise<number[]> {
    return this.identityBridge.findActiveUserIdsByOrganizationUnitIds(unitIds);
  }

  /** Lấy email, số điện thoại, ngôn ngữ, múi giờ của nhiều người để gửi thông báo */
  public async findUserContactsByIds(
    userIds: readonly number[],
  ): Promise<UserNotificationContactView[]> {
    return this.identityBridge.findUserContactsByIds(userIds);
  }

  /** Rút gọn thông tin người dùng thành dạng mà phần đồng bộ tài khoản (SCIM) cần */
  private toProvisionedUserView(user: UserResponse): ProvisionedUserView {
    return {
      id: user.id,
      username: user.username,
      email: user.email,
      phone: user.phone,
      firstName: user.firstName,
      lastName: user.lastName,
      fullName: user.fullName,
      status: user.status,
      statusName: user.statusName,
      lockedUntil: user.lockedUntil,
      lockReason: user.lockReason,
      roles: user.roles,
      createdAt: user.createdAt,
      updatedAt: user.updatedAt,
    };
  }

  /** Lấy một người dùng cho phần đồng bộ tài khoản (SCIM); không có thì trả null, không báo lỗi */
  public async getProvisionedUserById(userId: number): Promise<ProvisionedUserView | null> {
    try {
      const user = await this.getById(userId, true);
      return this.toProvisionedUserView(user);
    } catch (error) {
      if (error instanceof NotFoundAppException) {
        return null;
      }
      throw error;
    }
  }

  /** Lấy nhiều người dùng trong một lần đọc cho phần đồng bộ tài khoản (SCIM); id không có thì bỏ qua */
  public async getProvisionedUsersByIds(
    userIds: readonly number[],
  ): Promise<ProvisionedUserView[]> {
    const users = await this.userRepository.findByIdsWithArchived(userIds, true);
    const hydrated = await this.hydrateUsersList(users, { viewMode: 'detail' });
    return hydrated.map((user) => this.toProvisionedUserView(user));
  }

  /** Tìm người dùng theo email, username hoặc số điện thoại cho phần đồng bộ tài khoản (SCIM) */
  public async findProvisionedUserByIdentifier(
    identifier: string,
  ): Promise<ProvisionedUserView | null> {
    const found = await this.findAuthUserByIdentifier(identifier);
    if (!found) {
      return null;
    }
    return this.getProvisionedUserById(found.id);
  }

  /** Liệt kê người dùng cho phần đồng bộ tài khoản (SCIM), xếp theo id, mặc định 100 dòng mỗi trang */
  public async listProvisionedUsers(
    query: ListProvisionedUsersInput,
  ): Promise<{ readonly items: ProvisionedUserView[]; readonly total: number }> {
    const result = await this.listPaginated({
      page: query.page ?? 1,
      limit: query.limit ?? 100,
      ...(query.q ? { q: query.q } : {}),
      ...(query.status !== undefined ? { status: query.status } : {}),
      sortBy: 'id',
      sortOrder: 'ASC',
    });
    return {
      items: result.data.map((item) => this.toProvisionedUserView(item)),
      total: result.meta.total ?? result.data.length,
    };
  }

  /** Tạo người dùng từ hệ thống ngoài (SCIM), chưa gán vai trò hay đơn vị nào */
  public async createProvisionedUser(
    input: CreateProvisionedUserInput,
    actorId?: number,
  ): Promise<ProvisionedUserView> {
    const created = await this.create(
      {
        username: input.username,
        email: input.email,
        phone: input.phone ?? null,
        password: input.password,
        firstName: input.firstName,
        lastName: input.lastName,
        fullName: input.fullName ?? `${input.firstName} ${input.lastName}`.trim(),
        status: input.status ?? USER_STATUS.ACTIVE,
        roleIds: [],
        organizationUnits: [],
      },
      actorId,
    );
    return this.toProvisionedUserView(created);
  }

  /** Sửa email, số điện thoại, họ tên theo hệ thống ngoài (SCIM); trường không gửi thì giữ nguyên */
  public async updateProvisionedUser(
    userId: number,
    input: UpdateProvisionedUserInput,
    actorId?: number,
  ): Promise<ProvisionedUserView> {
    const updated = await this.update(
      userId,
      {
        ...(input.email !== undefined ? { email: input.email } : {}),
        ...(input.phone !== undefined ? { phone: input.phone } : {}),
        ...(input.firstName !== undefined ? { firstName: input.firstName } : {}),
        ...(input.lastName !== undefined ? { lastName: input.lastName } : {}),
        ...(input.fullName !== undefined ? { fullName: input.fullName } : {}),
      },
      actorId,
    );
    return this.toProvisionedUserView(updated);
  }

  /** Khóa tài khoản theo yêu cầu đồng bộ (SCIM), không đặt ngày tự mở */
  public async lockProvisionedUser(
    userId: number,
    reason: string,
    actorId?: number,
  ): Promise<ProvisionedUserView> {
    const locked = await this.lockUser(userId, { reason }, actorId);
    return this.toProvisionedUserView(locked);
  }

  /** Mở khóa tài khoản theo yêu cầu đồng bộ (SCIM), xóa luôn số lần đăng nhập sai */
  public async unlockProvisionedUser(
    userId: number,
    actorId?: number,
  ): Promise<ProvisionedUserView> {
    const unlocked = await this.unlockUser(userId, actorId);
    return this.toProvisionedUserView(unlocked);
  }

  /** Ngưng hoạt động tài khoản theo yêu cầu đồng bộ (SCIM) */
  public async deactivateProvisionedUser(
    userId: number,
    reason?: string | null,
    actorId?: number,
  ): Promise<ProvisionedUserView> {
    const deactivated = await this.deactivateUser(userId, reason ?? null, actorId);
    return this.toProvisionedUserView(deactivated);
  }

  /** Kích hoạt lại tài khoản theo yêu cầu đồng bộ (SCIM) */
  public async activateProvisionedUser(
    userId: number,
    actorId?: number,
  ): Promise<ProvisionedUserView> {
    const activated = await this.activateUser(userId, actorId);
    return this.toProvisionedUserView(activated);
  }

  /** Xóa thông tin cá nhân của người dùng rồi lưu trữ tài khoản; đang bị giữ vì pháp lý thì báo lỗi */
  public async anonymizePersonalData(
    userId: number,
    reason?: string | null,
    actorId?: number,
  ): Promise<{ readonly anonymized: boolean; readonly fieldsCleared: readonly string[] }> {
    const legalHoldGuard: DataGovernanceHookRegistry['getLegalHoldGuard'] extends () => infer R
      ? R
      : never = defaultDataGovernanceHookRegistry.getLegalHoldGuard();
    if (legalHoldGuard) {
      await legalHoldGuard.assertNotOnLegalHold({ userId });
    }

    const existing = await this.userRepository.findByIdWithArchived(userId, true);
    if (!existing) {
      return { anonymized: false, fieldsCleared: [] };
    }

    const anonUsername = `erased.${userId}.${Date.now()}`;
    const anonEmail = `${anonUsername}@anonymized.local`;

    // Phần sửa hồ sơ không cho đổi tên đăng nhập, nên lưu riêng và xóa cache còn giữ tên cũ
    existing.username = anonUsername;
    await this.userRepository.saveEntity(existing);
    await this.identityBridge.invalidateIdentityCache(userId);
    await this.update(
      userId,
      {
        email: anonEmail,
        phone: null,
        firstName: 'Anonymized',
        lastName: `User#${userId}`,
        fullName: `Anonymized User #${userId}`,
        avatarUrl: null,
        dateOfBirth: null,
        gender: null,
        identityNumber: null,
        address: null,
        city: null,
        country: null,
        bio: null,
      },
      actorId,
    );
    await this.runStatusTransition({
      id: userId,
      toStatus: USER_STATUS.ARCHIVED,
      action: 'user.archive',
      reason: reason?.trim() || 'Personal data anonymized via DSAR Erasure',
      actorId,
      preserveLockReason: false,
      lockReason: reason?.trim() || 'DSAR Erasure',
      archiveTimestamp: new Date(),
    });
    // Phần tìm kiếm còn chép tên, email thật: xóa không được thì báo lỗi để lần sau xóa lại
    await defaultSearchRegistry.removeDocuments(USERS_SEARCH_ENTITY_CODE, [userId]);

    return {
      anonymized: true,
      fieldsCleared: [
        'username',
        'email',
        'phone',
        'firstName',
        'lastName',
        'fullName',
        'avatarUrl',
        'dateOfBirth',
        'gender',
        'identityNumber',
        'address',
        'city',
        'country',
        'bio',
      ],
    };
  }
}

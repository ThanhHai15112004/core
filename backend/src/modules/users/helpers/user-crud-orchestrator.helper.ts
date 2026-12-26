import { type SearchDocumentInput, defaultSearchRegistry } from '@packages/kernel/index.js';
import {
  type DataScopeService,
  type UserIdentity,
  parseDataScope,
} from '@packages/security/index.js';
import type { IOrganizationsPublicService } from '@modules/organizations/contracts/index.js';
import {
  type AssignUserRolesContractInput,
  type IRolesPublicService,
  ROLE_STATUS,
  type RoleAssignedUserSummary,
} from '@modules/roles/contracts/index.js';
import {
  USER_STATUS,
  type UserAuthCredentialsView,
  type UserNotificationContactView,
  getUserStatusName,
  parseUserStatus,
} from '../contracts/index.js';
import { registerUsersUsageCheckers } from './user-normalizer.helper.js';
import type { IOrganizationMembersUnitPersistenceContract } from '@modules/organization-members/index.js';
import type { UserProfileRepository } from '../repositories/user-profile.repository.js';
import type { UserStatusHistoryRepository } from '../repositories/user-status-history.repository.js';
import type { UserRepository } from '../repositories/user.repository.js';
import type { UserResponse, UserStatusHistoryItemResponse } from '../responses/users.response.js';

export const USERS_SEARCH_ENTITY_CODE = 'users.account';

/** Soạn dữ liệu tìm kiếm cho một người dùng: tên, email, mã nhân viên, số điện thoại, vai trò, đơn vị */
export function buildUserSearchDocument(
  user: UserResponse,
  overrides?: {
    readonly sourceUpdatedAt?: string | Date | undefined;
    readonly indexedAt?: string | Date | undefined;
  },
): SearchDocumentInput {
  const primaryOrgUnit =
    user.organizationUnits?.find((unit) => unit.isPrimary) ?? user.organizationUnits?.[0];
  const organizationUnitId =
    primaryOrgUnit?.organizationUnitId ?? user.primaryOrganizationUnitId ?? null;
  const roleCodes = (user.roles ?? []).map((role) => role.code);

  const keywords: string[] = [
    user.username,
    user.email,
    ...(user.employeeCode ? [user.employeeCode] : []),
    ...(user.phone ? [user.phone] : []),
    ...roleCodes,
  ];

  return {
    id: user.id,
    entityCode: USERS_SEARCH_ENTITY_CODE,
    module: 'users',
    entityType: 'user',
    title: user.fullName || user.username,
    subtitle: user.email,
    keywords,
    searchableText: [
      user.fullName,
      user.username,
      user.email,
      user.employeeCode ?? '',
      user.phone ?? '',
      primaryOrgUnit?.name ?? '',
    ]
      .filter((part) => Boolean(part))
      .join(' '),
    ownerId: user.id,
    organizationUnitId,
    status: user.status,
    metadata: {
      username: user.username,
      email: user.email,
      employeeCode: user.employeeCode ?? null,
      phone: user.phone ?? null,
      roles: roleCodes,
      organizationUnitId,
    },
    sourceUpdatedAt: overrides?.sourceUpdatedAt ?? user.updatedAt ?? user.createdAt,
    indexedAt: overrides?.indexedAt ?? new Date().toISOString(),
  };
}

/** Cập nhật người dùng vào dữ liệu tìm kiếm trong RAM, và máy tìm kiếm ngoài nếu có cấu hình; lỗi thì bỏ qua, không báo */
export async function syncUserSearchDocumentSafe(
  user: UserResponse,
  actorId?: number,
): Promise<void> {
  try {
    await defaultSearchRegistry.syncDocuments([buildUserSearchDocument(user)], {
      actorId: actorId ?? null,
      executionMode: 'SYNC',
    });
  } catch {
    // Ignore search index sync errors during user CRUD
  }
}

/** Cho module vai trò, đơn vị và phân quyền dữ liệu mượn các hàm đếm, tìm người dùng của module này */
export function registerUsersCrossModuleDelegates(params: {
  rolesPublicService: IRolesPublicService;
  organizationsPublicService: IOrganizationsPublicService | null;
  effectiveDataScopeService: DataScopeService;
  userRepository: UserRepository;
  userProfileRepository: UserProfileRepository | null;
  userOrgRepository: IOrganizationMembersUnitPersistenceContract;
  countUsersByRoleIds: (roleIds: readonly number[]) => Promise<Map<number, number>>;
  listUsersByRoleId: (roleId: number) => Promise<RoleAssignedUserSummary[]>;
  assignRoles?: (
    userId: number,
    dto: AssignUserRolesContractInput,
    actorId?: number,
    actor?: UserIdentity,
  ) => Promise<unknown>;
  resolveSubordinateUserIds: (managerId: number) => Promise<number[]>;
  findAuthUserByIdentifier: (identifier: string) => Promise<UserAuthCredentialsView | null>;
  findUserContactsByIds: (userIds: readonly number[]) => Promise<UserNotificationContactView[]>;
}): void {
  const {
    rolesPublicService,
    organizationsPublicService,
    effectiveDataScopeService,
    userRepository,
    userProfileRepository,
    userOrgRepository,
    countUsersByRoleIds,
    listUsersByRoleId,
    assignRoles,
    resolveSubordinateUserIds,
    findAuthUserByIdentifier,
    findUserContactsByIds,
  } = params;

  rolesPublicService.registerRoleUserCountDelegate?.((roleIds) => countUsersByRoleIds(roleIds));
  rolesPublicService.registerRoleUsersListDelegate?.((roleId) => listUsersByRoleId(roleId));
  if (assignRoles) {
    rolesPublicService.registerUserRoleAssignmentDelegate?.((userId, dto, actorId, actor) =>
      assignRoles(userId, dto, actorId, actor),
    );
  }

  effectiveDataScopeService.registerSubordinateResolver((managerId) =>
    resolveSubordinateUserIds(managerId),
  );
  if (organizationsPublicService?.resolveDescendantUnitIds) {
    effectiveDataScopeService.registerOrgHierarchyResolver((unitIds) =>
      organizationsPublicService.resolveDescendantUnitIds!(unitIds),
    );
  }
  organizationsPublicService?.registerUnitUsageCountDelegate?.(async (unitId) => {
    const memberIds =
      typeof userOrgRepository.findUserIdsByOrganizationUnitIds === 'function'
        ? await userOrgRepository.findUserIdsByOrganizationUnitIds([unitId])
        : [];
    const { total } = await userRepository.searchPaginated({
      organizationUnitId: unitId,
      organizationMemberUserIds: memberIds,
      includeArchived: false,
      page: 1,
      limit: 1,
    });
    return total;
  });
  organizationsPublicService?.registerUnitBatchUsageCountDelegate?.(async (unitIds) => {
    const memberIds =
      typeof userOrgRepository.findUserIdsByOrganizationUnitIds === 'function'
        ? await userOrgRepository.findUserIdsByOrganizationUnitIds(unitIds)
        : [];
    if (typeof userRepository.countUsersByOrganizationUnitIds === 'function') {
      return userRepository.countUsersByOrganizationUnitIds(unitIds, memberIds);
    }
    let count = 0;
    for (const unitId of unitIds) {
      const unitMemberIds =
        typeof userOrgRepository.findUserIdsByOrganizationUnitIds === 'function'
          ? await userOrgRepository.findUserIdsByOrganizationUnitIds([unitId])
          : [];
      const { total } = await userRepository.searchPaginated({
        organizationUnitId: unitId,
        organizationMemberUserIds: unitMemberIds,
        includeArchived: false,
        page: 1,
        limit: 1,
      });
      count += total;
    }
    return count;
  });
  organizationsPublicService?.registerUnitManagerResolverDelegate?.(
    async ({ userIds, identifiers }) => {
      const targetIds = new Set<number>(
        (userIds ?? []).map(Number).filter((id) => Number.isInteger(id) && id > 0),
      );
      if (identifiers && identifiers.length > 0) {
        for (const ident of identifiers) {
          const found = await findAuthUserByIdentifier(ident).catch(() => null);
          if (found) targetIds.add(Number(found.id));
        }
      }
      if (targetIds.size === 0) return [];
      const contacts = await findUserContactsByIds([...targetIds]);
      return contacts.map((c) => ({
        id: Number(c.id),
        username: c.username,
        fullName: c.fullName,
        email: c.email,
        status: USER_STATUS.ACTIVE,
      }));
    },
  );
  effectiveDataScopeService.registerRoleScopeResolver(async (roleCodes) => {
    const roles = await rolesPublicService.findByCodes(roleCodes);
    return roles
      .filter((r) => r.status === ROLE_STATUS.ACTIVE)
      .map((r) => parseDataScope(r.dataScope));
  });

  registerUsersUsageCheckers({
    userRepository,
    userProfileRepository,
    userOrgRepository,
  });
}

/** Lấy lịch sử đổi trạng thái của người dùng: từ đâu sang đâu, lý do và ai đổi */
export async function executeGetStatusHistoryFlow(params: {
  userId: number;
  statusHistoryRepository: UserStatusHistoryRepository | null;
}): Promise<UserStatusHistoryItemResponse[]> {
  const { userId, statusHistoryRepository } = params;
  if (!statusHistoryRepository) {
    return [];
  }
  const rows = await statusHistoryRepository.findByUserId(userId);
  return rows.map((r) => {
    const fromCode =
      r.fromStatus !== undefined && r.fromStatus !== null ? parseUserStatus(r.fromStatus) : null;
    const toCode = parseUserStatus(r.toStatus);
    return {
      id: Number(r.id),
      userId: Number(r.userId),
      fromStatus: fromCode,
      fromStatusName: fromCode !== null ? getUserStatusName(fromCode) : null,
      toStatus: toCode,
      toStatusName: getUserStatusName(toCode),
      reason: r.reason ?? null,
      changedBy: r.changedBy !== undefined && r.changedBy !== null ? Number(r.changedBy) : null,
      createdAt: r.createdAt.toISOString(),
    };
  });
}

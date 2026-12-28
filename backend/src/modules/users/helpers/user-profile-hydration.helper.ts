import {
  BadRequestAppException,
  ConflictAppException,
  HTTP_ERROR_CODE,
  defaultCustomFieldRegistry,
} from '@packages/kernel/index.js';
import type { PasswordHasherService, UserIdentity } from '@packages/security/index.js';
import type {
  IOrganizationsPublicService,
  OrganizationUnitSummary,
} from '@modules/organizations/contracts/index.js';
import type {
  IRolesPublicService,
  RoleAssignedUserSummary,
  RoleSummary,
} from '@modules/roles/contracts/index.js';
import type {
  UserCredentialRecordView,
  UserNotificationContactView,
  UserOrganizationAssignmentSummary,
  UserProfileView,
  UserRoleAssignmentSummary,
} from '../contracts/index.js';
import { USER_STATUS } from '../enum/users.enum.js';
import type { PreparedCreateUserContext, PreparedUpdateUserFields } from '../types/users.types.js';
import {
  getUserStatusName,
  normalizePhoneNumber,
  parseUserStatus,
  resolveVietnameseNameParts,
} from './user-normalizer.helper.js';
import type { IOrganizationMembersUnitPersistenceContract } from '@modules/organization-members/index.js';
import type { UserProfileEntity } from '../entities/user-profile.entity.js';
import type { UserEntity } from '../entities/user.entity.js';
import type { UsersMapper } from '../mappers/users.mapper.js';
import type { UserRepository } from '../repositories/user.repository.js';
import type { CreateUserRequest, UpdateUserRequest } from '../requests/users.requests.js';
import type { UserResponse } from '../responses/users.response.js';

/** Kiểm tra trước khi tạo người dùng: trùng tên đăng nhập, email, số điện thoại; vai trò, đơn vị, quản lý phải hợp lệ */
export async function validateAndPrepareCreateUserContext(params: {
  dto: CreateUserRequest;
  userRepository: UserRepository;
  passwordHasher: PasswordHasherService;
  rolesPublicService: IRolesPublicService;
  organizationsPublicService: IOrganizationsPublicService | null;
}): Promise<PreparedCreateUserContext> {
  const { dto, userRepository, passwordHasher, rolesPublicService, organizationsPublicService } =
    params;

  const normalizedEmail = dto.email.trim().toLowerCase();
  const rawUsername =
    dto.username && dto.username.trim().length >= 3
      ? dto.username.trim().toLowerCase()
      : (normalizedEmail.split('@')[0] ?? 'user').replace(/[^a-z0-9._-]/g, '') || 'user';
  const normalizedUsername = rawUsername.length >= 3 ? rawUsername : `${rawUsername}_usr`;

  const normalizedPhone = normalizePhoneNumber(dto.phone);
  const phoneHash = normalizedPhone ? passwordHasher.sha256(normalizedPhone) : null;

  const [existingByUsername, existingByEmail, existingByPhone] = await Promise.all([
    userRepository.findByUsername(normalizedUsername, true),
    userRepository.findByEmail(normalizedEmail, true),
    phoneHash && typeof userRepository.findByPhoneHash === 'function'
      ? userRepository.findByPhoneHash(phoneHash, true)
      : Promise.resolve(null),
  ]);

  if (existingByUsername && dto.username) {
    throw new ConflictAppException(
      'users.duplicateUsername',
      [{ username: normalizedUsername }],
      { username: normalizedUsername },
      HTTP_ERROR_CODE.DUPLICATE_RESOURCE,
    );
  }

  const finalUsername = existingByUsername
    ? `${normalizedUsername}_${Date.now().toString(36).slice(-4)}`
    : normalizedUsername;

  if (existingByEmail) {
    throw new ConflictAppException(
      'users.duplicateEmail',
      [{ email: normalizedEmail }],
      { email: normalizedEmail },
      HTTP_ERROR_CODE.DUPLICATE_RESOURCE,
    );
  }

  if (existingByPhone && normalizedPhone) {
    throw new ConflictAppException(
      'users.duplicatePhone',
      [{ phone: normalizedPhone }],
      { phone: normalizedPhone },
      HTTP_ERROR_CODE.DUPLICATE_RESOURCE,
    );
  }

  const roleIds = dto.roleIds ?? [];
  if (roleIds.length > 0) {
    await rolesPublicService.ensureActiveRolesExist(roleIds);
  }

  const orgInputs = dto.organizationUnits ?? [];
  for (const item of orgInputs) {
    if (item.startDate && item.endDate) {
      const startMs = new Date(item.startDate).getTime();
      const endMs = new Date(item.endDate).getTime();
      if (!Number.isNaN(startMs) && !Number.isNaN(endMs) && endMs < startMs) {
        throw new BadRequestAppException('users.invalidOrganizationMembershipPeriod');
      }
    }
  }
  if (orgInputs.length > 0 && organizationsPublicService) {
    await organizationsPublicService.ensureActiveUnitsExist(
      orgInputs.map((o) => o.organizationUnitId),
    );
  }

  if (dto.managerId !== undefined && dto.managerId !== null) {
    const manager = await userRepository.findByIdWithArchived(dto.managerId, false);
    if (!manager) {
      throw new BadRequestAppException('users.managerNotFound', [{ managerId: dto.managerId }]);
    }
  }

  if (dto.temporaryManagerId !== undefined && dto.temporaryManagerId !== null) {
    const tempManager = await userRepository.findByIdWithArchived(dto.temporaryManagerId, false);
    if (!tempManager) {
      throw new BadRequestAppException('users.temporaryManagerNotFound', [
        { temporaryManagerId: dto.temporaryManagerId },
      ]);
    }
    const untilDate = dto.temporaryManagerUntil ? new Date(dto.temporaryManagerUntil) : null;
    const fromDate = dto.temporaryManagerFrom ? new Date(dto.temporaryManagerFrom) : new Date();
    if (
      !untilDate ||
      Number.isNaN(untilDate.getTime()) ||
      Number.isNaN(fromDate.getTime()) ||
      untilDate.getTime() <= fromDate.getTime()
    ) {
      throw new BadRequestAppException('users.invalidTemporaryManagerPeriod');
    }
  }

  return {
    normalizedEmail,
    finalUsername,
    normalizedPhone,
    phoneHash,
    roleIds,
    orgInputs,
  };
}

/** Kiểm tra và gán thông tin mới lên người dùng, chưa lưu; chặn quản lý vòng lặp và email, điện thoại trùng */
export async function validateAndApplyUserUpdateFields(params: {
  id: number;
  user: UserEntity;
  dto: UpdateUserRequest;
  currentProfile: UserProfileView;
  userRepository: UserRepository;
  passwordHasher: PasswordHasherService;
  encryptPhone: (phone?: string | null) => string | null;
  resolveSubordinateUserIds: (managerId: number) => Promise<number[]>;
}): Promise<PreparedUpdateUserFields> {
  const {
    id,
    user,
    dto,
    currentProfile,
    userRepository,
    passwordHasher,
    encryptPhone,
    resolveSubordinateUserIds,
  } = params;

  if (dto.managerId !== undefined) {
    if (dto.managerId === null) {
      user.managerId = null;
    } else {
      const nextManagerId = Number(dto.managerId);
      if (nextManagerId === Number(id)) {
        throw new BadRequestAppException('users.cannotBeOwnManager', [{ id }]);
      }
      const manager = await userRepository.findByIdWithArchived(nextManagerId, false);
      if (!manager) {
        throw new BadRequestAppException('users.managerNotFound', [{ managerId: nextManagerId }]);
      }
      const subordinates = await resolveSubordinateUserIds(Number(id));
      if (subordinates.includes(nextManagerId)) {
        throw new BadRequestAppException('users.circularManagerHierarchy', [
          { id, managerId: nextManagerId },
        ]);
      }
      user.managerId = nextManagerId;
    }
  }

  if (
    dto.temporaryManagerId !== undefined ||
    dto.temporaryManagerFrom !== undefined ||
    dto.temporaryManagerUntil !== undefined
  ) {
    const nextTempId =
      dto.temporaryManagerId !== undefined ? dto.temporaryManagerId : user.temporaryManagerId;
    if (nextTempId === null || nextTempId === undefined) {
      user.temporaryManagerId = null;
      user.temporaryManagerFrom = null;
      user.temporaryManagerUntil = null;
    } else {
      const numericTempId = Number(nextTempId);
      if (numericTempId === Number(id)) {
        throw new BadRequestAppException('users.cannotBeOwnTemporaryManager', [{ id }]);
      }
      const tempManager = await userRepository.findByIdWithArchived(numericTempId, false);
      if (!tempManager) {
        throw new BadRequestAppException('users.temporaryManagerNotFound', [
          { temporaryManagerId: numericTempId },
        ]);
      }
      const subordinates = await resolveSubordinateUserIds(Number(id));
      if (subordinates.includes(numericTempId)) {
        throw new BadRequestAppException('users.circularManagerHierarchy', [
          { id, managerId: numericTempId },
        ]);
      }

      const rawFrom =
        dto.temporaryManagerFrom !== undefined
          ? dto.temporaryManagerFrom
          : user.temporaryManagerFrom;
      const rawUntil =
        dto.temporaryManagerUntil !== undefined
          ? dto.temporaryManagerUntil
          : user.temporaryManagerUntil;

      const parsedFrom = rawFrom ? new Date(rawFrom) : new Date();
      const parsedUntil = rawUntil ? new Date(rawUntil) : null;
      if (
        !parsedUntil ||
        Number.isNaN(parsedFrom.getTime()) ||
        Number.isNaN(parsedUntil.getTime()) ||
        parsedUntil.getTime() <= parsedFrom.getTime()
      ) {
        throw new BadRequestAppException('users.invalidTemporaryManagerPeriod');
      }

      user.temporaryManagerId = numericTempId;
      user.temporaryManagerFrom = parsedFrom;
      user.temporaryManagerUntil = parsedUntil;
    }
  }

  if (dto.email !== undefined) {
    const normalizedEmail = dto.email.trim().toLowerCase();
    if (normalizedEmail !== user.email) {
      const duplicate = await userRepository.findByEmail(normalizedEmail, true);
      if (duplicate && Number(duplicate.id) !== Number(id)) {
        throw new ConflictAppException(
          'users.duplicateEmail',
          [{ email: normalizedEmail }],
          { email: normalizedEmail },
          HTTP_ERROR_CODE.DUPLICATE_RESOURCE,
        );
      }
      // Đổi sang địa chỉ khác thì ngày xác minh của địa chỉ cũ không còn giá trị
      if (normalizedEmail !== user.email.trim().toLowerCase()) user.emailVerifiedAt = null;
      user.email = normalizedEmail;
    }
  }

  if (dto.phone !== undefined) {
    const normalizedPhone = normalizePhoneNumber(dto.phone);
    const nextPhoneHash = normalizedPhone ? passwordHasher.sha256(normalizedPhone) : null;
    if (
      normalizedPhone &&
      nextPhoneHash &&
      nextPhoneHash !== user.phoneHash &&
      typeof userRepository.findByPhoneHash === 'function'
    ) {
      const duplicatePhone = await userRepository.findByPhoneHash(nextPhoneHash, true);
      if (duplicatePhone && Number(duplicatePhone.id) !== Number(id)) {
        throw new ConflictAppException(
          'users.duplicatePhone',
          [{ phone: normalizedPhone }],
          { phone: normalizedPhone },
          HTTP_ERROR_CODE.DUPLICATE_RESOURCE,
        );
      }
    }
    // Đổi hoặc bỏ số điện thoại thì ngày xác minh của số cũ không còn giá trị
    if (nextPhoneHash !== (user.phoneHash ?? null)) user.phoneVerifiedAt = null;
    user.phone = encryptPhone(normalizedPhone ?? dto.phone);
    user.phoneHash = nextPhoneHash;
  }

  let nextFirstName = currentProfile.firstName;
  let nextLastName = currentProfile.lastName;
  let nextFullName = currentProfile.fullName;

  if (dto.firstName !== undefined || dto.lastName !== undefined || dto.fullName !== undefined) {
    const resolved = resolveVietnameseNameParts({
      firstName: dto.firstName ?? currentProfile.firstName,
      lastName: dto.lastName ?? currentProfile.lastName,
      fullName:
        dto.fullName ??
        (dto.firstName !== undefined || dto.lastName !== undefined
          ? `${dto.lastName ?? currentProfile.lastName} ${dto.firstName ?? currentProfile.firstName}`.trim()
          : currentProfile.fullName),
    });
    nextFirstName = resolved.firstName;
    nextLastName = resolved.lastName;
    nextFullName = resolved.fullName;
  }

  return {
    nextFirstName,
    nextLastName,
    nextFullName,
  };
}

/** Ghép hồ sơ, vai trò, đơn vị và trường tùy chỉnh vào danh sách người dùng, đọc gộp một lần cho nhanh */
export async function hydrateUsersResponseList(params: {
  users: readonly UserEntity[];
  userOrgRepository: IOrganizationMembersUnitPersistenceContract;
  findProfilesByUserIds: (userIds: readonly number[]) => Promise<UserProfileEntity[]>;
  findCredentialsByUserIds?:
    | ((userIds: readonly number[]) => Promise<ReadonlyMap<number, UserCredentialRecordView>>)
    | undefined;
  rolesPublicService: IRolesPublicService;
  organizationsPublicService: IOrganizationsPublicService | null;
  mapper: UsersMapper;
  decryptPhone: (phone?: string | null) => string | null;
  viewMode?: 'list' | 'detail' | undefined;
  actor?: UserIdentity | undefined;
}): Promise<UserResponse[]> {
  const {
    users,
    userOrgRepository,
    findProfilesByUserIds,
    findCredentialsByUserIds,
    rolesPublicService,
    organizationsPublicService,
    mapper,
    decryptPhone,
    viewMode,
    actor,
  } = params;

  if (users.length === 0) return [];
  const userIds = users.map((u) => Number(u.id));

  const [allRoleLinks, allOrgLinks, allProfiles, credentialsMap] = await Promise.all([
    rolesPublicService.findUserRoleLinksByUserIds
      ? rolesPublicService.findUserRoleLinksByUserIds(userIds)
      : Promise.resolve([]),
    userOrgRepository.findByUserIds(userIds),
    findProfilesByUserIds(userIds),
    findCredentialsByUserIds
      ? findCredentialsByUserIds(userIds)
      : Promise.resolve(new Map<number, UserCredentialRecordView>()),
  ]);

  const profileByUser = new Map<number, UserProfileEntity>();
  for (const p of allProfiles) {
    profileByUser.set(Number(p.userId), p);
  }

  const distinctRoleIds = [...new Set(allRoleLinks.map((l) => Number(l.roleId)))];
  const distinctOrgIds = [...new Set(allOrgLinks.map((l) => Number(l.organizationUnitId)))];

  const [roleSummaries, orgSummaries] = await Promise.all([
    distinctRoleIds.length > 0
      ? rolesPublicService.findByIds(distinctRoleIds)
      : Promise.resolve([] as RoleSummary[]),
    distinctOrgIds.length > 0 && organizationsPublicService
      ? organizationsPublicService.findByIds(distinctOrgIds)
      : Promise.resolve([] as OrganizationUnitSummary[]),
  ]);

  const roleMap = new Map(roleSummaries.map((r) => [Number(r.id), r]));
  const orgMap = new Map(orgSummaries.map((o) => [Number(o.id), o]));

  const rolesByUser = new Map<number, UserRoleAssignmentSummary[]>();
  for (const link of allRoleLinks) {
    const roleInfo = roleMap.get(Number(link.roleId));
    if (!roleInfo) continue;
    const uid = Number(link.userId);
    const list = rolesByUser.get(uid) ?? [];
    list.push({
      roleId: Number(roleInfo.id),
      code: roleInfo.code,
      name: roleInfo.name,
      ...(roleInfo.dataScope !== undefined ? { dataScope: roleInfo.dataScope } : {}),
      ...(roleInfo.dataScopeName !== undefined ? { dataScopeName: roleInfo.dataScopeName } : {}),
    });
    rolesByUser.set(uid, list);
  }

  const orgsByUser = new Map<number, UserOrganizationAssignmentSummary[]>();
  for (const link of allOrgLinks) {
    const orgInfo = orgMap.get(Number(link.organizationUnitId));
    const uid = Number(link.userId);
    const list = orgsByUser.get(uid) ?? [];
    list.push({
      organizationUnitId: Number(link.organizationUnitId),
      ...(orgInfo
        ? {
            code: orgInfo.code,
            name: orgInfo.name,
            type: orgInfo.type,
            typeName: orgInfo.typeName,
          }
        : {}),
      isPrimary: Boolean(link.isPrimary),
      positionTitle: link.positionTitle ?? null,
      startDate:
        link.startDate && !Number.isNaN(new Date(link.startDate).getTime())
          ? new Date(link.startDate).toISOString()
          : null,
      endDate:
        link.endDate && !Number.isNaN(new Date(link.endDate).getTime())
          ? new Date(link.endDate).toISOString()
          : null,
    });
    orgsByUser.set(uid, list);
  }

  const customFieldsByUser = defaultCustomFieldRegistry.resolveBatchRecordsCustomFieldsForApi({
    entityCode: 'users.user',
    recordIds: userIds,
    viewMode: viewMode ?? 'detail',
    actor: actor
      ? {
          id: actor.id,
          roles: actor.roles,
          permissions: actor.permissions,
          bypassPermissionCheck: actor.roles?.includes('super_admin'),
        }
      : { bypassPermissionCheck: true },
  });

  return users.map((user) => {
    const cred = credentialsMap.get(Number(user.id));
    return mapper.toResponse(user, {
      profile: profileByUser.get(Number(user.id)) ?? null,
      roles: rolesByUser.get(Number(user.id)) ?? [],
      organizationUnits: orgsByUser.get(Number(user.id)) ?? [],
      decryptedPhone: decryptPhone(user.phone),
      customFields: customFieldsByUser.get(String(user.id)),
      ...(cred !== undefined ? { passwordChangedAt: cred.passwordChangedAt } : {}),
    });
  });
}

/** Tìm những ai đang được gán các vai trò này; module vai trò không hỗ trợ thì trả danh sách rỗng */
async function loadRoleLinks(rolesPublicService: IRolesPublicService, roleIds: readonly number[]) {
  if (typeof rolesPublicService.findUserRoleLinksByRoleIds === 'function') {
    return rolesPublicService.findUserRoleLinksByRoleIds(roleIds);
  }
  if (
    typeof rolesPublicService.findUserIdsByRoleIds === 'function' &&
    typeof rolesPublicService.findUserRoleLinksByUserIds === 'function'
  ) {
    const uids = await rolesPublicService.findUserIdsByRoleIds(roleIds);
    const allLinks = await rolesPublicService.findUserRoleLinksByUserIds(uids);
    const roleSet = new Set(roleIds.map(Number));
    return allLinks.filter((l) => roleSet.has(Number(l.roleId)));
  }
  return [];
}

/** Lấy nhiều người dùng theo danh sách id, bỏ id trùng và id không hợp lệ */
export async function fetchUsersByIdsBatch(
  userRepository: UserRepository,
  ids: readonly number[],
  withDeleted = false,
): Promise<UserEntity[]> {
  const uniqueIds = [...new Set(ids.map(Number).filter((n) => Number.isFinite(n) && n >= 1))];
  if (uniqueIds.length === 0) return [];
  if (typeof userRepository.findByIdsWithArchived === 'function') {
    return userRepository.findByIdsWithArchived(uniqueIds, withDeleted);
  }
  const rows = await Promise.all(
    uniqueIds.map((uid) => userRepository.findByIdWithArchived(uid, withDeleted)),
  );
  return rows.filter((u): u is UserEntity => u !== null);
}

/** Đếm số người dùng của từng vai trò, không tính người đã xóa hoặc lưu trữ */
export async function countActiveUsersByRoleIds(params: {
  roleIds: readonly number[];
  rolesPublicService: IRolesPublicService;
  userRepository: UserRepository;
}): Promise<Map<number, number>> {
  const { roleIds, rolesPublicService, userRepository } = params;
  const counts = new Map<number, number>();
  if (roleIds.length === 0) return counts;

  const links = await loadRoleLinks(rolesPublicService, roleIds);
  if (links.length === 0) return counts;

  const distinctUserIds = [...new Set(links.map((l) => Number(l.userId)))];
  const activeUserIds = new Set<number>();
  const batchUsers = await fetchUsersByIdsBatch(userRepository, distinctUserIds, false);
  for (const u of batchUsers) {
    if (!u.deletedAt && !u.archivedAt && Number(u.status) !== USER_STATUS.ARCHIVED) {
      activeUserIds.add(Number(u.id));
    }
  }

  const seenPairs = new Set<string>();
  for (const link of links) {
    const uid = Number(link.userId);
    const rid = Number(link.roleId);
    if (!activeUserIds.has(uid)) continue;
    const key = `${rid}:${uid}`;
    if (seenPairs.has(key)) continue;
    seenPairs.add(key);
    counts.set(rid, (counts.get(rid) ?? 0) + 1);
  }
  return counts;
}

/** Liệt kê người dùng đang giữ một vai trò kèm ngày được gán, bỏ người đã xóa hoặc lưu trữ */
export async function listActiveUsersByRoleId(params: {
  roleId: number;
  rolesPublicService: IRolesPublicService;
  userRepository: UserRepository;
  findProfilesByUserIds: (userIds: readonly number[]) => Promise<UserProfileEntity[]>;
}): Promise<RoleAssignedUserSummary[]> {
  const { roleId, rolesPublicService, userRepository, findProfilesByUserIds } = params;
  const links = await loadRoleLinks(rolesPublicService, [roleId]);
  if (links.length === 0) return [];

  const assignedAtByUserId = new Map<number, Date>();
  for (const link of links) {
    const uid = Number(link.userId);
    if (!assignedAtByUserId.has(uid)) {
      assignedAtByUserId.set(uid, link.createdAt ?? new Date());
    }
  }

  const userIds = [...assignedAtByUserId.keys()];
  const batchUsers = await fetchUsersByIdsBatch(userRepository, userIds, false);
  const userById = new Map(batchUsers.map((u) => [Number(u.id), u]));
  const users: UserEntity[] = [];
  for (const uid of userIds) {
    const u = userById.get(uid);
    if (u && !u.deletedAt && !u.archivedAt && Number(u.status) !== USER_STATUS.ARCHIVED) {
      users.push(u);
    }
  }
  if (users.length === 0) return [];

  const profiles = await findProfilesByUserIds(users.map((u) => Number(u.id)));
  const profileMap = new Map<number, UserProfileEntity>();
  for (const p of profiles) {
    profileMap.set(Number(p.userId), p);
  }

  return users.map((u) => {
    const uid = Number(u.id);
    const prof = profileMap.get(uid);
    const statusCode = parseUserStatus(u.status);
    const assignedAt = assignedAtByUserId.get(uid) ?? u.createdAt ?? new Date();
    return {
      id: uid,
      username: u.username,
      email: u.email ?? '',
      fullName:
        prof?.fullName || `${prof?.lastName ?? ''} ${prof?.firstName ?? ''}`.trim() || u.username,
      status: statusCode,
      statusName: getUserStatusName(statusCode),
      primaryOrganizationUnitId:
        u.primaryOrganizationUnitId !== undefined && u.primaryOrganizationUnitId !== null
          ? Number(u.primaryOrganizationUnitId)
          : null,
      assignedAt: assignedAt.toISOString(),
    };
  });
}

/** Lọc danh sách id, chỉ giữ lại người dùng đang hoạt động */
export async function filterActiveUserIds(
  userRepository: UserRepository,
  candidateIds: readonly number[],
): Promise<number[]> {
  const uniqueIds = [
    ...new Set(candidateIds.map(Number).filter((n) => Number.isFinite(n) && n >= 1)),
  ];
  if (uniqueIds.length === 0) return [];
  const batchUsers = await fetchUsersByIdsBatch(userRepository, uniqueIds, false);
  const userById = new Map(batchUsers.map((u) => [Number(u.id), u]));
  const activeIds: number[] = [];
  for (const uid of uniqueIds) {
    const u = userById.get(uid);
    if (u && !u.deletedAt && !u.archivedAt && Number(u.status) === USER_STATUS.ACTIVE) {
      activeIds.push(Number(u.id));
    }
  }
  return activeIds;
}

/** Tìm id những người đang hoạt động có ít nhất một trong các vai trò này */
export async function resolveActiveUserIdsByRoleIds(params: {
  roleIds: readonly number[];
  rolesPublicService: IRolesPublicService;
  userRepository: UserRepository;
}): Promise<number[]> {
  const { roleIds, rolesPublicService, userRepository } = params;
  if (roleIds.length === 0) return [];
  const links = await loadRoleLinks(rolesPublicService, roleIds);
  const candidateIds = links.map((l) => Number(l.userId));
  return filterActiveUserIds(userRepository, candidateIds);
}

/** Tìm id những người đang hoạt động thuộc các đơn vị này, không tính đơn vị con */
export async function resolveActiveUserIdsByOrganizationUnitIds(params: {
  unitIds: readonly number[];
  userOrgRepository: IOrganizationMembersUnitPersistenceContract | null;
  userRepository: UserRepository;
}): Promise<number[]> {
  const { unitIds, userOrgRepository, userRepository } = params;
  const uniqueUnitIds = [
    ...new Set(unitIds.map(Number).filter((n) => Number.isFinite(n) && n >= 1)),
  ];
  if (uniqueUnitIds.length === 0) return [];

  const candidateIds = new Set<number>();
  if (userOrgRepository) {
    if (typeof userOrgRepository.findUserIdsByOrganizationUnitIds === 'function') {
      const fromOrgRepo = await userOrgRepository.findUserIdsByOrganizationUnitIds(uniqueUnitIds);
      for (const uid of fromOrgRepo) candidateIds.add(Number(uid));
    }
  }
  return filterActiveUserIds(userRepository, [...candidateIds]);
}

/** Lấy email, số điện thoại đã giải mã và ngôn ngữ của người dùng để gửi thông báo */
export async function resolveUserNotificationContacts(params: {
  userIds: readonly number[];
  userRepository: UserRepository;
  findProfilesByUserIds: (userIds: readonly number[]) => Promise<UserProfileEntity[]>;
  decryptPhone: (phone?: string | null) => string | null;
}): Promise<UserNotificationContactView[]> {
  const { userIds, userRepository, findProfilesByUserIds, decryptPhone } = params;
  const uniqueIds = [...new Set(userIds.map(Number).filter((n) => Number.isFinite(n) && n >= 1))];
  if (uniqueIds.length === 0) return [];

  const batchUsers = await fetchUsersByIdsBatch(userRepository, uniqueIds, false);
  const userById = new Map(batchUsers.map((u) => [Number(u.id), u]));
  const users: UserEntity[] = [];
  for (const uid of uniqueIds) {
    const u = userById.get(uid);
    if (u && !u.deletedAt && !u.archivedAt) {
      users.push(u);
    }
  }
  if (users.length === 0) return [];

  const profiles = await findProfilesByUserIds(users.map((u) => Number(u.id)));
  const profileMap = new Map<number, UserProfileEntity>();
  for (const p of profiles) {
    profileMap.set(Number(p.userId), p);
  }

  return users.map((u) => {
    const uid = Number(u.id);
    const prof = profileMap.get(uid);
    const decryptedPhone = decryptPhone(u.phone);
    return {
      id: uid,
      username: u.username,
      email: u.email?.trim() || null,
      phone: decryptedPhone?.trim() || null,
      fullName:
        prof?.fullName || `${prof?.lastName ?? ''} ${prof?.firstName ?? ''}`.trim() || u.username,
      preferredLocale: prof?.preferredLocale || 'vi',
      preferredTimezone: prof?.preferredTimezone || 'Asia/Ho_Chi_Minh',
      primaryOrganizationUnitId:
        u.primaryOrganizationUnitId !== undefined && u.primaryOrganizationUnitId !== null
          ? Number(u.primaryOrganizationUnitId)
          : null,
    };
  });
}

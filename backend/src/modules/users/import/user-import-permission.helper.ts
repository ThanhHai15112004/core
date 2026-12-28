import { DATA_SCOPE, type UserIdentity } from '@packages/security/index.js';
import type { IRolesPublicService, RoleSummary } from '@modules/roles/contracts/index.js';

/** Có một trong các quyền này thì màn hình phân quyền cho đổi vai trò của người đã có */
const CHANGE_ROLE_PERMISSIONS = ['roles.manage', 'users.assign_roles', 'users.update'] as const;

/** Có một trong các quyền này thì làm được mọi việc trong hệ thống */
const FULL_ACCESS_PERMISSIONS = ['*', 'system.admin'] as const;

/** Vai trò có một trong các quyền này thì tự phát vai trò cho người khác được */
const HAND_OUT_ROLE_PERMISSIONS = [
  ...FULL_ACCESS_PERMISSIONS,
  'roles.manage',
  'users.assign_roles',
] as const;

/** Lý do một dòng không được lưu, kèm khóa dịch của câu báo lỗi */
export interface ImportRowRefusal {
  readonly code: 'UPDATE_NOT_ALLOWED' | 'ROLE_NOT_ALLOWED';
  readonly messageKey: string;
  readonly roleCodes: string;
}

/** Tra một lần vai trò đang có của những người dùng sẽ bị file ghi đè */
export async function loadCurrentRoles(
  userIds: readonly number[],
  rolesService: IRolesPublicService,
): Promise<ReadonlyMap<number, readonly RoleSummary[]>> {
  const rolesByUser = new Map<number, RoleSummary[]>();
  if (userIds.length === 0) return rolesByUser;

  const links = (await rolesService.findUserRoleLinksByUserIds?.(userIds)) ?? [];
  if (links.length === 0) return rolesByUser;

  const roles = await rolesService.findByIds([...new Set(links.map((l) => Number(l.roleId)))]);
  const roleById = new Map(roles.map((role) => [Number(role.id), role]));
  for (const link of links) {
    const role = roleById.get(Number(link.roleId));
    if (!role) continue;
    const userId = Number(link.userId);
    rolesByUser.set(userId, [...(rolesByUser.get(userId) ?? []), role]);
  }
  return rolesByUser;
}

/** Các vai trò mà dòng này thêm vào hoặc lấy đi của người dùng; dòng không ghi vai trò thì không đổi gì */
export function findChangedRoles(
  newRoles: readonly RoleSummary[],
  currentRoles: readonly RoleSummary[],
): RoleSummary[] {
  if (newRoles.length === 0) return [];
  const newIds = new Set(newRoles.map((role) => Number(role.id)));
  const currentIds = new Set(currentRoles.map((role) => Number(role.id)));
  return [
    ...newRoles.filter((role) => !currentIds.has(Number(role.id))),
    ...currentRoles.filter((role) => !newIds.has(Number(role.id))),
  ];
}

/** Lý do người nhập không được lưu dòng này, theo luật như khi làm tay; được phép thì trả null */
export function findImportRowRefusal(input: {
  readonly actor: UserIdentity | undefined;
  readonly isUpdate: boolean;
  readonly changedRoles: readonly RoleSummary[];
}): ImportRowRefusal | null {
  const { actor, isUpdate, changedRoles } = input;

  // Việc cũ trong hàng đợi không ghi ai yêu cầu: chỉ được tạo người mới, không kèm vai trò
  if (!actor && isUpdate) {
    return refuse('UPDATE_NOT_ALLOWED', 'users.importUpdateNeedsRequester');
  }
  if (changedRoles.length === 0) return null;
  if (!actor) return refuse('ROLE_NOT_ALLOWED', 'users.importRolesNeedRequester', changedRoles);

  if (actor.roles.some((role) => role.toLowerCase() === 'super_admin')) return null;
  if (!canGiveRoles(actor, isUpdate)) {
    return refuse('ROLE_NOT_ALLOWED', 'users.importRolesNotPermitted', changedRoles);
  }

  // Nhập từ file không có bước xác thực lại, nên vai trò đặc quyền phải gán ở màn hình phân quyền
  const privilegedRoles = changedRoles.filter(isPrivilegedRole);
  return privilegedRoles.length > 0
    ? refuse('ROLE_NOT_ALLOWED', 'users.importPrivilegedRoles', privilegedRoles)
    : null;
}

/** Soạn kết quả từ chối, kèm tên các vai trò gây ra */
function refuse(
  code: ImportRowRefusal['code'],
  messageKey: string,
  roles: readonly RoleSummary[] = [],
): ImportRowRefusal {
  return { code, messageKey, roleCodes: roles.map((role) => role.code).join(', ') };
}

/** Người nhập có quyền gán vai trò không; với người mới thì quyền tạo người dùng là đủ, giống màn hình */
function canGiveRoles(actor: UserIdentity, isUpdate: boolean): boolean {
  const enoughPermissions: readonly string[] = isUpdate
    ? CHANGE_ROLE_PERMISSIONS
    : [...CHANGE_ROLE_PERMISSIONS, 'users.create'];
  return [...FULL_ACCESS_PERMISSIONS, ...enoughPermissions].some((permission) =>
    actor.permissions.includes(permission),
  );
}

/** Vai trò đặc quyền: vai trò hệ thống, xem được dữ liệu toàn công ty, hoặc tự phát vai trò được */
function isPrivilegedRole(role: RoleSummary): boolean {
  return (
    role.isSystem ||
    role.dataScope === DATA_SCOPE.ALL ||
    HAND_OUT_ROLE_PERMISSIONS.some((permission) => role.permissions.includes(permission))
  );
}

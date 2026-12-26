import {
  type CustomFieldActorContext,
  type CustomFieldValueRecord,
  defaultCustomFieldRegistry,
} from '@packages/kernel/index.js';
import { resolveSystemDefaultLocale, resolveSystemDefaultTimezone } from '@packages/i18n/index.js';
import type { UserIdentity } from '@packages/security/index.js';
import type { RecordUserOrganizationHistoryInput } from '@modules/organization-members/index.js';
import type { UserProfileView } from '../contracts/index.js';
import type { UserProfileEntity } from '../entities/user-profile.entity.js';
import type { UserEntity } from '../entities/user.entity.js';
import type { CreateUserRequest, UpdateUserRequest } from '../requests/users.requests.js';
import type { UserResponse } from '../responses/users.response.js';
import type { PreparedCreateUserContext, PreparedUpdateUserFields } from '../types/users.types.js';
import {
  normalizePreferredLocaleOrThrow,
  normalizePreferredTimezoneOrThrow,
  resolveVietnameseNameParts,
} from './user-normalizer.helper.js';

const USER_CUSTOM_FIELD_ENTITY = 'users.user';

/** Dòng mới trong bảng `users`. */
export function buildNewUser(
  dto: CreateUserRequest,
  checked: PreparedCreateUserContext,
  encryptedPhone: string | null,
): Partial<UserEntity> {
  const primaryUnit = checked.orgInputs.find((unit) => unit.isPrimary) ?? checked.orgInputs[0];
  const user: Partial<UserEntity> = {
    username: checked.finalUsername,
    email: checked.normalizedEmail,
    phone: encryptedPhone,
    phoneHash: checked.phoneHash,
    status: dto.status,
    failedLoginAttempts: 0,
    mfaEnabled: false,
    primaryOrganizationUnitId: primaryUnit?.organizationUnitId ?? null,
    managerId: dto.managerId ?? null,
    temporaryManagerId: null,
    temporaryManagerFrom: null,
    temporaryManagerUntil: null,
  };
  if (dto.temporaryManagerId) {
    user.temporaryManagerId = dto.temporaryManagerId;
    user.temporaryManagerFrom = dto.temporaryManagerFrom
      ? new Date(dto.temporaryManagerFrom)
      : new Date();
    user.temporaryManagerUntil = dto.temporaryManagerUntil
      ? new Date(dto.temporaryManagerUntil)
      : null;
  }
  return user;
}

/** Hồ sơ của user mới (bảng `user_profiles`). */
export function buildNewUserProfile(dto: CreateUserRequest): Partial<UserProfileEntity> {
  return {
    ...resolveVietnameseNameParts({
      firstName: dto.firstName,
      lastName: dto.lastName,
      fullName: dto.fullName,
    }),
    avatarUrl: dto.avatarUrl ?? null,
    dateOfBirth: dto.dateOfBirth ?? null,
    gender: dto.gender ?? null,
    identityNumber: dto.identityNumber ?? null,
    address: dto.address ?? null,
    city: dto.city ?? null,
    country: dto.country ?? null,
    bio: dto.bio ?? null,
    preferredLocale: normalizePreferredLocaleOrThrow(dto.preferredLocale),
    preferredTimezone: normalizePreferredTimezoneOrThrow(dto.preferredTimezone),
  };
}

/** Hồ sơ sau khi sửa: trường nào không gửi lên thì giữ nguyên giá trị cũ. */
export function buildUpdatedUserProfile(
  dto: UpdateUserRequest,
  current: UserProfileView,
  names: PreparedUpdateUserFields,
): Partial<UserProfileEntity> {
  const keepOldIfMissing = <T>(newValue: T | undefined, oldValue: T): T =>
    newValue !== undefined ? newValue : oldValue;

  return {
    firstName: names.nextFirstName,
    lastName: names.nextLastName,
    fullName: names.nextFullName,
    avatarUrl: keepOldIfMissing(dto.avatarUrl, current.avatarUrl),
    dateOfBirth: keepOldIfMissing(dto.dateOfBirth, current.dateOfBirth),
    gender: keepOldIfMissing(dto.gender, current.gender),
    identityNumber: keepOldIfMissing(dto.identityNumber, current.identityNumber),
    address: keepOldIfMissing(dto.address, current.address),
    city: keepOldIfMissing(dto.city, current.city),
    country: keepOldIfMissing(dto.country, current.country),
    bio: keepOldIfMissing(dto.bio, current.bio),
    preferredLocale:
      dto.preferredLocale !== undefined
        ? normalizePreferredLocaleOrThrow(dto.preferredLocale)
        : (current.preferredLocale ?? resolveSystemDefaultLocale()),
    preferredTimezone:
      dto.preferredTimezone !== undefined
        ? normalizePreferredTimezoneOrThrow(dto.preferredTimezone)
        : (current.preferredTimezone ?? resolveSystemDefaultTimezone()),
  };
}

/** Lịch sử "được gán vào đơn vị" đầu tiên của user mới. */
export function buildFirstOrganizationHistories(
  userId: number,
  units: PreparedCreateUserContext['orgInputs'],
  actorId?: number,
): RecordUserOrganizationHistoryInput[] {
  return units.map((unit) => ({
    userId,
    organizationUnitId: Number(unit.organizationUnitId),
    fromOrganizationUnitId: null,
    actionType: 'ASSIGN',
    isPrimary: Boolean(unit.isPrimary),
    positionTitle: unit.positionTitle ?? null,
    startDate: unit.startDate ? new Date(unit.startDate) : new Date(),
    endDate: unit.endDate ? new Date(unit.endDate) : null,
    reason: 'Initial organization assignment',
    changedBy: actorId ?? null,
  }));
}

/** Các trường được so sánh trước/sau trong nhật ký kiểm toán khi sửa user. */
export function pickUserAuditFields(user: UserEntity | UserResponse, fullName: string) {
  return {
    id: user.id,
    username: user.username,
    email: user.email,
    managerId: user.managerId ?? null,
    temporaryManagerId: user.temporaryManagerId ?? null,
    temporaryManagerFrom: user.temporaryManagerFrom ?? null,
    temporaryManagerUntil: user.temporaryManagerUntil ?? null,
    status: user.status,
    fullName,
  };
}

/** Người thực hiện, theo dạng mà phần trường tùy chỉnh cần. Tác vụ hệ thống thì không có `actor`. */
function toCustomFieldActor(actor?: UserIdentity, actorId?: number): CustomFieldActorContext {
  if (!actor) {
    return { id: actorId ?? null, bypassPermissionCheck: true };
  }
  return {
    id: actor.id,
    roles: actor.roles,
    permissions: actor.permissions,
    bypassPermissionCheck: actor.roles?.includes('super_admin'),
  };
}

export interface UserCustomFieldsInput {
  readonly values: Readonly<Record<string, unknown>> | undefined;
  readonly mode: 'create' | 'update';
  readonly actor?: UserIdentity | undefined;
  readonly actorId?: number | undefined;
}

/** Kiểm tra trường tùy chỉnh (tên, kiểu dữ liệu, quyền sửa) mà chưa lưu gì. */
export function checkUserCustomFields(input: UserCustomFieldsInput): void {
  if (!input.values || Object.keys(input.values).length === 0) return;
  defaultCustomFieldRegistry.setRecordCustomFields({
    entityCode: USER_CUSTOM_FIELD_ENTITY,
    recordId: '__precheck__',
    values: input.values,
    mode: input.mode,
    actor: toCustomFieldActor(input.actor, input.actorId),
    validateOnly: true,
  });
}

/** Lưu trường tùy chỉnh của một user vào DB; gọi bên trong transaction. */
export async function saveUserCustomFields(
  userId: number,
  input: UserCustomFieldsInput,
): Promise<CustomFieldValueRecord[]> {
  if (!input.values || Object.keys(input.values).length === 0) return [];
  return defaultCustomFieldRegistry.saveRecordCustomFieldsToDb({
    entityCode: USER_CUSTOM_FIELD_ENTITY,
    recordId: userId,
    values: input.values,
    mode: input.mode,
    actor: toCustomFieldActor(input.actor, input.actorId),
  });
}

/** API đọc trường tùy chỉnh từ RAM, nên transaction lưu xong thì đưa giá trị mới vào đó. */
export function showSavedCustomFields(savedFields: readonly CustomFieldValueRecord[]): void {
  for (const field of savedFields) defaultCustomFieldRegistry.hydrateFieldValue(field);
}

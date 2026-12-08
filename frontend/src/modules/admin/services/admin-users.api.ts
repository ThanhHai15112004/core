import { fetchApi, fetchApiWithMeta } from '@core/services/api';
import { API_ROUTES } from '../../../routes/index';
import type { MfaMethodType, MfaPolicyType } from '../../auth/types/auth.types';
import { usersApi } from '../../users/services/users.api';
import type {
  AdminResetMfaResult,
  AdminResetPasswordResult,
  CreateUserPayload,
  ExportUsersFileResponse,
  ListUsersFilter,
  OrganizationOptionSummary,
  RoleOptionSummary,
  UpdateUserPayload,
  UserItem,
  UserLoginHistoryItem,
  UserOrganizationAssignmentInput,
  UserOrganizationHistoryItem,
  UserStatusHistoryItem,
  UserSubordinatesOverview,
} from '../../users/types/users.types';

export type PasswordHashAlgorithm = 'SCRYPT' | 'PBKDF2_SHA512' | 'PBKDF2_SHA256';
export type DbEncryptionAlgorithm = 'AES_256_GCM' | 'CHACHA20_POLY1305' | 'AES_256_CBC_HMAC';

export interface SecuritySettingsView {
  readonly passwordHashAlgorithm: PasswordHashAlgorithm;
  readonly dbEncryptionAlgorithm: DbEncryptionAlgorithm;
  readonly encryptFieldsAtRest: boolean;
  readonly mfaPolicy: MfaPolicyType;
  readonly allowedMfaMethods: readonly MfaMethodType[];
  readonly maxFailedLoginAttempts: number;
  readonly lockoutDurationMinutes: number;
  readonly passwordMinLength: number;
  readonly requireUppercase: boolean;
  readonly requireNumbers: boolean;
  readonly requireSpecialChars: boolean;
  readonly requireCurrentPasswordOnChange: boolean;
  readonly disallowedPasswords: readonly string[];
  readonly disallowUserInfoInPassword: boolean;
  readonly preventPasswordReuse: boolean;
  readonly passwordHistoryLimit: number;
  readonly revokeSessionsOnPasswordChange: boolean;
  readonly availablePasswordHashAlgorithms: readonly PasswordHashAlgorithm[];
  readonly availableDbEncryptionAlgorithms: readonly DbEncryptionAlgorithm[];
  readonly updatedAt: string;
}

export type UpdateSecuritySettingsPayload = Partial<{
  passwordHashAlgorithm: PasswordHashAlgorithm;
  dbEncryptionAlgorithm: DbEncryptionAlgorithm;
  encryptFieldsAtRest: boolean;
  mfaPolicy: MfaPolicyType;
  allowedMfaMethods: MfaMethodType[];
  maxFailedLoginAttempts: number;
  lockoutDurationMinutes: number;
  passwordMinLength: number;
  requireUppercase: boolean;
  requireNumbers: boolean;
  requireSpecialChars: boolean;
  disallowUserInfoInPassword: boolean;
  preventPasswordReuse: boolean;
  passwordHistoryLimit: number;
  revokeSessionsOnPasswordChange: boolean;
}>;

export interface SuggestedPasswordView {
  readonly password: string;
  readonly suggestedPassword: string;
  readonly suggestions: readonly string[];
}

export interface MfaStatusView {
  readonly mfaEnabled: boolean;
  readonly totpEnabled: boolean;
  readonly emailOtpEnabled: boolean;
  readonly smsOtpEnabled?: boolean;
  readonly preferredMethod: MfaMethodType;
  readonly remainingRecoveryCodesCount: number;
  readonly remainingRecoveryCodes: number;
  readonly trustedDevicesCount?: number;
  readonly verifiedAt: string | null;
}

export interface MfaTotpSetupView {
  readonly secret: string;
  readonly otpauthUri: string;
  readonly otpauthUrl: string;
  readonly accountName: string;
  readonly issuer: string;
}

export interface MfaEnableResultView {
  readonly mfaEnabled: boolean;
  readonly totpEnabled: boolean;
  readonly emailOtpEnabled: boolean;
  readonly smsOtpEnabled?: boolean;
  readonly recoveryCodes: readonly string[];
}

export interface TrustedDeviceView {
  readonly deviceId: string;
  readonly deviceName: string | null;
  readonly ipAddress: string | null;
  readonly userAgent: string | null;
  readonly createdAt: string;
  readonly lastUsedAt: string;
  readonly trustedUntil: string;
}

export interface ActiveSessionView {
  readonly id: number;
  readonly userId: number;
  readonly ipAddress: string | null;
  readonly userAgent: string | null;
  readonly deviceName: string | null;
  readonly isCurrent: boolean;
  readonly lastActiveAt: string;
  readonly expiresAt: string;
  readonly createdAt: string;
}

function unwrapArray<T>(payload: unknown): T[] {
  if (Array.isArray(payload)) return payload as T[];
  if (typeof payload === 'object' && payload !== null) {
    const obj = payload as Record<string, unknown>;
    const list = obj.items ?? obj.rows ?? obj.data;
    if (Array.isArray(list)) return list as T[];
  }
  return [];
}

export const adminUsersApi = {
  // --- Users ---
  listUsers: (filter?: ListUsersFilter) => usersApi.listUsers(filter),
  getUserById: (id: number): Promise<UserItem> => usersApi.getUserById(id),
  createUser: (payload: CreateUserPayload): Promise<UserItem> => usersApi.createUser(payload),
  updateUser: (id: number, payload: UpdateUserPayload): Promise<UserItem> =>
    usersApi.updateUser(id, payload),
  assignRoles: (id: number, roleIds: readonly number[]) => usersApi.assignRoles(id, roleIds),
  assignOrganizations: (
    id: number,
    organizationUnits: readonly UserOrganizationAssignmentInput[],
    reason?: string | null,
  ) => usersApi.assignOrganizations(id, organizationUnits, reason),
  lockUser: (id: number, payload: { reason: string; lockedUntil?: string | null }) =>
    usersApi.lockUser(id, payload),
  unlockUser: (id: number) => usersApi.unlockUser(id),
  activateUser: (id: number) => usersApi.activateUser(id),
  deactivateUser: (id: number) => usersApi.deactivateUser(id),
  archiveUser: (id: number) => usersApi.archiveUser(id),
  restoreUser: (id: number) => usersApi.restoreUser(id),
  getStatusHistory: (id: number): Promise<UserStatusHistoryItem[]> => usersApi.getStatusHistory(id),
  getOrganizationHistory: (id: number): Promise<UserOrganizationHistoryItem[]> =>
    usersApi.getOrganizationHistory(id),
  getSubordinates: (id: number): Promise<UserSubordinatesOverview> => usersApi.getSubordinates(id),
  exportUsers: (filter?: ListUsersFilter): Promise<ExportUsersFileResponse> =>
    usersApi.exportUsers({ ...filter, format: 'xlsx' }),

  listRoleOptions: async (): Promise<RoleOptionSummary[]> => {
    const res = await fetchApiWithMeta<unknown>(API_ROUTES.ROLES.LIST('limit=100'));
    return unwrapArray<RoleOptionSummary>(res.data);
  },

  listOrganizationOptions: async (): Promise<OrganizationOptionSummary[]> => {
    const res = await fetchApiWithMeta<unknown>(API_ROUTES.ORGANIZATIONS.LIST('limit=200'));
    return unwrapArray<OrganizationOptionSummary>(res.data);
  },

  // --- Credentials ---
  suggestPassword: (count = 3, length = 16): Promise<SuggestedPasswordView> =>
    fetchApi<SuggestedPasswordView>(API_ROUTES.CREDENTIALS.PASSWORD_SUGGEST(count, length)),

  changeMyPassword: (payload: { currentPassword: string; newPassword: string }) =>
    fetchApi<{ changed: true; revokedSessionsCount: number }>(
      API_ROUTES.CREDENTIALS.PASSWORD_CHANGE,
      {
        method: 'POST',
        body: JSON.stringify(payload),
      },
    ),

  adminResetPassword: (
    userId: number,
    payload: { newPassword?: string; useSuggestedPassword?: boolean; revokeSessions?: boolean },
  ): Promise<AdminResetPasswordResult> =>
    fetchApi<AdminResetPasswordResult>(API_ROUTES.CREDENTIALS.PASSWORD_ADMIN_RESET, {
      method: 'POST',
      body: JSON.stringify({ userId, ...payload }),
    }),

  getSecuritySettings: (): Promise<SecuritySettingsView> =>
    fetchApi<SecuritySettingsView>(API_ROUTES.CREDENTIALS.SECURITY_SETTINGS),

  updateSecuritySettings: (
    payload: UpdateSecuritySettingsPayload,
  ): Promise<SecuritySettingsView> =>
    fetchApi<SecuritySettingsView>(API_ROUTES.CREDENTIALS.SECURITY_SETTINGS, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),

  // --- MFA ---
  getMyMfaStatus: (): Promise<MfaStatusView> => fetchApi<MfaStatusView>(API_ROUTES.MFA.STATUS),
  setupMyTotp: (): Promise<MfaTotpSetupView> =>
    fetchApi<MfaTotpSetupView>(API_ROUTES.MFA.TOTP_SETUP, { method: 'POST' }),
  enableMyTotp: (code: string): Promise<MfaEnableResultView> =>
    fetchApi<MfaEnableResultView>(API_ROUTES.MFA.TOTP_ENABLE, {
      method: 'POST',
      body: JSON.stringify({ code: code.trim() }),
    }),
  disableMyMfa: (currentPassword?: string): Promise<MfaStatusView> =>
    fetchApi<MfaStatusView>(API_ROUTES.MFA.DISABLE, {
      method: 'POST',
      body: JSON.stringify({
        method: 'ALL',
        ...(currentPassword ? { currentPassword } : {}),
      }),
    }),
  regenerateMyRecoveryCodes: (): Promise<{ recoveryCodes: string[] }> =>
    fetchApi<{ recoveryCodes: string[] }>(API_ROUTES.MFA.RECOVERY_CODES, { method: 'POST' }),
  listMyTrustedDevices: (): Promise<TrustedDeviceView[]> =>
    fetchApi<TrustedDeviceView[]>(API_ROUTES.MFA.TRUSTED_DEVICES),
  revokeMyTrustedDevice: (deviceId: string): Promise<{ revoked: true; deviceId: string }> =>
    fetchApi<{ revoked: true; deviceId: string }>(API_ROUTES.MFA.TRUSTED_DEVICE_BY_ID(deviceId), {
      method: 'DELETE',
    }),
  revokeAllMyTrustedDevices: (): Promise<{ revoked: true; revokedCount: number }> =>
    fetchApi<{ revoked: true; revokedCount: number }>(API_ROUTES.MFA.TRUSTED_DEVICES, {
      method: 'DELETE',
    }),
  adminResetUserMfa: (
    userId: number,
    payload: { reason: string; verificationReference?: string; revokeSessions?: boolean },
  ): Promise<AdminResetMfaResult> =>
    fetchApi<AdminResetMfaResult>(API_ROUTES.MFA.ADMIN_RESET, {
      method: 'POST',
      body: JSON.stringify({ userId, ...payload }),
    }),

  // --- Sessions ---
  listMySessions: (): Promise<ActiveSessionView[]> =>
    fetchApi<ActiveSessionView[]>(API_ROUTES.SESSIONS.LIST),
  revokeMySession: (sessionId: number): Promise<{ revoked: true; sessionId: number }> =>
    fetchApi<{ revoked: true; sessionId: number }>(API_ROUTES.SESSIONS.BY_ID(sessionId), {
      method: 'DELETE',
    }),
  revokeAllMySessions: (includeCurrent = false): Promise<{ revokedCount: number }> =>
    fetchApi<{ revokedCount: number }>(API_ROUTES.SESSIONS.REVOKE_ALL, {
      method: 'POST',
      body: JSON.stringify({ includeCurrent }),
    }),
  getMyLoginHistory: (limit = 50): Promise<UserLoginHistoryItem[]> =>
    fetchApi<UserLoginHistoryItem[]>(API_ROUTES.SESSIONS.LOGIN_HISTORY(limit)),
  getUserLoginHistory: (userId: number, limit = 50): Promise<UserLoginHistoryItem[]> =>
    fetchApi<UserLoginHistoryItem[]>(API_ROUTES.SESSIONS.USER_LOGIN_HISTORY(userId, limit)),
  revokeAllUserSessions: (
    userId: number,
  ): Promise<{ revoked: true; userId: number; revokedCount: number }> =>
    fetchApi<{ revoked: true; userId: number; revokedCount: number }>(
      API_ROUTES.SESSIONS.USER_REVOKE_ALL(userId),
      { method: 'POST', body: JSON.stringify({}) },
    ),
};

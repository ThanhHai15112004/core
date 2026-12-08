import { fetchApi, getStoredAccessToken } from '@core/services/api';
import { API_ROUTES } from '../../../routes/index';
import type { StepUpVerifyResponseData } from '../../auth/types/auth.types';
import type { PrivilegedAccessTargetInput } from '../../auth/services/privileged-access-api-types';
import { privilegedAccessApi } from '../../auth/services/privileged-access.api';
import type {
  PrivilegedGrantItem,
  PrivilegedReviewCampaignDetail,
} from '../../auth/types/privileged-access.types';
import { rolesApi } from '../../roles/services/roles.api';

function token(): string {
  return getStoredAccessToken() ?? '';
}

function stepUpHeaders(stepUpToken?: string): Record<string, string> {
  return stepUpToken?.trim() ? { 'X-Step-Up-Token': stepUpToken.trim() } : {};
}

/** Facade API thống nhất cho phân hệ Quản trị Vai trò, Quyền & PAM (`/admin/roles/*`). */
export const adminRolesApi = {
  // 1. Roles & Permissions
  listRoles: rolesApi.listRoles,
  getRoleById: rolesApi.getRoleById,
  createRole: rolesApi.createRole,
  updateRole: rolesApi.updateRole,
  cloneRole: rolesApi.cloneRole,
  setRolePermissions: rolesApi.setRolePermissions,
  deleteRole: rolesApi.deleteRole,
  listAssignedUsers: rolesApi.listAssignedUsers,
  assignUserRoles: rolesApi.assignUserRoles,

  listPermissionsCatalog: rolesApi.listPermissionsCatalog,
  listPermissionsGrouped: rolesApi.listPermissionsGrouped,
  syncPermissions: rolesApi.syncPermissions,
  listOrphanedPermissions: rolesApi.listOrphanedPermissions,
  getPermissionMatrix: rolesApi.getPermissionMatrix,

  getMyEffectiveDataScope: rolesApi.getMyEffectiveDataScope,
  listCustomScopeRules: rolesApi.listCustomScopeRules,
  registerCustomScopeRule: rolesApi.registerCustomScopeRule,

  // 2. Privileged Access Management (PAM)
  getOverview: () => privilegedAccessApi.getOverview(token()),

  listDirectoryUsers: (params?: { q?: string; privilegedOnly?: boolean; limit?: number }) =>
    privilegedAccessApi.listDirectoryUsers(token(), params),

  listStandingUsers: () => privilegedAccessApi.listStandingUsers(token()),

  listTargets: () => privilegedAccessApi.listTargets(token()),

  upsertTarget: (payload: PrivilegedAccessTargetInput, stepUpToken?: string) =>
    privilegedAccessApi.upsertTarget(token(), payload, stepUpToken),

  updateTarget: (
    id: number,
    payload: Partial<PrivilegedAccessTargetInput>,
    stepUpToken?: string,
  ) => privilegedAccessApi.updateTarget(token(), id, payload, stepUpToken),

  deleteTarget: (id: number, stepUpToken?: string) =>
    fetchApi<{ deleted: true; id: number }>(API_ROUTES.PRIVILEGED_ACCESS.TARGET_BY_ID(id), {
      method: 'DELETE',
      headers: stepUpHeaders(stepUpToken),
    }),

  listGrants: () => privilegedAccessApi.listGrants(token()),

  requestGrant: (
    payload: {
      userId?: number;
      targetType: 'ROLE' | 'PERMISSION';
      targetCode: string;
      reason: string;
      durationMinutes: number;
      ticketRef?: string;
    },
    stepUpToken?: string,
  ) => privilegedAccessApi.requestGrant(token(), payload, stepUpToken),

  approveGrant: (id: number, comment?: string, stepUpToken?: string) =>
    privilegedAccessApi.approveGrant(token(), id, comment, stepUpToken),

  rejectGrant: (id: number, comment?: string, stepUpToken?: string) =>
    privilegedAccessApi.rejectGrant(token(), id, comment, stepUpToken),

  revokeGrant: (id: number, comment?: string, stepUpToken?: string) =>
    privilegedAccessApi.revokeGrant(token(), id, comment, stepUpToken),

  cancelGrant: (id: number, stepUpToken?: string) =>
    fetchApi<PrivilegedGrantItem>(API_ROUTES.PRIVILEGED_ACCESS.GRANT_CANCEL(id), {
      method: 'POST',
      headers: stepUpHeaders(stepUpToken),
    }),

  sweepExpired: (stepUpToken?: string) => privilegedAccessApi.sweepExpired(token(), stepUpToken),

  listBreakGlass: () => privilegedAccessApi.listBreakGlass(token()),

  createBreakGlass: (
    payload: Parameters<typeof privilegedAccessApi.createBreakGlass>[1],
    stepUpToken?: string,
  ) => privilegedAccessApi.createBreakGlass(token(), payload, stepUpToken),

  activateBreakGlass: (
    id: number,
    payload: { reason: string; durationMinutes: number; ticketRef?: string },
    stepUpToken?: string,
  ) => privilegedAccessApi.activateBreakGlass(token(), id, payload, stepUpToken),

  sealBreakGlass: (id: number, reason?: string, stepUpToken?: string) =>
    privilegedAccessApi.sealBreakGlass(token(), id, reason, stepUpToken),

  listAlerts: () => privilegedAccessApi.listAlerts(token()),

  acknowledgeAlert: (id: number, note?: string, stepUpToken?: string) =>
    privilegedAccessApi.acknowledgeAlert(token(), id, note, stepUpToken),

  listReviews: () => privilegedAccessApi.listReviews(token()),

  getReviewDetail: (id: number) => privilegedAccessApi.getReviewDetail(token(), id),

  createReview: (
    payload: { title: string; description?: string; dueDays?: number },
    stepUpToken?: string,
  ) => privilegedAccessApi.createReview(token(), payload, stepUpToken),

  decideReviewItem: (
    reviewId: number,
    itemId: number,
    payload: { decision: 'KEEP' | 'REVOKE'; note?: string },
    stepUpToken?: string,
  ) => privilegedAccessApi.decideReviewItem(token(), reviewId, itemId, payload, stepUpToken),

  closeReview: (id: number, stepUpToken?: string) =>
    fetchApi<PrivilegedReviewCampaignDetail>(API_ROUTES.PRIVILEGED_ACCESS.REVIEW_CLOSE(id), {
      method: 'POST',
      headers: stepUpHeaders(stepUpToken),
    }),

  verifyStepUp: (payload: {
    password?: string;
    code?: string;
    method?: 'TOTP' | 'EMAIL_OTP';
    action?: string;
  }) =>
    fetchApi<StepUpVerifyResponseData>(API_ROUTES.AUTH.STEP_UP_VERIFY, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
};

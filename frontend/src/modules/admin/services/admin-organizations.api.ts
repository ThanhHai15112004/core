import { fetchApi } from '@core/services/api';
import { API_ROUTES } from '../../../routes/index';
import { organizationsApi } from '../../organizations/services/organizations.api';
import { usersApi } from '../../users/services/users.api';
import type {
  ListUsersFilter,
  UserOrganizationAssignmentSummary,
  UserOrganizationHistoryItem,
  UserSubordinatesOverview,
} from '../../users/types/users.types';

export interface OrganizationMemberItem {
  readonly id: number;
  readonly username: string;
  readonly email?: string;
  readonly fullName: string;
  readonly status?: number;
  readonly statusName?: string;
  readonly primaryOrganizationUnitId?: number | null;
  readonly managerId?: number | null;
  readonly temporaryManagerId?: number | null;
  readonly temporaryManagerFrom?: string | null;
  readonly temporaryManagerUntil?: string | null;
  readonly effectiveManagerId?: number | null;
  readonly organizationUnits: readonly UserOrganizationAssignmentSummary[];
  readonly roles?: ReadonlyArray<{
    readonly roleId: number;
    readonly code: string;
    readonly name: string;
  }>;
}

export interface OrganizationMemberDetail {
  readonly member: OrganizationMemberItem;
  readonly history: readonly UserOrganizationHistoryItem[];
  readonly subordinatesOverview: UserSubordinatesOverview;
}

export interface TransferMemberPayload {
  readonly fromOrganizationUnitId: number;
  readonly toOrganizationUnitId: number;
  readonly isPrimary?: boolean;
  readonly positionTitle?: string | null;
  readonly startDate?: string | null;
  readonly endDate?: string | null;
  readonly reason?: string | null;
}

export interface UpdateMemberManagersPayload {
  readonly managerId?: number | null;
  readonly temporaryManagerId?: number | null;
  readonly temporaryManagerFrom?: string | null;
  readonly temporaryManagerUntil?: string | null;
}

function buildMembersQuery(params?: {
  q?: string;
  organizationUnitId?: number;
  managerId?: number;
  status?: number;
  page?: number;
  limit?: number;
}): string {
  if (!params) return '';
  const sp = new URLSearchParams();
  if (params.q?.trim()) sp.set('q', params.q.trim());
  if (params.organizationUnitId) sp.set('organizationUnitId', String(params.organizationUnitId));
  if (params.managerId) sp.set('managerId', String(params.managerId));
  if (params.status) sp.set('status', String(params.status));
  if (params.page) sp.set('page', String(params.page));
  if (params.limit) sp.set('limit', String(params.limit));
  return sp.toString();
}

/** Facade API thống nhất cho phân hệ Đơn vị & Thành viên (`/admin/organizations/*`). */
export const adminOrganizationsApi = {
  // 1. Organizations (Core Org Tree & Units)
  list: organizationsApi.list,
  getTree: organizationsApi.getTree,
  getStats: organizationsApi.getStats,
  getById: organizationsApi.getById,
  create: organizationsApi.create,
  update: organizationsApi.update,
  assessMoveImpact: organizationsApi.assessMoveImpact,
  moveUnit: organizationsApi.moveUnit,
  lockUnit: organizationsApi.lockUnit,
  unlockUnit: organizationsApi.unlockUnit,
  exportUnits: organizationsApi.exportUnits,
  downloadImportTemplate: organizationsApi.downloadImportTemplate,
  bulkImportUnits: organizationsApi.bulkImportUnits,
  remove: organizationsApi.remove,

  // 2. Fallback Users directory (when user lacks `organization-members.read`) & Manager pickers
  listUsersForOrg: (filter?: ListUsersFilter) => usersApi.listUsers(filter),

  // 3. Organization Members (`organization-members.*`)
  listMembers: (params?: {
    q?: string;
    organizationUnitId?: number;
    managerId?: number;
    status?: number;
    page?: number;
    limit?: number;
  }) =>
    fetchApi<OrganizationMemberItem[]>(
      API_ROUTES.ORGANIZATION_MEMBERS.LIST(buildMembersQuery(params)),
    ),

  getMemberDetail: (userId: number) =>
    fetchApi<OrganizationMemberDetail>(API_ROUTES.ORGANIZATION_MEMBERS.BY_USER_ID(userId)),

  transferMember: (userId: number, payload: TransferMemberPayload) =>
    fetchApi<OrganizationMemberItem>(API_ROUTES.ORGANIZATION_MEMBERS.TRANSFER(userId), {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  updateManagers: (userId: number, payload: UpdateMemberManagersPayload) =>
    fetchApi<OrganizationMemberItem>(API_ROUTES.ORGANIZATION_MEMBERS.MANAGERS(userId), {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),
};

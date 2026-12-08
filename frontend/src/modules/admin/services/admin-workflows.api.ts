import { fetchApi } from '@core/services/api';
import { API_ROUTES } from '../../../routes/index';
import { organizationsApi } from '../../organizations/services/organizations.api';
import { workflowsApi } from '../../workflows/services/workflows.api';
import type {
  CreateWorkflowDefinitionPayload,
  StartWorkflowInstancePayload,
  WorkflowDefinitionItem,
  WorkflowInstanceDetail,
  WorkflowInstanceItem,
  WorkflowSlaScanResult,
  WorkflowStateItem,
  WorkflowTransitionItem,
} from '../../workflows/types/workflows.types';

export type {
  CreateWorkflowDefinitionPayload,
  StartWorkflowInstancePayload,
  WorkflowDefinitionItem,
  WorkflowInstanceDetail,
  WorkflowInstanceItem,
  WorkflowSlaScanResult,
  WorkflowStateItem,
  WorkflowTransitionItem,
};

export interface ApprovalDelegationRuleItem {
  readonly id: number;
  readonly fromUserId: number;
  readonly toUserId: number;
  readonly effectiveFrom: string;
  readonly effectiveUntil: string;
  readonly workflowCodes: readonly string[];
  readonly entityTypes: readonly string[];
  readonly organizationUnitId: number | null;
  readonly reason: string | null;
  readonly isActive: boolean;
  readonly createdAt: string;
}

export interface CreateApprovalDelegationPayload {
  readonly fromUserId?: number;
  readonly toUserId: number;
  readonly effectiveFrom: string;
  readonly effectiveUntil: string;
  readonly workflowCodes?: string[];
  readonly entityTypes?: string[];
  readonly organizationUnitId?: number | null;
  readonly reason?: string | null;
}

export interface UpdateWorkflowDefinitionPayload {
  readonly name?: string;
  readonly description?: string | null;
  readonly targetEntityType?: string;
  readonly defaultSlaHours?: number;
  readonly warningBeforeMinutes?: number;
  readonly status?: number | string;
}

function toQueryString(params?: Record<string, string | number | boolean | undefined>): string {
  if (!params) return '';
  const searchParams = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== '') {
      searchParams.set(key, String(value));
    }
  }
  return searchParams.toString();
}

/** Facade API thống nhất cho phân hệ Quy trình & Phê duyệt (`/admin/workflows/*`). */
export const adminWorkflowsApi = {
  // Workflows
  listDefinitions: async (params?: {
    limit?: number;
    search?: string;
    status?: string;
  }): Promise<WorkflowDefinitionItem[]> => {
    const res = await workflowsApi.listDefinitions(toQueryString({ limit: 200, ...params }));
    return res.data;
  },

  getDefinitionById: (id: number) => workflowsApi.getDefinitionById(id),

  createDefinition: (payload: CreateWorkflowDefinitionPayload) =>
    workflowsApi.createDefinition(payload),

  updateDefinition: (id: number, payload: UpdateWorkflowDefinitionPayload) =>
    fetchApi<WorkflowDefinitionItem>(API_ROUTES.WORKFLOWS.DEFINITION_BY_ID(id), {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),

  createNewVersion: (id: number) => workflowsApi.createNewVersion(id),

  listInstances: async (params?: {
    limit?: number;
    search?: string;
    workflowCode?: string;
    status?: string;
    isOverdue?: boolean;
  }): Promise<WorkflowInstanceItem[]> => {
    const res = await workflowsApi.listInstances(toQueryString({ limit: 200, ...params }));
    return res.data;
  },

  getInstanceById: (id: number) => workflowsApi.getInstanceById(id),

  startInstance: (payload: StartWorkflowInstancePayload) => workflowsApi.startInstance(payload),

  executeTransition: (
    id: number,
    payload: { transitionCode: string; reason?: string | null },
  ) => workflowsApi.executeTransition(id, payload),

  cancelInstance: (id: number, payload: { reason: string; action?: 'CANCEL' | 'TERMINATE' }) =>
    workflowsApi.cancelInstance(id, payload),

  scanSlaOverdue: () => workflowsApi.scanSlaOverdue(),

  // Approvals & Delegations
  decideApproval: (
    instanceId: number,
    payload: { decision: 'APPROVED' | 'REJECTED' | 'RETURNED'; comment?: string | null },
  ) =>
    fetchApi<WorkflowInstanceDetail>(API_ROUTES.APPROVALS.INSTANCE_DECIDE(instanceId), {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  delegateApproval: (
    instanceId: number,
    payload: { toUserId: number; reason?: string | null },
  ) =>
    fetchApi<WorkflowInstanceDetail>(API_ROUTES.APPROVALS.INSTANCE_DELEGATE(instanceId), {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  listDelegations: (params?: { activeOnly?: boolean }) =>
    fetchApi<ApprovalDelegationRuleItem[]>(API_ROUTES.APPROVALS.DELEGATIONS(toQueryString(params))),

  createDelegation: (payload: CreateApprovalDelegationPayload) =>
    fetchApi<ApprovalDelegationRuleItem>(API_ROUTES.APPROVALS.DELEGATIONS(), {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  revokeDelegation: (id: number) =>
    fetchApi<{ revoked: true; id: number }>(API_ROUTES.APPROVALS.DELEGATION_REVOKE(id), {
      method: 'POST',
      body: JSON.stringify({}),
    }),

  listOrganizationUnits: () => organizationsApi.list(),
};

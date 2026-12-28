import { AuditLogService } from '@packages/security/index.js';
import {
  WORKFLOW_APPROVAL_DECISION,
  WORKFLOW_APPROVAL_MODE,
  WORKFLOW_DEFINITION_STATUS,
  WORKFLOW_INSTANCE_STATUS,
  WorkflowsService,
} from '@modules/workflows/index.js';
import { ApprovalsService } from '@modules/approvals/services/approvals.service.js';
import type { WorkflowDefinitionEntity } from '@modules/workflows/entities/workflow-definition.entity.js';
import type { WorkflowStateEntity } from '@modules/workflows/entities/workflow-state.entity.js';
import type { WorkflowTransitionEntity } from '@modules/workflows/entities/workflow-transition.entity.js';
import type { WorkflowInstanceEntity } from '@modules/workflows/entities/workflow-instance.entity.js';
import type { WorkflowApprovalStepEntity } from '@modules/approvals/entities/workflow-approval-step.entity.js';
import type { WorkflowHistoryEntity } from '@modules/workflows/entities/workflow-history.entity.js';
import { CommentsService } from '@modules/comments/services/comments.service.js';
import { createInMemoryCommentStorage } from '../../fixtures/in-memory-comments.fixture.js';

/** Ráp WorkflowsService và ApprovalsService với dữ liệu trong RAM giống NestJS làm, dùng cho test */
export const createInMemoryWorkflowsService = (transactionManager: unknown = null) => {
  const definitions = new Map<number, WorkflowDefinitionEntity>();
  const states = new Map<number, WorkflowStateEntity>();
  const transitions = new Map<number, WorkflowTransitionEntity>();
  const instances = new Map<number, WorkflowInstanceEntity>();
  const approvalSteps = new Map<number, WorkflowApprovalStepEntity>();
  const histories = new Map<number, WorkflowHistoryEntity>();

  let defSeq = 1;
  let stateSeq = 1;
  let transSeq = 1;
  let instSeq = 1;
  let stepSeq = 1;
  let histSeq = 1;

  const definitionRepo = {
    searchPaginated: async () => ({
      items: Array.from(definitions.values()),
      total: definitions.size,
    }),
    findById: async (id: number) => definitions.get(Number(id)) ?? null,
    findByIds: async (ids: readonly number[]) =>
      Array.from(definitions.values()).filter((d) => ids.includes(Number(d.id))),
    findByCodeAndVersion: async (code: string, version: number) =>
      Array.from(definitions.values()).find(
        (d) => d.code.toUpperCase() === code.toUpperCase() && d.version === version,
      ) ?? null,
    findLatestActiveByCode: async (code: string) =>
      Array.from(definitions.values())
        .filter(
          (d) =>
            d.code.toUpperCase() === code.toUpperCase() &&
            d.status === WORKFLOW_DEFINITION_STATUS.ACTIVE,
        )
        .sort((a, b) => b.version - a.version)[0] ?? null,
    findMaxVersionByCode: async (code: string) => {
      const matching = Array.from(definitions.values()).filter(
        (d) => d.code.toUpperCase() === code.toUpperCase(),
      );
      return matching.length > 0 ? Math.max(...matching.map((m) => m.version)) : 0;
    },
    saveEntity: async (data: Partial<WorkflowDefinitionEntity>) => {
      const id = data.id ? Number(data.id) : defSeq++;
      const entity = {
        id,
        code: data.code ?? 'WF',
        version: data.version ?? 1,
        name: data.name ?? 'Workflow',
        description: data.description ?? null,
        targetEntityType: data.targetEntityType ?? 'leave_request',
        defaultSlaHours: data.defaultSlaHours ?? 24,
        warningBeforeMinutes: data.warningBeforeMinutes ?? 60,
        isSystem: data.isSystem ?? false,
        status: data.status ?? WORKFLOW_DEFINITION_STATUS.ACTIVE,
        createdByUserId: data.createdByUserId ?? 1,
        createdAt: data.createdAt ?? new Date(),
        updatedAt: new Date(),
        deletedAt: null,
      } as WorkflowDefinitionEntity;
      definitions.set(id, entity);
      return entity;
    },
  };

  const stateRepo = {
    findByDefinitionIds: async (definitionIds: readonly number[]) =>
      Array.from(states.values())
        .filter((s) => definitionIds.includes(Number(s.workflowDefinitionId)))
        .sort((a, b) => a.sortOrder - b.sortOrder),
    replaceStatesForDefinition: async (
      definitionId: number,
      items: ReadonlyArray<{
        code: string;
        name: string;
        stateType: string;
        badgeTone?: string;
        slaHours?: number | null;
        approvalConfig?: unknown;
        sortOrder?: number;
      }>,
    ) => {
      for (const [k, v] of states.entries()) {
        if (Number(v.workflowDefinitionId) === Number(definitionId)) {
          states.delete(k);
        }
      }
      const created: WorkflowStateEntity[] = [];
      items.forEach((item, idx) => {
        const id = stateSeq++;
        const entity = {
          id,
          workflowDefinitionId: definitionId,
          code: item.code.toUpperCase(),
          name: item.name,
          stateType: item.stateType,
          badgeTone: item.badgeTone ?? 'neutral',
          slaHours: item.slaHours ?? null,
          approvalConfigJson: item.approvalConfig ? JSON.stringify(item.approvalConfig) : null,
          sortOrder: item.sortOrder ?? idx + 1,
          createdAt: new Date(),
          updatedAt: new Date(),
        } as WorkflowStateEntity;
        states.set(id, entity);
        created.push(entity);
      });
      return created;
    },
  };

  const transitionRepo = {
    findByDefinitionIds: async (definitionIds: readonly number[]) =>
      Array.from(transitions.values())
        .filter((t) => definitionIds.includes(Number(t.workflowDefinitionId)))
        .sort((a, b) => a.sortOrder - b.sortOrder),
    replaceTransitionsForDefinition: async (
      definitionId: number,
      items: ReadonlyArray<{
        code: string;
        name: string;
        fromStateCode: string;
        toStateCode: string;
        conditions?: unknown;
        actions?: unknown;
        sortOrder?: number;
      }>,
    ) => {
      for (const [k, v] of transitions.entries()) {
        if (Number(v.workflowDefinitionId) === Number(definitionId)) {
          transitions.delete(k);
        }
      }
      const created: WorkflowTransitionEntity[] = [];
      items.forEach((item, idx) => {
        const id = transSeq++;
        const entity = {
          id,
          workflowDefinitionId: definitionId,
          code: item.code.toUpperCase(),
          name: item.name,
          fromStateCode: item.fromStateCode.toUpperCase(),
          toStateCode: item.toStateCode.toUpperCase(),
          conditionsJson: JSON.stringify(item.conditions ?? {}),
          actionsJson: JSON.stringify(item.actions ?? []),
          sortOrder: item.sortOrder ?? idx + 1,
          createdAt: new Date(),
          updatedAt: new Date(),
        } as WorkflowTransitionEntity;
        transitions.set(id, entity);
        created.push(entity);
      });
      return created;
    },
  };

  const instanceRepo = {
    searchPaginated: async () => ({
      items: Array.from(instances.values()),
      total: instances.size,
    }),
    findById: async (id: number) => instances.get(Number(id)) ?? null,
    findByIdForUpdate: async (id: number) => instances.get(Number(id)) ?? null,
    findByEntity: async (entityType: string, entityId: string) =>
      Array.from(instances.values()).filter(
        (i) => i.entityType === entityType.toLowerCase() && i.entityId === entityId,
      ),
    findRunningInstancesWithDueDate: async () =>
      Array.from(instances.values()).filter(
        (i) => i.status === WORKFLOW_INSTANCE_STATUS.RUNNING && i.dueAt !== null,
      ),
    saveEntity: async (data: Partial<WorkflowInstanceEntity>) => {
      const id = data.id ? Number(data.id) : instSeq++;
      const entity = {
        id,
        workflowDefinitionId: data.workflowDefinitionId ?? 1,
        workflowCode: data.workflowCode ?? 'LEAVE_APPROVAL',
        workflowVersion: data.workflowVersion ?? 1,
        entityType: data.entityType ?? 'leave_request',
        entityId: data.entityId ?? '100',
        title: data.title ?? 'Đơn xin nghỉ phép',
        currentStateCode: data.currentStateCode ?? 'DRAFT',
        status: data.status ?? WORKFLOW_INSTANCE_STATUS.RUNNING,
        initiatorUserId: data.initiatorUserId ?? 10,
        organizationUnitId: data.organizationUnitId ?? 1,
        currentStepOrder: data.currentStepOrder ?? 1,
        dueAt: data.dueAt ?? null,
        warningSentAt: data.warningSentAt ?? null,
        overdueNotifiedAt: data.overdueNotifiedAt ?? null,
        isOverdue: data.isOverdue ?? false,
        contextDataJson: data.contextDataJson ?? '{}',
        cancelReason: data.cancelReason ?? null,
        cancelledByUserId: data.cancelledByUserId ?? null,
        completedAt: data.completedAt ?? null,
        createdAt: data.createdAt ?? new Date(),
        updatedAt: new Date(),
      } as WorkflowInstanceEntity;
      instances.set(id, entity);
      return entity;
    },
  };

  const approvalStepRepo = {
    findByInstanceId: async (instanceId: number) =>
      Array.from(approvalSteps.values())
        .filter((s) => Number(s.workflowInstanceId) === Number(instanceId))
        .sort((a, b) => a.stepOrder - b.stepOrder),
    findByInstanceIds: async (instanceIds: readonly number[]) =>
      Array.from(approvalSteps.values()).filter((s) =>
        instanceIds.includes(Number(s.workflowInstanceId)),
      ),
    createSteps: async (items: ReadonlyArray<Partial<WorkflowApprovalStepEntity>>) => {
      const created: WorkflowApprovalStepEntity[] = [];
      for (const item of items) {
        const id = stepSeq++;
        const entity = {
          id,
          workflowInstanceId: item.workflowInstanceId ?? 1,
          stateCode: item.stateCode ?? 'PENDING_MANAGER',
          stepOrder: item.stepOrder ?? 1,
          approvalMode: item.approvalMode ?? WORKFLOW_APPROVAL_MODE.SINGLE,
          approverUserId: item.approverUserId !== undefined ? item.approverUserId : 20,
          approverRoleCode: item.approverRoleCode ?? null,
          delegatedFromUserId: item.delegatedFromUserId ?? null,
          decision: item.decision ?? WORKFLOW_APPROVAL_DECISION.PENDING,
          comment: item.comment ?? null,
          decidedAt: item.decidedAt ?? null,
          decidedByUserId: item.decidedByUserId ?? null,
          createdAt: new Date(),
          updatedAt: new Date(),
        } as unknown as WorkflowApprovalStepEntity;
        approvalSteps.set(id, entity);
        created.push(entity);
      }
      return created;
    },
    saveEntity: async (step: WorkflowApprovalStepEntity) => {
      approvalSteps.set(Number(step.id), step);
      return step;
    },
  };

  const historyRepo = {
    saveTriggeredActions: async (id: number, triggeredActions: unknown) => {
      histories.get(id)!.triggeredActionsJson = JSON.stringify(triggeredActions);
    },
    findByInstanceId: async (instanceId: number) =>
      Array.from(histories.values())
        .filter((h) => Number(h.workflowInstanceId) === Number(instanceId))
        .sort((a, b) => Number(a.id) - Number(b.id)),
    findByInstanceIds: async (instanceIds: readonly number[]) =>
      Array.from(histories.values())
        .filter((h) => instanceIds.includes(Number(h.workflowInstanceId)))
        .sort((a, b) => Number(a.id) - Number(b.id)),
    recordHistory: async (data: {
      workflowInstanceId: number;
      transitionCode?: string | null;
      actionType: string;
      fromStateCode?: string | null;
      toStateCode: string;
      actorUserId?: number | null;
      reason?: string | null;
      triggeredActions?: unknown;
      metadata?: unknown;
    }) => {
      const id = histSeq++;
      const entity = {
        id,
        workflowInstanceId: data.workflowInstanceId,
        transitionCode: data.transitionCode ?? null,
        actionType: data.actionType,
        fromStateCode: data.fromStateCode ?? null,
        toStateCode: data.toStateCode,
        actorUserId: data.actorUserId ?? null,
        reason: data.reason ?? null,
        triggeredActionsJson: JSON.stringify(data.triggeredActions ?? []),
        metadataJson: data.metadata ? JSON.stringify(data.metadata) : null,
        createdAt: new Date(),
      } as WorkflowHistoryEntity;
      histories.set(id, entity);
      return entity;
    },
  };

  const usersPublicService = {
    findUsersByIds: async (ids: number[]) =>
      ids.map((id) => ({
        id,
        username: `user_${id}`,
        fullName: `Nhân sự #${id}`,
        email: `user${id}@enterprise.vn`,
      })),
    resolveApproverChain: async () => [
      {
        level: 1,
        approverUserId: 20,
        fullName: 'Quản lý trực tiếp #20',
        username: 'manager_20',
        email: 'manager20@enterprise.vn',
        source: 'DIRECT_MANAGER' as const,
      },
    ],
  };

  const dispatchedNotifications: Array<Record<string, unknown>> = [];
  const notificationsPublicService = {
    dispatch: async (input: Record<string, unknown>) => {
      dispatchedNotifications.push(input);
      return { id: dispatchedNotifications.length, recipientCount: 1 };
    },
  };

  const syncedFileUsages: Array<Record<string, unknown>> = [];
  const filesPublicService = {
    ensureActiveFilesExist: async (ids: readonly number[]) =>
      ids.map((fileId) => ({
        id: fileId,
        code: `FILE_${fileId}`,
        displayName: `Tài liệu đính kèm #${fileId}.pdf`,
        originalName: `attachment-${fileId}.pdf`,
        mimeType: 'application/pdf',
        extension: 'pdf',
        category: 4,
        categoryName: 'DOCUMENT',
        sizeBytes: 2048,
        sizeFormatted: '2 KB',
        status: 1,
        statusName: 'ACTIVE',
        visibility: 2,
        visibilityName: 'INTERNAL',
        usageCount: 1,
      })),
    syncEntityFileUsages: async (params: Record<string, unknown>) => {
      syncedFileUsages.push(params);
    },
  };

  const auditLogService = new AuditLogService();

  const commentStorage = createInMemoryCommentStorage();
  const commentsService = new CommentsService(
    commentStorage.commentRepository,
    commentStorage.historyRepository,
    commentStorage.transactionManager,
    usersPublicService as never,
    notificationsPublicService as never,
    filesPublicService as never,
    auditLogService,
  );

  const approvalsService = new ApprovalsService(
    { findAllRules: async () => [] } as never,
    null,
    approvalStepRepo as never,
  );

  const service = new WorkflowsService(
    definitionRepo as never,
    stateRepo as never,
    transitionRepo as never,
    instanceRepo as never,
    approvalsService,
    historyRepo as never,
    usersPublicService as never,
    notificationsPublicService as never,
    null,
    transactionManager as never,
    null,
    auditLogService,
    filesPublicService as never,
    null,
    commentsService,
  );

  return {
    service,
    approvalsService,
    commentsService,
    instances,
    instanceRepository: instanceRepo,
    approvalSteps,
    histories,
    usersPublicService,
    notificationsPublicService,
    dispatchedNotifications,
    syncedFileUsages,
    auditLogService,
  };
};

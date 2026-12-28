import {
  BadRequestAppException,
  ForbiddenAppException,
  NotFoundAppException,
} from '@packages/kernel/index.js';
import type { BaseMessagePublisherProvider } from '@packages/messaging/index.js';
import type { AuditLogService, UserIdentity } from '@packages/security/index.js';
import type { INotificationsPublicService } from '@modules/notifications/contracts/index.js';
import type { IUsersPublicService } from '@modules/users/contracts/index.js';
import {
  type StartWorkflowPublicInput,
  WORKFLOWS_AUDIT_META,
  WORKFLOW_APPROVAL_DECISION,
  WORKFLOW_APPROVAL_MODE,
  WORKFLOW_EVENTS,
  WORKFLOW_HISTORY_ACTION_TYPE,
  WORKFLOW_INSTANCE_STATUS,
  WORKFLOW_STATE_TYPE,
  type WorkflowInstanceDetailView,
} from '../contracts/index.js';
import type { IApprovalStepsPersistenceContract } from '@modules/approvals/index.js';
import type { WorkflowInstanceEntity } from '../entities/workflow-instance.entity.js';
import type { WorkflowStateEntity } from '../entities/workflow-state.entity.js';
import type { WorkflowDefinitionRepository } from '../repositories/workflow-definition.repository.js';
import type { WorkflowHistoryRepository } from '../repositories/workflow-history.repository.js';
import type { WorkflowInstanceRepository } from '../repositories/workflow-instance.repository.js';
import type { WorkflowStateRepository } from '../repositories/workflow-state.repository.js';
import type { WorkflowTransitionRepository } from '../repositories/workflow-transition.repository.js';
import type {
  CancelWorkflowInstanceRequest,
  DecideWorkflowApprovalRequest,
  DelegateWorkflowApprovalRequest,
  ExecuteWorkflowTransitionRequest,
} from '../requests/workflows.requests.js';
import { executeWorkflowTransitionActions } from './workflow-action-dispatcher.helper.js';
import {
  findActiveDelegationRuleForApprover,
  generateApprovalStepsForState,
  isDelegationScopeMatched,
} from './workflow-approver-resolver.helper.js';
import {
  evaluateTransitionConditions,
  isBlockedByPendingApproval,
  parseInstanceContextData,
  parseStateApprovalConfig,
  parseTransitionActions,
  resolveStateSlaDueDate,
} from './workflow-condition-evaluator.helper.js';
import { publishFinishedEvent, publishWorkflowEvent } from './workflow-events.helper.js';
import type { WorkflowApprovalDelegationRule } from '../types/workflows.types.js';

/** Việc gửi ra ngoài (thông báo, job, nhật ký) chỉ chạy sau khi dữ liệu đã lưu xong */
export type AfterCommitJobs = Array<() => Promise<void>>;

/** Mở hồ sơ quy trình cho một bản ghi, báo người duyệt nếu trạng thái đầu cần duyệt; không có mẫu đang dùng thì báo lỗi */
export async function executeStartWorkflowForEntity(params: {
  input: StartWorkflowPublicInput;
  actor?: UserIdentity | undefined;
  definitionRepository: WorkflowDefinitionRepository;
  stateRepository: WorkflowStateRepository;
  instanceRepository: WorkflowInstanceRepository;
  approvalStepRepository: IApprovalStepsPersistenceContract;
  historyRepository: WorkflowHistoryRepository;
  usersPublicService: IUsersPublicService | null;
  notificationsPublicService: INotificationsPublicService | null;
  messagePublisher: BaseMessagePublisherProvider | null;
  delegationRules?: readonly WorkflowApprovalDelegationRule[] | undefined;
  afterCommit: AfterCommitJobs;
}): Promise<number> {
  const {
    input,
    actor,
    definitionRepository,
    stateRepository,
    instanceRepository,
    approvalStepRepository,
    historyRepository,
    usersPublicService,
    notificationsPublicService,
    messagePublisher,
    delegationRules,
    afterCommit,
  } = params;

  const def = await definitionRepository.findLatestActiveByCode(input.workflowCode);
  if (!def) {
    throw new NotFoundAppException('workflows.activeDefinitionNotFound', {
      workflowCode: input.workflowCode,
    });
  }

  const states = await stateRepository.findByDefinitionIds([Number(def.id)]);
  const initialState = states.find((s) => s.stateType === WORKFLOW_STATE_TYPE.INITIAL) ?? states[0];
  if (!initialState) {
    throw new BadRequestAppException('workflows.noInitialStateConfigured', [
      { workflowCode: def.code },
    ]);
  }

  const initiatorUserId = input.initiatorUserId ?? actor?.id ?? null;
  const organizationUnitId = input.organizationUnitId ?? actor?.organizationUnitIds?.[0] ?? null;
  const dueAt = resolveStateSlaDueDate({
    targetState: initialState,
    defaultSlaHours: def.defaultSlaHours,
    dueHoursOverride: input.dueHoursOverride,
  });

  const savedInstance = await instanceRepository.saveEntity({
    workflowDefinitionId: Number(def.id),
    workflowCode: def.code,
    workflowVersion: Number(def.version),
    entityType: input.entityType.trim().toLowerCase(),
    entityId: input.entityId.trim(),
    title: input.title.trim(),
    currentStateCode: initialState.code,
    status: WORKFLOW_INSTANCE_STATUS.RUNNING,
    initiatorUserId,
    organizationUnitId,
    currentStepOrder: 1,
    dueAt,
    warningSentAt: null,
    overdueNotifiedAt: null,
    isOverdue: false,
    contextDataJson: input.contextData ? JSON.stringify(input.contextData) : '{}',
    cancelReason: null,
    cancelledByUserId: null,
    completedAt: null,
  });

  const instanceId = Number(savedInstance.id);
  const createdSteps = await generateApprovalStepsForState({
    workflowInstanceId: instanceId,
    targetState: initialState,
    initiatorUserId,
    approvalStepRepository,
    usersPublicService,
    delegationRules,
    scopeContext: {
      workflowCode: savedInstance.workflowCode,
      entityType: savedInstance.entityType,
      organizationUnitId: savedInstance.organizationUnitId ?? null,
    },
  });

  const history = await historyRepository.recordHistory({
    workflowInstanceId: instanceId,
    transitionCode: 'START',
    actionType: WORKFLOW_HISTORY_ACTION_TYPE.START,
    fromStateCode: null,
    toStateCode: initialState.code,
    actorUserId: initiatorUserId,
    reason: 'Khởi tạo quy trình xử lý cho bản ghi',
    metadata: {
      entityType: savedInstance.entityType,
      entityId: savedInstance.entityId,
    },
  });

  await publishWorkflowEvent({
    eventName: WORKFLOW_EVENTS.INSTANCE_STARTED,
    instance: savedInstance,
    actorId: initiatorUserId,
    afterCommit,
  });

  runActionsAfterCommit(afterCommit, historyRepository, Number(history.id), {
    instance: savedInstance,
    fromStateCode: null,
    toStateCode: initialState.code,
    transitionCode: 'START',
    actions: [
      { type: 'RECORD_HISTORY' },
      ...(createdSteps.length > 0
        ? [{ type: 'NOTIFY' as const, notifyTargets: ['NEXT_APPROVERS' as const] }]
        : []),
    ],
    nextApprovalSteps: createdSteps,
    actorId: initiatorUserId,
    reason: 'Khởi tạo quy trình xử lý cho bản ghi',
    notificationsPublicService,
    messagePublisher,
  });

  return instanceId;
}

/** Chuyển hồ sơ sang trạng thái khác, tính lại hạn, tạo bước duyệt mới; không đủ điều kiện thì báo lỗi */
export async function executeWorkflowStateTransition(params: {
  id: number;
  dto: ExecuteWorkflowTransitionRequest;
  actor?: UserIdentity | undefined;
  definitionRepository: WorkflowDefinitionRepository;
  stateRepository: WorkflowStateRepository;
  transitionRepository: WorkflowTransitionRepository;
  instanceRepository: WorkflowInstanceRepository;
  approvalStepRepository: IApprovalStepsPersistenceContract;
  historyRepository: WorkflowHistoryRepository;
  usersPublicService: IUsersPublicService | null;
  notificationsPublicService: INotificationsPublicService | null;
  messagePublisher: BaseMessagePublisherProvider | null;
  delegationRules?: readonly WorkflowApprovalDelegationRule[] | undefined;
  afterCommit: AfterCommitJobs;
}): Promise<void> {
  const {
    id,
    dto,
    actor,
    definitionRepository,
    stateRepository,
    transitionRepository,
    instanceRepository,
    approvalStepRepository,
    historyRepository,
    usersPublicService,
    notificationsPublicService,
    messagePublisher,
    delegationRules,
    afterCommit,
  } = params;

  const instance = await instanceRepository.findByIdForUpdate(id);
  if (!instance) {
    throw new NotFoundAppException('workflows.instanceNotFound', { id });
  }
  if (instance.status !== WORKFLOW_INSTANCE_STATUS.RUNNING) {
    throw new BadRequestAppException('workflows.instanceNotRunning', [
      { id, status: instance.status },
    ]);
  }

  const defId = Number(instance.workflowDefinitionId);
  const [def, states, transitions, currentSteps] = await Promise.all([
    definitionRepository.findById(defId),
    stateRepository.findByDefinitionIds([defId]),
    transitionRepository.findByDefinitionIds([defId]),
    approvalStepRepository.findByInstanceId(Number(instance.id)),
  ]);

  const requestedCode = dto.transitionCode.trim().toUpperCase();
  const transition = transitions.find(
    (t) =>
      t.code.toUpperCase() === requestedCode &&
      t.fromStateCode.toUpperCase() === instance.currentStateCode.toUpperCase(),
  );
  if (!transition) {
    throw new BadRequestAppException('workflows.invalidTransitionFromCurrentState', [
      {
        currentStateCode: instance.currentStateCode,
        transitionCode: requestedCode,
      },
    ]);
  }

  const toStateCode = transition.toStateCode.toUpperCase();
  const targetState = states.find((s) => s.code.toUpperCase() === toStateCode);
  if (isBlockedByPendingApproval({ instance, targetState, approvalSteps: currentSteps, actor })) {
    throw new BadRequestAppException('workflows.approvalStillPending', [
      { id, currentStateCode: instance.currentStateCode, transitionCode: transition.code },
    ]);
  }

  const mergedContextData = {
    ...parseInstanceContextData(instance.contextDataJson),
    ...(dto.contextDataPatch ?? {}),
  };

  const evalResult = evaluateTransitionConditions({
    transition,
    instance,
    contextData: mergedContextData,
    approvalSteps: currentSteps,
    actor,
    reason: dto.reason,
    checkReasonProvided: true,
  });
  if (!evalResult.allowed) {
    throw new BadRequestAppException('workflows.transitionConditionNotMet', [
      {
        transitionCode: transition.code,
        blockedReasons: evalResult.blockedReasons,
      },
    ]);
  }

  const fromStateCode = instance.currentStateCode;

  instance.currentStateCode = toStateCode;
  instance.contextDataJson = JSON.stringify(mergedContextData);
  instance.currentStepOrder = 1;

  if (targetState?.stateType === WORKFLOW_STATE_TYPE.FINAL_APPROVED) {
    instance.status = WORKFLOW_INSTANCE_STATUS.COMPLETED;
    instance.completedAt = new Date();
    instance.dueAt = null;
    instance.isOverdue = false;
  } else if (targetState?.stateType === WORKFLOW_STATE_TYPE.FINAL_REJECTED) {
    instance.status = WORKFLOW_INSTANCE_STATUS.REJECTED;
    instance.completedAt = new Date();
    instance.dueAt = null;
    instance.isOverdue = false;
  } else if (targetState?.stateType === WORKFLOW_STATE_TYPE.CANCELLED) {
    instance.status = WORKFLOW_INSTANCE_STATUS.CANCELLED;
    instance.completedAt = new Date();
    instance.dueAt = null;
    instance.isOverdue = false;
  } else {
    instance.dueAt = resolveStateSlaDueDate({
      targetState,
      defaultSlaHours: def?.defaultSlaHours ?? 24,
    });
    instance.warningSentAt = null;
    instance.overdueNotifiedAt = null;
    instance.isOverdue = false;
  }

  await instanceRepository.saveEntity(instance);

  const nextApprovalSteps = await generateApprovalStepsForState({
    workflowInstanceId: Number(instance.id),
    targetState,
    initiatorUserId: instance.initiatorUserId ?? null,
    approvalStepRepository,
    usersPublicService,
    delegationRules,
    scopeContext: {
      workflowCode: instance.workflowCode,
      entityType: instance.entityType,
      organizationUnitId: instance.organizationUnitId ?? null,
    },
  });

  const configuredActions = parseTransitionActions(transition.actionsJson);
  const history = await historyRepository.recordHistory({
    workflowInstanceId: Number(instance.id),
    transitionCode: transition.code,
    actionType: WORKFLOW_HISTORY_ACTION_TYPE.TRANSITION,
    fromStateCode,
    toStateCode,
    actorUserId: actor?.id ?? null,
    reason: dto.reason ?? null,
  });

  const eventInfo = {
    instance,
    actorId: actor?.id ?? null,
    afterCommit,
  };
  await publishWorkflowEvent({
    ...eventInfo,
    eventName: WORKFLOW_EVENTS.STATE_TRANSITIONED,
    details: { fromStateCode, transitionCode: transition.code },
  });
  await publishFinishedEvent(eventInfo);

  runActionsAfterCommit(afterCommit, historyRepository, Number(history.id), {
    instance,
    fromStateCode,
    toStateCode,
    transitionCode: transition.code,
    actions: configuredActions.length > 0 ? configuredActions : [{ type: 'RECORD_HISTORY' }],
    nextApprovalSteps,
    actorId: actor?.id ?? null,
    reason: dto.reason ?? null,
    notificationsPublicService,
    messagePublisher,
  });
}

/** Sau khi lưu xong: chạy việc kèm theo rồi ghi kết quả vào dòng lịch sử */
function runActionsAfterCommit(
  afterCommit: AfterCommitJobs,
  historyRepository: WorkflowHistoryRepository,
  historyId: number,
  actionParams: Parameters<typeof executeWorkflowTransitionActions>[0],
): void {
  afterCommit.push(async () => {
    const triggeredActions = await executeWorkflowTransitionActions(actionParams);
    await historyRepository.saveTriggeredActions(historyId, triggeredActions);
  });
}

/** Các lựa chọn thêm khi duyệt, gửi từ màn hình phê duyệt */
type DecideApprovalDto = DecideWorkflowApprovalRequest & {
  stepId?: number | undefined;
  returnToStateCode?: string | undefined;
  contextDataPatch?: Record<string, unknown> | undefined;
};

/** Chỉ cho trả lại về bước khởi tạo hoặc bước hồ sơ đã đi qua, không cho nhảy tới bước mới */
async function assertCanReturnToState(params: {
  stateCode: string;
  currentStateCode: string;
  instanceId: number;
  states: readonly WorkflowStateEntity[];
  historyRepository: WorkflowHistoryRepository;
}): Promise<void> {
  const { stateCode, currentStateCode, instanceId, states, historyRepository } = params;
  const target = states.find((s) => s.code.toUpperCase() === stateCode);
  const histories = await historyRepository.findByInstanceId(instanceId);
  const visitedCodes = new Set(histories.map((h) => h.fromStateCode?.toUpperCase()));
  const isAllowed =
    target !== undefined &&
    stateCode !== currentStateCode.toUpperCase() &&
    (target.stateType === WORKFLOW_STATE_TYPE.INITIAL ||
      (target.stateType === WORKFLOW_STATE_TYPE.INTERMEDIATE && visitedCodes.has(stateCode)));
  if (!isAllowed) {
    throw new BadRequestAppException('workflows.invalidReturnState', [{ stateCode }]);
  }
}

/** Đưa hồ sơ về một bước trước, tạo lại người duyệt cho bước đó và ghi lịch sử */
async function returnInstanceToState(params: {
  instance: WorkflowInstanceEntity;
  stateCode: string;
  states: readonly WorkflowStateEntity[];
  actorId: number | null;
  reason: string;
  instanceRepository: WorkflowInstanceRepository;
  approvalStepRepository: IApprovalStepsPersistenceContract;
  historyRepository: WorkflowHistoryRepository;
  usersPublicService: IUsersPublicService | null;
  delegationRules?: readonly WorkflowApprovalDelegationRule[] | undefined;
  afterCommit: AfterCommitJobs;
}): Promise<void> {
  const { instance, stateCode, states, actorId, reason } = params;
  const fromStateCode = instance.currentStateCode;
  instance.currentStateCode = stateCode;
  instance.currentStepOrder = 1;
  instance.warningSentAt = null;
  instance.overdueNotifiedAt = null;
  instance.isOverdue = false;
  await params.instanceRepository.saveEntity(instance);

  await generateApprovalStepsForState({
    workflowInstanceId: Number(instance.id),
    targetState: states.find((s) => s.code.toUpperCase() === stateCode),
    initiatorUserId: instance.initiatorUserId ?? null,
    approvalStepRepository: params.approvalStepRepository,
    usersPublicService: params.usersPublicService,
    delegationRules: params.delegationRules,
    scopeContext: {
      workflowCode: instance.workflowCode,
      entityType: instance.entityType,
      organizationUnitId: instance.organizationUnitId ?? null,
    },
  });

  await params.historyRepository.recordHistory({
    workflowInstanceId: Number(instance.id),
    transitionCode: 'RETURN',
    actionType: WORKFLOW_HISTORY_ACTION_TYPE.TRANSITION,
    fromStateCode,
    toStateCode: stateCode,
    actorUserId: actorId,
    reason,
  });

  await publishWorkflowEvent({
    eventName: WORKFLOW_EVENTS.STATE_TRANSITIONED,
    instance,
    actorId,
    details: { fromStateCode, transitionCode: 'RETURN' },
    afterCommit: params.afterCommit,
  });
}

/** Lưu quyết định duyệt, từ chối hoặc trả lại; hết bước chờ duyệt thì tự chuyển trạng thái hồ sơ */
export async function executeDecideWorkflowApproval(params: {
  id: number;
  dto: DecideApprovalDto;
  actor?: UserIdentity | undefined;
  stateRepository: WorkflowStateRepository;
  transitionRepository: WorkflowTransitionRepository;
  instanceRepository: WorkflowInstanceRepository;
  approvalStepRepository: IApprovalStepsPersistenceContract;
  historyRepository: WorkflowHistoryRepository;
  usersPublicService: IUsersPublicService | null;
  notificationsPublicService: INotificationsPublicService | null;
  delegationRules?: readonly WorkflowApprovalDelegationRule[] | undefined;
  afterCommit: AfterCommitJobs;
  executeTransition: (
    id: number,
    dto: ExecuteWorkflowTransitionRequest,
    actor?: UserIdentity,
  ) => Promise<void>;
}): Promise<void> {
  const {
    id,
    dto,
    actor,
    stateRepository,
    transitionRepository,
    instanceRepository,
    approvalStepRepository,
    historyRepository,
    usersPublicService,
    notificationsPublicService,
    delegationRules,
    afterCommit,
    executeTransition,
  } = params;

  // Không có tác vụ hệ thống nào tự duyệt thay người, nên thiếu người quyết định là lỗi của nơi gọi
  if (!actor) {
    throw new ForbiddenAppException('workflows.decisionActorRequired', [{ id }]);
  }

  if (
    (dto.decision === 'REJECTED' || dto.decision === 'RETURNED') &&
    (!dto.comment || !dto.comment.trim())
  ) {
    throw new BadRequestAppException('workflows.approvalReasonRequired', [
      { decision: dto.decision },
    ]);
  }

  const instance = await instanceRepository.findByIdForUpdate(id);
  if (!instance) {
    throw new NotFoundAppException('workflows.instanceNotFound', { id });
  }
  if (instance.status !== WORKFLOW_INSTANCE_STATUS.RUNNING) {
    throw new BadRequestAppException('workflows.instanceNotRunning', [{ id }]);
  }

  const defId = Number(instance.workflowDefinitionId);
  const [states, transitions, steps] = await Promise.all([
    stateRepository.findByDefinitionIds([defId]),
    transitionRepository.findByDefinitionIds([defId]),
    approvalStepRepository.findByInstanceId(Number(instance.id)),
  ]);

  const currentState = states.find(
    (s) => s.code.toUpperCase() === instance.currentStateCode.toUpperCase(),
  );
  const approvalConfig = parseStateApprovalConfig(currentState?.approvalConfigJson);

  const pendingForState = steps.filter(
    (s) =>
      s.stateCode.toUpperCase() === instance.currentStateCode.toUpperCase() &&
      s.decision === WORKFLOW_APPROVAL_DECISION.PENDING,
  );

  // Không có bước nào đang chờ duyệt (ví dụ hồ sơ còn nháp) thì không cho quyết định
  if (pendingForState.length === 0) {
    throw new BadRequestAppException('workflows.noPendingApprovalStepToDecide', [{ id }]);
  }

  const requestedReturnCode =
    dto.decision === 'RETURNED' ? dto.returnToStateCode?.trim().toUpperCase() : undefined;
  if (requestedReturnCode) {
    await assertCanReturnToState({
      stateCode: requestedReturnCode,
      currentStateCode: instance.currentStateCode,
      instanceId: Number(instance.id),
      states,
      historyRepository,
    });
  }

  const actorId = actor.id;
  const userRoles = new Set((actor.roles ?? []).map((r) => r.trim().toLowerCase()));
  const isSuperOrAdmin = userRoles.has('super_admin') || userRoles.has('admin');

  const scopeContext = {
    workflowCode: instance.workflowCode,
    entityType: instance.entityType,
    organizationUnitId: instance.organizationUnitId ?? null,
  };

  // 9.4.3: Chỉ mở bước có stepOrder hiện tại (bước sau chỉ mở khi bước trước hoàn thành)
  const minStepOrder = Math.min(...pendingForState.map((s) => Number(s.stepOrder ?? 1)));
  const activeStepOrder = pendingForState.some(
    (s) => Number(s.stepOrder ?? 1) === Number(instance.currentStepOrder ?? 1),
  )
    ? Number(instance.currentStepOrder ?? 1)
    : minStepOrder;

  const openSteps = pendingForState.filter((s) => Number(s.stepOrder ?? 1) === activeStepOrder);

  // Người duyệt chỉ định đúng một bước thì chỉ xét bước đó
  const selectableSteps = dto.stepId
    ? openSteps.filter((s) => Number(s.id) === dto.stepId)
    : openSteps;

  let delegatedFromId: number | null = null;

  // 1. Khớp trực tiếp theo approverUserId
  let matchingStep = selectableSteps.find(
    (s) =>
      s.approverUserId !== null &&
      s.approverUserId !== undefined &&
      Number(s.approverUserId) === Number(actorId),
  );

  // 2. Khớp theo cấu hình ủy quyền có thời gian & phạm vi (9.4.7)
  if (!matchingStep && delegationRules && delegationRules.length > 0) {
    matchingStep = selectableSteps.find((s) => {
      if (s.approverUserId === null || s.approverUserId === undefined) return false;
      const rule = findActiveDelegationRuleForApprover({
        approverUserId: Number(s.approverUserId),
        delegationRules,
        scopeContext,
      });
      if (rule && Number(rule.toUserId) === Number(actorId)) {
        delegatedFromId = Number(s.approverUserId);
        return true;
      }
      return false;
    });
  }

  // 3. Khớp theo vai trò approverRoleCode (9.4.2)
  if (!matchingStep) {
    matchingStep = selectableSteps.find(
      (s) =>
        Boolean(s.approverRoleCode?.trim()) &&
        userRoles.has(s.approverRoleCode!.trim().toLowerCase()),
    );
  }

  // 4. Cho phép Admin/SuperAdmin
  if (!matchingStep && isSuperOrAdmin) {
    matchingStep = selectableSteps[0];
  }

  if (!matchingStep) {
    throw new ForbiddenAppException('workflows.notAssignedApproverForStep', [
      {
        currentStateCode: instance.currentStateCode,
        currentStepOrder: activeStepOrder,
        actorUserId: actorId,
      },
    ]);
  }

  if (delegatedFromId !== null) {
    matchingStep.delegatedFromUserId = delegatedFromId;
    matchingStep.approverUserId = actorId;
  }

  matchingStep.decision = dto.decision;
  matchingStep.comment = dto.comment?.trim() || null;
  matchingStep.decidedAt = new Date();
  matchingStep.decidedByUserId = actorId;
  await approvalStepRepository.saveEntity(matchingStep);

  // 9.4.4: Phê duyệt song song (ANY / QUORUM / minApprovals / ALL)
  if (dto.decision === WORKFLOW_APPROVAL_DECISION.APPROVED) {
    const mode = matchingStep.approvalMode ?? approvalConfig?.mode ?? WORKFLOW_APPROVAL_MODE.SINGLE;
    const configuredMinApprovals =
      approvalConfig?.minApprovals !== undefined &&
      approvalConfig?.minApprovals !== null &&
      Number(approvalConfig.minApprovals) > 0
        ? Number(approvalConfig.minApprovals)
        : null;

    const requiredApprovalsForOrder =
      mode === WORKFLOW_APPROVAL_MODE.ANY
        ? 1
        : mode === WORKFLOW_APPROVAL_MODE.QUORUM || configuredMinApprovals !== null
          ? (configuredMinApprovals ?? 1)
          : null;

    if (requiredApprovalsForOrder !== null) {
      const stepsInSameOrder = steps.filter(
        (s) =>
          s.stateCode.toUpperCase() === instance.currentStateCode.toUpperCase() &&
          Number(s.stepOrder ?? 1) === activeStepOrder,
      );
      const approvedCount = stepsInSameOrder.filter(
        (s) => s.id === matchingStep!.id || s.decision === WORKFLOW_APPROVAL_DECISION.APPROVED,
      ).length;

      if (approvedCount >= requiredApprovalsForOrder) {
        for (const other of openSteps) {
          if (
            other.id !== matchingStep.id &&
            other.decision === WORKFLOW_APPROVAL_DECISION.PENDING
          ) {
            other.decision = WORKFLOW_APPROVAL_DECISION.SKIPPED;
            other.decidedAt = new Date();
            await approvalStepRepository.saveEntity(other);
          }
        }
      }
    }
  } else if (
    dto.decision === WORKFLOW_APPROVAL_DECISION.REJECTED ||
    dto.decision === WORKFLOW_APPROVAL_DECISION.RETURNED
  ) {
    // 9.4.5 & 9.4.6: Khi từ chối hoặc trả lại bước trước, hủy (SKIPPED) toàn bộ các bước PENDING còn lại của state này
    for (const other of pendingForState) {
      if (other.id !== matchingStep.id && other.decision === WORKFLOW_APPROVAL_DECISION.PENDING) {
        other.decision = WORKFLOW_APPROVAL_DECISION.SKIPPED;
        other.decidedAt = new Date();
        await approvalStepRepository.saveEntity(other);
      }
    }
  }

  if (dto.contextDataPatch) {
    instance.contextDataJson = JSON.stringify({
      ...parseInstanceContextData(instance.contextDataJson),
      ...dto.contextDataPatch,
    });
    await instanceRepository.saveEntity(instance);
  }

  const historyAction =
    dto.decision === 'APPROVED'
      ? WORKFLOW_HISTORY_ACTION_TYPE.APPROVE
      : dto.decision === 'REJECTED'
        ? WORKFLOW_HISTORY_ACTION_TYPE.REJECT
        : WORKFLOW_HISTORY_ACTION_TYPE.RETURN;

  const trimmedReason = dto.comment?.trim() || `Quyết định phê duyệt: ${dto.decision}`;

  const decisionHistory = await historyRepository.recordHistory({
    workflowInstanceId: Number(instance.id),
    transitionCode: dto.decision,
    actionType: historyAction,
    fromStateCode: instance.currentStateCode,
    toStateCode: instance.currentStateCode,
    actorUserId: actorId,
    reason: trimmedReason,
  });

  await publishWorkflowEvent({
    eventName: WORKFLOW_EVENTS.APPROVAL_DECIDED,
    instance,
    actorId,
    details: { decision: dto.decision },
    afterCommit,
  });

  const refreshedSteps = await approvalStepRepository.findByInstanceId(Number(instance.id));
  const remainingPending = refreshedSteps.filter(
    (s) =>
      s.stateCode.toUpperCase() === instance.currentStateCode.toUpperCase() &&
      s.decision === WORKFLOW_APPROVAL_DECISION.PENDING,
  );

  if (dto.decision === 'REJECTED' || dto.decision === 'RETURNED' || remainingPending.length === 0) {
    const returnParams = {
      instance,
      states,
      actorId,
      reason: trimmedReason,
      instanceRepository,
      approvalStepRepository,
      historyRepository,
      usersPublicService,
      delegationRules,
      afterCommit,
    };
    if (requestedReturnCode) {
      await returnInstanceToState({ ...returnParams, stateCode: requestedReturnCode });
      return;
    }

    const candidateCode =
      dto.transitionCodeOverride ??
      (dto.decision === 'APPROVED'
        ? (approvalConfig?.autoTransitionOnApprove ?? 'APPROVE')
        : dto.decision === 'REJECTED'
          ? (approvalConfig?.autoTransitionOnReject ?? 'REJECT')
          : (approvalConfig?.autoTransitionOnReturn ?? 'RETURN'));

    const hasMatchingTransition = transitions.some(
      (t) =>
        t.fromStateCode.toUpperCase() === instance.currentStateCode.toUpperCase() &&
        t.code.toUpperCase() === candidateCode.toUpperCase(),
    );

    if (hasMatchingTransition) {
      await executeTransition(
        Number(instance.id),
        {
          transitionCode: candidateCode,
          reason: trimmedReason,
        },
        actor,
      );
      return;
    }

    // 9.4.6 Fallback: Nếu quyết định là RETURNED nhưng quy trình chưa khai báo transition RETURN tường minh,
    // tự động trả về trạng thái returnToStateCode hoặc trạng thái INITIAL (DRAFT) cho người tạo chỉnh sửa
    if (dto.decision === 'RETURNED') {
      const initialState =
        states.find((s) => s.stateType === WORKFLOW_STATE_TYPE.INITIAL) ?? states[0];
      const fallbackReturnStateCode = (
        approvalConfig?.returnToStateCode?.trim() ||
        initialState?.code ||
        'DRAFT'
      ).toUpperCase();
      await returnInstanceToState({ ...returnParams, stateCode: fallbackReturnStateCode });
    }
  } else {
    const nextStepOrder = Math.min(...remainingPending.map((s) => Number(s.stepOrder)));
    const hasMovedToNextStep = nextStepOrder !== Number(instance.currentStepOrder);
    instance.currentStepOrder = nextStepOrder;
    await instanceRepository.saveEntity(instance);

    // Vừa sang lượt người duyệt kế tiếp thì báo cho họ; duyệt song song cùng lượt thì họ đã được báo từ đầu
    if (hasMovedToNextStep) {
      runActionsAfterCommit(afterCommit, historyRepository, Number(decisionHistory.id), {
        instance,
        fromStateCode: instance.currentStateCode,
        toStateCode: instance.currentStateCode,
        transitionCode: dto.decision,
        actions: [
          {
            type: 'NOTIFY',
            notifyTargets: ['NEXT_APPROVERS'],
            content: `Hồ sơ "${instance.title}" đã qua lượt duyệt trước và đang chờ bạn duyệt.`,
          },
        ],
        nextApprovalSteps: remainingPending,
        actorId,
        reason: trimmedReason,
        notificationsPublicService,
        messagePublisher: null,
      });
    }
  }
}

/** Giao bước đang chờ duyệt cho người khác; chỉ người duyệt bước đó hoặc quản trị viên làm được */
export async function executeDelegateWorkflowApproval(params: {
  id: number;
  dto: DelegateWorkflowApprovalRequest;
  actor?: UserIdentity | undefined;
  instanceRepository: WorkflowInstanceRepository;
  approvalStepRepository: IApprovalStepsPersistenceContract;
  historyRepository: WorkflowHistoryRepository;
  getInstanceById: (id: number, actor?: UserIdentity) => Promise<WorkflowInstanceDetailView>;
}): Promise<WorkflowInstanceDetailView> {
  const {
    id,
    dto,
    actor,
    instanceRepository,
    approvalStepRepository,
    historyRepository,
    getInstanceById,
  } = params;

  // Thiếu người giao thì không biết họ có quyền giao bước này không, nên từ chối
  if (!actor) {
    throw new ForbiddenAppException('workflows.decisionActorRequired', [{ id }]);
  }

  const instance = await instanceRepository.findById(id);
  if (!instance) {
    throw new NotFoundAppException('workflows.instanceNotFound', { id });
  }
  if (instance.status !== WORKFLOW_INSTANCE_STATUS.RUNNING) {
    throw new BadRequestAppException('workflows.instanceNotRunning', [{ id }]);
  }

  // 9.4.7: Kiểm tra thời gian hiệu lực nếu có truyền effectiveFrom / effectiveUntil
  const nowMs = Date.now();
  if (dto.effectiveFrom || dto.effectiveUntil) {
    const fromMs = dto.effectiveFrom ? new Date(dto.effectiveFrom).getTime() : nowMs;
    const untilMs = dto.effectiveUntil
      ? new Date(dto.effectiveUntil).getTime()
      : nowMs + 365 * 24 * 3600_000;
    if (Number.isNaN(fromMs) || Number.isNaN(untilMs) || fromMs >= untilMs || nowMs > untilMs) {
      throw new BadRequestAppException('workflows.invalidDelegationTimeRange', [
        { effectiveFrom: dto.effectiveFrom ?? null, effectiveUntil: dto.effectiveUntil ?? null },
      ]);
    }
  }

  // 9.4.7: Kiểm tra phạm vi ủy quyền (workflowCodes, entityTypes, organizationUnitId)
  if (
    !isDelegationScopeMatched(
      {
        workflowCodes: dto.workflowCodes,
        entityTypes: dto.entityTypes,
        organizationUnitId: dto.organizationUnitId,
      },
      {
        workflowCode: instance.workflowCode,
        entityType: instance.entityType,
        organizationUnitId: instance.organizationUnitId ?? null,
      },
    )
  ) {
    throw new BadRequestAppException('workflows.delegationScopeMismatch', [
      {
        workflowCode: instance.workflowCode,
        entityType: instance.entityType,
        organizationUnitId: instance.organizationUnitId ?? null,
      },
    ]);
  }

  const steps = await approvalStepRepository.findByInstanceId(Number(instance.id));
  const pendingForState = steps.filter(
    (s) =>
      s.stateCode.toUpperCase() === instance.currentStateCode.toUpperCase() &&
      s.decision === WORKFLOW_APPROVAL_DECISION.PENDING,
  );
  if (pendingForState.length === 0) {
    throw new BadRequestAppException('workflows.noPendingApprovalStepToDelegate', [{ id }]);
  }

  const minStepOrder = Math.min(...pendingForState.map((s) => Number(s.stepOrder ?? 1)));
  const activeStepOrder = pendingForState.some(
    (s) => Number(s.stepOrder ?? 1) === Number(instance.currentStepOrder ?? 1),
  )
    ? Number(instance.currentStepOrder ?? 1)
    : minStepOrder;
  const openSteps = pendingForState.filter((s) => Number(s.stepOrder ?? 1) === activeStepOrder);

  const actorId = actor.id;
  const userRoles = new Set((actor.roles ?? []).map((r) => r.trim().toLowerCase()));
  const isSuperOrAdmin = userRoles.has('super_admin') || userRoles.has('admin');

  const pendingStep =
    openSteps.find(
      (s) =>
        s.approverUserId !== null &&
        s.approverUserId !== undefined &&
        Number(s.approverUserId) === Number(actorId),
    ) ??
    openSteps.find(
      (s) =>
        Boolean(s.approverRoleCode?.trim()) &&
        userRoles.has(s.approverRoleCode!.trim().toLowerCase()),
    ) ??
    (isSuperOrAdmin ? openSteps[0] : undefined);

  if (!pendingStep) {
    throw new ForbiddenAppException('workflows.notAssignedApproverForStep', [
      { id, actorUserId: actorId },
    ]);
  }

  pendingStep.delegatedFromUserId = pendingStep.approverUserId ?? actorId;
  pendingStep.approverUserId = dto.toUserId;
  await approvalStepRepository.saveEntity(pendingStep);

  await historyRepository.recordHistory({
    workflowInstanceId: Number(instance.id),
    transitionCode: 'DELEGATE',
    actionType: WORKFLOW_HISTORY_ACTION_TYPE.DELEGATE,
    fromStateCode: instance.currentStateCode,
    toStateCode: instance.currentStateCode,
    actorUserId: actorId,
    reason: dto.reason.trim(),
    metadata: {
      delegatedToUserId: dto.toUserId,
      delegatedFromUserId: pendingStep.delegatedFromUserId,
      ...(dto.effectiveFrom ? { effectiveFrom: dto.effectiveFrom } : {}),
      ...(dto.effectiveUntil ? { effectiveUntil: dto.effectiveUntil } : {}),
      ...(dto.workflowCodes ? { workflowCodes: dto.workflowCodes } : {}),
      ...(dto.entityTypes ? { entityTypes: dto.entityTypes } : {}),
      ...(dto.organizationUnitId !== undefined
        ? { organizationUnitId: dto.organizationUnitId }
        : {}),
    },
  });

  return getInstanceById(Number(instance.id), actor);
}

/** Hủy hồ sơ đang chạy và các bước chờ duyệt; chỉ người khởi tạo hoặc người có quyền hủy làm được */
export async function executeCancelWorkflowInstance(params: {
  id: number;
  dto: CancelWorkflowInstanceRequest;
  actor?: UserIdentity | undefined;
  instanceRepository: WorkflowInstanceRepository;
  approvalStepRepository: IApprovalStepsPersistenceContract;
  historyRepository: WorkflowHistoryRepository;
  auditLogService: AuditLogService | null;
  afterCommit: AfterCommitJobs;
}): Promise<void> {
  const {
    id,
    dto,
    actor,
    instanceRepository,
    approvalStepRepository,
    historyRepository,
    auditLogService,
    afterCommit,
  } = params;

  const instance = await instanceRepository.findByIdForUpdate(id);
  if (!instance) {
    throw new NotFoundAppException('workflows.instanceNotFound', { id });
  }
  if (instance.status !== WORKFLOW_INSTANCE_STATUS.RUNNING) {
    throw new BadRequestAppException('workflows.instanceAlreadyFinished', [
      { id, status: instance.status },
    ]);
  }

  if (actor) {
    const hasCancelPerm =
      actor.permissions?.includes('workflows.cancel') ||
      actor.permissions?.includes('workflows.manage') ||
      actor.roles?.includes('super_admin') ||
      actor.roles?.includes('admin');
    const isInitiator =
      instance.initiatorUserId !== null && Number(instance.initiatorUserId) === Number(actor.id);
    if (!hasCancelPerm && !isInitiator) {
      throw new ForbiddenAppException('workflows.cancelPermissionDenied', [{ id }]);
    }
  }

  const fromStateCode = instance.currentStateCode;
  instance.currentStateCode = 'CANCELLED';
  instance.status = WORKFLOW_INSTANCE_STATUS.CANCELLED;
  instance.cancelReason = dto.reason.trim();
  instance.cancelledByUserId = actor?.id ?? null;
  instance.completedAt = new Date();
  instance.dueAt = null;
  instance.isOverdue = false;
  await instanceRepository.saveEntity(instance);

  const steps = await approvalStepRepository.findByInstanceId(Number(instance.id));
  for (const step of steps) {
    if (step.decision === WORKFLOW_APPROVAL_DECISION.PENDING) {
      step.decision = WORKFLOW_APPROVAL_DECISION.SKIPPED;
      step.decidedAt = new Date();
      await approvalStepRepository.saveEntity(step);
    }
  }

  await historyRepository.recordHistory({
    workflowInstanceId: Number(instance.id),
    transitionCode: dto.action,
    actionType:
      dto.action === 'TERMINATE'
        ? WORKFLOW_HISTORY_ACTION_TYPE.TERMINATE
        : WORKFLOW_HISTORY_ACTION_TYPE.CANCEL,
    fromStateCode,
    toStateCode: 'CANCELLED',
    actorUserId: actor?.id ?? null,
    reason: dto.reason.trim(),
  });

  await publishFinishedEvent({
    instance,
    actorId: actor?.id ?? null,
    afterCommit,
  });

  afterCommit.push(async () => {
    await auditLogService?.record({
      actorUserId: actor?.id ?? null,
      module: WORKFLOWS_AUDIT_META.MODULE,
      feature: WORKFLOWS_AUDIT_META.FEATURES.INSTANCE,
      action: `workflow.instance.${dto.action.toLowerCase()}`,
      resourceType: WORKFLOWS_AUDIT_META.RESOURCE_TYPES.INSTANCE,
      resourceId: instance.id,
      beforeData: { currentStateCode: fromStateCode, status: WORKFLOW_INSTANCE_STATUS.RUNNING },
      afterData: { currentStateCode: 'CANCELLED', status: WORKFLOW_INSTANCE_STATUS.CANCELLED },
      reason: dto.reason.trim(),
    });
  });
}

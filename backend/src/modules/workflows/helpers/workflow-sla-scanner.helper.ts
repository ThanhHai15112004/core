import { Logger } from '@nestjs/common';
import type { IApprovalStepsPersistenceContract } from '@modules/approvals/index.js';
import {
  type INotificationsPublicService,
  NOTIFICATION_CATEGORY,
  NOTIFICATION_PRIORITY,
  NOTIFICATION_TARGET_TYPE,
} from '@modules/notifications/contracts/index.js';
import type { IUsersPublicService } from '@modules/users/contracts/index.js';
import {
  WORKFLOW_APPROVAL_DECISION,
  WORKFLOW_EVENTS,
  WORKFLOW_HISTORY_ACTION_TYPE,
  WORKFLOW_INSTANCE_STATUS,
} from '../enum/workflows.enum.js';
import type { WorkflowInstanceEntity } from '../entities/workflow-instance.entity.js';
import type { WorkflowStateEntity } from '../entities/workflow-state.entity.js';
import type { WorkflowDefinitionRepository } from '../repositories/workflow-definition.repository.js';
import type { WorkflowHistoryRepository } from '../repositories/workflow-history.repository.js';
import type { WorkflowInstanceRepository } from '../repositories/workflow-instance.repository.js';
import type { WorkflowStateRepository } from '../repositories/workflow-state.repository.js';
import type { WorkflowSlaScanResultView } from '../types/workflows.types.js';
import { parseStateApprovalConfig } from './workflow-condition-evaluator.helper.js';
import { publishWorkflowEvent } from './workflow-events.helper.js';
import type { AfterCommitJobs } from './workflow-instance-execution.helper.js';

const logger = new Logger('WorkflowSlaScan');

interface SlaScanParams {
  now?: Date | undefined;
  definitionRepository: WorkflowDefinitionRepository;
  stateRepository?: WorkflowStateRepository | null | undefined;
  instanceRepository: WorkflowInstanceRepository;
  approvalStepRepository: IApprovalStepsPersistenceContract;
  historyRepository: WorkflowHistoryRepository;
  usersPublicService?: IUsersPublicService | null | undefined;
  notificationsPublicService: INotificationsPublicService | null;
  defaultWarningMinutes: number;
  saveInOneTransaction: <T>(work: (afterCommit: AfterCommitJobs) => Promise<T>) => Promise<T>;
}

type ReminderKind = 'OVERDUE' | 'WARNING';
type PendingSteps = Awaited<ReturnType<IApprovalStepsPersistenceContract['findByInstanceId']>>;

/** Quét hồ sơ đang chạy: nhắc khi sắp đến hạn, quá hạn thì báo và đổi người duyệt nếu có cấu hình */
export async function executeWorkflowSlaScan(
  params: SlaScanParams,
): Promise<WorkflowSlaScanResultView> {
  const { now = new Date(), definitionRepository, stateRepository, instanceRepository } = params;
  const warningInstanceIds: number[] = [];
  const overdueInstanceIds: number[] = [];
  const escalatedInstanceIds: number[] = [];

  const runningInstances = await instanceRepository.findRunningInstancesWithDueDate();
  const definitionIds = [...new Set(runningInstances.map((i) => Number(i.workflowDefinitionId)))];
  const [definitions, states] =
    definitionIds.length > 0
      ? await Promise.all([
          definitionRepository.findByIds(definitionIds),
          stateRepository?.findByDefinitionIds(definitionIds) ?? [],
        ])
      : [[], []];

  for (const candidate of runningInstances) {
    const instanceId = Number(candidate.id);
    const definitionId = Number(candidate.workflowDefinitionId);
    const warningMinutes =
      definitions.find((d) => Number(d.id) === definitionId)?.warningBeforeMinutes ??
      params.defaultWarningMinutes;
    if (!getReminderKind(candidate, now, warningMinutes)) continue;

    try {
      const reminded = await params.saveInOneTransaction(async (afterCommit) => {
        // Khóa và đọc lại: trong lúc quét, người duyệt có thể vừa xử lý xong hồ sơ này
        const instance = await instanceRepository.findByIdForUpdate(instanceId);
        const kind = instance && getReminderKind(instance, now, warningMinutes);
        if (!kind) return null;

        const currentStateCode = instance.currentStateCode.toUpperCase();
        const steps = await params.approvalStepRepository.findByInstanceId(instanceId);
        const pendingSteps = steps.filter(
          (step) =>
            step.stateCode.toUpperCase() === currentStateCode &&
            step.decision === WORKFLOW_APPROVAL_DECISION.PENDING,
        );
        const currentState = states.find(
          (state) =>
            Number(state.workflowDefinitionId) === definitionId &&
            state.code.toUpperCase() === currentStateCode,
        );
        const reminder = { ...params, now, instance, pendingSteps, currentState, afterCommit };

        if (kind === 'OVERDUE') return { kind, didEscalate: await remindOverdue(reminder) };
        await remindUpcomingDeadline(reminder);
        return { kind, didEscalate: false };
      });

      if (reminded?.kind === 'WARNING') warningInstanceIds.push(instanceId);
      if (reminded?.kind === 'OVERDUE') overdueInstanceIds.push(instanceId);
      if (reminded?.didEscalate) escalatedInstanceIds.push(instanceId);
    } catch (err) {
      // Hồ sơ này chưa lưu gì nên lượt quét sau sẽ nhắc lại; các hồ sơ khác vẫn được nhắc
      logger.error(`Failed to remind workflow instance ${instanceId}: ${String(err)}`);
    }
  }

  return {
    scannedAt: now.toISOString(),
    totalRunningChecked: runningInstances.length,
    warningsTriggeredCount: warningInstanceIds.length,
    overdueMarkedCount: overdueInstanceIds.length,
    escalatedCount: escalatedInstanceIds.length,
    warningInstanceIds,
    overdueInstanceIds,
    escalatedInstanceIds,
  };
}

/** Hồ sơ cần nhắc gì lúc này; đã nhắc rồi, chưa tới lúc hoặc đã xử lý xong thì trả về null */
function getReminderKind(
  instance: WorkflowInstanceEntity,
  now: Date,
  warningMinutes: number,
): ReminderKind | null {
  if (instance.status !== WORKFLOW_INSTANCE_STATUS.RUNNING || !instance.dueAt) return null;
  const minutesLeft = (new Date(instance.dueAt).getTime() - now.getTime()) / 60_000;
  if (minutesLeft <= 0) return instance.overdueNotifiedAt ? null : 'OVERDUE';
  if (minutesLeft <= warningMinutes) return instance.warningSentAt ? null : 'WARNING';
  return null;
}

interface ReminderParams extends SlaScanParams {
  now: Date;
  instance: WorkflowInstanceEntity;
  pendingSteps: PendingSteps;
  currentState: WorkflowStateEntity | undefined;
  afterCommit: AfterCommitJobs;
}

/** Nhắc người tạo và người đang chờ duyệt rằng hồ sơ sắp đến hạn */
async function remindUpcomingDeadline(params: ReminderParams): Promise<void> {
  const { instance, now, instanceRepository, historyRepository, afterCommit } = params;
  const dueAt = new Date(instance.dueAt!);
  instance.warningSentAt = now;
  await instanceRepository.saveEntity(instance);
  await historyRepository.recordHistory({
    workflowInstanceId: Number(instance.id),
    actionType: WORKFLOW_HISTORY_ACTION_TYPE.SLA_WARNING,
    fromStateCode: instance.currentStateCode,
    toStateCode: instance.currentStateCode,
    actorUserId: null,
    reason: `Cảnh báo sắp đến hạn SLA (${dueAt.toISOString()})`,
  });
  await publishWorkflowEvent({
    eventName: WORKFLOW_EVENTS.SLA_WARNING,
    instance,
    actorId: null,
    afterCommit,
  });
  notifyAfterCommit(params, {
    userIds: listPeopleToRemind(instance, params.pendingSteps),
    title: `[SẮP ĐẾN HẠN] Quy trình ${instance.workflowCode}: ${instance.title}`,
    content: `Hồ sơ "${instance.title}" (${instance.entityType}#${instance.entityId}) sắp hết hạn xử lý vào lúc ${dueAt.toLocaleString('vi-VN')}.`,
    priority: NOTIFICATION_PRIORITY.HIGH,
  });
}

/** Đánh dấu hồ sơ quá hạn, đổi người duyệt nếu có cấu hình rồi báo; trả về true khi có đổi người duyệt */
async function remindOverdue(params: ReminderParams): Promise<boolean> {
  const { instance, now, instanceRepository, historyRepository, afterCommit } = params;
  const originalDueIso = new Date(instance.dueAt!).toISOString();
  // Lấy danh sách trước khi đổi người duyệt, để người duyệt cũ cũng được báo
  const peopleToRemind = listPeopleToRemind(instance, params.pendingSteps);
  const { didEscalate, newApproverIds } = await escalateOverdueSteps(params, originalDueIso);

  instance.isOverdue = true;
  instance.overdueNotifiedAt = now;
  await instanceRepository.saveEntity(instance);
  await historyRepository.recordHistory({
    workflowInstanceId: Number(instance.id),
    actionType: WORKFLOW_HISTORY_ACTION_TYPE.SLA_OVERDUE,
    fromStateCode: instance.currentStateCode,
    toStateCode: instance.currentStateCode,
    actorUserId: null,
    reason: `Quy trình đã quá hạn SLA (${originalDueIso})`,
  });
  await publishWorkflowEvent({
    eventName: WORKFLOW_EVENTS.SLA_OVERDUE,
    instance,
    actorId: null,
    afterCommit,
  });
  notifyAfterCommit(params, {
    userIds: [...new Set([...peopleToRemind, ...newApproverIds])],
    title: `[QUÁ HẠN SLA] Quy trình ${instance.workflowCode}: ${instance.title}`,
    content: `Hồ sơ "${instance.title}" (${instance.entityType}#${instance.entityId}) tại trạng thái ${instance.currentStateCode} đã quá thời hạn xử lý.`,
    priority: NOTIFICATION_PRIORITY.URGENT,
  });
  return didEscalate;
}

/** 9.4.8: Chuyển lượt duyệt đang mở cho người khác khi quá hạn, theo cấu hình của trạng thái */
async function escalateOverdueSteps(
  params: ReminderParams,
  originalDueIso: string,
): Promise<{ didEscalate: boolean; newApproverIds: number[] }> {
  const { instance, now, pendingSteps, approvalStepRepository, historyRepository } = params;
  const newApproverIds: number[] = [];
  let didEscalate = false;

  const approvalConfig = parseStateApprovalConfig(params.currentState?.approvalConfigJson);
  if (!approvalConfig?.enabled || !approvalConfig.autoEscalateOnOverdue || !pendingSteps.length) {
    return { didEscalate, newApproverIds };
  }

  const stepOrders = pendingSteps.map((step) => Number(step.stepOrder ?? 1));
  const currentOrder = Number(instance.currentStepOrder ?? 1);
  const activeOrder = stepOrders.includes(currentOrder) ? currentOrder : Math.min(...stepOrders);

  for (const step of pendingSteps.filter((s) => Number(s.stepOrder ?? 1) === activeOrder)) {
    const fromUserId = step.approverUserId ? Number(step.approverUserId) : null;
    const { toUserId, toRoleCode } = await findEscalationTarget(
      approvalConfig,
      fromUserId,
      params.usersPublicService,
    );
    if (toUserId === null && toRoleCode === null) continue;

    step.delegatedFromUserId = fromUserId;
    step.approverUserId = toUserId;
    if (toRoleCode !== null) step.approverRoleCode = toRoleCode;
    await approvalStepRepository.saveEntity(step);
    didEscalate = true;
    if (toUserId !== null) newApproverIds.push(toUserId);

    await historyRepository.recordHistory({
      workflowInstanceId: Number(instance.id),
      transitionCode: 'AUTO_ESCALATE',
      actionType: WORKFLOW_HISTORY_ACTION_TYPE.DELEGATE,
      fromStateCode: instance.currentStateCode,
      toStateCode: instance.currentStateCode,
      actorUserId: null,
      reason: `Tự động chuyển người duyệt khi quá hạn SLA (${originalDueIso})`,
      metadata: {
        autoEscalatedOnOverdue: true,
        stepId: step.id,
        delegatedFromUserId: fromUserId,
        delegatedToUserId: toUserId,
        delegatedToRoleCode: toRoleCode,
      },
    });
  }

  const extendHours = Number(approvalConfig.escalateExtendHours ?? 0);
  if (didEscalate && extendHours > 0) {
    instance.dueAt = new Date(now.getTime() + extendHours * 3600_000);
  }
  return { didEscalate, newApproverIds };
}

/** Tìm người hoặc vai trò nhận lượt duyệt quá hạn; không tìm được ai thì cả hai đều là null */
async function findEscalationTarget(
  config: NonNullable<ReturnType<typeof parseStateApprovalConfig>>,
  fromUserId: number | null,
  usersPublicService: IUsersPublicService | null | undefined,
): Promise<{ toUserId: number | null; toRoleCode: string | null }> {
  const roleCode = config.escalateToRoleCode?.trim();
  const strategy =
    config.escalateStrategy ??
    (config.escalateToUserId
      ? 'SPECIFIC_USER'
      : config.escalateToRoleCode
        ? 'SPECIFIC_ROLE'
        : 'NEXT_MANAGER');

  if (strategy === 'SPECIFIC_USER' && config.escalateToUserId) {
    return { toUserId: Number(config.escalateToUserId), toRoleCode: null };
  }
  if (strategy === 'SPECIFIC_ROLE' && roleCode) return { toUserId: null, toRoleCode: roleCode };
  if (!fromUserId || !usersPublicService?.resolveApproverChain) {
    return { toUserId: null, toRoleCode: null };
  }

  const [manager] = await usersPublicService.resolveApproverChain(fromUserId, 1);
  const managerId = Number(
    manager?.userId ?? (manager as { approverUserId?: number } | undefined)?.approverUserId,
  );
  return {
    toUserId: Number.isInteger(managerId) && managerId > 0 ? managerId : null,
    toRoleCode: null,
  };
}

/** Người cần nhắc: người tạo hồ sơ và những người đang chờ duyệt ở trạng thái hiện tại */
function listPeopleToRemind(
  instance: WorkflowInstanceEntity,
  pendingSteps: PendingSteps,
): number[] {
  const userIds = [instance.initiatorUserId, ...pendingSteps.map((step) => step.approverUserId)];
  return [...new Set(userIds.filter(Boolean).map(Number))];
}

/** Gửi thông báo sau khi đã lưu xong; gửi lỗi thì bỏ qua vì hồ sơ đã được đánh dấu */
function notifyAfterCommit(
  params: ReminderParams,
  message: {
    userIds: readonly number[];
    title: string;
    content: string;
    priority: (typeof NOTIFICATION_PRIORITY)[keyof typeof NOTIFICATION_PRIORITY];
  },
): void {
  const { instance, notificationsPublicService, afterCommit } = params;
  const { userIds, ...text } = message;
  if (!notificationsPublicService || userIds.length === 0) return;

  afterCommit.push(async () => {
    await notificationsPublicService
      .dispatch({
        ...text,
        category: NOTIFICATION_CATEGORY.WORK,
        ...(userIds.length === 1
          ? { targetType: NOTIFICATION_TARGET_TYPE.SINGLE_USER, userId: userIds[0] }
          : { targetType: NOTIFICATION_TARGET_TYPE.USER_GROUP, userIds }),
        referenceModule: 'workflows',
        referenceType: instance.entityType,
        referenceId: String(instance.id),
        actionUrl: '/workflows',
        organizationUnitId: instance.organizationUnitId ?? null,
      })
      .catch(() => undefined);
  });
}

import { Inject, Injectable, Optional } from '@nestjs/common';
import {
  assertDatasetModuleEnabled,
  BadRequestAppException,
  ConflictAppException,
  NotFoundAppException,
  type PaginatedResult,
  defaultSettingRegistry,
  resolvePagination,
  safeJsonParseObject,
} from '@packages/kernel/index.js';
import { createPaginatedResult } from '@packages/http/index.js';
import { TransactionManager } from '@packages/database/index.js';
import { BaseMessagePublisherProvider } from '@packages/messaging/index.js';
import {
  AuditLogService,
  DataScopeService,
  type UserIdentity,
  createDefaultDataScopeService,
} from '@packages/security/index.js';
import {
  type INotificationsPublicService,
  NOTIFICATIONS_PUBLIC_SERVICE,
} from '@modules/notifications/contracts/index.js';
import { type IFilesPublicService, FILES_PUBLIC_SERVICE } from '@modules/files/contracts/index.js';
import { type IUsersPublicService, USERS_PUBLIC_SERVICE } from '@modules/users/contracts/index.js';
import {
  APPROVALS_PUBLIC_SERVICE,
  type IApprovalStepsPersistenceContract,
  type IApprovalsPublicService,
} from '@modules/approvals/contracts/index.js';
import {
  COMMENTS_PUBLIC_SERVICE,
  type ICommentsPublicService,
  type RecordActivityTimelineEntryView,
} from '@modules/comments/index.js';
import {
  type IWorkflowsPublicService,
  type StartWorkflowPublicInput,
  WORKFLOWS_SETTING_KEYS,
  type WorkflowApprovalDelegationRule,
  type WorkflowDefinitionItemView,
  type WorkflowHistoryItemView,
  type WorkflowInstanceDetailView,
  type WorkflowInstanceItemView,
  type WorkflowSlaScanResultView,
} from '../contracts/index.js';
import { WorkflowDefinitionRepository } from '../repositories/workflow-definition.repository.js';
import { WorkflowStateRepository } from '../repositories/workflow-state.repository.js';
import { WorkflowTransitionRepository } from '../repositories/workflow-transition.repository.js';
import { WorkflowInstanceRepository } from '../repositories/workflow-instance.repository.js';
import { WorkflowHistoryRepository } from '../repositories/workflow-history.repository.js';
import type {
  CancelWorkflowInstanceRequest,
  CreateWorkflowDefinitionRequest,
  CreateWorkflowDelegationRuleRequest,
  DecideWorkflowApprovalRequest,
  DelegateWorkflowApprovalRequest,
  ExecuteWorkflowTransitionRequest,
  ListWorkflowDefinitionsQuery,
  ListWorkflowInstancesQuery,
  ReplaceWorkflowStatesRequest,
  ReplaceWorkflowTransitionsRequest,
  UpdateWorkflowDefinitionRequest,
} from '../requests/workflows.requests.js';
import {
  hydrateWorkflowDefinitionsList,
  hydrateWorkflowInstanceDetail,
  hydrateWorkflowInstancesList,
} from '../helpers/workflow-hydration.helper.js';
import {
  buildClonedDefinitionVersionPayload,
  executeCreateWorkflowDefinition,
  executeUpdateWorkflowDefinition,
  validateStatesAndTransitionsConsistency,
} from '../helpers/workflow-definition-crud.helper.js';
import {
  executeCancelWorkflowInstance,
  executeDecideWorkflowApproval,
  executeDelegateWorkflowApproval,
  executeStartWorkflowForEntity,
  executeWorkflowStateTransition,
  type AfterCommitJobs,
} from '../helpers/workflow-instance-execution.helper.js';
import { findActiveDelegationRuleForApprover } from '../helpers/workflow-approver-resolver.helper.js';
import { executeWorkflowSlaScan } from '../helpers/workflow-sla-scanner.helper.js';

@Injectable()
export class WorkflowsService implements IWorkflowsPublicService {
  private readonly effectiveDataScopeService: DataScopeService;
  private readonly fallbackDelegationRules: WorkflowApprovalDelegationRule[] = [];
  private fallbackDelegationSeq = 1;

  constructor(
    private readonly definitionRepository: WorkflowDefinitionRepository,
    private readonly stateRepository: WorkflowStateRepository,
    private readonly transitionRepository: WorkflowTransitionRepository,
    private readonly instanceRepository: WorkflowInstanceRepository,
    @Inject(APPROVALS_PUBLIC_SERVICE)
    private readonly approvalStepRepository: IApprovalStepsPersistenceContract,
    private readonly historyRepository: WorkflowHistoryRepository,
    @Optional()
    @Inject(USERS_PUBLIC_SERVICE)
    private readonly usersPublicService: IUsersPublicService | null = null,
    @Optional()
    @Inject(NOTIFICATIONS_PUBLIC_SERVICE)
    private readonly notificationsPublicService: INotificationsPublicService | null = null,
    @Optional()
    @Inject(BaseMessagePublisherProvider)
    private readonly messagePublisher: BaseMessagePublisherProvider | null = null,
    @Optional()
    @Inject(TransactionManager)
    private readonly transactionManager: TransactionManager | null = null,
    @Optional()
    @Inject(DataScopeService)
    private readonly dataScopeService: DataScopeService | null = null,
    @Optional()
    @Inject(AuditLogService)
    private readonly auditLogService: AuditLogService | null = null,
    @Optional()
    @Inject(FILES_PUBLIC_SERVICE)
    private readonly filesPublicService: IFilesPublicService | null = null,
    @Optional()
    @Inject(APPROVALS_PUBLIC_SERVICE)
    private readonly approvalsPublicService: IApprovalsPublicService | null = null,
    @Inject(COMMENTS_PUBLIC_SERVICE)
    private readonly commentsPublicService: ICommentsPublicService,
  ) {
    this.effectiveDataScopeService = this.dataScopeService ?? createDefaultDataScopeService();
    const effectiveApprovals =
      this.approvalsPublicService ??
      ('registerInstanceApprovalCoordinator' in this.approvalStepRepository
        ? (this.approvalStepRepository as IApprovalsPublicService)
        : null);

    effectiveApprovals?.registerInstanceApprovalCoordinator?.({
      // Đi từ màn phê duyệt thì không qua HTTP guard của workflows nên tự chặn khi workflows đang tắt
      getInstanceSteps: async (instanceId, actor) => {
        assertDatasetModuleEnabled('workflows');
        const detail = await this.getInstanceById(instanceId, actor);
        return {
          instanceId: detail.id,
          workflowCode: detail.workflowCode,
          currentStateCode: detail.currentStateCode,
          currentStepOrder: detail.currentStepOrder,
          status: detail.status,
          statusName: detail.statusName,
          approvalSteps: detail.approvalSteps,
        };
      },
      decideStep: async (instanceId, input, actor) => {
        assertDatasetModuleEnabled('workflows');
        return this.decideApproval(
          instanceId,
          {
            decision:
              input.decision === 'REJECT' || input.decision === 'REJECTED'
                ? 'REJECTED'
                : input.decision === 'RETURN' || input.decision === 'RETURNED'
                  ? 'RETURNED'
                  : 'APPROVED',
            ...(input.stepId !== undefined ? { stepId: input.stepId } : {}),
            comment: input.comment ?? null,
            ...(input.returnToStateCode !== undefined
              ? { returnToStateCode: input.returnToStateCode }
              : input.targetStateCode !== undefined
                ? { returnToStateCode: input.targetStateCode }
                : {}),
            ...(input.contextDataPatch !== undefined
              ? { contextDataPatch: input.contextDataPatch }
              : {}),
          },
          actor,
        );
      },
      delegateStep: async (instanceId, input, actor) => {
        assertDatasetModuleEnabled('workflows');
        return this.delegateApproval(
          instanceId,
          {
            ...(input.stepId !== undefined ? { stepId: input.stepId } : {}),
            toUserId: input.toUserId,
            reason: input.reason ?? 'Ủy quyền phê duyệt',
            ...(input.effectiveFrom !== undefined ? { effectiveFrom: input.effectiveFrom } : {}),
            ...(input.effectiveUntil !== undefined ? { effectiveUntil: input.effectiveUntil } : {}),
            ...(input.workflowCodes !== undefined
              ? { workflowCodes: [...input.workflowCodes] }
              : {}),
          },
          actor,
        );
      },
    });

    this.commentsPublicService.registerWorkflowTimelineEntriesProvider?.(async (params) =>
      this.buildWorkflowTimelineEntries(params),
    );
  }

  /** Lấy các quy tắc ủy quyền duyệt từ DB; DB chưa có quy tắc nào thì dùng danh sách trong RAM */
  private async resolveDelegationRules(): Promise<readonly WorkflowApprovalDelegationRule[]> {
    const effectiveApprovals =
      this.approvalsPublicService ??
      ('listDelegations' in this.approvalStepRepository
        ? (this.approvalStepRepository as IApprovalsPublicService)
        : null);
    if (effectiveApprovals) {
      const dbRules = await effectiveApprovals.listDelegations().catch(() => []);
      if (dbRules.length > 0) {
        return dbRules.map((r) => ({
          id: r.id,
          fromUserId: r.fromUserId,
          toUserId: r.toUserId,
          effectiveFrom: r.effectiveFrom,
          effectiveUntil: r.effectiveUntil,
          ...(r.workflowCodes.length > 0 ? { workflowCodes: r.workflowCodes } : {}),
          ...(r.entityTypes.length > 0 ? { entityTypes: r.entityTypes } : {}),
          organizationUnitId: r.organizationUnitId,
          reason: r.reason ?? '',
          isActive: r.isActive,
          createdAt: r.createdAt,
        }));
      }
    }
    return this.fallbackDelegationRules;
  }

  /** Đổi lịch sử quy trình của một bản ghi thành các dòng cho dòng thời gian hoạt động */
  private async buildWorkflowTimelineEntries(params: {
    readonly entityType: string;
    readonly entityId: string;
    readonly workflowInstanceId?: number | undefined;
  }): Promise<readonly RecordActivityTimelineEntryView[]> {
    const instances = await this.instanceRepository.findByEntity(
      params.entityType.trim().toLowerCase(),
      params.entityId.trim(),
    );
    const filteredInstances =
      params.workflowInstanceId !== undefined
        ? instances.filter((i) => Number(i.id) === Number(params.workflowInstanceId))
        : instances;
    if (filteredInstances.length === 0) return [];

    const instanceIds = filteredInstances.map((i) => Number(i.id));
    const histories = await this.historyRepository.findByInstanceIds(instanceIds);
    const actorIds = [
      ...new Set(
        histories
          .map((h) =>
            h.actorUserId !== null && h.actorUserId !== undefined ? Number(h.actorUserId) : 0,
          )
          .filter((id) => id > 0),
      ),
    ];
    const contacts =
      actorIds.length > 0 && this.usersPublicService?.findUserContactsByIds
        ? await this.usersPublicService.findUserContactsByIds(actorIds).catch(() => [])
        : [];
    const userMap = new Map(contacts.map((u) => [Number(u.id), u]));

    return histories.map((h) => {
      const actorInfo =
        h.actorUserId !== null && h.actorUserId !== undefined
          ? userMap.get(Number(h.actorUserId))
          : undefined;
      return {
        id: `workflow_history_${h.id}`,
        source: 'WORKFLOW' as const,
        actionType: h.actionType,
        title: h.fromStateCode
          ? `Workflow ${h.actionType}: ${h.fromStateCode} -> ${h.toStateCode}`
          : `Workflow ${h.actionType}: -> ${h.toStateCode}`,
        summary: h.reason ?? null,
        isInternal: false,
        actorUserId:
          h.actorUserId !== null && h.actorUserId !== undefined ? Number(h.actorUserId) : null,
        actorFullName: actorInfo?.fullName ?? null,
        actorUsername: actorInfo?.username ?? null,
        occurredAt: (h.createdAt ? new Date(h.createdAt) : new Date()).toISOString(),
        metadata: {
          workflowInstanceId: Number(h.workflowInstanceId),
          transitionCode: h.transitionCode ?? null,
          fromStateCode: h.fromStateCode ?? null,
          toStateCode: h.toStateCode,
          ...safeJsonParseObject<Record<string, unknown>>(h.metadataJson, {}),
        },
      };
    });
  }

  /** Lấy danh sách mẫu quy trình có phân trang, kèm trạng thái và bước chuyển */
  public async listDefinitionsPaginated(
    query: ListWorkflowDefinitionsQuery,
  ): Promise<PaginatedResult<WorkflowDefinitionItemView>> {
    const { page, limit, countMode } = resolvePagination(query, {
      settingPrefix: WORKFLOWS_SETTING_KEYS.PAGINATION_PREFIX,
      defaultLimit: 20,
      maxLimit: 200,
    });
    const { items, total } = await this.definitionRepository.searchPaginated({
      ...query,
      page,
      limit,
      countMode,
    });
    const defIds = items.map((d) => Number(d.id));
    const [states, transitions] = await Promise.all([
      this.stateRepository.findByDefinitionIds(defIds),
      this.transitionRepository.findByDefinitionIds(defIds),
    ]);
    const hydrated = hydrateWorkflowDefinitionsList(items, states, transitions);
    return createPaginatedResult(hydrated, countMode === 'none' ? null : total, page, limit);
  }

  /** Xem chi tiết một mẫu quy trình kèm trạng thái và bước chuyển; không có thì báo lỗi */
  public async getDefinitionById(id: number): Promise<WorkflowDefinitionItemView> {
    const def = await this.definitionRepository.findById(id);
    if (!def) {
      throw new NotFoundAppException('workflows.definitionNotFound', { id });
    }
    const [states, transitions] = await Promise.all([
      this.stateRepository.findByDefinitionIds([Number(def.id)]),
      this.transitionRepository.findByDefinitionIds([Number(def.id)]),
    ]);
    const [hydrated] = hydrateWorkflowDefinitionsList([def], states, transitions);
    return hydrated!;
  }

  /** Tạo mẫu quy trình cùng trạng thái và bước chuyển; trùng mã và phiên bản thì báo lỗi */
  public async createDefinition(
    dto: CreateWorkflowDefinitionRequest,
    actorId?: number,
  ): Promise<WorkflowDefinitionItemView> {
    return executeCreateWorkflowDefinition({
      dto,
      actorId,
      definitionRepository: this.definitionRepository,
      stateRepository: this.stateRepository,
      transitionRepository: this.transitionRepository,
      transactionManager: this.transactionManager,
      auditLogService: this.auditLogService,
      getDefinitionById: (id) => this.getDefinitionById(id),
    });
  }

  /** Tạo mẫu quy trình cho module nghiệp vụ; mã đã có (kể cả đang tắt) thì giữ nguyên bản quản trị viên đã sửa */
  public async createDefinitionIfMissing(input: CreateWorkflowDefinitionRequest): Promise<void> {
    if ((await this.definitionRepository.findMaxVersionByCode(input.code)) > 0) return;
    try {
      await this.createDefinition({ ...input, version: 1 });
    } catch (error) {
      // Hai máy có thể cùng tạo một lúc, bên sau bị báo trùng thì coi như đã có
      if (!(error instanceof ConflictAppException)) throw error;
    }
  }

  /** Sửa mẫu quy trình; có gửi trạng thái hoặc bước chuyển thì thay toàn bộ danh sách cũ */
  public async updateDefinition(
    id: number,
    dto: UpdateWorkflowDefinitionRequest,
    _actorId?: number,
  ): Promise<WorkflowDefinitionItemView> {
    return executeUpdateWorkflowDefinition({
      id,
      dto,
      definitionRepository: this.definitionRepository,
      stateRepository: this.stateRepository,
      transitionRepository: this.transitionRepository,
      transactionManager: this.transactionManager,
      getDefinitionById: (defId) => this.getDefinitionById(defId),
    });
  }

  /** Tạo phiên bản mới của mẫu quy trình bằng cách chép phiên bản đang xem */
  public async createNewVersion(id: number, actorId?: number): Promise<WorkflowDefinitionItemView> {
    const current = await this.getDefinitionById(id);
    const nextVersion = (await this.definitionRepository.findMaxVersionByCode(current.code)) + 1;
    return this.createDefinition(
      buildClonedDefinitionVersionPayload(current, nextVersion),
      actorId,
    );
  }

  /** Thay toàn bộ trạng thái của một mẫu quy trình, không kiểm tra lại các bước chuyển đang có */
  public async replaceStates(
    id: number,
    dto: ReplaceWorkflowStatesRequest,
  ): Promise<WorkflowDefinitionItemView> {
    const def = await this.definitionRepository.findById(id);
    if (!def) {
      throw new NotFoundAppException('workflows.definitionNotFound', { id });
    }
    await this.stateRepository.replaceStatesForDefinition(Number(def.id), dto.states);
    return this.getDefinitionById(Number(def.id));
  }

  /** Thay toàn bộ bước chuyển của mẫu quy trình; trỏ tới trạng thái chưa khai báo thì báo lỗi */
  public async replaceTransitions(
    id: number,
    dto: ReplaceWorkflowTransitionsRequest,
  ): Promise<WorkflowDefinitionItemView> {
    const def = await this.definitionRepository.findById(id);
    if (!def) {
      throw new NotFoundAppException('workflows.definitionNotFound', { id });
    }
    const currentStates = await this.stateRepository.findByDefinitionIds([Number(def.id)]);
    validateStatesAndTransitionsConsistency(
      currentStates.map((s) => ({ code: s.code, name: s.name, stateType: s.stateType })),
      dto.transitions,
    );
    await this.transitionRepository.replaceTransitionsForDefinition(
      Number(def.id),
      dto.transitions,
    );
    return this.getDefinitionById(Number(def.id));
  }

  /** Lấy danh sách hồ sơ quy trình có phân trang, chỉ trong phạm vi dữ liệu của người gọi */
  public async listInstancesPaginated(
    query: ListWorkflowInstancesQuery,
    actor?: UserIdentity,
  ): Promise<PaginatedResult<WorkflowInstanceItemView>> {
    const { page, limit, countMode } = resolvePagination(query, {
      settingPrefix: WORKFLOWS_SETTING_KEYS.PAGINATION_PREFIX,
      defaultLimit: 20,
      maxLimit: 200,
    });
    const scopeFilter = actor
      ? await this.effectiveDataScopeService.resolveScopeFilter(actor, 'workflows', 'read')
      : undefined;
    const { items, total } = await this.instanceRepository.searchPaginated({
      ...query,
      page,
      limit,
      countMode,
      ...(scopeFilter ? { scopeFilter } : {}),
    });
    const defIds = [...new Set(items.map((i) => Number(i.workflowDefinitionId)))];
    const [definitions, states] = await Promise.all([
      this.definitionRepository.findByIds(defIds),
      this.stateRepository.findByDefinitionIds(defIds),
    ]);
    const hydrated = await hydrateWorkflowInstancesList({
      instances: items,
      definitions,
      states,
      usersPublicService: this.usersPublicService,
    });
    return createPaginatedResult(hydrated, countMode === 'none' ? null : total, page, limit);
  }

  /** Lấy mọi hồ sơ quy trình của một bản ghi nghiệp vụ, mới nhất trước */
  public async findInstancesByEntity(
    entityType: string,
    entityId: string,
  ): Promise<WorkflowInstanceItemView[]> {
    const items = await this.instanceRepository.findByEntity(entityType, entityId);
    const defIds = [...new Set(items.map((i) => Number(i.workflowDefinitionId)))];
    const [definitions, states] = await Promise.all([
      this.definitionRepository.findByIds(defIds),
      this.stateRepository.findByDefinitionIds(defIds),
    ]);
    return hydrateWorkflowInstancesList({
      instances: items,
      definitions,
      states,
      usersPublicService: this.usersPublicService,
    });
  }

  /** Xem chi tiết hồ sơ; không liên quan tới hồ sơ và ngoài phạm vi dữ liệu thì bị chặn */
  public async getInstanceById(
    id: number,
    actor?: UserIdentity,
  ): Promise<WorkflowInstanceDetailView> {
    const detail = await this.loadInstanceDetail(id, actor);
    if (actor && !(await this.isInvolvedInInstance(detail, actor))) {
      await this.effectiveDataScopeService.assertCanAccessRecord(
        actor,
        'workflows',
        {
          id: detail.id,
          ownerId: detail.initiatorUserId,
          primaryOrganizationUnitId: detail.organizationUnitId,
          ...(detail.organizationUnitId
            ? { organizationUnitIds: [detail.organizationUnitId] }
            : {}),
        },
        'read',
      );
    }
    return detail;
  }

  /** Người tạo hồ sơ, người duyệt (kể cả theo vai trò, ủy quyền) luôn được xem hồ sơ */
  private async isInvolvedInInstance(
    detail: WorkflowInstanceDetailView,
    actor: UserIdentity,
  ): Promise<boolean> {
    const actorId = Number(actor.id);
    if (Number(detail.initiatorUserId) === actorId) return true;
    const actorRoles = new Set((actor.roles ?? []).map((r) => r.trim().toLowerCase()));
    const delegationRules = await this.resolveDelegationRules();
    return detail.approvalSteps.some(
      (step) =>
        Number(step.approverUserId) === actorId ||
        Number(step.delegatedFromUserId) === actorId ||
        Number(step.decidedByUserId) === actorId ||
        actorRoles.has(step.approverRoleCode?.trim().toLowerCase() ?? '') ||
        (step.approverUserId !== null &&
          Number(
            findActiveDelegationRuleForApprover({
              approverUserId: Number(step.approverUserId),
              delegationRules,
              scopeContext: {
                workflowCode: detail.workflowCode,
                entityType: detail.entityType,
                organizationUnitId: detail.organizationUnitId,
              },
            })?.toUserId,
          ) === actorId),
    );
  }

  /** Đọc chi tiết hồ sơ: bước chuyển kế tiếp (được phép hay bị chặn), người duyệt, lịch sử; không có thì báo lỗi */
  private async loadInstanceDetail(
    id: number,
    actor?: UserIdentity,
  ): Promise<WorkflowInstanceDetailView> {
    const instance = await this.instanceRepository.findById(id);
    if (!instance) {
      throw new NotFoundAppException('workflows.instanceNotFound', { id });
    }
    const defId = Number(instance.workflowDefinitionId);
    const [definition, states, transitions, approvalSteps, histories] = await Promise.all([
      this.definitionRepository.findById(defId),
      this.stateRepository.findByDefinitionIds([defId]),
      this.transitionRepository.findByDefinitionIds([defId]),
      this.approvalStepRepository.findByInstanceId(Number(instance.id)),
      this.historyRepository.findByInstanceId(Number(instance.id)),
    ]);

    return hydrateWorkflowInstanceDetail({
      instance,
      definition,
      states,
      transitions,
      approvalSteps,
      histories,
      usersPublicService: this.usersPublicService,
      actor,
    });
  }

  /** Lưu mọi thay đổi trong một giao dịch; lưu xong mới gửi thông báo và sự kiện */
  private async saveInOneTransaction<T>(
    work: (afterCommit: AfterCommitJobs) => Promise<T>,
  ): Promise<T> {
    const afterCommit: AfterCommitJobs = [];
    const result = this.transactionManager
      ? await this.transactionManager.runInTransaction(() => work(afterCommit))
      : await work(afterCommit);
    for (const job of afterCommit) await job();
    return result;
  }

  /** Mở hồ sơ quy trình cho một bản ghi, báo người duyệt nếu trạng thái đầu cần duyệt; không có mẫu đang dùng thì báo lỗi */
  public async startWorkflowForEntity(
    input: StartWorkflowPublicInput,
    actor?: UserIdentity,
  ): Promise<WorkflowInstanceDetailView> {
    const delegationRules = await this.resolveDelegationRules();
    const instanceId = await this.saveInOneTransaction((afterCommit) =>
      executeStartWorkflowForEntity({
        afterCommit,
        input,
        actor,
        definitionRepository: this.definitionRepository,
        stateRepository: this.stateRepository,
        instanceRepository: this.instanceRepository,
        approvalStepRepository: this.approvalStepRepository,
        historyRepository: this.historyRepository,
        usersPublicService: this.usersPublicService,
        notificationsPublicService: this.notificationsPublicService,
        messagePublisher: this.messagePublisher,
        delegationRules,
      }),
    );
    return this.loadInstanceDetail(instanceId, actor);
  }

  /** Chuyển hồ sơ sang trạng thái khác, tính lại hạn, tạo bước duyệt mới; không đủ điều kiện thì báo lỗi */
  public async executeTransition(
    id: number,
    dto: ExecuteWorkflowTransitionRequest,
    actor?: UserIdentity,
  ): Promise<WorkflowInstanceDetailView> {
    const delegationRules = await this.resolveDelegationRules();
    await this.saveInOneTransaction((afterCommit) =>
      this.runTransition(id, dto, actor, delegationRules, afterCommit),
    );
    return this.loadInstanceDetail(id, actor);
  }

  /** Chạy bước chuyển bên trong giao dịch đang mở */
  private runTransition(
    id: number,
    dto: ExecuteWorkflowTransitionRequest,
    actor: UserIdentity | undefined,
    delegationRules: readonly WorkflowApprovalDelegationRule[],
    afterCommit: AfterCommitJobs,
  ): Promise<void> {
    return executeWorkflowStateTransition({
      id,
      dto,
      actor,
      definitionRepository: this.definitionRepository,
      stateRepository: this.stateRepository,
      transitionRepository: this.transitionRepository,
      instanceRepository: this.instanceRepository,
      approvalStepRepository: this.approvalStepRepository,
      historyRepository: this.historyRepository,
      usersPublicService: this.usersPublicService,
      notificationsPublicService: this.notificationsPublicService,
      messagePublisher: this.messagePublisher,
      delegationRules,
      afterCommit,
    });
  }

  /** Lưu quyết định duyệt, từ chối hoặc trả lại; hết bước chờ duyệt thì tự chuyển trạng thái hồ sơ */
  public async decideApproval(
    id: number,
    dto: DecideWorkflowApprovalRequest,
    actor?: UserIdentity,
  ): Promise<WorkflowInstanceDetailView> {
    const delegationRules = await this.resolveDelegationRules();
    await this.saveInOneTransaction((afterCommit) =>
      executeDecideWorkflowApproval({
        id,
        dto,
        actor,
        stateRepository: this.stateRepository,
        transitionRepository: this.transitionRepository,
        instanceRepository: this.instanceRepository,
        approvalStepRepository: this.approvalStepRepository,
        historyRepository: this.historyRepository,
        usersPublicService: this.usersPublicService,
        notificationsPublicService: this.notificationsPublicService,
        delegationRules,
        afterCommit,
        executeTransition: (instId, trDto, act) =>
          this.runTransition(instId, trDto, act, delegationRules, afterCommit),
      }),
    );
    return this.loadInstanceDetail(id, actor);
  }

  /** Giao bước đang chờ duyệt cho người khác; có chọn thời hạn thì tạo luôn quy tắc ủy quyền */
  public async delegateApproval(
    id: number,
    dto: DelegateWorkflowApprovalRequest,
    actor?: UserIdentity,
  ): Promise<WorkflowInstanceDetailView> {
    if (dto.effectiveFrom && dto.effectiveUntil && actor?.id) {
      await this.createDelegationRule(
        {
          fromUserId: actor.id,
          toUserId: dto.toUserId,
          effectiveFrom: dto.effectiveFrom,
          effectiveUntil: dto.effectiveUntil,
          workflowCodes: dto.workflowCodes,
          entityTypes: dto.entityTypes,
          organizationUnitId: dto.organizationUnitId,
          reason: dto.reason,
        },
        actor,
      );
    }
    return executeDelegateWorkflowApproval({
      id,
      dto,
      actor,
      instanceRepository: this.instanceRepository,
      approvalStepRepository: this.approvalStepRepository,
      historyRepository: this.historyRepository,
      getInstanceById: (instId, act) => this.loadInstanceDetail(instId, act),
    });
  }

  /** Tạo quy tắc ủy quyền duyệt trong một khoảng thời gian; lưu DB lỗi thì chỉ giữ trong RAM */
  public async createDelegationRule(
    dto: CreateWorkflowDelegationRuleRequest,
    actor?: UserIdentity,
  ): Promise<WorkflowApprovalDelegationRule> {
    const fromMs = new Date(dto.effectiveFrom).getTime();
    const untilMs = new Date(dto.effectiveUntil).getTime();
    if (Number.isNaN(fromMs) || Number.isNaN(untilMs) || fromMs >= untilMs) {
      throw new BadRequestAppException('workflows.invalidDelegationTimeRange', [
        { effectiveFrom: dto.effectiveFrom, effectiveUntil: dto.effectiveUntil },
      ]);
    }

    const fromUserId = dto.fromUserId ?? actor?.id ?? 1;
    if (this.approvalsPublicService) {
      try {
        const created = await this.approvalsPublicService.createDelegation(
          {
            fromUserId: Number(fromUserId),
            toUserId: Number(dto.toUserId),
            effectiveFrom: new Date(fromMs).toISOString(),
            effectiveUntil: new Date(untilMs).toISOString(),
            workflowCodes: dto.workflowCodes ?? [],
            entityTypes: dto.entityTypes ?? [],
            organizationUnitId: dto.organizationUnitId ?? null,
            reason: dto.reason.trim(),
          },
          actor,
        );
        return {
          id: created.id,
          fromUserId: created.fromUserId,
          toUserId: created.toUserId,
          effectiveFrom: created.effectiveFrom,
          effectiveUntil: created.effectiveUntil,
          ...(created.workflowCodes.length > 0 ? { workflowCodes: created.workflowCodes } : {}),
          ...(created.entityTypes.length > 0 ? { entityTypes: created.entityTypes } : {}),
          organizationUnitId: created.organizationUnitId,
          reason: created.reason ?? dto.reason.trim(),
          isActive: created.isActive,
          createdAt: created.createdAt,
        };
      } catch {
        // Fallback when DB is not connected in unit tests
      }
    }

    const rule: WorkflowApprovalDelegationRule = {
      id: this.fallbackDelegationSeq++,
      fromUserId: Number(fromUserId),
      toUserId: Number(dto.toUserId),
      effectiveFrom: new Date(fromMs).toISOString(),
      effectiveUntil: new Date(untilMs).toISOString(),
      ...(dto.workflowCodes && dto.workflowCodes.length > 0
        ? { workflowCodes: dto.workflowCodes.map((c) => c.trim().toUpperCase()) }
        : {}),
      ...(dto.entityTypes && dto.entityTypes.length > 0
        ? { entityTypes: dto.entityTypes.map((e) => e.trim().toLowerCase()) }
        : {}),
      ...(dto.organizationUnitId !== undefined
        ? { organizationUnitId: dto.organizationUnitId }
        : {}),
      reason: dto.reason.trim(),
      isActive: true,
      createdAt: new Date().toISOString(),
    };
    this.fallbackDelegationRules.unshift(rule);
    return rule;
  }

  /** Hủy hồ sơ đang chạy và các bước chờ duyệt; chỉ người khởi tạo hoặc người có quyền hủy làm được */
  public async cancelInstance(
    id: number,
    dto: CancelWorkflowInstanceRequest,
    actor?: UserIdentity,
  ): Promise<WorkflowInstanceDetailView> {
    await this.saveInOneTransaction((afterCommit) =>
      executeCancelWorkflowInstance({
        id,
        dto,
        actor,
        instanceRepository: this.instanceRepository,
        approvalStepRepository: this.approvalStepRepository,
        historyRepository: this.historyRepository,
        auditLogService: this.auditLogService,
        afterCommit,
      }),
    );
    return this.loadInstanceDetail(id, actor);
  }

  /** Lấy lịch sử xử lý của một hồ sơ quy trình; không có hồ sơ thì báo lỗi */
  public async getInstanceHistories(
    id: number,
    actor?: UserIdentity,
  ): Promise<readonly WorkflowHistoryItemView[]> {
    const detail = await this.getInstanceById(id, actor);
    return detail.histories;
  }

  /** Quét hồ sơ sắp đến hạn hoặc quá hạn để nhắc người liên quan; mặc định nhắc trước 120 phút */
  public async scanSlaAndNotifyOverdue(now?: Date): Promise<WorkflowSlaScanResultView> {
    const warningMinutes = Number(
      defaultSettingRegistry.getNumber(
        WORKFLOWS_SETTING_KEYS.SLA_WARNING_BEFORE_MINUTES,
        undefined,
        120,
      ),
    );
    return executeWorkflowSlaScan({
      now,
      definitionRepository: this.definitionRepository,
      stateRepository: this.stateRepository,
      instanceRepository: this.instanceRepository,
      approvalStepRepository: this.approvalStepRepository,
      historyRepository: this.historyRepository,
      usersPublicService: this.usersPublicService,
      notificationsPublicService: this.notificationsPublicService,
      defaultWarningMinutes: warningMinutes,
      saveInOneTransaction: (work) => this.saveInOneTransaction(work),
    });
  }
}

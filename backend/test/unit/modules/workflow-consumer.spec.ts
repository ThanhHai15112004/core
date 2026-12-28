import { jest } from '@jest/globals';
import {
  ConflictAppException,
  DOMAIN_EVENT_CRITICALITY,
  type DomainEvent,
  defaultDomainEventBus,
  defaultOutboxPublisher,
} from '@packages/kernel/index.js';
import type { UserIdentity } from '@packages/security/index.js';
import type { IApprovalsPublicService } from '@modules/approvals/contracts/index.js';
import {
  type IWorkflowsPublicService,
  WORKFLOW_APPROVAL_MODE,
  WORKFLOW_EVENTS,
  WORKFLOW_STATE_TYPE,
  type WorkflowEventPayload,
} from '@modules/workflows/contracts/index.js';
import manifest from '@modules/workflows/module.manifest.json' with { type: 'json' };
import { createDomainEventTestHarness } from '../../concerns/domain-event.concern.js';
import { createInMemoryWorkflowsService } from './build-workflows-service.js';

const EMPLOYEE_ID = 10;
const MANAGER_ID = 20;
const FINANCE_ID = 30;
const OUTSIDER_ID = 99;

/** Người dùng thường: có quyền thao tác quy trình nhưng không phải quản trị viên */
const user = (id: number): UserIdentity => ({
  id,
  username: `user${id}`,
  roles: ['employee'],
  permissions: ['workflows.read', 'workflows.execute', 'approvals.decide'],
});

/** Module nghiệp vụ giả: chỉ dùng hai contract công khai và sự kiện, đúng cách một module thật phải làm */
class PurchaseRequests {
  public readonly resultByRequest = new Map<string, string>();

  constructor(
    private readonly workflows: IWorkflowsPublicService,
    private readonly approvals: IApprovalsPublicService,
  ) {
    defaultDomainEventBus.registerHandler<WorkflowEventPayload>({
      id: 'purchase-requests.workflow_finished',
      module: 'purchase-requests',
      eventPattern: WORKFLOW_EVENTS.INSTANCE_FINISHED,
      criticality: DOMAIN_EVENT_CRITICALITY.REQUIRED,
      handler: async ({ payload }) => {
        this.resultByRequest.set(payload.entityId, payload.status);
      },
    });
  }

  /** Nháp -> chờ duyệt (quản lý rồi tới kế toán) -> đã duyệt hoặc từ chối */
  public async prepareWorkflow(): Promise<void> {
    const approvalConfig = {
      enabled: true,
      mode: WORKFLOW_APPROVAL_MODE.SEQUENTIAL_CHAIN,
      approverUserIds: [MANAGER_ID, FINANCE_ID],
    };
    const state = { badgeTone: 'info', slaHours: 24 };
    await this.workflows.createDefinitionIfMissing({
      code: 'PURCHASE_REQUEST',
      name: 'Duyệt đề nghị mua hàng',
      targetEntityType: 'purchase_request',
      defaultSlaHours: 24,
      warningBeforeMinutes: 60,
      states: [
        { ...state, code: 'DRAFT', name: 'Nháp', stateType: WORKFLOW_STATE_TYPE.INITIAL },
        {
          ...state,
          code: 'PENDING',
          name: 'Chờ duyệt',
          stateType: WORKFLOW_STATE_TYPE.INTERMEDIATE,
          approvalConfig,
        },
        {
          ...state,
          code: 'APPROVED',
          name: 'Đã duyệt',
          stateType: WORKFLOW_STATE_TYPE.FINAL_APPROVED,
        },
        {
          ...state,
          code: 'REJECTED',
          name: 'Từ chối',
          stateType: WORKFLOW_STATE_TYPE.FINAL_REJECTED,
        },
      ],
      transitions: [
        {
          code: 'SUBMIT',
          name: 'Gửi duyệt',
          fromStateCode: 'DRAFT',
          toStateCode: 'PENDING',
          actions: [{ type: 'NOTIFY', notifyTargets: ['NEXT_APPROVERS'] }],
        },
        { code: 'APPROVE', name: 'Duyệt', fromStateCode: 'PENDING', toStateCode: 'APPROVED' },
        { code: 'REJECT', name: 'Từ chối', fromStateCode: 'PENDING', toStateCode: 'REJECTED' },
        { code: 'WITHDRAW', name: 'Rút lại', fromStateCode: 'PENDING', toStateCode: 'DRAFT' },
      ],
    });
  }

  /** Mở hồ sơ rồi gửi đi duyệt */
  public async submit(requestId: string): Promise<number> {
    await this.prepareWorkflow();
    const { id } = await this.workflows.startWorkflowForEntity({
      workflowCode: 'PURCHASE_REQUEST',
      entityType: 'purchase_request',
      entityId: requestId,
      title: 'Mua máy tính cho Nguyễn Văn A',
      initiatorUserId: EMPLOYEE_ID,
      contextData: { phone: '0900000000' },
    });
    await this.moveManually(id, 'SUBMIT', EMPLOYEE_ID);
    return id;
  }

  public moveManually(instanceId: number, transitionCode: string, userId: number) {
    return this.workflows.executeTransition(instanceId, { transitionCode }, user(userId));
  }

  public approve(instanceId: number, userId: number) {
    return this.approvals.decideInstanceStep(instanceId, { decision: 'APPROVE' }, user(userId));
  }

  public reject(instanceId: number, userId: number, comment: string) {
    const decision = { decision: 'REJECT' as const, comment };
    return this.approvals.decideInstanceStep(instanceId, decision, user(userId));
  }

  public cancel(instanceId: number, reason: string) {
    return this.workflows.cancelInstance(
      instanceId,
      { reason, action: 'CANCEL' },
      user(EMPLOYEE_ID),
    );
  }
}

/** Giao dịch giả: biết lúc nào đang mở và có thể cho lần lưu kế tiếp bị hỏng */
const createTransaction = () => {
  const transaction = {
    isOpen: false,
    failNextSave: false,
    runInTransaction: async (work: () => Promise<unknown>) => {
      transaction.isOpen = true;
      const result = await work();
      transaction.isOpen = false;
      if (transaction.failNextSave) throw new Error('save failed');
      return result;
    },
  };
  return transaction;
};

describe('Module nghiệp vụ dùng workflows qua contract công khai', () => {
  const createModule = () => {
    const transaction = createTransaction();
    const memory = createInMemoryWorkflowsService(transaction);
    const purchases = new PurchaseRequests(memory.service, memory.approvalsService);
    const events = createDomainEventTestHarness(defaultDomainEventBus);
    const eventNames = () => events.getEvents().map((event) => event.metadata.dotName);
    const notifiedCount = (userId: number) =>
      memory.dispatchedNotifications.filter((notice) => notice['userId'] === userId).length;
    return { ...memory, transaction, purchases, events, eventNames, notifiedCount };
  };

  afterEach(() => {
    defaultDomainEventBus.resetForTesting();
    defaultOutboxPublisher.resetForTesting();
  });

  it('gửi, quản lý duyệt, kế toán duyệt thì module nhận kết quả đã duyệt', async () => {
    const { purchases, events, eventNames } = createModule();
    const instanceId = await purchases.submit('PR-1');

    await purchases.approve(instanceId, MANAGER_ID);
    expect(purchases.resultByRequest.has('PR-1')).toBe(false);

    await purchases.approve(instanceId, FINANCE_ID);
    expect(purchases.resultByRequest.get('PR-1')).toBe('COMPLETED');
    expect(eventNames()).toEqual([
      WORKFLOW_EVENTS.INSTANCE_STARTED,
      WORKFLOW_EVENTS.STATE_TRANSITIONED,
      WORKFLOW_EVENTS.APPROVAL_DECIDED,
      WORKFLOW_EVENTS.APPROVAL_DECIDED,
      WORKFLOW_EVENTS.STATE_TRANSITIONED,
      WORKFLOW_EVENTS.INSTANCE_FINISHED,
    ]);
    // Chỉ có mã và trạng thái: không lộ tiêu đề, ghi chú hay dữ liệu kèm theo của hồ sơ ra webhook
    expect(events.expectEmitted(WORKFLOW_EVENTS.INSTANCE_FINISHED).payload).toEqual({
      instanceId,
      workflowCode: 'PURCHASE_REQUEST',
      entityType: 'purchase_request',
      entityId: 'PR-1',
      stateCode: 'APPROVED',
      status: 'COMPLETED',
      actorId: FINANCE_ID,
    });
  });

  it('tới lượt ai thì người đó mới được báo, và chỉ báo một lần', async () => {
    const { purchases, notifiedCount } = createModule();
    const instanceId = await purchases.submit('PR-1');
    expect([notifiedCount(MANAGER_ID), notifiedCount(FINANCE_ID)]).toEqual([1, 0]);

    await purchases.approve(instanceId, MANAGER_ID);
    expect([notifiedCount(MANAGER_ID), notifiedCount(FINANCE_ID)]).toEqual([1, 1]);

    await purchases.approve(instanceId, FINANCE_ID);
    expect([notifiedCount(MANAGER_ID), notifiedCount(FINANCE_ID)]).toEqual([1, 1]);
  });

  it('bị từ chối thì module nhận kết quả, lý do đọc từ hồ sơ chứ không nằm trong sự kiện', async () => {
    const { service, purchases, events } = createModule();
    const instanceId = await purchases.submit('PR-1');
    await purchases.reject(instanceId, MANAGER_ID, 'Vượt ngân sách');

    expect(purchases.resultByRequest.get('PR-1')).toBe('REJECTED');
    expect(JSON.stringify(events.getEvents())).not.toContain('Vượt ngân sách');
    const { approvalSteps } = await service.getInstanceById(instanceId);
    expect(approvalSteps.map((step) => step.comment)).toContain('Vượt ngân sách');
  });

  it('người tạo hủy thì module nhận kết quả đã hủy', async () => {
    const { purchases, eventNames } = createModule();
    const instanceId = await purchases.submit('PR-1');
    await purchases.cancel(instanceId, 'Không cần mua nữa');

    expect(purchases.resultByRequest.get('PR-1')).toBe('CANCELLED');
    expect(eventNames().slice(-2)).toEqual([
      WORKFLOW_EVENTS.INSTANCE_CANCELLED,
      WORKFLOW_EVENTS.INSTANCE_FINISHED,
    ]);
  });

  it('còn bước chờ duyệt thì không ai tự chuyển hồ sơ sang đã duyệt hay từ chối được', async () => {
    const { service, purchases } = createModule();
    const instanceId = await purchases.submit('PR-1');

    for (const userId of [EMPLOYEE_ID, MANAGER_ID, OUTSIDER_ID]) {
      for (const transitionCode of ['APPROVE', 'REJECT']) {
        await expect(
          purchases.moveManually(instanceId, transitionCode, userId),
        ).rejects.toMatchObject({ message: 'workflows.approvalStillPending', statusCode: 400 });
      }
    }
    expect(purchases.resultByRequest.size).toBe(0);

    // Màn hình cũng phải thấy nút bị khóa kèm lý do
    const detail = await service.getInstanceById(instanceId, user(MANAGER_ID));
    expect(detail.availableTransitions.find((t) => t.code === 'APPROVE')).toMatchObject({
      allowed: false,
      blockedReasons: ['Hồ sơ còn bước đang chờ duyệt'],
    });
  });

  it('chỉ người tạo được rút hồ sơ đang chờ duyệt về nháp, rồi gửi lại được', async () => {
    const { purchases } = createModule();
    const instanceId = await purchases.submit('PR-1');
    await expect(purchases.moveManually(instanceId, 'WITHDRAW', OUTSIDER_ID)).rejects.toMatchObject(
      { message: 'workflows.approvalStillPending' },
    );

    const withdrawn = await purchases.moveManually(instanceId, 'WITHDRAW', EMPLOYEE_ID);
    expect(withdrawn.currentStateCode).toBe('DRAFT');

    await purchases.moveManually(instanceId, 'SUBMIT', EMPLOYEE_ID);
    await purchases.approve(instanceId, MANAGER_ID);
    await purchases.approve(instanceId, FINANCE_ID);
    expect(purchases.resultByRequest.get('PR-1')).toBe('COMPLETED');
  });

  it('không tìm được người duyệt thì không gửi được, người gửi không tự duyệt được hồ sơ của mình', async () => {
    const { service, usersPublicService } = createModule();
    jest.spyOn(usersPublicService, 'resolveApproverChain').mockResolvedValue([]);
    await service.createDefinition({
      code: 'LEAVE_APPROVAL',
      name: 'Nghỉ phép',
      targetEntityType: 'leave_request',
      defaultSlaHours: 24,
      warningBeforeMinutes: 60,
    });
    const { id } = await service.startWorkflowForEntity({
      workflowCode: 'LEAVE_APPROVAL',
      entityType: 'leave_request',
      entityId: 'LR-1',
      title: 'Nghỉ phép',
      initiatorUserId: EMPLOYEE_ID,
    });

    await expect(
      service.executeTransition(id, { transitionCode: 'SUBMIT' }, user(EMPLOYEE_ID)),
    ).rejects.toMatchObject({ message: 'workflows.noApproverFound', statusCode: 400 });
  });

  it('hồ sơ còn nháp thì không ai ra quyết định duyệt được', async () => {
    const { purchases, eventNames } = createModule();
    const instanceId = await purchases.submit('PR-1');
    await purchases.moveManually(instanceId, 'WITHDRAW', EMPLOYEE_ID);

    await expect(purchases.approve(instanceId, OUTSIDER_ID)).rejects.toMatchObject({
      message: 'workflows.noPendingApprovalStepToDecide',
    });
    expect(eventNames()).not.toContain(WORKFLOW_EVENTS.APPROVAL_DECIDED);
  });

  it('module quên truyền người duyệt thì bị từ chối, bước duyệt vẫn còn nguyên', async () => {
    const { purchases, approvalsService, approvalSteps } = createModule();
    const instanceId = await purchases.submit('PR-1');

    await expect(
      approvalsService.decideInstanceStep(instanceId, { decision: 'APPROVE' }),
    ).rejects.toMatchObject({ message: 'workflows.decisionActorRequired', statusCode: 403 });
    // Nếu cho giao bước khi thiếu người giao, người gửi có thể nhận bước rồi tự duyệt
    const delegateWithoutActor = approvalsService.delegateInstanceStep.bind(approvalsService);
    await expect(delegateWithoutActor(instanceId, { toUserId: EMPLOYEE_ID })).rejects.toMatchObject(
      { message: 'workflows.decisionActorRequired', statusCode: 403 },
    );
    expect([...approvalSteps.values()].map((step) => step.decision)).toEqual([
      'PENDING',
      'PENDING',
    ]);
  });

  it('lưu hỏng thì không phát sự kiện và không gửi thông báo', async () => {
    const { purchases, transaction, events, dispatchedNotifications } = createModule();
    const instanceId = await purchases.submit('PR-1');
    await purchases.approve(instanceId, MANAGER_ID);
    events.clear();
    const noticesBefore = dispatchedNotifications.length;

    transaction.failNextSave = true;
    await expect(purchases.approve(instanceId, FINANCE_ID)).rejects.toThrow('save failed');
    expect(events.getEvents()).toEqual([]);
    expect(dispatchedNotifications).toHaveLength(noticesBefore);
    expect(purchases.resultByRequest.size).toBe(0);
  });

  it('có outbox thì sự kiện được ghi ngay trong giao dịch, không phát thẳng nữa', async () => {
    const { purchases, transaction, events } = createModule();
    const instanceId = await purchases.submit('PR-1');
    await purchases.approve(instanceId, MANAGER_ID);
    events.clear();

    const outboxRows: Array<{ name: string; insideTransaction: boolean }> = [];
    defaultOutboxPublisher.registerWriter(async (event: DomainEvent) => {
      outboxRows.push({ name: event.metadata.dotName, insideTransaction: transaction.isOpen });
      return { persisted: true } as never;
    });
    await purchases.approve(instanceId, FINANCE_ID);

    expect(outboxRows).toEqual([
      { name: WORKFLOW_EVENTS.APPROVAL_DECIDED, insideTransaction: true },
      { name: WORKFLOW_EVENTS.STATE_TRANSITIONED, insideTransaction: true },
      { name: WORKFLOW_EVENTS.INSTANCE_FINISHED, insideTransaction: true },
    ]);
    expect(events.getEvents()).toEqual([]);
  });

  it('đang quét quá hạn mà hồ sơ vừa được duyệt thì giữ nguyên kết quả duyệt', async () => {
    const { service, purchases, instances, instanceRepository, notificationsPublicService } =
      createModule();
    await purchases.submit('PR-1');
    const secondId = await purchases.submit('PR-2');
    await purchases.approve(secondId, MANAGER_ID);

    // Lần quét giữ bản sao cũ của hồ sơ, giống như đọc từ database
    const oldCopies = [...instances.values()].map((item) => ({ ...item }));
    jest
      .spyOn(instanceRepository, 'findRunningInstancesWithDueDate')
      .mockResolvedValue(oldCopies as never);
    jest.spyOn(notificationsPublicService, 'dispatch').mockImplementationOnce(async () => {
      await purchases.approve(secondId, FINANCE_ID);
      return {} as never;
    });
    const result = await service.scanSlaAndNotifyOverdue(new Date(Date.now() + 25 * 3600_000));

    expect(result.overdueMarkedCount).toBe(1);
    expect(purchases.resultByRequest.get('PR-2')).toBe('COMPLETED');
    expect(instances.get(secondId)?.currentStateCode).toBe('APPROVED');
  });

  it('một hồ sơ lưu lỗi khi quét quá hạn thì không báo ai, hồ sơ khác vẫn được nhắc', async () => {
    const { service, purchases, dispatchedNotifications } = createModule();
    await purchases.submit('PR-1');
    const secondId = await purchases.submit('PR-2');
    dispatchedNotifications.length = 0;
    let isFirstWrite = true;
    defaultOutboxPublisher.registerWriter(async () => {
      if (isFirstWrite) {
        isFirstWrite = false;
        throw new Error('outbox down');
      }
      return { persisted: true } as never;
    });

    const result = await service.scanSlaAndNotifyOverdue(new Date(Date.now() + 25 * 3600_000));
    expect(result.overdueInstanceIds).toEqual([secondId]);
    expect(dispatchedNotifications).toHaveLength(1);
  });

  it('người tạo đã rút hồ sơ thì không nhắc quá hạn cho người duyệt cũ nữa', async () => {
    const { service, purchases, dispatchedNotifications } = createModule();
    const instanceId = await purchases.submit('PR-1');
    await purchases.moveManually(instanceId, 'WITHDRAW', EMPLOYEE_ID);
    dispatchedNotifications.length = 0;

    await service.scanSlaAndNotifyOverdue(new Date(Date.now() + 25 * 3600_000));
    expect(dispatchedNotifications.map((notice) => notice['userId'])).toEqual([EMPLOYEE_ID]);
  });

  it('mọi sự kiện khai báo trong manifest đều được phát thật', async () => {
    const { service, purchases, eventNames } = createModule();
    const hoursFromNow = (hours: number) => new Date(Date.now() + hours * 3600_000);
    const instanceId = await purchases.submit('PR-1');
    await service.scanSlaAndNotifyOverdue(hoursFromNow(23.5));
    await service.scanSlaAndNotifyOverdue(hoursFromNow(25));
    await purchases.approve(instanceId, MANAGER_ID);
    await purchases.cancel(instanceId, 'Không cần mua nữa');

    expect(new Set(eventNames())).toEqual(new Set(manifest.events.published));
    expect(new Set(Object.values(WORKFLOW_EVENTS))).toEqual(new Set(manifest.events.published));
  });

  it('mẫu quy trình chỉ tạo một lần; máy khác vừa tạo xong thì coi như đã có', async () => {
    const { service, purchases } = createModule();
    await purchases.prepareWorkflow();
    await purchases.prepareWorkflow();
    const definitions = await service.listDefinitionsPaginated({ page: 1, limit: 20 });
    expect(definitions.data).toHaveLength(1);

    const other = createModule();
    jest
      .spyOn(other.service, 'createDefinition')
      .mockRejectedValue(new ConflictAppException('DUPLICATE_RESOURCE'));
    await expect(other.purchases.prepareWorkflow()).resolves.toBeUndefined();
  });
});

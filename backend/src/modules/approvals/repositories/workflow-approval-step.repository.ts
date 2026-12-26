import { Injectable, Optional } from '@nestjs/common';
import { DataSource, In } from 'typeorm';
import { BaseTypeOrmRepository, TransactionManager } from '@packages/database/index.js';
import {
  type CreateWorkflowApprovalStepInput,
  WORKFLOW_APPROVAL_DECISION,
  WORKFLOW_APPROVAL_MODE,
} from '../contracts/index.js';
import { WorkflowApprovalStepEntity } from '../entities/workflow-approval-step.entity.js';

export type { CreateWorkflowApprovalStepInput };

@Injectable()
export class WorkflowApprovalStepRepository extends BaseTypeOrmRepository<WorkflowApprovalStepEntity> {
  constructor(dataSource: DataSource, @Optional() transactionManager?: TransactionManager) {
    super(WorkflowApprovalStepEntity, dataSource, transactionManager);
  }

  /** Lấy các bước phê duyệt của một hồ sơ quy trình, xếp theo thứ tự bước */
  public async findByInstanceId(workflowInstanceId: number): Promise<WorkflowApprovalStepEntity[]> {
    return this.executeReadOnly((repo) =>
      repo.find({
        where: { workflowInstanceId: Number(workflowInstanceId) },
        order: { stepOrder: 'ASC', id: 'ASC' },
      }),
    );
  }

  /** Lấy các bước phê duyệt của nhiều hồ sơ quy trình trong một lần truy vấn */
  public async findByInstanceIds(
    instanceIds: readonly number[],
  ): Promise<WorkflowApprovalStepEntity[]> {
    if (instanceIds.length === 0) return [];
    return this.executeReadOnly((repo) =>
      repo.find({
        where: { workflowInstanceId: In([...new Set(instanceIds.map(Number))]) },
        order: { stepOrder: 'ASC', id: 'ASC' },
      }),
    );
  }

  /** Lưu một loạt bước phê duyệt mới, mặc định ở trạng thái chờ duyệt */
  public async createSteps(
    inputs: readonly CreateWorkflowApprovalStepInput[],
  ): Promise<WorkflowApprovalStepEntity[]> {
    if (inputs.length === 0) return [];
    const entities = inputs.map((input) =>
      this.repository.create({
        workflowInstanceId: Number(input.workflowInstanceId),
        stateCode: input.stateCode.trim().toUpperCase(),
        stepOrder: input.stepOrder,
        approvalMode: input.approvalMode ?? WORKFLOW_APPROVAL_MODE.SINGLE,
        approverUserId: input.approverUserId ?? null,
        delegatedFromUserId: input.delegatedFromUserId ?? null,
        approverRoleCode: input.approverRoleCode ?? null,
        decision: input.decision ?? WORKFLOW_APPROVAL_DECISION.PENDING,
        comment: null,
        decidedAt: null,
        decidedByUserId: null,
      }),
    );
    return this.repository.save(entities);
  }
}

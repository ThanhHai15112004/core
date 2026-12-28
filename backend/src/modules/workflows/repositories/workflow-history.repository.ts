import { Injectable, Optional } from '@nestjs/common';
import { DataSource, In } from 'typeorm';
import { BaseTypeOrmRepository, TransactionManager } from '@packages/database/index.js';
import { WorkflowHistoryEntity } from '../entities/workflow-history.entity.js';
import {
  WORKFLOW_HISTORY_ACTION_TYPE,
  type WorkflowHistoryActionType,
} from '../enum/workflows.enum.js';
import type { WorkflowTriggeredActionResult } from '../types/workflows.types.js';

export interface RecordWorkflowHistoryInput {
  readonly workflowInstanceId: number;
  readonly transitionCode?: string | null | undefined;
  readonly actionType?: WorkflowHistoryActionType | undefined;
  readonly fromStateCode?: string | null | undefined;
  readonly toStateCode: string;
  readonly actorUserId?: number | null | undefined;
  readonly reason?: string | null | undefined;
  readonly triggeredActions?: readonly WorkflowTriggeredActionResult[] | undefined;
  readonly metadata?: Record<string, unknown> | null | undefined;
}

@Injectable()
export class WorkflowHistoryRepository extends BaseTypeOrmRepository<WorkflowHistoryEntity> {
  constructor(dataSource: DataSource, @Optional() transactionManager?: TransactionManager) {
    super(WorkflowHistoryEntity, dataSource, transactionManager);
  }

  /** Lấy lịch sử xử lý của một hồ sơ quy trình, cũ nhất trước */
  public async findByInstanceId(workflowInstanceId: number): Promise<WorkflowHistoryEntity[]> {
    return this.executeReadOnly((repo) =>
      repo.find({
        where: { workflowInstanceId: Number(workflowInstanceId) },
        order: { id: 'ASC' },
      }),
    );
  }

  /** Lấy lịch sử xử lý của nhiều hồ sơ quy trình một lượt, cũ nhất trước */
  public async findByInstanceIds(
    workflowInstanceIds: readonly number[],
  ): Promise<WorkflowHistoryEntity[]> {
    if (workflowInstanceIds.length === 0) return [];
    return this.executeReadOnly((repo) =>
      repo.find({
        where: { workflowInstanceId: In(workflowInstanceIds.map(Number)) },
        order: { id: 'ASC' },
      }),
    );
  }

  /** Lưu một dòng lịch sử của hồ sơ: từ trạng thái nào sang đâu, ai làm, lý do gì */
  public async recordHistory(input: RecordWorkflowHistoryInput): Promise<WorkflowHistoryEntity> {
    const entity = this.repository.create({
      workflowInstanceId: Number(input.workflowInstanceId),
      transitionCode: input.transitionCode ?? null,
      actionType: input.actionType ?? WORKFLOW_HISTORY_ACTION_TYPE.TRANSITION,
      fromStateCode: input.fromStateCode ?? null,
      toStateCode: input.toStateCode.trim().toUpperCase(),
      actorUserId: input.actorUserId ?? null,
      reason: input.reason ?? null,
      triggeredActionsJson: input.triggeredActions ? JSON.stringify(input.triggeredActions) : null,
      metadataJson: input.metadata ? JSON.stringify(input.metadata) : null,
    });
    return this.repository.save(entity);
  }

  /** Ghi kết quả các việc kèm theo (thông báo, job) vào dòng lịch sử đã lưu */
  public async saveTriggeredActions(id: number, triggeredActions: unknown): Promise<void> {
    await this.repository.update(
      { id: Number(id) },
      { triggeredActionsJson: JSON.stringify(triggeredActions) },
    );
  }
}

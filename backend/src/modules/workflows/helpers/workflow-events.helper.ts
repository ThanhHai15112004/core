import { Logger } from '@nestjs/common';
import { defaultDomainEventBus, defaultOutboxPublisher } from '@packages/kernel/index.js';
import {
  WORKFLOW_EVENTS,
  WORKFLOW_INSTANCE_STATUS,
  getWorkflowInstanceStatusName,
  type WorkflowApprovalDecision,
  type WorkflowEventName,
} from '../contracts/index.js';
import type { WorkflowInstanceEntity } from '../entities/workflow-instance.entity.js';
import type { AfterCommitJobs } from './workflow-instance-execution.helper.js';

const logger = new Logger('WorkflowEvents');

interface WorkflowEventInput {
  readonly eventName: WorkflowEventName;
  readonly instance: WorkflowInstanceEntity;
  readonly actorId: number | null;
  readonly details?: {
    readonly fromStateCode?: string;
    readonly transitionCode?: string;
    readonly decision?: WorkflowApprovalDecision;
  };
  /** Việc chờ lưu xong mới chạy */
  readonly afterCommit: AfterCommitJobs;
}

/**
 * Báo sự kiện của hồ sơ. Không kèm lý do hay ghi chú, vì webhook có thể gửi nội dung này ra ngoài hệ thống.
 * Ghi vào outbox cùng giao dịch, chưa có outbox thì đợi lưu xong mới phát thẳng.
 */
export async function publishWorkflowEvent(input: WorkflowEventInput): Promise<void> {
  const { eventName, instance, actorId, details, afterCommit } = input;
  const event = defaultDomainEventBus.resolveEvent({
    type: eventName,
    dotName: eventName,
    sourceModule: 'workflows',
    aggregateType: 'workflow_instance',
    aggregateId: instance.id,
    payload: {
      instanceId: Number(instance.id),
      workflowCode: instance.workflowCode,
      entityType: instance.entityType,
      entityId: instance.entityId,
      stateCode: instance.currentStateCode,
      status: getWorkflowInstanceStatusName(instance.status),
      actorId,
      ...details,
    },
  });

  const { persisted } = await defaultOutboxPublisher.enqueue(event);
  if (persisted) return;

  // Dữ liệu đã lưu xong nên nơi nhận bị lỗi thì chỉ ghi cảnh báo
  afterCommit.push(async () => {
    try {
      await defaultDomainEventBus.publish(event);
    } catch (err) {
      logger.warn(`Failed to publish event ${eventName}: ${String(err)}`);
    }
  });
}

/** Hồ sơ vừa duyệt xong, bị từ chối hoặc bị hủy thì báo kết quả cuối cùng; còn đang chạy thì bỏ qua */
export async function publishFinishedEvent(
  input: Omit<WorkflowEventInput, 'eventName' | 'details'>,
): Promise<void> {
  const { status } = input.instance;
  if (status === WORKFLOW_INSTANCE_STATUS.RUNNING) return;
  if (status === WORKFLOW_INSTANCE_STATUS.CANCELLED) {
    await publishWorkflowEvent({ ...input, eventName: WORKFLOW_EVENTS.INSTANCE_CANCELLED });
  }
  await publishWorkflowEvent({ ...input, eventName: WORKFLOW_EVENTS.INSTANCE_FINISHED });
}

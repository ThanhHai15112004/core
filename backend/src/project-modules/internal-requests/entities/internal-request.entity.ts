import { Column, Entity, Index } from 'typeorm';
import { VersionedTypeOrmEntity } from '@packages/database/index.js';
import {
  INTERNAL_REQUEST_CATEGORY,
  INTERNAL_REQUEST_PRIORITY,
  INTERNAL_REQUEST_STATUS,
  type InternalRequestCategoryCode,
  type InternalRequestPriorityCode,
  type InternalRequestStatusCode,
} from '../constants/internal-requests.constants.js';

/**
 * Thực thể Yêu cầu nội bộ (Module nghiệp vụ mẫu Core V1).
 * Kế thừa `VersionedTypeOrmEntity` để hỗ trợ Optimistic Locking (`version`) và xóa mềm (`deleted_at`).
 */
@Entity({ name: 'internal_requests' })
@Index('UQ_internal_requests_code', ['code'], { unique: true })
@Index('IDX_internal_requests_status_priority', ['statusCode', 'priorityCode'])
@Index('IDX_internal_requests_requester_org', ['requesterId', 'organizationUnitId'])
export class InternalRequestEntity extends VersionedTypeOrmEntity {
  @Column({ name: 'code', type: 'varchar', length: 64 })
  public code!: string;

  @Column({ name: 'title', type: 'varchar', length: 255 })
  public title!: string;

  @Column({ name: 'description', type: 'text', nullable: true })
  public description!: string | null;

  @Column({
    name: 'category_code',
    type: 'varchar',
    length: 50,
    default: INTERNAL_REQUEST_CATEGORY.IT_SUPPORT,
  })
  public categoryCode!: InternalRequestCategoryCode;

  @Column({
    name: 'priority_code',
    type: 'varchar',
    length: 24,
    default: INTERNAL_REQUEST_PRIORITY.NORMAL,
  })
  public priorityCode!: InternalRequestPriorityCode;

  @Column({
    name: 'status_code',
    type: 'varchar',
    length: 32,
    default: INTERNAL_REQUEST_STATUS.DRAFT,
  })
  public statusCode!: InternalRequestStatusCode;

  @Column({ name: 'estimated_amount', type: 'double precision', nullable: true })
  public estimatedAmount!: number | null;

  @Column({ name: 'requester_id', type: 'int' })
  public requesterId!: number;

  @Column({ name: 'organization_unit_id', type: 'int', nullable: true })
  public organizationUnitId!: number | null;

  @Column({ name: 'assignee_id', type: 'int', nullable: true })
  public assigneeId!: number | null;

  @Column({ name: 'approver_id', type: 'int', nullable: true })
  public approverId!: number | null;

  @Column({ name: 'attachment_file_ids_json', type: 'text', nullable: true })
  public attachmentFileIdsJson!: string | null;

  @Column({ name: 'decision_note', type: 'text', nullable: true })
  public decisionNote!: string | null;

  @Column({ name: 'submitted_at', type: 'timestamp', nullable: true })
  public submittedAt!: Date | null;

  @Column({ name: 'decided_at', type: 'timestamp', nullable: true })
  public decidedAt!: Date | null;

  @Column({ name: 'due_date', type: 'timestamp', nullable: true })
  public dueDate!: Date | null;
}

import { Column, Entity, Index } from 'typeorm';
import { VersionedTypeOrmEntity } from '@packages/database/index.js';
import type {
  PilotFeedbackCategory,
  PilotFeedbackSeverity,
  PilotFeedbackStatus,
} from '@packages/kernel/index.js';

@Entity({ name: 'core_pilot_feedbacks' })
@Index('UQ_core_pilot_feedbacks_code', ['feedbackCode'], { unique: true })
@Index('IDX_core_pilot_feedbacks_project_status', ['projectCode', 'status', 'severity'])
export class CorePilotFeedbackEntity extends VersionedTypeOrmEntity {
  @Column({ name: 'feedback_code', type: 'varchar', length: 64 })
  public feedbackCode!: string;

  @Column({ name: 'project_code', type: 'varchar', length: 80 })
  public projectCode!: string;

  @Column({ name: 'module_name', type: 'varchar', length: 80, nullable: true })
  public moduleName!: string | null;

  @Column({ name: 'severity', type: 'varchar', length: 24, default: 'minor' })
  public severity!: PilotFeedbackSeverity;

  @Column({ name: 'category', type: 'varchar', length: 32, default: 'ux' })
  public category!: PilotFeedbackCategory;

  @Column({ name: 'status', type: 'varchar', length: 24, default: 'OPEN' })
  public status!: PilotFeedbackStatus;

  @Column({ name: 'reporter', type: 'varchar', length: 120 })
  public reporter!: string;

  @Column({ name: 'title', type: 'varchar', length: 200 })
  public title!: string;

  @Column({ name: 'description', type: 'text', nullable: true })
  public description!: string | null;

  @Column({ name: 'resolution_note', type: 'text', nullable: true })
  public resolutionNote!: string | null;

  @Column({ name: 'resolved_by', type: 'varchar', length: 120, nullable: true })
  public resolvedBy!: string | null;

  @Column({ name: 'resolved_at', type: 'timestamp', nullable: true })
  public resolvedAt!: Date | null;
}

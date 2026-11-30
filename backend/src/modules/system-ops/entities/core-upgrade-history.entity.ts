import { Column, Entity, Index } from 'typeorm';
import { VersionedTypeOrmEntity } from '@packages/database/index.js';

export type UpgradeHistoryMode = 'PREVIEW' | 'APPLIED' | 'FAILED';

@Entity({ name: 'core_upgrade_histories' })
@Index('UQ_core_upgrade_histories_code', ['upgradeCode'], { unique: true })
@Index('IDX_core_upgrade_histories_target', ['targetType', 'targetName', 'executedAt'])
export class CoreUpgradeHistoryEntity extends VersionedTypeOrmEntity {
  @Column({ name: 'upgrade_code', type: 'varchar', length: 64 })
  public upgradeCode!: string;

  @Column({ name: 'target_type', type: 'varchar', length: 24 })
  public targetType!: 'CORE' | 'MODULE';

  @Column({ name: 'target_name', type: 'varchar', length: 80 })
  public targetName!: string;

  @Column({ name: 'from_version', type: 'varchar', length: 40 })
  public fromVersion!: string;

  @Column({ name: 'to_version', type: 'varchar', length: 40 })
  public toVersion!: string;

  @Column({ type: 'varchar', length: 24, default: 'APPLIED' })
  public mode!: UpgradeHistoryMode;

  @Column({ name: 'compatibility_status', type: 'varchar', length: 24, default: 'COMPATIBLE' })
  public compatibilityStatus!: string;

  @Column({ name: 'has_breaking_changes', type: 'boolean', default: false })
  public hasBreakingChanges!: boolean;

  @Column({ name: 'has_migrations', type: 'boolean', default: false })
  public hasMigrations!: boolean;

  @Column({ name: 'preview_summary_json', type: 'text', nullable: true })
  public previewSummaryJson!: string | null;

  @Column({ name: 'rollback_guide_json', type: 'text', nullable: true })
  public rollbackGuideJson!: string | null;

  @Column({ name: 'error_message', type: 'text', nullable: true })
  public errorMessage!: string | null;

  @Column({ name: 'executed_by', type: 'varchar', length: 120 })
  public executedBy!: string;

  @Column({ name: 'executed_at', type: 'timestamp', default: () => 'CURRENT_TIMESTAMP' })
  public executedAt!: Date;
}

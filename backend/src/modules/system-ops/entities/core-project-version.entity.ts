import { Column, Entity, Index } from 'typeorm';
import { VersionedTypeOrmEntity } from '@packages/database/index.js';
import type { ProjectFleetOutdatedLevel, ProjectUpgradePriority } from '@packages/kernel/index.js';

@Entity({ name: 'core_project_versions' })
@Index('UQ_core_project_versions_code', ['projectCode'], { unique: true })
@Index('IDX_core_project_versions_priority', ['upgradePriority', 'lastReportedAt'])
export class CoreProjectVersionEntity extends VersionedTypeOrmEntity {
  @Column({ name: 'project_code', type: 'varchar', length: 80 })
  public projectCode!: string;

  @Column({ name: 'project_name', type: 'varchar', length: 160 })
  public projectName!: string;

  @Column({ type: 'varchar', length: 32, default: 'production' })
  public environment!: string;

  @Column({ name: 'repository_url', type: 'varchar', length: 300, nullable: true })
  public repositoryUrl!: string | null;

  @Column({ name: 'owner_team', type: 'varchar', length: 120, nullable: true })
  public ownerTeam!: string | null;

  @Column({ name: 'core_version', type: 'varchar', length: 40 })
  public coreVersion!: string;

  @Column({ name: 'module_versions_json', type: 'text', nullable: true })
  public moduleVersionsJson!: string | null;

  @Column({ name: 'outdated_level', type: 'varchar', length: 24, default: 'UP_TO_DATE' })
  public outdatedLevel!: ProjectFleetOutdatedLevel;

  @Column({ name: 'vulnerable_count', type: 'int', default: 0 })
  public vulnerableCount!: number;

  @Column({ name: 'upgrade_priority', type: 'varchar', length: 24, default: 'LOW' })
  public upgradePriority!: ProjectUpgradePriority;

  @Column({ name: 'advisories_json', type: 'text', nullable: true })
  public advisoriesJson!: string | null;

  @Column({ type: 'text', nullable: true })
  public notes!: string | null;

  @Column({ name: 'last_reported_at', type: 'timestamp', default: () => 'CURRENT_TIMESTAMP' })
  public lastReportedAt!: Date;
}

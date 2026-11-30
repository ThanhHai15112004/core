import type { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Migration: CreateCoreVersioningTables (2026-11-30)
 * Triển khai Section 15.5 — Quản lý phiên bản và nâng cấp Core:
 * - `core_project_versions`: Theo dõi phiên bản Core/Module của các dự án triển khai, cảnh báo lỗ hổng và xếp hạng ưu tiên nâng cấp.
 * - `core_upgrade_histories`: Lưu lịch sử xem trước & nâng cấp Core/Module kèm thông tin tương thích và hướng dẫn rollback.
 */
export class CreateCoreVersioningTables1764400000000 implements MigrationInterface {
  public readonly name = 'CreateCoreVersioningTables1764400000000';
  public readonly phase = 'expand' as const;

  public async up(queryRunner: QueryRunner): Promise<void> {
    const isPostgres = queryRunner.connection.options.type === 'postgres';
    const pkDef = isPostgres ? 'SERIAL PRIMARY KEY' : 'INT AUTO_INCREMENT PRIMARY KEY';

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS core_project_versions (
        id ${pkDef},
        project_code VARCHAR(80) NOT NULL,
        project_name VARCHAR(160) NOT NULL,
        environment VARCHAR(32) NOT NULL DEFAULT 'production',
        repository_url VARCHAR(300) NULL,
        owner_team VARCHAR(120) NULL,
        core_version VARCHAR(40) NOT NULL,
        module_versions_json TEXT NULL,
        outdated_level VARCHAR(24) NOT NULL DEFAULT 'UP_TO_DATE',
        vulnerable_count INT NOT NULL DEFAULT 0,
        upgrade_priority VARCHAR(24) NOT NULL DEFAULT 'LOW',
        advisories_json TEXT NULL,
        notes TEXT NULL,
        last_reported_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
        version INT NOT NULL DEFAULT 1,
        created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
        deleted_at TIMESTAMP NULL
      )
    `);

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS core_upgrade_histories (
        id ${pkDef},
        upgrade_code VARCHAR(64) NOT NULL,
        target_type VARCHAR(24) NOT NULL,
        target_name VARCHAR(80) NOT NULL,
        from_version VARCHAR(40) NOT NULL,
        to_version VARCHAR(40) NOT NULL,
        mode VARCHAR(24) NOT NULL DEFAULT 'APPLIED',
        compatibility_status VARCHAR(24) NOT NULL DEFAULT 'COMPATIBLE',
        has_breaking_changes BOOLEAN NOT NULL DEFAULT FALSE,
        has_migrations BOOLEAN NOT NULL DEFAULT FALSE,
        preview_summary_json TEXT NULL,
        rollback_guide_json TEXT NULL,
        error_message TEXT NULL,
        executed_by VARCHAR(120) NOT NULL,
        executed_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
        version INT NOT NULL DEFAULT 1,
        created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
        deleted_at TIMESTAMP NULL
      )
    `);

    if (isPostgres) {
      await queryRunner.query(
        'CREATE UNIQUE INDEX IF NOT EXISTS "UQ_core_project_versions_code" ON core_project_versions (project_code)',
      );
      await queryRunner.query(
        'CREATE INDEX IF NOT EXISTS "IDX_core_project_versions_priority" ON core_project_versions (upgrade_priority, last_reported_at)',
      );
      await queryRunner.query(
        'CREATE UNIQUE INDEX IF NOT EXISTS "UQ_core_upgrade_histories_code" ON core_upgrade_histories (upgrade_code)',
      );
      await queryRunner.query(
        'CREATE INDEX IF NOT EXISTS "IDX_core_upgrade_histories_target" ON core_upgrade_histories (target_type, target_name, executed_at)',
      );
    }
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query('DROP TABLE IF EXISTS core_upgrade_histories');
    await queryRunner.query('DROP TABLE IF EXISTS core_project_versions');
  }
}

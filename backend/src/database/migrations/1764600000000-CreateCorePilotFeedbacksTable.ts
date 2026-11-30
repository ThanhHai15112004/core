import type { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Migration: CreateCorePilotFeedbacksTable (2026-11-30)
 * Triển khai Section 15.7 — Lưu phản hồi từ dự án Pilot có người dùng thật
 * để liên kết trực tiếp với cổng kiểm định phát hành Core V1 Stable (`release:check`).
 */
export class CreateCorePilotFeedbacksTable1764600000000 implements MigrationInterface {
  public readonly name = 'CreateCorePilotFeedbacksTable1764600000000';
  public readonly phase = 'expand' as const;

  public async up(queryRunner: QueryRunner): Promise<void> {
    const isPostgres = queryRunner.connection.options.type === 'postgres';
    const pkDef = isPostgres ? 'SERIAL PRIMARY KEY' : 'INT AUTO_INCREMENT PRIMARY KEY';

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS core_pilot_feedbacks (
        id ${pkDef},
        feedback_code VARCHAR(64) NOT NULL,
        project_code VARCHAR(80) NOT NULL,
        module_name VARCHAR(80) NULL,
        severity VARCHAR(24) NOT NULL DEFAULT 'minor',
        category VARCHAR(32) NOT NULL DEFAULT 'ux',
        status VARCHAR(24) NOT NULL DEFAULT 'OPEN',
        reporter VARCHAR(120) NOT NULL,
        title VARCHAR(200) NOT NULL,
        description TEXT NULL,
        resolution_note TEXT NULL,
        resolved_by VARCHAR(120) NULL,
        resolved_at TIMESTAMP NULL,
        version INT NOT NULL DEFAULT 1,
        created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
        deleted_at TIMESTAMP NULL
      )
    `);

    if (isPostgres) {
      await queryRunner.query(
        'CREATE UNIQUE INDEX IF NOT EXISTS "UQ_core_pilot_feedbacks_code" ON core_pilot_feedbacks (feedback_code)',
      );
      await queryRunner.query(
        'CREATE INDEX IF NOT EXISTS "IDX_core_pilot_feedbacks_project_status" ON core_pilot_feedbacks (project_code, status, severity)',
      );
    }
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query('DROP TABLE IF EXISTS core_pilot_feedbacks');
  }
}

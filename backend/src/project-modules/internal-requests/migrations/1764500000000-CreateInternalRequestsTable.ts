import type { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Migration: CreateInternalRequestsTable (2026-11-30)
 * Triển khai Section 15.7 — Bảng nghiệp vụ mẫu `internal_requests` (Quản lý yêu cầu nội bộ).
 * Đặt tại `project-modules/internal-requests/migrations/` để kiểm chứng auto-discovery migration của project-module.
 */
export class CreateInternalRequestsTable1764500000000 implements MigrationInterface {
  public readonly name = 'CreateInternalRequestsTable1764500000000';
  public readonly phase = 'expand' as const;

  /** Tạo bảng internal_requests; riêng PostgreSQL thì tạo thêm các chỉ mục */
  public async up(queryRunner: QueryRunner): Promise<void> {
    const isPostgres = queryRunner.connection.options.type === 'postgres';
    const pkDef = isPostgres ? 'SERIAL PRIMARY KEY' : 'INT AUTO_INCREMENT PRIMARY KEY';
    const amountType = isPostgres ? 'DOUBLE PRECISION' : 'DOUBLE';

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS internal_requests (
        id ${pkDef},
        code VARCHAR(64) NOT NULL,
        title VARCHAR(255) NOT NULL,
        description TEXT NULL,
        category_code VARCHAR(50) NOT NULL DEFAULT 'IT_SUPPORT',
        priority_code VARCHAR(24) NOT NULL DEFAULT 'NORMAL',
        status_code VARCHAR(32) NOT NULL DEFAULT 'DRAFT',
        estimated_amount ${amountType} NULL,
        requester_id INT NOT NULL,
        organization_unit_id INT NULL,
        assignee_id INT NULL,
        approver_id INT NULL,
        attachment_file_ids_json TEXT NULL,
        decision_note TEXT NULL,
        submitted_at TIMESTAMP NULL,
        decided_at TIMESTAMP NULL,
        due_date TIMESTAMP NULL,
        version INT NOT NULL DEFAULT 1,
        created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
        deleted_at TIMESTAMP NULL
      )
    `);

    if (isPostgres) {
      await queryRunner.query(
        'CREATE UNIQUE INDEX IF NOT EXISTS "UQ_internal_requests_code" ON internal_requests (code)',
      );
      await queryRunner.query(
        'CREATE INDEX IF NOT EXISTS "IDX_internal_requests_status_priority" ON internal_requests (status_code, priority_code)',
      );
      await queryRunner.query(
        'CREATE INDEX IF NOT EXISTS "IDX_internal_requests_requester_org" ON internal_requests (requester_id, organization_unit_id)',
      );
    }
  }

  /** Hoàn tác migration: xóa bảng internal_requests cùng toàn bộ dữ liệu */
  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query('DROP TABLE IF EXISTS internal_requests');
  }
}

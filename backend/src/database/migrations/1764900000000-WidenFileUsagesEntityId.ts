import type { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Nới `file_usages.entity_id` từ 100 lên 128 ký tự, bằng `record_comments.entity_id`.
 * Trước đó, bình luận có tệp đính kèm bị lỗi khi mã bản ghi dài hơn 100 ký tự.
 */
export class WidenFileUsagesEntityId1764900000000 implements MigrationInterface {
  public readonly name = 'WidenFileUsagesEntityId1764900000000';
  // Nới cột không làm hỏng code cũ, nhưng preflight yêu cầu mọi lệnh đổi kiểu cột phải khai báo `contract`
  public readonly phase = 'contract' as const;

  public async up(queryRunner: QueryRunner): Promise<void> {
    const isPostgres = queryRunner.connection.options.type === 'postgres';
    await queryRunner.query(
      isPostgres
        ? 'ALTER TABLE file_usages ALTER COLUMN entity_id TYPE VARCHAR(128)'
        : 'ALTER TABLE file_usages MODIFY COLUMN entity_id VARCHAR(128) NOT NULL',
    );
  }

  /** Nếu đã có mã dài hơn 100 ký tự thì database báo lỗi, không tự cắt dữ liệu. */
  public async down(queryRunner: QueryRunner): Promise<void> {
    const isPostgres = queryRunner.connection.options.type === 'postgres';
    await queryRunner.query(
      isPostgres
        ? 'ALTER TABLE file_usages ALTER COLUMN entity_id TYPE VARCHAR(100)'
        : 'ALTER TABLE file_usages MODIFY COLUMN entity_id VARCHAR(100) NOT NULL',
    );
  }
}

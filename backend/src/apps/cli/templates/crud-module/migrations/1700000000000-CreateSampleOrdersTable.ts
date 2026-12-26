import type { MigrationInterface, QueryRunner } from 'typeorm';

/** Tên bảng trong dấu nháy của từng loại database, để tên như `order` cũng dùng được. */
const quotedTableName = (queryRunner: QueryRunner) =>
  queryRunner.connection.driver.escape('sample_orders');

/** Tạo bảng `sample_orders`. */
export class CreateSampleOrdersTable1700000000000 implements MigrationInterface {
  public readonly name = 'CreateSampleOrdersTable1700000000000';
  public readonly phase = 'expand' as const;

  /** Tạo bảng khi chạy migration. */
  public async up(queryRunner: QueryRunner): Promise<void> {
    const isPostgres = queryRunner.connection.options.type === 'postgres';
    const idColumn = isPostgres ? 'SERIAL PRIMARY KEY' : 'INT AUTO_INCREMENT PRIMARY KEY';

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS ${quotedTableName(queryRunner)} (
        id ${idColumn},
        title VARCHAR(255) NOT NULL,
        description TEXT NULL,
        created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
        deleted_at TIMESTAMP NULL
      )
    `);
  }

  /** Xóa bảng khi lùi migration, dữ liệu trong bảng mất theo. */
  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS ${quotedTableName(queryRunner)}`); // sast-ok: validated identifier
  }
}

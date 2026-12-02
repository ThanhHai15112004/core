import type { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Migration: AddSettingsI18nLabelsColumns (2026-12-02)
 * Bổ sung cột đa ngôn ngữ (`labels_json`, `descriptions_json`) cho `setting_groups` và `system_settings`.
 */
export class AddSettingsI18nLabelsColumns1764700000000 implements MigrationInterface {
  public readonly name = 'AddSettingsI18nLabelsColumns1764700000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    const isPostgres = queryRunner.connection.options.type === 'postgres';

    if (isPostgres) {
      await queryRunner.query(
        'ALTER TABLE setting_groups ADD COLUMN IF NOT EXISTS labels_json TEXT NULL',
      );
      await queryRunner.query(
        'ALTER TABLE setting_groups ADD COLUMN IF NOT EXISTS descriptions_json TEXT NULL',
      );
      await queryRunner.query(
        'ALTER TABLE system_settings ADD COLUMN IF NOT EXISTS labels_json TEXT NULL',
      );
      await queryRunner.query(
        'ALTER TABLE system_settings ADD COLUMN IF NOT EXISTS descriptions_json TEXT NULL',
      );
      return;
    }

    const targets: Array<{ table: string; columns: readonly string[] }> = [
      { table: 'setting_groups', columns: ['labels_json', 'descriptions_json'] },
      { table: 'system_settings', columns: ['labels_json', 'descriptions_json'] },
    ];

    for (const target of targets) {
      for (const col of target.columns) {
        const hasCol = await queryRunner.hasColumn(target.table, col);
        if (!hasCol) {
          await queryRunner.query(`ALTER TABLE ${target.table} ADD COLUMN ${col} TEXT NULL`);
        }
      }
    }
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    const isPostgres = queryRunner.connection.options.type === 'postgres';

    if (isPostgres) {
      await queryRunner.query(
        'ALTER TABLE system_settings DROP COLUMN IF EXISTS descriptions_json',
      );
      await queryRunner.query('ALTER TABLE system_settings DROP COLUMN IF EXISTS labels_json');
      await queryRunner.query(
        'ALTER TABLE setting_groups DROP COLUMN IF EXISTS descriptions_json',
      );
      await queryRunner.query('ALTER TABLE setting_groups DROP COLUMN IF EXISTS labels_json');
      return;
    }

    const targets: Array<{ table: string; columns: readonly string[] }> = [
      { table: 'system_settings', columns: ['descriptions_json', 'labels_json'] },
      { table: 'setting_groups', columns: ['descriptions_json', 'labels_json'] },
    ];

    for (const target of targets) {
      for (const col of target.columns) {
        const hasCol = await queryRunner.hasColumn(target.table, col);
        if (hasCol) {
          await queryRunner.query(`ALTER TABLE ${target.table} DROP COLUMN ${col}`);
        }
      }
    }
  }
}

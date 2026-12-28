import type { TestingModule } from '@nestjs/testing';
import { FeatureFlagHistoryRepository } from '@modules/feature-flags/repositories/feature-flag-history.repository.js';
import { FeatureFlagRepository } from '@modules/feature-flags/repositories/feature-flag.repository.js';
import { MenuRepository } from '@modules/navigation/repositories/menu.repository.js';
import { SettingGroupRepository } from '@modules/settings/repositories/setting-group.repository.js';
import { SystemSettingHistoryRepository } from '@modules/settings/repositories/system-setting-history.repository.js';
import { SystemSettingScopeRepository } from '@modules/settings/repositories/system-setting-scope.repository.js';
import { SystemSettingRepository } from '@modules/settings/repositories/system-setting.repository.js';

type Row = Record<string, unknown> & { id: number };

/** Một bảng giả lập trong RAM: lưu, tìm theo khóa và liệt kê. */
function createTable(keyColumn: string) {
  const rows = new Map<number, Row>();
  const findByKey = async (key: string) =>
    [...rows.values()].find((row) => row[keyColumn] === key.trim().toLowerCase()) ?? null;

  return {
    rows,
    findByKey,
    findByCode: findByKey,
    findFiltered: async () => [...rows.values()],
    // Lịch sử: dòng mới nhất đứng trước, lọc theo khóa nếu có
    searchFiltered: async (filter?: Record<string, unknown>) =>
      [...rows.values()]
        .filter((row) => !filter?.[keyColumn] || row[keyColumn] === filter[keyColumn])
        .reverse(),
    saveEntity: async (data: Partial<Row>) => {
      const id = data.id ?? rows.size + 1;
      const row = { createdAt: new Date(), ...rows.get(id), ...data, id, updatedAt: new Date() };
      rows.set(id, row);
      return row;
    },
  };
}

/** Bảng giá trị cài đặt theo môi trường và đơn vị. */
function createScopeTable() {
  const table = createTable('settingId');
  const findByScope = async (settingId: number, environment: string, unitId: number | null) =>
    (await table.findFiltered()).find(
      (row) =>
        row.settingId === settingId &&
        row.environment === environment &&
        (row.organizationUnitId ?? null) === unitId,
    ) ?? null;

  const deleteByScope = async (...scope: Parameters<typeof findByScope>) => {
    const existing = await findByScope(...scope);
    return existing ? table.rows.delete(existing.id) : false;
  };

  return {
    saveEntity: table.saveEntity,
    findAllScopes: table.findFiltered,
    findByScope,
    deleteByScope,
  };
}

/** Thay kho dữ liệu của cài đặt, cờ tính năng và menu bằng bản trong RAM, vì test không có database. */
export function useInMemoryConfigTables(moduleFixture: TestingModule): void {
  const replacements = [
    [SettingGroupRepository, createTable('code')],
    [SystemSettingRepository, createTable('settingKey')],
    [SystemSettingHistoryRepository, createTable('settingKey')],
    [SystemSettingScopeRepository, createScopeTable()],
    [FeatureFlagRepository, createTable('flagKey')],
    [FeatureFlagHistoryRepository, createTable('flagKey')],
    [MenuRepository, createTable('code')],
  ] as const;

  for (const [repository, table] of replacements) {
    Object.assign(moduleFixture.get(repository, { strict: false }), table);
  }
}

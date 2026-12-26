import type { SeederContext } from '@packages/database/index.js';

/**
 * Các seeder tự ghi sẵn `id`, nhưng bộ đếm id của Postgres không biết việc đó.
 * Hàm này đẩy bộ đếm qua id lớn nhất; nếu không, bản ghi mới đầu tiên sẽ bị trùng id.
 * Bộ đếm chỉ tiến chứ không lùi, để id của bản ghi đã xóa không bị dùng lại.
 */
export async function moveIdCountersPastSeededRows(
  ctx: SeederContext,
  tables: readonly string[],
): Promise<void> {
  if (ctx.driver !== 'postgres') return;
  for (const table of tables) {
    await ctx.manager.query(
      `SELECT setval(counter, GREATEST(nextval(counter), (SELECT MAX(id) FROM ${table})))
       FROM (SELECT pg_get_serial_sequence('${table}', 'id')::regclass AS counter) AS id_counter`, // sast-ok: validated identifier
    );
  }
}

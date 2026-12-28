import type { EntityManager } from 'typeorm';

export const SAFE_IDENTIFIER = /^[A-Za-z_][A-Za-z0-9_$]{0,63}$/;
const LOGICAL_DUMP_MAX_BYTES = 200 * 1024 * 1024;
const ROWS_PER_BATCH = 1_000;

export interface LogicalDumpTable {
  readonly name: string;
  readonly rowCount: number;
  readonly rows: Record<string, unknown>[];
}

interface DumpSource {
  readonly database: string;
  readonly isPostgres: boolean;
}

// Đọc đủ mọi dòng của mọi bảng; thiếu dòng hoặc dữ liệu quá lớn thì báo lỗi, không cắt bớt
export async function readAllTables(
  manager: EntityManager,
  source: DumpSource,
  maxBytes: number = LOGICAL_DUMP_MAX_BYTES,
): Promise<LogicalDumpTable[]> {
  const tables: LogicalDumpTable[] = [];
  let totalBytes = 0;
  const checkSize = (rows: Record<string, unknown>[]): void => {
    totalBytes += Buffer.byteLength(JSON.stringify(rows));
    if (totalBytes > maxBytes) {
      throw new Error(
        `Database is too large for the logical backup (over ${Math.round(maxBytes / 1024 / 1024)} MB). Install the dump tool (mysqldump/mariadb-dump or pg_dump) and run the backup again.`,
      );
    }
  };

  for (const name of await listTableNames(manager, source)) {
    if (!SAFE_IDENTIFIER.test(name)) {
      throw new Error(`Logical backup cannot read table "${name}": unsupported table name`);
    }
    const rowCount = await countRows(manager, source, name);
    const rows = await readRows(manager, source, name, checkSize);
    if (rows.length !== rowCount) {
      throw new Error(
        `Logical backup is incomplete: table "${name}" has ${rowCount} rows but ${rows.length} were read`,
      );
    }
    tables.push({ name, rowCount, rows });
  }
  return tables;
}

// Bao tên bảng, tên cột theo cú pháp của từng loại database
function quoteName(source: DumpSource, name: string): string {
  return source.isPostgres ? `"${name}"` : `\`${name}\``;
}

// Lấy tên tất cả bảng của database
async function listTableNames(manager: EntityManager, source: DumpSource): Promise<string[]> {
  const found = (await (source.isPostgres
    ? manager.query(
        `SELECT tablename AS table_name FROM pg_tables WHERE schemaname = 'public' ORDER BY tablename`,
      )
    : manager.query(
        `SELECT TABLE_NAME AS table_name FROM information_schema.tables WHERE table_schema = ? ORDER BY TABLE_NAME`,
        [source.database],
      ))) as Array<{ table_name: string }>;
  return found.map((row) => row.table_name);
}

// Đếm số dòng của một bảng để đối chiếu với số dòng đọc được
async function countRows(
  manager: EntityManager,
  source: DumpSource,
  table: string,
): Promise<number> {
  const result = (await manager.query(
    `SELECT COUNT(*) AS cnt FROM ${quoteName(source, table)}`,
  )) as Array<{ cnt: string | number }>;
  return Number(result[0]?.cnt ?? 0);
}

// Lấy các cột khóa chính, dùng để sắp xếp cố định khi đọc từng đợt
async function listKeyColumns(
  manager: EntityManager,
  source: DumpSource,
  table: string,
): Promise<string[]> {
  const found = (await (source.isPostgres
    ? manager.query(
        `SELECT a.attname AS column_name FROM pg_index i JOIN pg_attribute a ON a.attrelid = i.indrelid AND a.attnum = ANY(i.indkey) WHERE i.indrelid = $1::regclass AND i.indisprimary ORDER BY a.attnum`,
        [quoteName(source, table)],
      )
    : manager.query(
        `SELECT COLUMN_NAME AS column_name FROM information_schema.KEY_COLUMN_USAGE WHERE table_schema = ? AND table_name = ? AND constraint_name = 'PRIMARY' ORDER BY ordinal_position`,
        [source.database, table],
      ))) as Array<{ column_name: string }>;
  return found.map((row) => row.column_name);
}

// Đọc hết một bảng theo từng đợt; bảng không có khóa chính thì đọc một lần
async function readRows(
  manager: EntityManager,
  source: DumpSource,
  table: string,
  checkSize: (rows: Record<string, unknown>[]) => void,
): Promise<Record<string, unknown>[]> {
  const selectAll = `SELECT * FROM ${quoteName(source, table)}`;
  const keyColumns = await listKeyColumns(manager, source, table);
  if (keyColumns.length === 0) {
    const allRows = (await manager.query(selectAll)) as Record<string, unknown>[];
    checkSize(allRows);
    return allRows;
  }

  const orderBy = keyColumns.map((column) => quoteName(source, column)).join(', ');
  const rows: Record<string, unknown>[] = [];
  for (;;) {
    const batch = (await manager.query(
      `${selectAll} ORDER BY ${orderBy} LIMIT ${ROWS_PER_BATCH} OFFSET ${rows.length}`,
    )) as Record<string, unknown>[];
    checkSize(batch);
    rows.push(...batch);
    if (batch.length < ROWS_PER_BATCH) return rows;
  }
}

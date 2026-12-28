import { type DataSource, FindOperator } from 'typeorm';

type Row = { id: number } & Record<string, unknown>;
type Condition = Record<string, unknown>;
type EntityClass = new () => object;

/** So chuỗi theo mẫu ILIKE của SQL: % là đoạn bất kỳ, _ là một ký tự, có \ đứng trước thì là chữ thường */
function matchesLike(actual: unknown, pattern: string): boolean {
  const wildcards: Record<string, string> = { '%': '.*', _: '.' };
  const regex = pattern.replace(
    /\\?./gs,
    (part) => wildcards[part] ?? part.slice(-1).replace(/\W/, '\\$&'),
  );
  return typeof actual === 'string' && new RegExp(`^${regex}$`, 'is').test(actual);
}

/** So một giá trị với điều kiện: bằng nhau, In, Not, IsNull hoặc ILike; kiểu khác thì báo lỗi để test không sai ngầm */
function matchesValue(actual: unknown, expected: unknown): boolean {
  if (!(expected instanceof FindOperator)) return actual === expected;
  if (expected.type === 'not') return !matchesValue(actual, expected.child ?? expected.value);
  if (expected.type === 'isNull') return actual === null || actual === undefined;
  if (expected.type === 'in') return (expected.value as unknown as unknown[]).includes(actual);
  if (expected.type === 'ilike') return matchesLike(actual, String(expected.value));
  throw new Error(`RAM database does not support "${expected.type}"`);
}

/** Dòng dữ liệu có khớp một trong các điều kiện không (nhận cả danh sách id như TypeORM) */
function matchesAny(row: Row, where: Condition | readonly (Condition | number)[]): boolean {
  const conditions = Array.isArray(where) ? where : [where];
  return conditions.some((condition: Condition | number) =>
    typeof condition === 'number'
      ? row.id === condition
      : Object.entries(condition).every(([field, expected]) => matchesValue(row[field], expected)),
  );
}

/** Database giả trong RAM để chạy repository thật mà không cần PostgreSQL */
export function createRamDatabase() {
  const tables = new Map<string, Row[]>();
  let nextId = 1;

  /** Lấy bảng của một entity, chưa có thì tạo bảng rỗng */
  const rowsOf = (entity: EntityClass): Row[] => {
    const rows = tables.get(entity.name) ?? [];
    tables.set(entity.name, rows);
    return rows;
  };

  const repositoryOf = (entity: EntityClass) => {
    const rows = rowsOf(entity);
    return {
      find: async ({ where }: { where: Condition }) =>
        rows.filter((row) => matchesAny(row, where)).map((row) => ({ ...row })),
      save: async (input: Partial<Row> | Partial<Row>[]) => {
        for (const item of Array.isArray(input) ? input : [input]) {
          item.id ??= nextId++;
          const saved = rows.find((row) => row.id === item.id);
          if (saved) Object.assign(saved, item);
          else rows.push({ ...item } as Row);
        }
        return input;
      },
      update: async (where: Condition, changes: Partial<Row>) => {
        const found = rows.filter((row) => matchesAny(row, where));
        for (const row of found) Object.assign(row, changes);
        return { affected: found.length };
      },
      delete: async (where: Condition) => {
        const kept = rows.filter((row) => !matchesAny(row, where));
        const affected = rows.length - kept.length;
        rows.splice(0, rows.length, ...kept);
        return { affected };
      },
    };
  };

  const dataSource = {
    isInitialized: true,
    manager: { getRepository: repositoryOf },
  } as unknown as DataSource;
  return { dataSource, rowsOf, repositoryOf };
}

import type { TransactionManager } from '@packages/database/index.js';

/** Transaction giả lập cho test: có lỗi giữa chừng thì trả các bảng về như trước khi chạy. */
export function createInMemoryTransactionManager(
  ...tables: Array<Map<number | string, unknown>>
): TransactionManager {
  const runInTransaction = async <T>(work: () => Promise<T>): Promise<T> => {
    const rowsBefore = tables.map((table) => [...table]);
    try {
      return await work();
    } catch (error) {
      tables.forEach((table, index) => {
        table.clear();
        rowsBefore[index]?.forEach(([key, row]) => table.set(key, row));
      });
      throw error;
    }
  };
  return { runInTransaction } as unknown as TransactionManager;
}

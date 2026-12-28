import type { DataBackfillRunResult } from '@packages/database/index.js';

export const DATABASE_OPS_PUBLIC_SERVICE = Symbol('DATABASE_OPS_PUBLIC_SERVICE');

/** Tên việc trong hàng đợi: sửa dữ liệu lớn theo từng lô */
export const DATABASE_BACKFILL_TOPIC = 'database.backfill';

export interface IDatabaseOpsPublicService {
  /** Chạy một đợt sửa dữ liệu lớn đã xếp hàng và báo tiến độ sau mỗi lô */
  executeJobById(
    jobId: number,
    onExternalProgress?: (snapshot: {
      processedRows: number;
      totalRows: number | null;
      percent: number;
      cursor: string | null;
    }) => Promise<void> | void,
  ): Promise<DataBackfillRunResult>;
}

import { Injectable } from '@nestjs/common';
import { DataSource, type EntityManager } from 'typeorm';
import { BaseTypeOrmRepository } from '@packages/database/index.js';
import { SequenceCounterEntity } from '../entities/sequence-counter.entity.js';

@Injectable()
export class SequenceCounterRepository extends BaseTypeOrmRepository<SequenceCounterEntity> {
  /**
   * Cố ý không nhận TransactionManager: bộ đếm luôn chạy ngoài transaction của nơi gọi, để một
   * transaction dài không khóa bộ đếm của cả hệ thống. Nếu nơi gọi hoàn tác thì số đã cấp bị
   * bỏ trống chứ không dùng lại.
   */
  constructor(dataSource: DataSource) {
    super(SequenceCounterEntity, dataSource);
  }

  /** Lấy các bộ đếm của một quy tắc sinh mã, kỳ mới nhất trước */
  public async findBySequenceKey(sequenceKey: string): Promise<SequenceCounterEntity[]> {
    const normalized = sequenceKey.trim().toLowerCase();
    return this.executeReadOnly(async (repo) =>
      repo.find({
        where: { sequenceKey: normalized },
        order: { periodKey: 'DESC', unitScopeKey: 'ASC' },
      }),
    );
  }

  /** Tìm bộ đếm đang dùng của một quy tắc; nếu dữ liệu cũ có nhiều dòng thì lấy số lớn nhất. */
  public async findCurrentCounter(
    sequenceKey: string,
    periodKey: string,
    unitScopeKey: string,
  ): Promise<SequenceCounterEntity | null> {
    return this.executeReadOnly(async (repo) =>
      repo.findOne({
        where: { sequenceKey, periodKey, unitScopeKey },
        order: { currentValue: 'DESC' },
      }),
    );
  }

  /** Lấy toàn bộ bộ đếm của mọi quy tắc sinh mã */
  public async findAllCounters(): Promise<SequenceCounterEntity[]> {
    return this.executeReadOnly(async (repo) =>
      repo.find({
        order: { sequenceKey: 'ASC', periodKey: 'DESC' },
      }),
    );
  }

  /**
   * 5.5.4: Cấp phát nguyên tử (Atomic Allocation) một dải `count` số thứ tự liên tiếp
   * bằng đúng một câu lệnh Upsert, nên nhiều request hoặc nhiều instance gọi đồng thời
   * cũng không trùng mã.
   */
  public async allocateRange(params: {
    sequenceId: number;
    sequenceKey: string;
    periodKey: string;
    organizationUnitId: number | null;
    unitScopeKey: string;
    startValue: number;
    step: number;
    count: number;
  }): Promise<number[]> {
    const safeCount = Math.max(1, Math.trunc(params.count));
    const safeStart = Math.max(1, Math.trunc(params.startValue));
    const safeStep = Math.max(1, Math.trunc(params.step));

    const executeAtomic = async (manager: EntityManager): Promise<number[]> => {
      const isPostgres = this.dataSource.options.type === 'postgres';
      const firstBatchLastVal = safeStart + (safeCount - 1) * safeStep;
      const totalIncrement = safeCount * safeStep;

      if (isPostgres) {
        const rows = (await manager.query(
          `INSERT INTO sequence_counters (
             sequence_id, sequence_key, period_key, organization_unit_id, unit_scope_key, current_value, version
           ) VALUES ($1, $2, $3, $4, $5, $6, 1)
           ON CONFLICT (sequence_id, period_key, unit_scope_key)
           DO UPDATE SET
             current_value = GREATEST(
               sequence_counters.current_value + $7,
               $6
             ),
             version = sequence_counters.version + 1,
             updated_at = CURRENT_TIMESTAMP
           RETURNING current_value`,
          [
            params.sequenceId,
            params.sequenceKey,
            params.periodKey,
            params.organizationUnitId,
            params.unitScopeKey,
            firstBatchLastVal,
            totalIncrement,
          ],
        )) as Array<{ current_value: string | number }>;

        const endVal = Number(rows[0]?.current_value ?? firstBatchLastVal);
        const startOfBatch = endVal - (safeCount - 1) * safeStep;
        const numbers: number[] = [];
        for (let i = 0; i < safeCount; i++) {
          numbers.push(startOfBatch + i * safeStep);
        }
        return numbers;
      }

      const upsertResult = (await manager.query(
        `INSERT INTO sequence_counters (
           sequence_id, sequence_key, period_key, organization_unit_id, unit_scope_key, current_value, version, updated_at
         ) VALUES (?, ?, ?, ?, ?, ?, 1, CURRENT_TIMESTAMP)
         ON DUPLICATE KEY UPDATE
           current_value = LAST_INSERT_ID(GREATEST(current_value + ?, ?)),
           version = version + 1,
           updated_at = CURRENT_TIMESTAMP`,
        [
          params.sequenceId,
          params.sequenceKey,
          params.periodKey,
          params.organizationUnitId,
          params.unitScopeKey,
          firstBatchLastVal,
          totalIncrement,
          firstBatchLastVal,
        ],
      )) as { affectedRows: number; insertId: number | string };

      // affectedRows = 2 nghĩa là bộ đếm đã có: MySQL trả số mới qua LAST_INSERT_ID() ở trên
      const endVal =
        upsertResult.affectedRows === 2 ? Number(upsertResult.insertId) : firstBatchLastVal;
      const startOfBatch = endVal - (safeCount - 1) * safeStep;
      const numbers: number[] = [];
      for (let i = 0; i < safeCount; i++) {
        numbers.push(startOfBatch + i * safeStep);
      }
      return numbers;
    };

    const maxAttempts = 3;
    for (let attempt = 1; attempt <= maxAttempts; attempt++) {
      try {
        return await executeAtomic(this.manager);
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        const isTransientConcurrencyError =
          /deadlock|lock wait timeout|could not serialize|duplicate key|ER_LOCK_DEADLOCK|ER_DUP_ENTRY|40P01|23505/i.test(
            msg,
          );
        if (isTransientConcurrencyError && attempt < maxAttempts) {
          continue;
        }
        throw err;
      }
    }

    return executeAtomic(this.manager);
  }

  /**
   * Kiểm tra tự động xem mã `code` vừa sinh từ Sequence đã tồn tại trong bảng nghiệp vụ tương ứng hay chưa
   * (thông qua TypeORM `entityMetadatas` mà không cần import Repository của module khác).
   */
  public async isCodeAlreadyUsed(params: {
    sequenceKey: string;
    module: string;
    code: string;
  }): Promise<boolean> {
    if (!this.dataSource?.isInitialized) {
      return false;
    }

    const normalizedKey = params.sequenceKey.trim().toLowerCase();
    const normalizedModule = params.module.trim().toLowerCase();
    const singularModule = normalizedModule.replace(/s$/, '');

    const candidateTables = this.dataSource.entityMetadatas
      .filter((meta) => {
        if (!meta.columns.some((col) => col.databaseName === 'code')) {
          return false;
        }
        const table = meta.tableName.toLowerCase();
        if (normalizedKey === 'files.file_code') return table === 'files';
        if (normalizedKey === 'files.folder_code') return table === 'file_folders';
        if (normalizedKey === 'notifications.notification_code') return table === 'notifications';
        return (
          table === normalizedModule ||
          table.startsWith(`${normalizedModule}_`) ||
          table.startsWith(`${singularModule}_`)
        );
      })
      .map((meta) => meta.tableName);

    if (candidateTables.length === 0) {
      return false;
    }

    const isPostgres = this.dataSource.options.type === 'postgres';
    for (const tableName of candidateTables) {
      const sql = isPostgres
        ? `SELECT 1 AS found FROM "${tableName}" WHERE "code" = $1 LIMIT 1`
        : `SELECT 1 AS found FROM \`${tableName}\` WHERE \`code\` = ? LIMIT 1`;
      const rows = (await this.manager.query(sql, [params.code]).catch(() => [])) as unknown[];
      if (Array.isArray(rows) && rows.length > 0) {
        return true;
      }
    }

    return false;
  }
}

import { Injectable, Optional } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { BaseTypeOrmRepository, TransactionManager } from '@packages/database/index.js';
import {
  DbBackfillJobEntity,
  type DbBackfillJobStatus,
} from '../entities/db-backfill-job.entity.js';

@Injectable()
export class DbBackfillJobRepository extends BaseTypeOrmRepository<DbBackfillJobEntity> {
  constructor(
    @Optional() dataSource?: DataSource,
    @Optional() transactionManager?: TransactionManager,
  ) {
    super(DbBackfillJobEntity, dataSource as DataSource, transactionManager);
  }

  /** Kiểm tra DB đã sẵn sàng để đọc ghi job bổ sung dữ liệu chưa */
  public isDatabaseReady(): boolean {
    return Boolean(this.dataSource?.isInitialized || this.transactionManager?.isInTransaction());
  }

  /** Tìm job bổ sung dữ liệu theo id; không có hoặc DB lỗi thì trả về null, không ném lỗi */
  public async findByIdSafe(id: number): Promise<DbBackfillJobEntity | null> {
    if (!this.isDatabaseReady()) return null;
    try {
      return await this.repository.findOne({ where: { id } });
    } catch {
      return null;
    }
  }

  /** Lấy các job bổ sung dữ liệu gần nhất, tối đa 100; DB lỗi thì trả về rỗng */
  public async listRecent(limit = 30): Promise<DbBackfillJobEntity[]> {
    if (!this.isDatabaseReady()) return [];
    try {
      return await this.repository.find({
        order: { id: 'DESC' },
        take: Math.min(100, Math.max(1, limit)),
      });
    } catch {
      return [];
    }
  }

  /** Cập nhật vài trường của một job bổ sung dữ liệu; không có hoặc DB lỗi thì trả về null, không ném lỗi */
  public async updateFieldsSafe(
    id: number,
    patch: Partial<DbBackfillJobEntity>,
  ): Promise<DbBackfillJobEntity | null> {
    if (!this.isDatabaseReady()) return null;
    try {
      const existing = await this.findByIdSafe(id);
      if (!existing) return null;
      return await this.saveEntity({ ...existing, ...patch, id });
    } catch {
      return null;
    }
  }

  /** Kiểm tra job bổ sung dữ liệu có bị yêu cầu hủy hay chưa */
  public async isCancelRequested(id: number): Promise<boolean> {
    const row = await this.findByIdSafe(id);
    return Boolean(row?.cancelRequested || row?.status === ('CANCELLED' as DbBackfillJobStatus));
  }
}

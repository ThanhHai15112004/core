import { Injectable, Optional } from '@nestjs/common';
import { DataSource, In } from 'typeorm';
import { BaseTypeOrmRepository, TransactionManager } from '@packages/database/index.js';
import { ExportHistoryEntity } from '../entities/export-history.entity.js';

@Injectable()
export class ExportHistoryRepository extends BaseTypeOrmRepository<ExportHistoryEntity> {
  constructor(
    @Optional() dataSource?: DataSource,
    @Optional() transactionManager?: TransactionManager,
  ) {
    super(ExportHistoryEntity, dataSource as DataSource, transactionManager);
  }

  /** Tìm lịch sử xuất file theo id; database chưa kết nối thì trả về null */
  public override async findById(id: number): Promise<ExportHistoryEntity | null> {
    if (!this.dataSource?.isInitialized) return null;
    return this.repository.findOne({ where: { id } });
  }

  /** Tìm lịch sử xuất file theo token tải về */
  public async findByToken(token: string): Promise<ExportHistoryEntity | null> {
    if (!this.dataSource?.isInitialized) return null;
    return this.repository.findOne({ where: { downloadToken: token.trim() } });
  }

  /** Tìm lịch sử xuất file theo mã job chạy nền */
  public async findByJobId(jobId: string): Promise<ExportHistoryEntity | null> {
    if (!this.dataSource?.isInitialized) return null;
    return this.repository.findOne({ where: { jobId: jobId.trim() } });
  }

  /** Lưu một dòng lịch sử xuất file mới; database chưa kết nối thì trả về null */
  public async createRecord(
    payload: Partial<ExportHistoryEntity>,
  ): Promise<ExportHistoryEntity | null> {
    if (!this.dataSource?.isInitialized) return null;
    return this.saveEntity(payload);
  }

  /** Cập nhật một dòng lịch sử xuất file; không tìm thấy thì trả về null */
  public async updateById(
    id: number,
    patch: Partial<ExportHistoryEntity>,
  ): Promise<ExportHistoryEntity | null> {
    if (!this.dataSource?.isInitialized) return null;
    const existing = await this.findById(id);
    if (!existing) return null;
    return this.saveEntity({
      ...existing,
      ...patch,
      id: existing.id,
    });
  }

  /** Xóa hẳn một dòng lịch sử xuất file, trả về true nếu có xóa */
  public async deleteById(id: number): Promise<boolean> {
    if (!this.dataSource?.isInitialized) return false;
    const res = await this.repository.delete({ id });
    return (res.affected ?? 0) > 0;
  }

  /** Lấy id mọi lần xuất file do một người tạo, kể cả dòng đã xóa mềm */
  public async findIdsByActor(actorId: number): Promise<number[]> {
    if (!this.dataSource?.isInitialized) return [];
    const rows = await this.repository.find({
      select: { id: true },
      where: { actorId },
      withDeleted: true,
    });
    return rows.map((row) => Number(row.id));
  }

  /** Xóa hẳn nhiều dòng lịch sử xuất file cùng lúc, kèm nội dung file lưu trong dòng đó */
  public async deleteByIds(ids: readonly number[]): Promise<void> {
    if (!this.dataSource?.isInitialized || ids.length === 0) return;
    await this.repository.delete({ id: In([...ids]) });
  }

  /** Đánh dấu hết hạn các file xuất đã quá hạn, xóa link tải và nội dung file, trả về số dòng */
  public async markExpiredByNow(now: Date = new Date()): Promise<number> {
    if (!this.dataSource?.isInitialized) return 0;
    const res = await this.repository
      .createQueryBuilder()
      .update(ExportHistoryEntity)
      .set({
        isExpired: true,
        status: 'EXPIRED',
        downloadUrl: null,
        filePayloadBase64: null,
      })
      .where('is_expired = :isExpired', { isExpired: false })
      .andWhere('expires_at IS NOT NULL AND expires_at <= :now', { now })
      .execute();
    return res.affected ?? 0;
  }

  /** Liệt kê lịch sử xuất file theo bộ lọc, mới nhất trước, tối đa 200 dòng */
  public async listFiltered(filter?: {
    readonly profileCode?: string | undefined;
    readonly module?: string | undefined;
    readonly actorId?: number | undefined;
    readonly format?: string | undefined;
    readonly status?: string | undefined;
    readonly includeExpired?: boolean | undefined;
    readonly limit?: number | undefined;
  }): Promise<ExportHistoryEntity[]> {
    if (!this.dataSource?.isInitialized) return [];
    const qb = this.repository.createQueryBuilder('h').orderBy('h.id', 'DESC');
    if (filter?.profileCode) {
      qb.andWhere('LOWER(h.profile_code) = LOWER(:profileCode)', {
        profileCode: filter.profileCode.trim(),
      });
    }
    if (filter?.module) {
      qb.andWhere('LOWER(h.module) = LOWER(:module)', {
        module: filter.module.trim(),
      });
    }
    if (filter?.actorId !== undefined) {
      qb.andWhere('h.actor_id = :actorId', { actorId: filter.actorId });
    }
    if (filter?.format) {
      qb.andWhere('h.format = :format', { format: filter.format });
    }
    if (filter?.status) {
      qb.andWhere('h.status = :status', { status: filter.status });
    }
    if (filter?.includeExpired === false) {
      qb.andWhere('h.is_expired = :isExpired', { isExpired: false });
    }
    qb.take(Math.max(1, Math.min(200, filter?.limit ?? 50)));
    return qb.getMany();
  }
}

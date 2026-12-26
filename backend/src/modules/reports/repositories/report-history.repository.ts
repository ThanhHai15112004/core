import { Injectable, Optional } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { BaseTypeOrmRepository, TransactionManager } from '@packages/database/index.js';
import { ReportHistoryEntity } from '../entities/report-history.entity.js';

@Injectable()
export class ReportHistoryRepository extends BaseTypeOrmRepository<ReportHistoryEntity> {
  constructor(
    @Optional() dataSource?: DataSource,
    @Optional() transactionManager?: TransactionManager,
  ) {
    super(ReportHistoryEntity, dataSource as DataSource, transactionManager);
  }

  /** Tìm một lần chạy báo cáo theo id; không có hoặc chưa kết nối database thì trả null */
  public override async findById(id: number): Promise<ReportHistoryEntity | null> {
    if (!this.dataSource?.isInitialized) return null;
    return this.repository.findOne({ where: { id } });
  }

  /** Tìm lần chạy báo cáo theo token tải file; không có thì trả null */
  public async findByToken(token: string): Promise<ReportHistoryEntity | null> {
    if (!this.dataSource?.isInitialized) return null;
    return this.repository.findOne({ where: { downloadToken: token.trim() } });
  }

  /** Tìm lần chạy báo cáo theo mã job chạy nền; không có thì trả null */
  public async findByJobId(jobId: string): Promise<ReportHistoryEntity | null> {
    if (!this.dataSource?.isInitialized || !jobId.trim()) return null;
    return this.repository.findOne({ where: { jobId: jobId.trim() } });
  }

  /** Đánh dấu hết hạn và gỡ link tải các báo cáo đã quá hạn, trả về số dòng đã đổi */
  public async markExpiredByNow(now: Date = new Date()): Promise<number> {
    if (!this.dataSource?.isInitialized) return 0;
    const res = await this.repository
      .createQueryBuilder()
      .update(ReportHistoryEntity)
      .set({
        isExpired: true,
        status: 'EXPIRED',
        downloadUrl: null,
      })
      .where('is_expired = :isExpired', { isExpired: false })
      .andWhere('expires_at IS NOT NULL AND expires_at <= :now', { now })
      .execute();
    return res.affected ?? 0;
  }

  /** Thêm một dòng lịch sử chạy báo cáo; chưa kết nối database thì trả null */
  public async createRecord(
    payload: Partial<ReportHistoryEntity>,
  ): Promise<ReportHistoryEntity | null> {
    if (!this.dataSource?.isInitialized) return null;
    return this.saveEntity(payload);
  }

  /** Cập nhật một dòng lịch sử chạy báo cáo, giữ nguyên các trường không gửi; không tìm thấy thì trả null */
  public async updateById(
    id: number,
    patch: Partial<ReportHistoryEntity>,
  ): Promise<ReportHistoryEntity | null> {
    if (!this.dataSource?.isInitialized) return null;
    const existing = await this.findById(id);
    if (!existing) return null;
    return this.saveEntity({
      ...existing,
      ...patch,
      id: existing.id,
    });
  }

  /** Xóa hẳn một dòng lịch sử chạy báo cáo, trả về có xóa được hay không */
  public async deleteById(id: number): Promise<boolean> {
    if (!this.dataSource?.isInitialized) return false;
    const res = await this.repository.delete({ id });
    return (res.affected ?? 0) > 0;
  }

  /** Lấy lịch sử chạy báo cáo theo bộ lọc, mới nhất trước, tối đa 200 dòng */
  public async listFiltered(filter?: {
    readonly module?: string | undefined;
    readonly reportCode?: string | undefined;
    readonly actorId?: number | undefined;
    readonly status?: string | undefined;
    readonly executionMode?: string | undefined;
    readonly limit?: number | undefined;
  }): Promise<ReportHistoryEntity[]> {
    if (!this.dataSource?.isInitialized) return [];
    const qb = this.repository.createQueryBuilder('h').orderBy('h.id', 'DESC');
    if (filter?.module) {
      qb.andWhere('LOWER(h.module) = LOWER(:module)', { module: filter.module.trim() });
    }
    if (filter?.reportCode) {
      qb.andWhere('LOWER(h.report_code) = LOWER(:reportCode)', {
        reportCode: filter.reportCode.trim(),
      });
    }
    if (filter?.actorId !== undefined) {
      qb.andWhere('h.actor_id = :actorId', { actorId: filter.actorId });
    }
    if (filter?.status) {
      qb.andWhere('h.status = :status', { status: filter.status });
    }
    if (filter?.executionMode) {
      qb.andWhere('h.execution_mode = :executionMode', { executionMode: filter.executionMode });
    }
    qb.take(Math.max(1, Math.min(200, filter?.limit ?? 50)));
    return qb.getMany();
  }
}

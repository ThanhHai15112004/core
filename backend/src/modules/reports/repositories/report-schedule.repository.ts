import { Injectable, Optional } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { BaseTypeOrmRepository, TransactionManager } from '@packages/database/index.js';
import { ReportScheduleEntity } from '../entities/report-schedule.entity.js';

@Injectable()
export class ReportScheduleRepository extends BaseTypeOrmRepository<ReportScheduleEntity> {
  constructor(
    @Optional() dataSource?: DataSource,
    @Optional() transactionManager?: TransactionManager,
  ) {
    super(ReportScheduleEntity, dataSource as DataSource, transactionManager);
  }

  /** Tìm một lịch gửi báo cáo theo id; không có hoặc chưa kết nối database thì trả null */
  public override async findById(id: number): Promise<ReportScheduleEntity | null> {
    if (!this.dataSource?.isInitialized) return null;
    return this.repository.findOne({ where: { id } });
  }

  /** Thêm một lịch gửi báo cáo định kỳ; chưa kết nối database thì trả null */
  public async createRecord(
    payload: Partial<ReportScheduleEntity>,
  ): Promise<ReportScheduleEntity | null> {
    if (!this.dataSource?.isInitialized) return null;
    return this.saveEntity(payload);
  }

  /** Cập nhật một lịch gửi báo cáo, giữ nguyên các trường không gửi; không tìm thấy thì trả null */
  public async updateById(
    id: number,
    patch: Partial<ReportScheduleEntity>,
  ): Promise<ReportScheduleEntity | null> {
    if (!this.dataSource?.isInitialized) return null;
    const existing = await this.findById(id);
    if (!existing) return null;
    return this.saveEntity({
      ...existing,
      ...patch,
      id: existing.id,
    });
  }

  /** Xóa hẳn một lịch gửi báo cáo, trả về có xóa được hay không */
  public async deleteById(id: number): Promise<boolean> {
    if (!this.dataSource?.isInitialized) return false;
    const res = await this.repository.delete({ id });
    return (res.affected ?? 0) > 0;
  }

  /** Database đã kết nối chưa, để phân biệt "không có lịch nào" với "chưa đọc được" */
  public isConnected(): boolean {
    return Boolean(this.dataSource?.isInitialized);
  }

  /** Lấy các lịch gửi báo cáo theo module, báo cáo, chu kỳ và bật/tắt, mới nhất trước */
  public async listFiltered(filter?: {
    readonly module?: string | undefined;
    readonly reportCode?: string | undefined;
    readonly frequency?: string | undefined;
    readonly isActive?: boolean | undefined;
  }): Promise<ReportScheduleEntity[]> {
    if (!this.dataSource?.isInitialized) return [];
    const qb = this.repository.createQueryBuilder('s').orderBy('s.id', 'DESC');
    if (filter?.module) {
      qb.andWhere('LOWER(s.module) = LOWER(:module)', { module: filter.module.trim() });
    }
    if (filter?.reportCode) {
      qb.andWhere('LOWER(s.report_code) = LOWER(:reportCode)', {
        reportCode: filter.reportCode.trim(),
      });
    }
    if (filter?.frequency) {
      qb.andWhere('s.frequency = :frequency', { frequency: filter.frequency });
    }
    if (filter?.isActive !== undefined) {
      qb.andWhere('s.is_active = :isActive', { isActive: filter.isActive });
    }
    return qb.getMany();
  }
}

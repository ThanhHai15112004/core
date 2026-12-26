import { Injectable, Optional } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { BaseTypeOrmRepository, TransactionManager } from '@packages/database/index.js';
import { SearchSyncHistoryEntity } from '../entities/search-sync-history.entity.js';

@Injectable()
export class SearchSyncHistoryRepository extends BaseTypeOrmRepository<SearchSyncHistoryEntity> {
  constructor(
    @Optional() dataSource?: DataSource,
    @Optional() transactionManager?: TransactionManager,
  ) {
    super(SearchSyncHistoryEntity, dataSource as DataSource, transactionManager);
  }

  /** Tìm một lần đồng bộ dữ liệu tìm kiếm theo id; chưa nối database thì trả null */
  public override async findById(id: number): Promise<SearchSyncHistoryEntity | null> {
    if (!this.dataSource?.isInitialized) return null;
    return this.repository.findOne({ where: { id } });
  }

  /** Tìm lần đồng bộ dữ liệu tìm kiếm theo mã job đã chạy nó; không có thì trả null */
  public async findByJobId(jobId: string): Promise<SearchSyncHistoryEntity | null> {
    if (!this.dataSource?.isInitialized || !jobId.trim()) return null;
    return this.repository.findOne({ where: { jobId: jobId.trim() } });
  }

  /** Thêm một dòng lịch sử đồng bộ dữ liệu tìm kiếm; chưa nối database thì bỏ qua */
  public async createRecord(
    payload: Partial<SearchSyncHistoryEntity>,
  ): Promise<SearchSyncHistoryEntity | null> {
    if (!this.dataSource?.isInitialized) return null;
    return this.saveEntity(payload);
  }

  /** Cập nhật một dòng lịch sử đồng bộ tìm kiếm; không tìm thấy thì trả null, không báo lỗi */
  public async updateById(
    id: number,
    patch: Partial<SearchSyncHistoryEntity>,
  ): Promise<SearchSyncHistoryEntity | null> {
    if (!this.dataSource?.isInitialized) return null;
    const existing = await this.findById(id);
    if (!existing) return null;
    return this.saveEntity({
      ...existing,
      ...patch,
      id: existing.id,
    });
  }

  /** Xóa hẳn một dòng lịch sử đồng bộ tìm kiếm, trả về có xóa được hay không */
  public async deleteById(id: number): Promise<boolean> {
    if (!this.dataSource?.isInitialized) return false;
    const res = await this.repository.delete({ id });
    return (res.affected ?? 0) > 0;
  }

  /** Lấy lịch sử đồng bộ tìm kiếm mới nhất trước, lọc theo module và thao tác, tối đa 200 dòng */
  public async listFiltered(filter?: {
    readonly module?: string | undefined;
    readonly operation?: 'SYNC' | 'REBUILD' | 'REMOVE' | undefined;
    readonly limit?: number | undefined;
  }): Promise<SearchSyncHistoryEntity[]> {
    if (!this.dataSource?.isInitialized) return [];
    const qb = this.repository.createQueryBuilder('h').orderBy('h.id', 'DESC');
    if (filter?.module) {
      qb.andWhere('LOWER(h.module) = LOWER(:module)', { module: filter.module.trim() });
    }
    if (filter?.operation) {
      qb.andWhere('h.operation = :operation', { operation: filter.operation });
    }
    qb.take(Math.max(1, Math.min(200, filter?.limit ?? 50)));
    return qb.getMany();
  }
}

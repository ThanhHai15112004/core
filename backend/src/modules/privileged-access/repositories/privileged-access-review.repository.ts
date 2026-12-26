import { Injectable, Optional } from '@nestjs/common';
import { DataSource, type DeepPartial } from 'typeorm';
import { BaseTypeOrmRepository, TransactionManager } from '@packages/database/index.js';
import { createPaginatedResult } from '@packages/http/index.js';
import type { PaginatedResult } from '@packages/kernel/index.js';
import {
  ACCESS_REVIEW_STATUS,
  type AccessReviewStatusCode,
} from '../enum/privileged-access.enum.js';
import { PrivilegedAccessReviewEntity } from '../entities/privileged-access-review.entity.js';

@Injectable()
export class PrivilegedAccessReviewRepository extends BaseTypeOrmRepository<PrivilegedAccessReviewEntity> {
  constructor(
    @Optional() dataSource?: DataSource,
    @Optional() transactionManager?: TransactionManager,
  ) {
    super(PrivilegedAccessReviewEntity, dataSource as DataSource, transactionManager);
  }

  /** Tạo đợt rà soát quyền trong bộ nhớ, chưa lưu xuống database */
  public create(data: DeepPartial<PrivilegedAccessReviewEntity>): PrivilegedAccessReviewEntity {
    return this.repository.create(data);
  }

  /** Đếm số đợt rà soát quyền đặc biệt đang mở; chưa kết nối database thì trả 0 */
  public async countOpen(): Promise<number> {
    if (!this.dataSource?.isInitialized) return 0;
    return this.repository.count({ where: { status: ACCESS_REVIEW_STATUS.OPEN } });
  }

  /** Lấy đợt rà soát quyền được tạo gần nhất; chưa có đợt nào thì trả null */
  public async findLatest(): Promise<PrivilegedAccessReviewEntity | null> {
    if (!this.dataSource?.isInitialized) return null;
    const rows = await this.repository.find({
      order: { id: 'DESC' },
      take: 1,
    });
    return rows[0] ?? null;
  }

  /** Lấy danh sách phân trang các đợt rà soát quyền, lọc theo trạng thái, mới nhất trước */
  public async paginateFiltered(filter: {
    readonly status?: AccessReviewStatusCode | undefined;
    readonly page?: number | undefined;
    readonly limit?: number | undefined;
  }): Promise<PaginatedResult<PrivilegedAccessReviewEntity>> {
    if (!this.dataSource?.isInitialized) {
      return createPaginatedResult([], 0, filter.page ?? 1, filter.limit ?? 20);
    }
    const qb = this.repository.createQueryBuilder('r');
    if (filter.status !== undefined) {
      qb.andWhere('r.status = :status', { status: filter.status });
    }
    qb.orderBy('r.id', 'DESC');
    const result = await this.paginateQueryBuilder(qb, {
      page: filter.page ?? 1,
      limit: filter.limit ?? 20,
    });
    return createPaginatedResult(result.items, result.nullableTotal, result.page, result.limit);
  }
}

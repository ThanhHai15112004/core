import { Injectable, Optional } from '@nestjs/common';
import { DataSource, type DeepPartial } from 'typeorm';
import { BaseTypeOrmRepository, TransactionManager } from '@packages/database/index.js';
import { createPaginatedResult } from '@packages/http/index.js';
import type { PaginatedResult } from '@packages/kernel/index.js';
import {
  PRIVILEGED_GRANT_STATUS,
  type PrivilegedGrantStatusCode,
  type PrivilegedTargetType,
} from '../enum/privileged-access.enum.js';
import { PrivilegedAccessGrantEntity } from '../entities/privileged-access-grant.entity.js';

@Injectable()
export class PrivilegedAccessGrantRepository extends BaseTypeOrmRepository<PrivilegedAccessGrantEntity> {
  constructor(
    @Optional() dataSource?: DataSource,
    @Optional() transactionManager?: TransactionManager,
  ) {
    super(PrivilegedAccessGrantEntity, dataSource as DataSource, transactionManager);
  }

  /** Tạo đối tượng lượt cấp quyền tạm thời trong bộ nhớ, chưa lưu xuống database */
  public create(data: DeepPartial<PrivilegedAccessGrantEntity>): PrivilegedAccessGrantEntity {
    return this.repository.create(data);
  }

  /** Lấy các lượt cấp quyền tạm đang có hiệu lực của một người dùng: đã bắt đầu và chưa hết hạn */
  public async findActiveForUser(
    userId: number,
    now: Date = new Date(),
  ): Promise<PrivilegedAccessGrantEntity[]> {
    if (!this.dataSource?.isInitialized) return [];
    return this.repository
      .createQueryBuilder('g')
      .where('g.userId = :userId', { userId: Number(userId) })
      .andWhere('g.status = :status', { status: PRIVILEGED_GRANT_STATUS.ACTIVE })
      .andWhere('(g.startsAt IS NULL OR g.startsAt <= :now)', { now })
      .andWhere('g.expiresAt IS NOT NULL')
      .andWhere('g.expiresAt > :now', { now })
      .orderBy('g.id', 'ASC')
      .getMany();
  }

  /** Lấy mọi lượt cấp quyền tạm đang hoạt động và chưa hết hạn của tất cả người dùng */
  public async findAllActive(now: Date = new Date()): Promise<PrivilegedAccessGrantEntity[]> {
    if (!this.dataSource?.isInitialized) return [];
    return this.repository
      .createQueryBuilder('g')
      .where('g.status = :status', { status: PRIVILEGED_GRANT_STATUS.ACTIVE })
      .andWhere('g.expiresAt IS NOT NULL')
      .andWhere('g.expiresAt > :now', { now })
      .orderBy('g.id', 'ASC')
      .getMany();
  }

  /** Tìm các lượt cấp quyền đã quá hạn nhưng vẫn ở trạng thái hoạt động, để thu hồi */
  public async findExpiredActive(now: Date = new Date()): Promise<PrivilegedAccessGrantEntity[]> {
    if (!this.dataSource?.isInitialized) return [];
    return this.repository
      .createQueryBuilder('g')
      .where('g.status = :status', { status: PRIVILEGED_GRANT_STATUS.ACTIVE })
      .andWhere('g.expiresAt IS NOT NULL')
      .andWhere('g.expiresAt <= :now', { now })
      .orderBy('g.expiresAt', 'ASC')
      .getMany();
  }

  /** Đếm số lượt cấp quyền tạm thời theo một trạng thái; chưa kết nối database thì trả 0 */
  public async countByStatus(status: PrivilegedGrantStatusCode): Promise<number> {
    if (!this.dataSource?.isInitialized) return 0;
    return this.repository.count({ where: { status } });
  }

  /** Lấy danh sách phân trang lượt cấp quyền tạm, lọc theo người dùng, trạng thái và quyền; mới nhất trước */
  public async paginateFiltered(filter: {
    readonly userId?: number | undefined;
    readonly status?: PrivilegedGrantStatusCode | undefined;
    readonly targetType?: PrivilegedTargetType | undefined;
    readonly targetCode?: string | undefined;
    readonly page?: number | undefined;
    readonly limit?: number | undefined;
  }): Promise<PaginatedResult<PrivilegedAccessGrantEntity>> {
    if (!this.dataSource?.isInitialized) {
      return createPaginatedResult([], 0, filter.page ?? 1, filter.limit ?? 20);
    }
    const qb = this.repository.createQueryBuilder('g');
    if (filter.userId !== undefined) {
      qb.andWhere('g.userId = :userId', { userId: Number(filter.userId) });
    }
    if (filter.status !== undefined) {
      qb.andWhere('g.status = :status', { status: filter.status });
    }
    if (filter.targetType) {
      qb.andWhere('g.targetType = :targetType', { targetType: filter.targetType });
    }
    if (filter.targetCode?.trim()) {
      qb.andWhere('g.targetCode = :targetCode', { targetCode: filter.targetCode.trim() });
    }
    qb.orderBy('g.id', 'DESC');
    const result = await this.paginateQueryBuilder(qb, {
      page: filter.page ?? 1,
      limit: filter.limit ?? 20,
    });
    return createPaginatedResult(result.items, result.nullableTotal, result.page, result.limit);
  }
}

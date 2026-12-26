import { Injectable, Optional } from '@nestjs/common';
import { DataSource, type SelectQueryBuilder } from 'typeorm';
import {
  BaseTypeOrmRepository,
  TransactionManager,
  applyDataScopeToQueryBuilder,
  applyKeywordSearchToQueryBuilder,
  applySortToQueryBuilder,
  type PaginatedQueryBuilderResult,
} from '@packages/database/index.js';
import type { ResolvedDataScopeFilter } from '@packages/security/index.js';
import { InternalRequestEntity } from '../entities/internal-request.entity.js';
import type { ListInternalRequestsQuery } from '../requests/internal-requests.requests.js';

@Injectable()
export class InternalRequestRepository extends BaseTypeOrmRepository<InternalRequestEntity> {
  constructor(dataSource: DataSource, @Optional() transactionManager?: TransactionManager) {
    super(InternalRequestEntity, dataSource, transactionManager);
  }

  /** Tìm yêu cầu nội bộ theo mã; không có thì trả null */
  public async findByCode(code: string): Promise<InternalRequestEntity | null> {
    return this.repository.findOne({ where: { code } });
  }

  /** Xóa mềm một yêu cầu nội bộ theo id */
  public async softDeleteById(id: number): Promise<void> {
    await this.repository.softDelete(id);
  }

  /** Tìm yêu cầu nội bộ có phân trang theo bộ lọc và phạm vi dữ liệu */
  public async findPaginated(
    query: ListInternalRequestsQuery,
    scopeFilter?: ResolvedDataScopeFilter,
  ): Promise<PaginatedQueryBuilderResult<InternalRequestEntity>> {
    const qb = this.buildFilteredQueryBuilder(query, scopeFilter);
    return this.paginateQueryBuilder(qb, {
      page: query.page,
      limit: query.limit,
      countMode: query.countMode,
    });
  }

  /** Lấy yêu cầu nội bộ để xuất tệp, mới nhất trước, không quá số dòng cho phép */
  public async findForExport(
    query: {
      readonly search?: string | undefined;
      readonly statusCode?: string | undefined;
      readonly categoryCode?: string | undefined;
      readonly priorityCode?: string | undefined;
      readonly organizationUnitId?: number | undefined;
      readonly limit: number;
    },
    scopeFilter?: ResolvedDataScopeFilter,
  ): Promise<InternalRequestEntity[]> {
    const qb = this.buildFilteredQueryBuilder(
      {
        search: query.search,
        statusCode: query.statusCode as ListInternalRequestsQuery['statusCode'],
        categoryCode: query.categoryCode as ListInternalRequestsQuery['categoryCode'],
        priorityCode: query.priorityCode as ListInternalRequestsQuery['priorityCode'],
        organizationUnitId: query.organizationUnitId,
        sortBy: 'createdAt',
        sortOrder: 'DESC',
      },
      scopeFilter,
    );
    return qb.take(query.limit).getMany();
  }

  /** Đếm yêu cầu nội bộ theo từng trạng thái và cộng số tiền dự kiến, trong phạm vi dữ liệu cho phép */
  public async countStats(scopeFilter?: ResolvedDataScopeFilter): Promise<{
    total: number;
    byStatus: Record<string, number>;
    totalEstimatedAmount: number;
  }> {
    const qb = this.repository.createQueryBuilder('req');
    if (scopeFilter) {
      applyDataScopeToQueryBuilder(qb, scopeFilter, {
        userColumn: 'req.requesterId',
        orgUnitColumn: 'req.organizationUnitId',
      });
    }

    const rows = await qb
      .select('req.statusCode', 'statusCode')
      .addSelect('COUNT(req.id)', 'cnt')
      .addSelect('COALESCE(SUM(req.estimatedAmount), 0)', 'sumAmount')
      .groupBy('req.statusCode')
      .getRawMany<{ statusCode: string; cnt: string; sumAmount: string }>();

    const byStatus: Record<string, number> = {};
    let total = 0;
    let totalEstimatedAmount = 0;
    for (const row of rows) {
      const count = Number(row.cnt ?? 0);
      byStatus[row.statusCode] = count;
      total += count;
      totalEstimatedAmount += Number(row.sumAmount ?? 0);
    }
    return { total, byStatus, totalEstimatedAmount };
  }

  /** Tạo câu truy vấn lọc yêu cầu nội bộ theo từ khóa, trạng thái, đơn vị… và phạm vi dữ liệu */
  private buildFilteredQueryBuilder(
    query: Partial<ListInternalRequestsQuery>,
    scopeFilter?: ResolvedDataScopeFilter,
  ): SelectQueryBuilder<InternalRequestEntity> {
    const qb = this.repository.createQueryBuilder('req');

    if (scopeFilter) {
      applyDataScopeToQueryBuilder(qb, scopeFilter, {
        userColumn: 'req.requesterId',
        orgUnitColumn: 'req.organizationUnitId',
      });
    }

    if (query.search) {
      applyKeywordSearchToQueryBuilder(qb, query.search, [
        'req.code',
        'req.title',
        'req.description',
      ]);
    }

    if (query.statusCode) {
      qb.andWhere('req.statusCode = :statusCode', { statusCode: query.statusCode });
    }
    if (query.categoryCode) {
      qb.andWhere('req.categoryCode = :categoryCode', { categoryCode: query.categoryCode });
    }
    if (query.priorityCode) {
      qb.andWhere('req.priorityCode = :priorityCode', { priorityCode: query.priorityCode });
    }
    if (query.organizationUnitId) {
      qb.andWhere('req.organizationUnitId = :organizationUnitId', {
        organizationUnitId: query.organizationUnitId,
      });
    }
    if (query.requesterId) {
      qb.andWhere('req.requesterId = :requesterId', { requesterId: query.requesterId });
    }

    const sortColumnMap = {
      id: 'req.id',
      createdAt: 'req.createdAt',
      updatedAt: 'req.updatedAt',
      priorityCode: 'req.priorityCode',
      estimatedAmount: 'req.estimatedAmount',
      code: 'req.code',
      dueDate: 'req.dueDate',
    } as const;

    applySortToQueryBuilder(
      qb,
      {
        sortBy: query.sortBy,
        sortOrder: query.sortOrder,
      },
      sortColumnMap,
      {
        defaultSortBy: 'createdAt',
        defaultSortOrder: 'DESC',
        tieBreakerField: 'id',
      },
    );

    return qb;
  }
}

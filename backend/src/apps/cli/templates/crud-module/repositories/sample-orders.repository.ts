import { Injectable, Optional } from '@nestjs/common';
import { DataSource } from 'typeorm';
import {
  BaseTypeOrmRepository,
  TransactionManager,
  type PaginatedQueryBuilderResult,
} from '@packages/database/index.js';
import { SampleOrdersEntity } from '../entities/sample-orders.entity.js';
import type { ListSampleOrdersQuery } from '../requests/sample-orders.requests.js';

/** Đọc/ghi bảng `sample_orders`. `findById` và `saveEntity` có sẵn ở lớp cha. */
@Injectable()
export class SampleOrdersRepository extends BaseTypeOrmRepository<SampleOrdersEntity> {
  constructor(dataSource: DataSource, @Optional() transactionManager?: TransactionManager) {
    super(SampleOrdersEntity, dataSource, transactionManager);
  }

  /** Một trang bản ghi, mới nhất trước. */
  public async findPage(
    query: ListSampleOrdersQuery,
  ): Promise<PaginatedQueryBuilderResult<SampleOrdersEntity>> {
    const builder = this.repository.createQueryBuilder('record').orderBy('record.id', 'DESC');
    this.applyKeywordSearch(builder, query.search, ['record.title', 'record.description']);
    return this.paginateQueryBuilder(builder, query);
  }

  /** Xóa mềm: dòng vẫn còn trong bảng nhưng không đọc ra nữa. */
  public async softDeleteById(id: number): Promise<void> {
    await this.repository.softDelete(id);
  }
}

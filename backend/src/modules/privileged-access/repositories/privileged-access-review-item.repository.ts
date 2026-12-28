import { Injectable, Optional } from '@nestjs/common';
import { DataSource, type DeepPartial } from 'typeorm';
import { BaseTypeOrmRepository, TransactionManager } from '@packages/database/index.js';
import { PrivilegedAccessReviewItemEntity } from '../entities/privileged-access-review-item.entity.js';

@Injectable()
export class PrivilegedAccessReviewItemRepository extends BaseTypeOrmRepository<PrivilegedAccessReviewItemEntity> {
  constructor(
    @Optional() dataSource?: DataSource,
    @Optional() transactionManager?: TransactionManager,
  ) {
    super(PrivilegedAccessReviewItemEntity, dataSource as DataSource, transactionManager);
  }

  /** Tạo một dòng rà soát quyền trong bộ nhớ, chưa lưu xuống database */
  public create(
    data: DeepPartial<PrivilegedAccessReviewItemEntity>,
  ): PrivilegedAccessReviewItemEntity {
    return this.repository.create(data);
  }

  /** Lưu nhiều dòng rà soát quyền cùng lúc; danh sách rỗng thì bỏ qua */
  public async saveMany(
    items: PrivilegedAccessReviewItemEntity[],
  ): Promise<PrivilegedAccessReviewItemEntity[]> {
    if (items.length === 0) return [];
    return this.repository.save(items);
  }

  /** Lấy tất cả các dòng cần quyết định của một đợt rà soát quyền */
  public async findByReviewId(reviewId: number): Promise<PrivilegedAccessReviewItemEntity[]> {
    if (!this.dataSource?.isInitialized) return [];
    return this.repository.find({
      where: { reviewId: Number(reviewId) },
      order: { id: 'ASC' },
    });
  }

  /** Lấy mọi dòng rà soát quyền về một người, ở tất cả các đợt */
  public async findByUserId(userId: number): Promise<PrivilegedAccessReviewItemEntity[]> {
    return this.repository.find({ where: { userId: Number(userId) }, order: { id: 'ASC' } });
  }

  /** Tìm một dòng rà soát theo id và đúng đợt rà soát chứa nó; không có thì trả null */
  public async findByIdAndReviewId(
    itemId: number,
    reviewId: number,
  ): Promise<PrivilegedAccessReviewItemEntity | null> {
    if (!this.dataSource?.isInitialized) return null;
    return this.repository.findOne({
      where: { id: Number(itemId), reviewId: Number(reviewId) },
    });
  }
}

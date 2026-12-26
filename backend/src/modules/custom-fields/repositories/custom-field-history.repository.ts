import { Injectable, Optional } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { BaseTypeOrmRepository, TransactionManager } from '@packages/database/index.js';
import { CustomFieldHistoryEntity } from '../entities/custom-field-history.entity.js';

@Injectable()
export class CustomFieldHistoryRepository extends BaseTypeOrmRepository<CustomFieldHistoryEntity> {
  constructor(
    @Optional() dataSource?: DataSource,
    @Optional() transactionManager?: TransactionManager,
  ) {
    super(CustomFieldHistoryEntity, dataSource as DataSource, transactionManager);
  }

  /** Lấy lịch sử sửa trường tùy chỉnh mới nhất, mặc định 200 dòng */
  public async findAllOrdered(limit = 200): Promise<CustomFieldHistoryEntity[]> {
    if (!this.dataSource?.isInitialized) return [];
    return this.repository.find({
      order: { createdAt: 'DESC', id: 'DESC' },
      take: limit,
    });
  }

  /** Lưu một dòng lịch sử sửa trường tùy chỉnh; chưa nối DB thì bỏ qua */
  public async recordHistory(
    payload: Partial<CustomFieldHistoryEntity>,
  ): Promise<CustomFieldHistoryEntity | null> {
    if (!this.dataSource?.isInitialized) return null;
    return this.saveEntity(payload);
  }
}

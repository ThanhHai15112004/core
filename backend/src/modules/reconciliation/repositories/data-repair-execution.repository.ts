import { Injectable, Optional } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { BaseTypeOrmRepository, TransactionManager } from '@packages/database/index.js';
import { DataRepairExecutionEntity } from '../entities/data-repair-execution.entity.js';

@Injectable()
export class DataRepairExecutionRepository extends BaseTypeOrmRepository<DataRepairExecutionEntity> {
  constructor(
    @Optional() dataSource?: DataSource,
    @Optional() transactionManager?: TransactionManager,
  ) {
    super(DataRepairExecutionEntity, dataSource as DataSource, transactionManager);
  }

  /** Kiểm tra database đã sẵn sàng hoặc đang trong transaction để đọc/ghi lần thực thi sửa dữ liệu */
  public isDatabaseReady(): boolean {
    return Boolean(this.dataSource?.isInitialized || this.transactionManager?.isInTransaction());
  }

  /** Lấy các lần thực thi của một yêu cầu sửa dữ liệu, theo thứ tự thời gian */
  public async listByRepairRequestId(
    repairRequestId: number,
  ): Promise<DataRepairExecutionEntity[]> {
    if (!this.isDatabaseReady()) return [];
    return this.repository.find({
      where: { repairRequestId },
      order: { executedAt: 'ASC', id: 'ASC' },
    });
  }
}

import { Injectable, Optional } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { BaseTypeOrmRepository, TransactionManager } from '@packages/database/index.js';
import { CoreUpgradeHistoryEntity } from '../entities/core-upgrade-history.entity.js';

@Injectable()
export class CoreUpgradeHistoryRepository extends BaseTypeOrmRepository<CoreUpgradeHistoryEntity> {
  constructor(
    @Optional() dataSource?: DataSource,
    @Optional() transactionManager?: TransactionManager,
  ) {
    super(CoreUpgradeHistoryEntity, dataSource as DataSource, transactionManager);
  }

  /** Cho biết database đã sẵn sàng để đọc ghi lịch sử nâng cấp chưa */
  public isDatabaseReady(): boolean {
    return Boolean(this.dataSource?.isInitialized || this.transactionManager?.isInTransaction());
  }

  /** Lưu một lần nâng cấp vào lịch sử; lỗi database thì trả null chứ không ném lỗi */
  public async saveSafe(
    data: Partial<CoreUpgradeHistoryEntity>,
  ): Promise<CoreUpgradeHistoryEntity | null> {
    if (!this.isDatabaseReady()) return null;
    try {
      return await this.saveEntity(data);
    } catch {
      return null;
    }
  }

  /** Lấy các lần nâng cấp gần nhất, tối đa 100 dòng; lỗi database thì trả danh sách rỗng */
  public async listRecentSafe(limit = 25): Promise<CoreUpgradeHistoryEntity[]> {
    if (!this.isDatabaseReady()) return [];
    try {
      return await this.repository.find({
        order: { executedAt: 'DESC', id: 'DESC' },
        take: Math.min(100, Math.max(1, limit)),
      });
    } catch {
      return [];
    }
  }
}

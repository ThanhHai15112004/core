import { Injectable, Optional } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { BaseTypeOrmRepository, TransactionManager } from '@packages/database/index.js';
import { CorePilotFeedbackEntity } from '../entities/core-pilot-feedback.entity.js';

@Injectable()
export class CorePilotFeedbackRepository extends BaseTypeOrmRepository<CorePilotFeedbackEntity> {
  constructor(
    @Optional() dataSource?: DataSource,
    @Optional() transactionManager?: TransactionManager,
  ) {
    super(CorePilotFeedbackEntity, dataSource as DataSource, transactionManager);
  }

  /** Cho biết database đã sẵn sàng để đọc ghi góp ý dùng thử chưa */
  public isDatabaseReady(): boolean {
    return Boolean(this.dataSource?.isInitialized || this.transactionManager?.isInTransaction());
  }

  /** Tìm góp ý dùng thử theo id hoặc mã góp ý; không có hoặc lỗi database thì trả null */
  public async findByCodeOrIdSafe(ref: string | number): Promise<CorePilotFeedbackEntity | null> {
    if (!this.isDatabaseReady()) return null;
    try {
      const numericId = Number(ref);
      if (Number.isInteger(numericId) && numericId > 0) {
        const byId = await this.repository.findOne({ where: { id: numericId } });
        if (byId) return byId;
      }
      return await this.repository.findOne({ where: { feedbackCode: String(ref).trim() } });
    } catch {
      return null;
    }
  }

  /** Lưu góp ý dùng thử; lỗi database thì trả null chứ không ném lỗi */
  public async saveSafe(
    data: Partial<CorePilotFeedbackEntity>,
  ): Promise<CorePilotFeedbackEntity | null> {
    if (!this.isDatabaseReady()) return null;
    try {
      return await this.saveEntity(data);
    } catch {
      return null;
    }
  }

  /** Lấy mọi góp ý dùng thử, mới nhất trước; lỗi database thì trả danh sách rỗng */
  public async listAllSafe(): Promise<CorePilotFeedbackEntity[]> {
    if (!this.isDatabaseReady()) return [];
    try {
      return await this.repository.find({
        order: { createdAt: 'DESC', id: 'DESC' },
      });
    } catch {
      return [];
    }
  }
}

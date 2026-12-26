import { Injectable, Optional } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { BaseTypeOrmRepository, TransactionManager } from '@packages/database/index.js';
import { CoreProjectVersionEntity } from '../entities/core-project-version.entity.js';

@Injectable()
export class CoreProjectVersionRepository extends BaseTypeOrmRepository<CoreProjectVersionEntity> {
  constructor(
    @Optional() dataSource?: DataSource,
    @Optional() transactionManager?: TransactionManager,
  ) {
    super(CoreProjectVersionEntity, dataSource as DataSource, transactionManager);
  }

  /** Cho biết database đã sẵn sàng để đọc ghi phiên bản các dự án chưa */
  public isDatabaseReady(): boolean {
    return Boolean(this.dataSource?.isInitialized || this.transactionManager?.isInTransaction());
  }

  /** Tìm bản ghi phiên bản của một dự án theo mã; không có hoặc lỗi database thì trả null */
  public async findByProjectCodeSafe(
    projectCode: string,
  ): Promise<CoreProjectVersionEntity | null> {
    if (!this.isDatabaseReady()) return null;
    try {
      return await this.repository.findOne({ where: { projectCode } });
    } catch {
      return null;
    }
  }

  /** Lưu phiên bản Core mà một dự án đang dùng; lỗi database thì trả null chứ không ném lỗi */
  public async saveSafe(
    data: Partial<CoreProjectVersionEntity>,
  ): Promise<CoreProjectVersionEntity | null> {
    if (!this.isDatabaseReady()) return null;
    try {
      return await this.saveEntity(data);
    } catch {
      return null;
    }
  }

  /** Lấy phiên bản của mọi dự án, báo cáo gần nhất trước; lỗi database thì trả danh sách rỗng */
  public async listAllSafe(): Promise<CoreProjectVersionEntity[]> {
    if (!this.isDatabaseReady()) return [];
    try {
      return await this.repository.find({
        order: { lastReportedAt: 'DESC', id: 'DESC' },
      });
    } catch {
      return [];
    }
  }
}

import { Injectable, Optional } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { BaseTypeOrmRepository, TransactionManager } from '@packages/database/index.js';
import { BackupPolicyEntity } from '../entities/backup-policy.entity.js';
import type { BackupTargetType } from '../enum/backup-ops.enum.js';

@Injectable()
export class BackupPolicyRepository extends BaseTypeOrmRepository<BackupPolicyEntity> {
  constructor(
    @Optional() dataSource?: DataSource,
    @Optional() transactionManager?: TransactionManager,
  ) {
    super(BackupPolicyEntity, dataSource as DataSource, transactionManager);
  }

  /** Kiểm tra đã kết nối database hoặc đang nằm trong transaction chưa */
  public isDatabaseReady(): boolean {
    return Boolean(this.dataSource?.isInitialized || this.transactionManager?.isInTransaction());
  }

  /** Lấy tất cả chính sách sao lưu; chưa kết nối database thì trả danh sách rỗng */
  public async listAll(): Promise<BackupPolicyEntity[]> {
    if (!this.isDatabaseReady()) return [];
    return this.repository.find({ order: { id: 'ASC' } });
  }

  /** Lấy các chính sách sao lưu đang bật; chưa kết nối database thì trả danh sách rỗng */
  public async listEnabled(): Promise<BackupPolicyEntity[]> {
    if (!this.isDatabaseReady()) return [];
    return this.repository.find({ where: { isEnabled: true }, order: { id: 'ASC' } });
  }

  /** Tìm chính sách sao lưu theo ID; không có hoặc chưa kết nối database thì trả null */
  public async findByIdSafe(id: number): Promise<BackupPolicyEntity | null> {
    if (!this.isDatabaseReady()) return null;
    return this.repository.findOne({ where: { id } });
  }

  /** Tìm chính sách sao lưu theo mã; không có hoặc chưa kết nối database thì trả null */
  public async findByCodeSafe(code: string): Promise<BackupPolicyEntity | null> {
    if (!this.isDatabaseReady()) return null;
    return this.repository.findOne({ where: { code } });
  }

  /** Lấy chính sách đang bật đầu tiên cho loại dữ liệu cần sao lưu (database hoặc kho file) */
  public async findFirstEnabledByTarget(
    targetType: BackupTargetType,
  ): Promise<BackupPolicyEntity | null> {
    if (!this.isDatabaseReady()) return null;
    return this.repository.findOne({
      where: { targetType, isEnabled: true },
      order: { id: 'ASC' },
    });
  }
}

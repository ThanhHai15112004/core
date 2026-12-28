import { Injectable, Optional } from '@nestjs/common';
import { DataSource, In } from 'typeorm';
import { BaseTypeOrmRepository, TransactionManager } from '@packages/database/index.js';
import type { ModuleTargetType } from '@packages/kernel/index.js';
import { SystemModuleStateEntity } from '../entities/system-module-state.entity.js';

export interface ModuleStateToSave {
  readonly targetType: ModuleTargetType;
  readonly targetKey: string;
  readonly isEnabled: boolean;
  readonly isLocked: boolean;
  readonly disabledReason: string | null;
  readonly updatedBy: number | null;
}

@Injectable()
export class SystemModuleStateRepository extends BaseTypeOrmRepository<SystemModuleStateEntity> {
  constructor(dataSource: DataSource, @Optional() transactionManager?: TransactionManager) {
    super(SystemModuleStateEntity, dataSource, transactionManager);
  }

  /** Cho biết database đã kết nối xong để đọc trạng thái module chưa */
  public isReady(): boolean {
    return Boolean(this.dataSource?.isInitialized);
  }

  /** Lấy trạng thái bật/tắt đã lưu của mọi module và hạ tầng; chưa nối database thì trả danh sách rỗng */
  public async findAllStates(): Promise<SystemModuleStateEntity[]> {
    if (!this.isReady()) return [];
    return this.executeReadOnly(async (repo) =>
      repo.find({
        order: { targetType: 'ASC', targetKey: 'ASC' },
      }),
    );
  }

  /** Tìm trạng thái bật/tắt đã lưu của một module hoặc hạ tầng; chưa có thì trả null */
  public async findByTarget(
    targetType: ModuleTargetType,
    targetKey: string,
  ): Promise<SystemModuleStateEntity | null> {
    if (!this.isReady()) return null;
    const normalized = targetKey.trim().toLowerCase();
    return this.executeReadOnly(async (repo) =>
      repo.findOne({
        where: { targetType, targetKey: normalized },
      }),
    );
  }

  /** Lưu trạng thái của một hoặc nhiều module/hạ tầng trong cùng một giao dịch: được hết hoặc không lưu gì */
  public async saveStates(states: readonly ModuleStateToSave[]): Promise<void> {
    const existingRows = await this.repository.find({
      where: { targetKey: In(states.map((state) => state.targetKey)) },
    });
    const rows = states.map((state) => {
      const existing = existingRows.find(
        (row) => row.targetType === state.targetType && row.targetKey === state.targetKey,
      );
      return this.repository.create({ ...existing, ...state });
    });
    await this.repository.save(rows);
    this.markWrite();
  }
}

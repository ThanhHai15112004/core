import { Injectable, Optional } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { BaseTypeOrmRepository, TransactionManager } from '@packages/database/index.js';
import type { ModuleTargetType } from '@packages/kernel/index.js';
import { SystemModuleStateEntity } from '../entities/system-module-state.entity.js';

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

  /** Lưu trạng thái bật/tắt của một module hoặc hạ tầng; khi bật lại thì xóa lý do tắt */
  public async upsertState(input: {
    targetType: ModuleTargetType;
    targetKey: string;
    isEnabled: boolean;
    isLocked: boolean;
    disabledReason: string | null;
    updatedBy: number | null;
  }): Promise<SystemModuleStateEntity> {
    const normalizedKey = input.targetKey.trim().toLowerCase();
    const repo = this.repository;
    const existing = await repo.findOne({
      where: { targetType: input.targetType, targetKey: normalizedKey },
    });
    if (existing) {
      existing.isEnabled = input.isEnabled;
      existing.isLocked = input.isLocked;
      existing.disabledReason = input.isEnabled ? null : input.disabledReason;
      existing.updatedBy = input.updatedBy;
      const saved = await this.saveEntity(existing);
      this.markWrite();
      return saved;
    }
    const created = repo.create({
      targetType: input.targetType,
      targetKey: normalizedKey,
      isEnabled: input.isEnabled,
      isLocked: input.isLocked,
      disabledReason: input.isEnabled ? null : input.disabledReason,
      updatedBy: input.updatedBy,
    });
    const saved = await this.saveEntity(created);
    this.markWrite();
    return saved;
  }
}

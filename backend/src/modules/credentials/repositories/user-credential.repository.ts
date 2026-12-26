import { Injectable, Optional } from '@nestjs/common';
import { DataSource, In } from 'typeorm';
import { BaseTypeOrmRepository, TransactionManager } from '@packages/database/index.js';
import { safeJsonParseStringArray } from '@packages/kernel/index.js';
import { UserCredentialEntity } from '../entities/user-credential.entity.js';

@Injectable()
export class UserCredentialRepository extends BaseTypeOrmRepository<UserCredentialEntity> {
  constructor(dataSource: DataSource, @Optional() transactionManager?: TransactionManager) {
    super(UserCredentialEntity, dataSource, transactionManager);
  }

  /** Tìm bản ghi mật khẩu (đã băm) của một người dùng; không có thì trả về null */
  public async findByUserId(userId: number): Promise<UserCredentialEntity | null> {
    return this.repository.findOne({ where: { userId: Number(userId) } });
  }

  /** Lấy bản ghi mật khẩu (đã băm) của nhiều người dùng trong một lần truy vấn */
  public async findByUserIds(userIds: readonly number[]): Promise<UserCredentialEntity[]> {
    if (userIds.length === 0) return [];
    const normalizedIds = [...new Set(userIds.map((id) => Number(id)))];
    return this.repository.find({
      where: {
        userId: In(normalizedIds),
      },
    });
  }

  /** Lưu mật khẩu mới (đã băm) và cất mật khẩu cũ vào lịch sử, mặc định giữ 10 cái, nhiều nhất 20 */
  public async upsertPasswordHash(
    userId: number,
    passwordHash: string,
    options?: {
      readonly recordHistory?: boolean;
      readonly maxHistory?: number;
      readonly passwordChangedAt?: Date | null;
    },
  ): Promise<UserCredentialEntity> {
    const uid = Number(userId);
    const existing = await this.findByUserId(uid);
    const changedAt =
      options?.passwordChangedAt !== undefined ? options.passwordChangedAt : new Date();

    let nextHistoryJson = existing?.passwordHistoryHashesJson ?? null;
    if (
      options?.recordHistory !== false &&
      existing?.passwordHash &&
      existing.passwordHash !== passwordHash
    ) {
      const maxHistory = Math.max(1, Math.min(20, options?.maxHistory ?? 10));
      const currentHistory = safeJsonParseStringArray(existing.passwordHistoryHashesJson);
      const nextHistory = [
        existing.passwordHash,
        ...currentHistory.filter((h) => h !== existing.passwordHash),
      ].slice(0, maxHistory);
      nextHistoryJson = JSON.stringify(nextHistory);
    }

    if (existing) {
      existing.passwordHash = passwordHash;
      existing.passwordChangedAt = changedAt;
      existing.passwordHistoryHashesJson = nextHistoryJson;
      return this.saveEntity(existing);
    }

    return this.saveEntity({
      userId: uid,
      passwordHash,
      passwordChangedAt: changedAt,
      passwordHistoryHashesJson: nextHistoryJson,
    });
  }
}

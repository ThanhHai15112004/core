import { Injectable, Optional } from '@nestjs/common';
import { DataSource, In } from 'typeorm';
import { BaseTypeOrmRepository, TransactionManager } from '@packages/database/index.js';
import { NotificationPreferenceEntity } from '../entities/notification-preference.entity.js';

@Injectable()
export class NotificationPreferencesRepository extends BaseTypeOrmRepository<NotificationPreferenceEntity> {
  constructor(dataSource: DataSource, @Optional() transactionManager?: TransactionManager) {
    super(NotificationPreferenceEntity, dataSource, transactionManager);
  }

  /** Lấy tùy chọn nhận thông báo đã lưu của một người dùng, theo từng loại */
  public async findByUserId(userId: number): Promise<NotificationPreferenceEntity[]> {
    return this.executeReadOnly(async (repo) =>
      repo.find({
        where: { userId },
        order: { category: 'ASC' },
      }),
    );
  }

  /** Lấy tùy chọn của nhiều người dùng cho cùng một loại thông báo */
  public async findByUserIdsAndCategory(
    userIds: readonly number[],
    category: number,
  ): Promise<NotificationPreferenceEntity[]> {
    const uniqueUserIds = [
      ...new Set(userIds.map(Number).filter((n) => Number.isFinite(n) && n >= 1)),
    ];
    if (uniqueUserIds.length === 0) return [];
    return this.executeReadOnly(async (repo) =>
      repo.find({
        where: {
          userId: In(uniqueUserIds),
          category,
        },
      }),
    );
  }

  /** Lưu tùy chọn nhận một loại thông báo của người dùng: có rồi thì sửa, chưa có thì tạo */
  public async upsertPreference(input: {
    userId: number;
    category: number;
    inAppEnabled: boolean;
    emailEnabled: boolean;
    smsEnabled: boolean;
    pushEnabled: boolean;
    mutedUntil?: Date | null;
  }): Promise<NotificationPreferenceEntity> {
    const existing = await this.executeReadOnly(async (repo) =>
      repo.findOne({
        where: {
          userId: input.userId,
          category: input.category,
        },
      }),
    );

    if (existing) {
      existing.inAppEnabled = input.inAppEnabled;
      existing.emailEnabled = input.emailEnabled;
      existing.smsEnabled = input.smsEnabled;
      existing.pushEnabled = input.pushEnabled;
      existing.mutedUntil = input.mutedUntil ?? null;
      return this.saveEntity(existing);
    }

    const created = this.repository.create({
      userId: input.userId,
      category: input.category,
      inAppEnabled: input.inAppEnabled,
      emailEnabled: input.emailEnabled,
      smsEnabled: input.smsEnabled,
      pushEnabled: input.pushEnabled,
      mutedUntil: input.mutedUntil ?? null,
    });
    return this.saveEntity(created);
  }
}

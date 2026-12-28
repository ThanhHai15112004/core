import { Injectable, Optional } from '@nestjs/common';
import { DataSource, In } from 'typeorm';
import {
  BaseTypeOrmRepository,
  type PaginatedQueryBuilderResult,
  TransactionManager,
} from '@packages/database/index.js';
import type { RawPaginationInput } from '@packages/kernel/index.js';
import { NotificationRecipientEntity } from '../entities/notification-recipient.entity.js';
import { NotificationEntity } from '../entities/notification.entity.js';
import { NOTIFICATION_CHANNEL, NOTIFICATION_INBOX_STATUS } from '../enum/notifications.enum.js';

export interface NotificationInboxFilterOptions extends RawPaginationInput {
  readonly recipientUserId: number;
  readonly inboxStatus?: number | undefined;
  readonly isRead?: boolean | undefined;
  readonly category?: number | undefined;
  readonly priority?: number | undefined;
  readonly search?: string | undefined;
}

export interface NotificationDispatchAggregateStats {
  readonly notificationId: number;
  readonly readCount: number;
  readonly archivedCount: number;
  readonly deletedFromInboxCount: number;
}

@Injectable()
export class NotificationRecipientsRepository extends BaseTypeOrmRepository<NotificationRecipientEntity> {
  constructor(dataSource: DataSource, @Optional() transactionManager?: TransactionManager) {
    super(NotificationRecipientEntity, dataSource, transactionManager);
  }

  /** Tìm một mục trong hộp thư, chỉ khi nó thuộc về đúng người dùng đó */
  public async findInboxEntryForUser(
    entryId: number,
    recipientUserId: number,
  ): Promise<NotificationRecipientEntity | null> {
    return this.executeReadOnly(async (repo) =>
      repo.findOne({
        where: {
          id: entryId,
          recipientUserId,
        },
      }),
    );
  }

  /** Lấy tất cả dòng người nhận của một thông báo */
  public async findByNotificationId(
    notificationId: number,
  ): Promise<NotificationRecipientEntity[]> {
    return this.executeReadOnly(async (repo) =>
      repo.find({
        where: { notificationId },
        order: { id: 'ASC' },
      }),
    );
  }

  /** Lấy mọi mục trong hộp thư của một người, kể cả mục người đó đã ẩn */
  public async findAllOfUser(recipientUserId: number): Promise<NotificationRecipientEntity[]> {
    return this.executeReadOnly(async (repo) =>
      repo.find({ where: { recipientUserId }, withDeleted: true }),
    );
  }

  /** Xóa hẳn hộp thư của một người; trả về số mục đã xóa */
  public async hardDeleteAllOfUser(recipientUserId: number): Promise<number> {
    const result = await this.repository.delete({ recipientUserId });
    return Number(result.affected ?? 0);
  }

  /** Lưu nhiều dòng người nhận cùng lúc, chia mỗi lượt 200 dòng */
  public async saveEntitiesBatch(
    items: readonly Partial<NotificationRecipientEntity>[],
  ): Promise<NotificationRecipientEntity[]> {
    if (items.length === 0) return [];
    const repo = this.repository;
    const entities = items.map((item) => repo.create(item));
    return repo.save(entities, { chunk: 200 });
  }

  /** Lấy hộp thư của người dùng có lọc và phân trang, mới nhất trước; mặc định bỏ mục đã lưu trữ */
  public async findPaginatedUserInbox(
    options: NotificationInboxFilterOptions,
  ): Promise<PaginatedQueryBuilderResult<NotificationRecipientEntity>> {
    return this.executeReadOnly(async (repo) => {
      const targetInboxStatus = options.inboxStatus ?? NOTIFICATION_INBOX_STATUS.ACTIVE;
      const qb = repo
        .createQueryBuilder('r')
        .innerJoin(NotificationEntity, 'n', 'n.id = r.notificationId AND n.deletedAt IS NULL')
        .where('r.deletedAt IS NULL')
        .andWhere('r.recipientUserId = :recipientUserId', {
          recipientUserId: options.recipientUserId,
        })
        .andWhere('r.channel = :inAppChannel', {
          inAppChannel: NOTIFICATION_CHANNEL.IN_APP,
        })
        .andWhere('r.inboxStatus = :inboxStatus', {
          inboxStatus: targetInboxStatus,
        });

      if (options.isRead !== undefined) {
        qb.andWhere('r.isRead = :isRead', { isRead: options.isRead });
      }
      if (options.category !== undefined) {
        qb.andWhere('n.category = :category', { category: options.category });
      }
      if (options.priority !== undefined) {
        qb.andWhere('n.priority = :priority', { priority: options.priority });
      }
      if (options.search && options.search.trim().length > 0) {
        const kw = `%${options.search.trim().toLowerCase()}%`;
        qb.andWhere(
          '(LOWER(n.title) LIKE :kw OR LOWER(n.content) LIKE :kw OR LOWER(n.code) LIKE :kw)',
          { kw },
        );
      }

      qb.orderBy('r.deliveredAt', 'DESC').addOrderBy('r.id', 'DESC');

      return this.paginateQueryBuilder(qb, options, {
        settingPrefix: 'notifications.pagination',
      });
    });
  }

  /** Đếm số thông báo chưa đọc (tổng và theo loại), số đang có và số đã lưu trữ của người dùng */
  public async getUnreadSummaryForUser(recipientUserId: number): Promise<{
    unreadCount: number;
    totalActiveCount: number;
    totalArchivedCount: number;
    byCategory: Map<number, number>;
  }> {
    return this.executeReadOnly(async (repo) => {
      const activeRows = await repo
        .createQueryBuilder('r')
        .innerJoin(NotificationEntity, 'n', 'n.id = r.notificationId AND n.deletedAt IS NULL')
        .select('r.inboxStatus', 'inboxStatus')
        .addSelect('r.isRead', 'isRead')
        .addSelect('n.category', 'category')
        .where('r.deletedAt IS NULL')
        .andWhere('r.recipientUserId = :recipientUserId', { recipientUserId })
        .andWhere('r.channel = :channel', { channel: NOTIFICATION_CHANNEL.IN_APP })
        .andWhere('r.inboxStatus IN (:...statuses)', {
          statuses: [NOTIFICATION_INBOX_STATUS.ACTIVE, NOTIFICATION_INBOX_STATUS.ARCHIVED],
        })
        .getRawMany<{
          inboxStatus: number | string;
          isRead: boolean | number | string;
          category: number | string;
        }>();

      let unreadCount = 0;
      let totalActiveCount = 0;
      let totalArchivedCount = 0;
      const byCategory = new Map<number, number>();

      for (const row of activeRows) {
        const status = Number(row.inboxStatus);
        const isRead =
          row.isRead === true || row.isRead === 1 || row.isRead === '1' || row.isRead === 'true';
        const category = Number(row.category);

        if (status === NOTIFICATION_INBOX_STATUS.ACTIVE) {
          totalActiveCount++;
          if (!isRead) {
            unreadCount++;
            byCategory.set(category, (byCategory.get(category) ?? 0) + 1);
          }
        } else if (status === NOTIFICATION_INBOX_STATUS.ARCHIVED) {
          totalArchivedCount++;
        }
      }

      return {
        unreadCount,
        totalActiveCount,
        totalArchivedCount,
        byCategory,
      };
    });
  }

  /** Đánh dấu đã đọc mọi thông báo chưa đọc của người dùng, có thể chỉ một loại; trả về số đã đổi */
  public async markAllAsReadForUser(recipientUserId: number, category?: number): Promise<number> {
    const entries = await this.executeReadOnly(async (repo) => {
      const qb = repo
        .createQueryBuilder('r')
        .innerJoin(NotificationEntity, 'n', 'n.id = r.notificationId AND n.deletedAt IS NULL')
        .where('r.deletedAt IS NULL')
        .andWhere('r.recipientUserId = :recipientUserId', { recipientUserId })
        .andWhere('r.channel = :channel', { channel: NOTIFICATION_CHANNEL.IN_APP })
        .andWhere('r.inboxStatus = :activeStatus', {
          activeStatus: NOTIFICATION_INBOX_STATUS.ACTIVE,
        })
        .andWhere('r.isRead = :isRead', { isRead: false });

      if (category !== undefined) {
        qb.andWhere('n.category = :category', { category });
      }

      return qb.getMany();
    });

    if (entries.length === 0) return 0;

    const now = new Date();
    for (const entry of entries) {
      entry.isRead = true;
      entry.readAt = now;
    }
    await this.repository.save(entries);
    return entries.length;
  }

  /** Đếm số người đã đọc, đã lưu trữ và đã xóa khỏi hộp thư cho từng thông báo */
  public async aggregateStatsByNotificationIds(
    notificationIds: readonly number[],
  ): Promise<Map<number, NotificationDispatchAggregateStats>> {
    const uniqueIds = [
      ...new Set(notificationIds.map(Number).filter((n) => Number.isFinite(n) && n >= 1)),
    ];
    const map = new Map<number, NotificationDispatchAggregateStats>();
    if (uniqueIds.length === 0) return map;

    const rows = await this.executeReadOnly(async (repo) =>
      repo.find({
        where: { notificationId: In(uniqueIds) },
        select: {
          notificationId: true,
          isRead: true,
          inboxStatus: true,
        },
      }),
    );

    for (const id of uniqueIds) {
      map.set(id, {
        notificationId: id,
        readCount: 0,
        archivedCount: 0,
        deletedFromInboxCount: 0,
      });
    }

    for (const r of rows) {
      const nid = Number(r.notificationId);
      const current = map.get(nid) ?? {
        notificationId: nid,
        readCount: 0,
        archivedCount: 0,
        deletedFromInboxCount: 0,
      };
      map.set(nid, {
        notificationId: nid,
        readCount: current.readCount + (r.isRead ? 1 : 0),
        archivedCount:
          current.archivedCount +
          (Number(r.inboxStatus) === NOTIFICATION_INBOX_STATUS.ARCHIVED ? 1 : 0),
        deletedFromInboxCount:
          current.deletedFromInboxCount +
          (Number(r.inboxStatus) === NOTIFICATION_INBOX_STATUS.DELETED ? 1 : 0),
      });
    }

    return map;
  }
}

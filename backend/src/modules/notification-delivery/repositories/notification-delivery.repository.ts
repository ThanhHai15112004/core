import { Injectable, Optional } from '@nestjs/common';
import { DataSource, In, LessThanOrEqual, Not, type Repository } from 'typeorm';
import {
  BaseTypeOrmRepository,
  type PaginatedQueryBuilderResult,
  TransactionManager,
  paginateSelectQueryBuilder,
} from '@packages/database/index.js';
import type { RawPaginationInput } from '@packages/kernel/index.js';
import {
  ERASED_RECIPIENT,
  NOTIFICATION_DELIVERY_STATUS,
  NOTIFICATION_ERROR_TYPE,
} from '../enum/notification-delivery.enum.js';
import { NotificationDeliveryEntity } from '../entities/notification-delivery.entity.js';
import { NotificationPushSubscriptionEntity } from '../entities/notification-push-subscription.entity.js';
import { NotificationQuotaUsageEntity } from '../entities/notification-quota-usage.entity.js';
import { NotificationSuppressionEntity } from '../entities/notification-suppression.entity.js';

export interface NotificationDeliveryFilterOptions extends RawPaginationInput {
  readonly notificationId?: number | undefined;
  readonly recipientUserId?: number | undefined;
  readonly channel?: number | undefined;
  readonly status?: number | undefined;
  readonly providerCode?: string | undefined;
  readonly batchKey?: string | undefined;
  readonly search?: string | undefined;
}

export interface NotificationSuppressionFilterOptions extends RawPaginationInput {
  readonly channel?: number | undefined;
  readonly reason?: number | undefined;
  readonly isActive?: boolean | undefined;
  readonly search?: string | undefined;
}

@Injectable()
export class NotificationDeliveryRepository extends BaseTypeOrmRepository<NotificationDeliveryEntity> {
  constructor(dataSource: DataSource, @Optional() transactionManager?: TransactionManager) {
    super(NotificationDeliveryEntity, dataSource, transactionManager);
  }

  // Lấy qua `this.manager` để các bảng phụ cùng tham gia transaction đang mở
  public get suppressionRepo(): Repository<NotificationSuppressionEntity> {
    return this.manager.getRepository(NotificationSuppressionEntity);
  }

  /** Lấy kho dữ liệu bảng thiết bị nhận thông báo đẩy, dùng chung transaction đang mở nếu có */
  public get pushSubRepo(): Repository<NotificationPushSubscriptionEntity> {
    return this.manager.getRepository(NotificationPushSubscriptionEntity);
  }

  /** Lấy kho dữ liệu bảng hạn mức gửi tin, dùng chung transaction đang mở nếu có */
  public get quotaUsageRepo(): Repository<NotificationQuotaUsageEntity> {
    return this.manager.getRepository(NotificationQuotaUsageEntity);
  }

  // ==================== DELIVERIES ====================

  public async findDeliveryById(id: number): Promise<NotificationDeliveryEntity | null> {
    return this.executeReadOnly(async (repo) => repo.findOne({ where: { id } }));
  }

  /** Tìm lượt gửi tin theo khóa chống gửi trùng; khóa trống thì trả về null */
  public async findDeliveryByIdempotencyKey(
    idempotencyKey: string,
  ): Promise<NotificationDeliveryEntity | null> {
    const trimmed = idempotencyKey.trim();
    if (!trimmed) return null;
    return this.executeReadOnly(async (repo) =>
      repo.findOne({ where: { idempotencyKey: trimmed } }),
    );
  }

  /** Lấy mọi lượt gửi của một thông báo, theo thứ tự tạo */
  public async findDeliveriesByNotificationId(
    notificationId: number,
  ): Promise<NotificationDeliveryEntity[]> {
    return this.executeReadOnly(async (repo) =>
      repo.find({
        where: { notificationId },
        order: { id: 'ASC' },
      }),
    );
  }

  /** Đếm số lượt gửi tin đã dùng một mẫu nội dung, có thể tính riêng một kênh */
  public async countDeliveriesByTemplateCode(
    templateCode: string,
    channel?: number,
  ): Promise<number> {
    const cleanCode = templateCode.trim().toUpperCase();
    return this.executeReadOnly(async (repo) =>
      repo.count({
        where: {
          templateCode: cleanCode,
          ...(channel !== undefined ? { channel } : {}),
        },
      }),
    );
  }

  /** Lấy các tin đã đến giờ gửi lại, tin hẹn sớm nhất trước, mặc định tối đa 100 tin */
  public async findDueRetryDeliveries(
    now: Date,
    limit = 100,
  ): Promise<NotificationDeliveryEntity[]> {
    return this.executeReadOnly(async (repo) =>
      repo.find({
        where: {
          status: NOTIFICATION_DELIVERY_STATUS.QUEUED,
          nextRetryAt: LessThanOrEqual(now),
        },
        order: { nextRetryAt: 'ASC', id: 'ASC' },
        take: Math.max(1, limit),
      }),
    );
  }

  /**
   * Giữ chỗ một tin trước khi gửi lại bằng cách lùi giờ hẹn của nó tới `heldUntil`.
   * Trả về false khi tiến trình khác đã giữ, để một tin không bị gửi hai lần.
   */
  public async holdForRetry(id: number, now: Date, heldUntil: Date): Promise<boolean> {
    const result = await this.repository.update(
      { id, status: NOTIFICATION_DELIVERY_STATUS.QUEUED, nextRetryAt: LessThanOrEqual(now) },
      { nextRetryAt: heldUntil },
    );
    return Number(result.affected ?? 0) > 0;
  }

  /** Lấy danh sách lượt gửi tin theo bộ lọc và từ khóa, có phân trang, mới nhất trước */
  public async findPaginatedDeliveries(
    options: NotificationDeliveryFilterOptions,
  ): Promise<PaginatedQueryBuilderResult<NotificationDeliveryEntity>> {
    return this.executeReadOnly(async (repo) => {
      const qb = repo.createQueryBuilder('d').where('d.deletedAt IS NULL');

      if (options.notificationId !== undefined) {
        qb.andWhere('d.notificationId = :notificationId', {
          notificationId: options.notificationId,
        });
      }
      if (options.recipientUserId !== undefined) {
        qb.andWhere('d.recipientUserId = :recipientUserId', {
          recipientUserId: options.recipientUserId,
        });
      }
      if (options.channel !== undefined) {
        qb.andWhere('d.channel = :channel', { channel: options.channel });
      }
      if (options.status !== undefined) {
        qb.andWhere('d.status = :status', { status: options.status });
      }
      if (options.providerCode && options.providerCode.trim()) {
        qb.andWhere('d.providerCode = :providerCode', {
          providerCode: options.providerCode.trim().toUpperCase(),
        });
      }
      if (options.batchKey && options.batchKey.trim()) {
        qb.andWhere('d.batchKey = :batchKey', { batchKey: options.batchKey.trim() });
      }
      if (options.search && options.search.trim()) {
        const kw = `%${options.search.trim().toLowerCase()}%`;
        qb.andWhere(
          '(LOWER(d.destination) LIKE :kw OR LOWER(d.renderedBody) LIKE :kw OR LOWER(d.batchKey) LIKE :kw)',
          { kw },
        );
      }

      qb.orderBy('d.id', 'DESC');
      return this.paginateQueryBuilder(qb, options, {
        settingPrefix: 'notifications.pagination',
      });
    });
  }

  // ==================== SUPPRESSIONS ====================

  public async findActiveSuppressionsForDestinations(
    channel: number,
    destinations: readonly string[],
  ): Promise<Set<string>> {
    const normalized = [
      ...new Set(destinations.map((d) => d.trim().toLowerCase()).filter(Boolean)),
    ];
    if (normalized.length === 0) return new Set();

    const rows = await this.suppressionRepo.find({
      where: {
        channel,
        destination: In(normalized),
        isActive: true,
      },
    });
    const now = new Date();
    const blocked = new Set<string>();
    for (const row of rows) {
      if (row.expiresAt && row.expiresAt.getTime() <= now.getTime()) {
        continue;
      }
      blocked.add(row.destination.trim().toLowerCase());
    }
    return blocked;
  }

  /** Chặn gửi tin tới một địa chỉ; địa chỉ đã có trong danh sách chặn thì cập nhật lý do và bật lại */
  public async upsertSuppression(params: {
    channel: number;
    destination: string;
    reason: number;
    providerCode?: string | null | undefined;
    errorCode?: string | null | undefined;
    errorMessage?: string | null | undefined;
    sourceNotificationId?: number | null | undefined;
    expiresAt?: Date | null | undefined;
  }): Promise<NotificationSuppressionEntity> {
    const cleanDest =
      params.channel === 4 ? params.destination.trim() : params.destination.trim().toLowerCase();
    const existing = await this.suppressionRepo.findOne({
      where: { channel: params.channel, destination: cleanDest },
    });
    const now = new Date();
    if (existing) {
      existing.reason = params.reason;
      existing.providerCode = params.providerCode ?? existing.providerCode ?? null;
      existing.errorCode = params.errorCode ?? existing.errorCode ?? null;
      existing.errorMessage = params.errorMessage ?? existing.errorMessage ?? null;
      existing.sourceNotificationId =
        params.sourceNotificationId ?? existing.sourceNotificationId ?? null;
      existing.isActive = true;
      existing.suppressedAt = now;
      existing.expiresAt = params.expiresAt ?? null;
      return this.suppressionRepo.save(existing);
    }

    const created = this.suppressionRepo.create({
      channel: params.channel,
      destination: cleanDest,
      reason: params.reason,
      providerCode: params.providerCode ?? null,
      errorCode: params.errorCode ?? null,
      errorMessage: params.errorMessage ?? null,
      sourceNotificationId: params.sourceNotificationId ?? null,
      isActive: true,
      suppressedAt: now,
      expiresAt: params.expiresAt ?? null,
    });
    return this.suppressionRepo.save(created);
  }

  /** Bỏ chặn gửi tin cho một địa chỉ nhưng vẫn giữ bản ghi; không tìm thấy thì trả về false */
  public async removeSuppressionById(id: number): Promise<boolean> {
    const existing = await this.suppressionRepo.findOne({ where: { id } });
    if (!existing) return false;
    existing.isActive = false;
    await this.suppressionRepo.save(existing);
    return true;
  }

  /** Lấy danh sách địa chỉ bị chặn gửi tin theo bộ lọc và từ khóa, có phân trang */
  public async findPaginatedSuppressions(
    options: NotificationSuppressionFilterOptions,
  ): Promise<PaginatedQueryBuilderResult<NotificationSuppressionEntity>> {
    const qb = this.suppressionRepo.createQueryBuilder('s').where('s.deletedAt IS NULL');

    if (options.channel !== undefined) {
      qb.andWhere('s.channel = :channel', { channel: options.channel });
    }
    if (options.reason !== undefined) {
      qb.andWhere('s.reason = :reason', { reason: options.reason });
    }
    if (options.isActive !== undefined) {
      qb.andWhere('s.isActive = :isActive', { isActive: options.isActive });
    }
    if (options.search && options.search.trim()) {
      const kw = `%${options.search.trim().toLowerCase()}%`;
      qb.andWhere('(LOWER(s.destination) LIKE :kw OR LOWER(s.errorMessage) LIKE :kw)', { kw });
    }

    qb.orderBy('s.suppressedAt', 'DESC').addOrderBy('s.id', 'DESC');
    return paginateSelectQueryBuilder(qb, options, {
      settingPrefix: 'notifications.pagination',
    });
  }

  // ==================== PUSH SUBSCRIPTIONS ====================

  public async findActivePushSubscriptionsByUserIds(
    userIds: readonly number[],
  ): Promise<NotificationPushSubscriptionEntity[]> {
    const uniqueIds = [...new Set(userIds.map(Number).filter((n) => Number.isFinite(n) && n >= 1))];
    if (uniqueIds.length === 0) return [];
    return this.pushSubRepo.find({
      where: {
        userId: In(uniqueIds),
        isActive: true,
      },
      order: { id: 'DESC' },
    });
  }

  /** Lấy các thiết bị nhận thông báo đẩy của người dùng, thiết bị còn hoạt động lên trước */
  public async findUserPushSubscriptions(
    userId: number,
  ): Promise<NotificationPushSubscriptionEntity[]> {
    return this.pushSubRepo.find({
      where: { userId },
      order: { isActive: 'DESC', id: 'DESC' },
    });
  }

  /** Đăng ký thiết bị nhận thông báo đẩy; thiết bị đã có thì cập nhật và bật lại */
  public async upsertPushSubscription(params: {
    userId: number;
    platform: number;
    deviceToken: string;
    endpoint?: string | null | undefined;
    p256dhKey?: string | null | undefined;
    authKey?: string | null | undefined;
    deviceName?: string | null | undefined;
  }): Promise<NotificationPushSubscriptionEntity> {
    const cleanToken = params.deviceToken.trim();
    const existing = await this.pushSubRepo.findOne({
      where: { userId: params.userId, deviceToken: cleanToken },
    });
    if (existing) {
      existing.platform = params.platform;
      existing.endpoint = params.endpoint ?? existing.endpoint ?? null;
      existing.p256dhKey = params.p256dhKey ?? existing.p256dhKey ?? null;
      existing.authKey = params.authKey ?? existing.authKey ?? null;
      existing.deviceName = params.deviceName ?? existing.deviceName ?? null;
      existing.isActive = true;
      existing.invalidatedAt = null;
      existing.failureReason = null;
      existing.lastUsedAt = new Date();
      return this.pushSubRepo.save(existing);
    }

    const created = this.pushSubRepo.create({
      userId: params.userId,
      platform: params.platform,
      deviceToken: cleanToken,
      endpoint: params.endpoint ?? null,
      p256dhKey: params.p256dhKey ?? null,
      authKey: params.authKey ?? null,
      deviceName: params.deviceName ?? null,
      isActive: true,
      invalidatedAt: null,
      failureReason: null,
      lastUsedAt: new Date(),
    });
    return this.pushSubRepo.save(created);
  }

  /** Ngừng gửi thông báo đẩy tới một token thiết bị và ghi lý do; không có thiết bị nào thì bỏ qua */
  public async deactivatePushToken(deviceToken: string, reason: string): Promise<void> {
    const subs = await this.pushSubRepo.find({
      where: { deviceToken: deviceToken.trim(), isActive: true },
    });
    if (subs.length === 0) return;
    const now = new Date();
    for (const sub of subs) {
      sub.isActive = false;
      sub.invalidatedAt = now;
      sub.failureReason = reason.slice(0, 255);
      await this.pushSubRepo.save(sub);
    }
  }

  /** Xóa hẳn một thiết bị nhận thông báo đẩy của người dùng; không phải của họ thì trả về false */
  public async removeUserPushSubscription(id: number, userId: number): Promise<boolean> {
    const existing = await this.pushSubRepo.findOne({ where: { id, userId } });
    if (!existing) return false;
    await this.pushSubRepo.delete({ id: existing.id });
    return true;
  }

  // ==================== PERSONAL DATA ERASURE ====================

  /** Lấy các lượt gửi còn giữ địa chỉ của một người, kể cả dòng đã xóa mềm */
  public async findDeliveriesHoldingAddress(
    recipientUserId: number,
  ): Promise<NotificationDeliveryEntity[]> {
    return this.repository.find({
      select: {
        id: true,
        channel: true,
        destination: true,
        renderedSubject: true,
        status: true,
        queuedAt: true,
      },
      where: { recipientUserId, destination: Not(ERASED_RECIPIENT) },
      order: { id: 'ASC' },
      withDeleted: true,
    });
  }

  /** Xóa trắng địa chỉ và nội dung các lượt gửi của một người, giữ trạng thái và chi phí cho báo cáo */
  public async clearRecipientFromDeliveries(recipientUserId: number): Promise<number> {
    // Tin còn chờ thì đóng trước, để không tiến trình nào gửi tới địa chỉ đã xóa
    await this.repository.update(
      { recipientUserId, status: NOTIFICATION_DELIVERY_STATUS.QUEUED },
      {
        status: NOTIFICATION_DELIVERY_STATUS.SUPPRESSED,
        errorType: NOTIFICATION_ERROR_TYPE.SUPPRESSED,
        errorCode: 'RECIPIENT_ERASED',
        nextRetryAt: null,
      },
    );
    const result = await this.repository.update(
      { recipientUserId, destination: Not(ERASED_RECIPIENT) },
      {
        destination: ERASED_RECIPIENT,
        renderedSubject: null,
        renderedBody: '',
        errorMessage: null,
        providerMessageId: null,
      },
    );
    return Number(result.affected ?? 0);
  }

  /** Tìm các dòng chặn gửi theo địa chỉ của từng kênh, kể cả dòng đã bỏ chặn hoặc đã xóa mềm */
  public async findSuppressionsByAddresses(
    addresses: readonly { readonly channel: number; readonly destinations: readonly string[] }[],
  ): Promise<NotificationSuppressionEntity[]> {
    return this.suppressionRepo.find({
      where: addresses.map(({ channel, destinations }) => ({
        channel,
        destination: In([...destinations]),
      })),
      order: { id: 'ASC' },
      withDeleted: true,
    });
  }

  /** Xóa hẳn các dòng chặn gửi theo id */
  public async deleteSuppressionsByIds(ids: readonly number[]): Promise<void> {
    if (ids.length > 0) await this.suppressionRepo.delete([...ids]);
  }

  /** Xóa hẳn mọi thiết bị nhận thông báo đẩy của một người, trả về số thiết bị đã xóa */
  public async deletePushSubscriptionsByUserId(userId: number): Promise<number> {
    const result = await this.pushSubRepo.delete({ userId });
    return Number(result.affected ?? 0);
  }

  // ==================== QUOTA & COST LEDGER ====================

  public async getOrCreateQuotaUsage(params: {
    channel: number;
    providerCode: string;
    periodType: 'DAILY' | 'MONTHLY';
    periodKey: string;
    currency: string;
  }): Promise<NotificationQuotaUsageEntity> {
    const existing = await this.quotaUsageRepo.findOne({
      where: {
        channel: params.channel,
        providerCode: params.providerCode,
        periodType: params.periodType,
        periodKey: params.periodKey,
      },
    });
    if (existing) return existing;

    const created = this.quotaUsageRepo.create({
      channel: params.channel,
      providerCode: params.providerCode,
      periodType: params.periodType,
      periodKey: params.periodKey,
      totalSent: 0,
      totalDelivered: 0,
      totalFailed: 0,
      totalSuppressed: 0,
      totalSegments: 0,
      totalCost: '0.0000',
      currency: params.currency,
    });
    return this.quotaUsageRepo.save(created);
  }

  /** Cộng dồn số tin đã gửi, lỗi, bị chặn và chi phí vào bảng hạn mức theo ngày và theo tháng */
  public async recordQuotaDelta(params: {
    channel: number;
    providerCode: string;
    dailyPeriodKey: string;
    monthlyPeriodKey: string;
    currency: string;
    sentDelta?: number;
    deliveredDelta?: number;
    failedDelta?: number;
    suppressedDelta?: number;
    segmentsDelta?: number;
    costDelta?: number;
  }): Promise<void> {
    const periods: Array<{ type: 'DAILY' | 'MONTHLY'; key: string }> = [
      { type: 'DAILY', key: params.dailyPeriodKey },
      { type: 'MONTHLY', key: params.monthlyPeriodKey },
    ];

    for (const p of periods) {
      const usage = await this.getOrCreateQuotaUsage({
        channel: params.channel,
        providerCode: params.providerCode,
        periodType: p.type,
        periodKey: p.key,
        currency: params.currency,
      });
      usage.totalSent = Number(usage.totalSent) + (params.sentDelta ?? 0);
      usage.totalDelivered = Number(usage.totalDelivered) + (params.deliveredDelta ?? 0);
      usage.totalFailed = Number(usage.totalFailed) + (params.failedDelta ?? 0);
      usage.totalSuppressed = Number(usage.totalSuppressed) + (params.suppressedDelta ?? 0);
      usage.totalSegments = Number(usage.totalSegments) + (params.segmentsDelta ?? 0);
      const currentCost = Number(usage.totalCost ?? 0);
      usage.totalCost = (currentCost + (params.costDelta ?? 0)).toFixed(4);
      usage.currency = params.currency;
      await this.quotaUsageRepo.save(usage);
    }
  }
}

export { NotificationDeliveryRepository as NotificationChannelsRepository };

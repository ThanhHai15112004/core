import { Injectable, Optional } from '@nestjs/common';
import { DataSource, In, type DeepPartial } from 'typeorm';
import { BaseTypeOrmRepository, TransactionManager } from '@packages/database/index.js';
import { createPaginatedResult } from '@packages/http/index.js';
import type { PaginatedResult } from '@packages/kernel/index.js';
import { DSAR_STATUS, type DsarRequestType } from '../enum/data-governance.enum.js';
import { PrivacyDsarRequestEntity } from '../entities/privacy-dsar-request.entity.js';

@Injectable()
export class PrivacyDsarRequestRepository extends BaseTypeOrmRepository<PrivacyDsarRequestEntity> {
  constructor(
    @Optional() dataSource?: DataSource,
    @Optional() transactionManager?: TransactionManager,
  ) {
    super(PrivacyDsarRequestEntity, dataSource as DataSource, transactionManager);
  }

  /** Tạo đối tượng yêu cầu dữ liệu cá nhân (DSAR) trong bộ nhớ, chưa lưu DB */
  public create(data: DeepPartial<PrivacyDsarRequestEntity>): PrivacyDsarRequestEntity {
    return this.repository.create(data);
  }

  /** Tìm yêu cầu dữ liệu cá nhân theo token trong link tải; không kiểm tra hết hạn ở đây */
  public async findByExportToken(token: string): Promise<PrivacyDsarRequestEntity | null> {
    if (!this.dataSource?.isInitialized) return null;
    return this.repository.findOne({ where: { exportToken: token.trim() } });
  }

  /** Tìm các yêu cầu xem và xuất dữ liệu của một người, là nơi còn giữ bản chép dữ liệu cá nhân */
  public async findDataCopyRequestsBySubject(
    subjectUserId: number,
  ): Promise<PrivacyDsarRequestEntity[]> {
    if (!this.dataSource?.isInitialized) return [];
    return this.repository.find({
      where: { subjectUserId, requestType: In(['ACCESS', 'EXPORT']) },
    });
  }

  /** Lấy toàn bộ yêu cầu dữ liệu cá nhân (DSAR), mới nhất đứng trước, không phân trang */
  public async findAll(): Promise<PrivacyDsarRequestEntity[]> {
    if (!this.dataSource?.isInitialized) return [];
    return this.repository.find({ order: { id: 'DESC' } });
  }

  /** Tìm các yêu cầu xuất dữ liệu cá nhân có link tải đã hết hạn để dọn token */
  public async findExpiredExportTokens(now: Date): Promise<PrivacyDsarRequestEntity[]> {
    if (!this.dataSource?.isInitialized) return [];
    return this.repository
      .createQueryBuilder('r')
      .where('r.exportToken IS NOT NULL')
      .andWhere('r.exportExpiresAt IS NOT NULL')
      .andWhere('r.exportExpiresAt <= :now', { now })
      .getMany();
  }

  /** Đếm yêu cầu dữ liệu cá nhân đang chờ (kể cả chờ duyệt) và riêng số yêu cầu xóa đang chờ duyệt */
  public async countByStatuses(): Promise<{ pending: number; pendingApprovalErasure: number }> {
    if (!this.dataSource?.isInitialized) {
      return { pending: 0, pendingApprovalErasure: 0 };
    }
    const [pending, pendingApprovalErasure] = await Promise.all([
      this.repository.count({
        where: [{ status: DSAR_STATUS.PENDING }, { status: DSAR_STATUS.PENDING_APPROVAL }],
      }),
      this.repository.count({
        where: { requestType: 'ERASURE', status: DSAR_STATUS.PENDING_APPROVAL },
      }),
    ]);
    return { pending, pendingApprovalErasure };
  }

  /** Tìm yêu cầu dữ liệu cá nhân theo loại, chủ dữ liệu và trạng thái, có phân trang */
  public async paginateFiltered(filter: {
    readonly requestType?: DsarRequestType | undefined;
    readonly subjectUserId?: number | undefined;
    readonly status?: number | undefined;
    readonly page?: number | undefined;
    readonly limit?: number | undefined;
  }): Promise<PaginatedResult<PrivacyDsarRequestEntity>> {
    if (!this.dataSource?.isInitialized) {
      return createPaginatedResult([], 0, filter.page ?? 1, filter.limit ?? 25);
    }
    const qb = this.repository.createQueryBuilder('r');
    if (filter.requestType) {
      qb.andWhere('r.requestType = :requestType', { requestType: filter.requestType });
    }
    if (filter.subjectUserId !== undefined) {
      qb.andWhere('r.subjectUserId = :subjectUserId', { subjectUserId: filter.subjectUserId });
    }
    if (filter.status !== undefined) {
      qb.andWhere('r.status = :status', { status: filter.status });
    }
    qb.orderBy('r.id', 'DESC');
    const result = await this.paginateQueryBuilder(qb, {
      page: filter.page ?? 1,
      limit: filter.limit ?? 25,
    });
    return createPaginatedResult(result.items, result.nullableTotal, result.page, result.limit);
  }
}

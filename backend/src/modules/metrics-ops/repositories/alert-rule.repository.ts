import { Injectable, Optional } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { BaseTypeOrmRepository, TransactionManager } from '@packages/database/index.js';
import { createPaginatedResult } from '@packages/http/index.js';
import type { PaginatedResult } from '@packages/kernel/index.js';
import { AlertRuleEntity } from '../entities/alert-rule.entity.js';
import type { AlertMetricKey, AlertSeverity } from '../enum/metrics-ops.enum.js';

export interface ListAlertRulesFilter {
  page?: number | undefined;
  limit?: number | undefined;
  metricKey?: AlertMetricKey | undefined;
  severity?: AlertSeverity | undefined;
  isEnabled?: boolean | undefined;
  search?: string | undefined;
}

@Injectable()
export class AlertRuleRepository extends BaseTypeOrmRepository<AlertRuleEntity> {
  constructor(
    @Optional() dataSource?: DataSource,
    @Optional() transactionManager?: TransactionManager,
  ) {
    super(AlertRuleEntity, dataSource as DataSource, transactionManager);
  }

  /** Kiểm tra database đã kết nối chưa để biết có đọc, ghi quy tắc cảnh báo được không */
  public isDatabaseReady(): boolean {
    return Boolean(this.dataSource?.isInitialized || this.transactionManager?.isInTransaction());
  }

  /** Tìm quy tắc cảnh báo theo id; database chưa sẵn sàng thì trả về null */
  public async findByIdSafe(id: number): Promise<AlertRuleEntity | null> {
    if (!this.isDatabaseReady()) return null;
    return this.repository.findOne({ where: { id } });
  }

  /** Tìm quy tắc cảnh báo theo mã; database chưa sẵn sàng thì trả về null */
  public async findByCode(code: string): Promise<AlertRuleEntity | null> {
    if (!this.isDatabaseReady()) return null;
    return this.repository.findOne({ where: { code } });
  }

  /** Lấy các quy tắc cảnh báo đang bật; database chưa sẵn sàng thì trả về rỗng */
  public async listEnabled(): Promise<AlertRuleEntity[]> {
    if (!this.isDatabaseReady()) return [];
    return this.repository.find({
      where: { isEnabled: true },
      order: { id: 'ASC' },
    });
  }

  /** Lấy danh sách quy tắc cảnh báo theo bộ lọc và từ khóa, có phân trang, quy tắc hệ thống lên đầu */
  public async listPaginated(
    filter: ListAlertRulesFilter,
  ): Promise<PaginatedResult<AlertRuleEntity>> {
    if (!this.isDatabaseReady()) {
      return createPaginatedResult(
        [],
        0,
        Number(filter.page ?? 1) || 1,
        Number(filter.limit ?? 20) || 20,
      );
    }

    const qb = this.repository.createQueryBuilder('rule');
    if (filter.metricKey) {
      qb.andWhere('rule.metricKey = :metricKey', { metricKey: filter.metricKey });
    }
    if (filter.severity) {
      qb.andWhere('rule.severity = :severity', { severity: filter.severity });
    }
    if (filter.isEnabled !== undefined) {
      qb.andWhere('rule.isEnabled = :isEnabled', { isEnabled: filter.isEnabled });
    }
    if (filter.search?.trim()) {
      this.applyKeywordSearch(qb, filter.search, ['rule.code', 'rule.name', 'rule.description']);
    }
    qb.orderBy('rule.isSystem', 'DESC').addOrderBy('rule.id', 'DESC');

    const result = await this.paginateQueryBuilder(qb, filter);
    return createPaginatedResult(result.items, result.nullableTotal, result.page, result.limit);
  }

  /** Cập nhật hàng loạt mốc đánh giá/kích hoạt mà không tăng `@VersionColumn`. */
  public async markEvaluatedBatch(
    ids: readonly number[],
    evaluatedAt: Date,
    triggeredIds: readonly number[],
  ): Promise<void> {
    if (!this.isDatabaseReady() || ids.length === 0) return;
    await this.repository
      .createQueryBuilder()
      .update(AlertRuleEntity)
      .set({ lastEvaluatedAt: evaluatedAt })
      .whereInIds([...ids])
      .execute();
    if (triggeredIds.length > 0) {
      await this.repository
        .createQueryBuilder()
        .update(AlertRuleEntity)
        .set({ lastTriggeredAt: evaluatedAt })
        .whereInIds([...triggeredIds])
        .execute();
    }
  }
}

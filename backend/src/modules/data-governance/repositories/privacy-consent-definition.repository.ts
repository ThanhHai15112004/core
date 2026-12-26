import { Injectable, Optional } from '@nestjs/common';
import { DataSource, type DeepPartial } from 'typeorm';
import { BaseTypeOrmRepository, TransactionManager } from '@packages/database/index.js';
import { createPaginatedResult } from '@packages/http/index.js';
import type { PaginatedResult } from '@packages/kernel/index.js';
import { PrivacyConsentDefinitionEntity } from '../entities/privacy-consent-definition.entity.js';

@Injectable()
export class PrivacyConsentDefinitionRepository extends BaseTypeOrmRepository<PrivacyConsentDefinitionEntity> {
  constructor(
    @Optional() dataSource?: DataSource,
    @Optional() transactionManager?: TransactionManager,
  ) {
    super(PrivacyConsentDefinitionEntity, dataSource as DataSource, transactionManager);
  }

  /** Tạo đối tượng mục đích xin đồng ý trong bộ nhớ, chưa lưu DB */
  public create(data: DeepPartial<PrivacyConsentDefinitionEntity>): PrivacyConsentDefinitionEntity {
    return this.repository.create(data);
  }

  /** Tìm mục đích xin đồng ý theo mã và đúng phiên bản chính sách */
  public async findByPurposeAndVersion(
    purposeCode: string,
    policyVersion: string,
  ): Promise<PrivacyConsentDefinitionEntity | null> {
    if (!this.dataSource?.isInitialized) return null;
    return this.repository.findOne({
      where: {
        purposeCode: purposeCode.trim().toLowerCase(),
        policyVersion: policyVersion.trim(),
      },
    });
  }

  /** Tìm phiên bản mới nhất đang áp dụng của một mục đích xin đồng ý */
  public async findLatestActiveByPurpose(
    purposeCode: string,
  ): Promise<PrivacyConsentDefinitionEntity | null> {
    if (!this.dataSource?.isInitialized) return null;
    return this.repository.findOne({
      where: {
        purposeCode: purposeCode.trim().toLowerCase(),
        isActive: true,
      },
      order: { id: 'DESC' },
    });
  }

  /** Lấy các mục đích xin đồng ý đang áp dụng */
  public async findAllActive(): Promise<PrivacyConsentDefinitionEntity[]> {
    if (!this.dataSource?.isInitialized) return [];
    return this.repository.find({
      where: { isActive: true },
      order: { id: 'ASC' },
    });
  }

  /** Tìm mục đích xin đồng ý theo mã và trạng thái, có phân trang, mới nhất đứng trước */
  public async paginateFiltered(filter: {
    readonly purposeCode?: string | undefined;
    readonly isActive?: boolean | undefined;
    readonly page?: number | undefined;
    readonly limit?: number | undefined;
  }): Promise<PaginatedResult<PrivacyConsentDefinitionEntity>> {
    if (!this.dataSource?.isInitialized) {
      return createPaginatedResult([], 0, filter.page ?? 1, filter.limit ?? 50);
    }
    const qb = this.repository.createQueryBuilder('d');
    if (filter.purposeCode?.trim()) {
      qb.andWhere('LOWER(d.purposeCode) = :purpose', {
        purpose: filter.purposeCode.trim().toLowerCase(),
      });
    }
    if (filter.isActive !== undefined) {
      qb.andWhere('d.isActive = :isActive', { isActive: filter.isActive });
    }
    qb.orderBy('d.id', 'DESC');
    const result = await this.paginateQueryBuilder(qb, {
      page: filter.page ?? 1,
      limit: filter.limit ?? 50,
    });
    return createPaginatedResult(result.items, result.nullableTotal, result.page, result.limit);
  }
}

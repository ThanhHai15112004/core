import { Injectable, Optional } from '@nestjs/common';
import { DataSource, type DeepPartial } from 'typeorm';
import { BaseTypeOrmRepository, TransactionManager } from '@packages/database/index.js';
import { createPaginatedResult } from '@packages/http/index.js';
import type { PaginatedResult } from '@packages/kernel/index.js';
import { ScimGroupEntity } from '../entities/scim-group.entity.js';

export interface ListScimGroupsFilter {
  readonly clientId?: number | undefined;
  readonly search?: string | undefined;
  readonly page?: number | undefined;
  readonly limit?: number | undefined;
}

@Injectable()
export class ScimGroupRepository extends BaseTypeOrmRepository<ScimGroupEntity> {
  constructor(
    @Optional() dataSource?: DataSource,
    @Optional() transactionManager?: TransactionManager,
  ) {
    super(ScimGroupEntity, dataSource as DataSource, transactionManager);
  }

  /** Tạo đối tượng nhóm SCIM từ dữ liệu truyền vào, chưa lưu xuống database */
  public create(data: DeepPartial<ScimGroupEntity>): ScimGroupEntity {
    return this.repository.create(data);
  }

  /** Xóa mềm một nhóm SCIM */
  public async softDeleteEntity(entity: ScimGroupEntity): Promise<ScimGroupEntity> {
    return this.repository.softRemove(entity);
  }

  /** Tìm nhóm SCIM theo id trong phạm vi một client; nhóm của client khác thì trả null */
  public async findByClientAndId(
    clientId: number,
    groupId: number,
  ): Promise<ScimGroupEntity | null> {
    if (!this.dataSource?.isInitialized) return null;
    return this.repository.findOne({
      where: { id: groupId, clientId },
    });
  }

  /** Tìm nhóm SCIM theo mã do hệ thống bên ngoài đặt, trong phạm vi một client */
  public async findByClientAndExternalId(
    clientId: number,
    externalId: string,
  ): Promise<ScimGroupEntity | null> {
    if (!this.dataSource?.isInitialized) return null;
    return this.repository.findOne({
      where: { clientId, externalId: externalId.trim() },
    });
  }

  /** Tìm nhóm SCIM theo đúng tên hiển thị trong phạm vi một client */
  public async findByClientAndDisplayName(
    clientId: number,
    displayName: string,
  ): Promise<ScimGroupEntity | null> {
    if (!this.dataSource?.isInitialized) return null;
    return this.repository.findOne({
      where: { clientId, displayName: displayName.trim() },
    });
  }

  /** Lấy tất cả nhóm SCIM của một client, theo thứ tự id */
  public async findByClient(clientId: number): Promise<ScimGroupEntity[]> {
    if (!this.dataSource?.isInitialized) return [];
    return this.repository.find({
      where: { clientId },
      order: { id: 'ASC' },
    });
  }

  /** Lấy danh sách nhóm SCIM có phân trang, lọc theo client và tìm theo tên hoặc mã ngoài */
  public async listPaginated(
    filter: ListScimGroupsFilter,
  ): Promise<PaginatedResult<ScimGroupEntity>> {
    if (!this.dataSource?.isInitialized) {
      return createPaginatedResult([], 0, filter.page ?? 1, filter.limit ?? 20);
    }

    const qb = this.repository.createQueryBuilder('grp');

    if (filter.clientId !== undefined) {
      qb.andWhere('grp.clientId = :clientId', { clientId: filter.clientId });
    }
    if (filter.search?.trim()) {
      const term = `%${filter.search.trim().toLowerCase()}%`;
      qb.andWhere(
        "(LOWER(grp.displayName) LIKE :term OR LOWER(COALESCE(grp.externalId, '')) LIKE :term)",
        { term },
      );
    }

    qb.orderBy('grp.id', 'DESC');
    const result = await this.paginateQueryBuilder(qb, filter);
    return createPaginatedResult(result.items, result.nullableTotal, result.page, result.limit);
  }
}

import { Injectable, Optional } from '@nestjs/common';
import { DataSource, type DeepPartial } from 'typeorm';
import { BaseTypeOrmRepository, TransactionManager } from '@packages/database/index.js';
import { createPaginatedResult } from '@packages/http/index.js';
import type { PaginatedResult } from '@packages/kernel/index.js';
import { ScimUserLinkEntity } from '../entities/scim-user-link.entity.js';

export interface ListScimUserLinksFilter {
  readonly clientId?: number | undefined;
  readonly active?: boolean | undefined;
  readonly search?: string | undefined;
  readonly page?: number | undefined;
  readonly limit?: number | undefined;
}

@Injectable()
export class ScimUserLinkRepository extends BaseTypeOrmRepository<ScimUserLinkEntity> {
  constructor(
    @Optional() dataSource?: DataSource,
    @Optional() transactionManager?: TransactionManager,
  ) {
    super(ScimUserLinkEntity, dataSource as DataSource, transactionManager);
  }

  /** Tạo đối tượng liên kết giữa người dùng và client SCIM, chưa lưu xuống database */
  public create(data: DeepPartial<ScimUserLinkEntity>): ScimUserLinkEntity {
    return this.repository.create(data);
  }

  /** Tìm liên kết người dùng theo mã do hệ thống bên ngoài đặt, trong phạm vi một client */
  public async findByClientAndExternalId(
    clientId: number,
    externalId: string,
  ): Promise<ScimUserLinkEntity | null> {
    if (!this.dataSource?.isInitialized) return null;
    return this.repository.findOne({
      where: { clientId, externalId: externalId.trim() },
    });
  }

  /** Tìm liên kết SCIM của một người dùng nội bộ với một client; chưa liên kết thì trả null */
  public async findByClientAndUserId(
    clientId: number,
    userId: number,
  ): Promise<ScimUserLinkEntity | null> {
    if (!this.dataSource?.isInitialized) return null;
    return this.repository.findOne({
      where: { clientId, userId },
    });
  }

  /** Lấy liên kết của một người dùng với mọi client SCIM */
  public async findByUserId(userId: number): Promise<ScimUserLinkEntity[]> {
    return this.repository.find({ where: { userId }, order: { id: 'ASC' } });
  }

  /** Xóa hẳn liên kết của một người dùng với mọi client SCIM, trả về số liên kết đã xóa */
  public async deleteByUserId(userId: number): Promise<number> {
    const result = await this.repository.delete({ userId });
    return Number(result.affected ?? 0);
  }

  /** Lấy mọi liên kết người dùng của một client SCIM, theo thứ tự id */
  public async findByClient(clientId: number): Promise<ScimUserLinkEntity[]> {
    if (!this.dataSource?.isInitialized) return [];
    return this.repository.find({
      where: { clientId },
      order: { id: 'ASC' },
    });
  }

  /** Lấy một trang liên kết người dùng của một client, kèm tổng số liên kết */
  public async findPageByClient(
    clientId: number,
    offset: number,
    limit: number,
  ): Promise<{ readonly links: ScimUserLinkEntity[]; readonly total: number }> {
    if (!this.dataSource?.isInitialized) return { links: [], total: 0 };
    // limit = 0 nghĩa là chỉ hỏi tổng số (TypeORM coi take 0 là lấy hết)
    if (limit === 0) {
      return { links: [], total: await this.repository.count({ where: { clientId } }) };
    }
    const [links, total] = await this.repository.findAndCount({
      where: { clientId },
      order: { id: 'ASC' },
      skip: offset,
      take: limit,
    });
    return { links, total };
  }

  /** Tìm liên kết theo mã hệ thống ngoài, không phân biệt hoa thường như bộ lọc SCIM */
  public async findByClientAndExternalIdIgnoreCase(
    clientId: number,
    externalId: string,
  ): Promise<ScimUserLinkEntity[]> {
    if (!this.dataSource?.isInitialized) return [];
    return this.repository
      .createQueryBuilder('link')
      .where('link.clientId = :clientId', { clientId })
      .andWhere('LOWER(link.externalId) = :externalId', { externalId: externalId.toLowerCase() })
      .orderBy('link.id', 'ASC')
      .getMany();
  }

  /** Lấy danh sách liên kết người dùng SCIM có phân trang, lọc theo client, trạng thái và từ khóa */
  public async listPaginated(
    filter: ListScimUserLinksFilter,
  ): Promise<PaginatedResult<ScimUserLinkEntity>> {
    if (!this.dataSource?.isInitialized) {
      return createPaginatedResult([], 0, filter.page ?? 1, filter.limit ?? 20);
    }

    const qb = this.repository.createQueryBuilder('link');

    if (filter.clientId !== undefined) {
      qb.andWhere('link.clientId = :clientId', { clientId: filter.clientId });
    }
    if (filter.active !== undefined) {
      qb.andWhere('link.active = :active', { active: filter.active });
    }
    if (filter.search?.trim()) {
      const term = `%${filter.search.trim().toLowerCase()}%`;
      qb.andWhere('(LOWER(link.externalId) LIKE :term OR LOWER(link.scimUsername) LIKE :term)', {
        term,
      });
    }

    qb.orderBy('link.id', 'DESC');
    const result = await this.paginateQueryBuilder(qb, filter);
    return createPaginatedResult(result.items, result.nullableTotal, result.page, result.limit);
  }
}

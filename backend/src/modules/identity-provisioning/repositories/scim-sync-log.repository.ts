import { Injectable, Optional } from '@nestjs/common';
import { DataSource, type DeepPartial, type FindOptionsWhere, ILike, IsNull, Not } from 'typeorm';
import { BaseTypeOrmRepository, TransactionManager } from '@packages/database/index.js';
import { createPaginatedResult, toLikePattern } from '@packages/http/index.js';
import type { PaginatedResult } from '@packages/kernel/index.js';
import { ScimSyncLogEntity } from '../entities/scim-sync-log.entity.js';
import type { ScimUserLinkEntity } from '../entities/scim-user-link.entity.js';
import { SCIM_PROTOCOL_ROUTES } from '../routes/identity-provisioning.routes.js';

export interface ListScimSyncLogsFilter {
  readonly clientId?: number | undefined;
  readonly resourceType?: string | undefined;
  readonly outcome?: string | undefined;
  readonly operation?: string | undefined;
  readonly externalId?: string | undefined;
  readonly search?: string | undefined;
  readonly page?: number | undefined;
  readonly limit?: number | undefined;
}

/** Điều kiện tìm nhật ký về một người: theo id tài khoản, hoặc theo mã, tên đăng nhập khi tạo bị lỗi */
function logsAboutUser(
  userId: number,
  links: readonly ScimUserLinkEntity[],
): FindOptionsWhere<ScimSyncLogEntity>[] {
  return [
    { resourceType: 'User', resourceId: String(userId), externalId: Not(IsNull()) },
    ...links.map(({ clientId, externalId }) => ({ resourceType: 'User', clientId, externalId })),
    ...links.map(({ clientId, scimUsername }) => ({
      resourceType: 'User',
      clientId,
      resourceId: IsNull(),
      errorMessage: ILike(toLikePattern(`'${scimUsername}'`)),
    })),
  ];
}

/** Điều kiện tìm các lần hệ thống ngoài tra cứu đúng một người; tên hoặc mã nằm trong đường dẫn */
function lookupsOfUser(
  links: readonly ScimUserLinkEntity[],
): FindOptionsWhere<ScimSyncLogEntity>[] {
  return links.flatMap(({ clientId, externalId, scimUsername }) =>
    [externalId, scimUsername]
      // Ký tự @ trên đường dẫn có nơi mã hóa thành %40, có nơi để nguyên; %22 là dấu nháy kép
      .flatMap((name) => [encodeURIComponent(name), encodeURI(name)])
      .map((name) => ({
        resourceType: 'User',
        clientId,
        operation: 'LIST',
        httpPath: ILike(toLikePattern(`%22${name}%22`)),
      })),
  );
}

@Injectable()
export class ScimSyncLogRepository extends BaseTypeOrmRepository<ScimSyncLogEntity> {
  constructor(
    @Optional() dataSource?: DataSource,
    @Optional() transactionManager?: TransactionManager,
  ) {
    super(ScimSyncLogEntity, dataSource as DataSource, transactionManager);
  }

  /** Tạo đối tượng nhật ký đồng bộ SCIM từ dữ liệu truyền vào, chưa lưu xuống database */
  public create(data: DeepPartial<ScimSyncLogEntity>): ScimSyncLogEntity {
    return this.repository.create(data);
  }

  /** Lấy nhật ký đồng bộ còn giữ thông tin cá nhân của một người */
  public async findAboutUser(
    userId: number,
    links: readonly ScimUserLinkEntity[],
  ): Promise<ScimSyncLogEntity[]> {
    return this.repository.find({
      select: { id: true, operation: true, externalId: true, outcome: true, createdAt: true },
      where: [...logsAboutUser(userId, links), ...lookupsOfUser(links)],
      order: { id: 'ASC' },
    });
  }

  /** Xóa trắng tên, email, mã bên ngoài trong nhật ký về một người, giữ lại thao tác và kết quả */
  public async clearAboutUser(
    userId: number,
    links: readonly ScimUserLinkEntity[],
  ): Promise<number> {
    const cleared = await this.repository.update(logsAboutUser(userId, links), {
      externalId: null,
      requestSummaryJson: null,
      errorMessage: null,
    });
    if (links.length === 0) return Number(cleared.affected ?? 0);

    const clearedLookups = await this.repository.update(lookupsOfUser(links), {
      httpPath: `/${SCIM_PROTOCOL_ROUTES.PREFIX}/${SCIM_PROTOCOL_ROUTES.USERS}`,
      requestSummaryJson: null,
      errorMessage: null,
    });
    return Number(cleared.affected ?? 0) + Number(clearedLookups.affected ?? 0);
  }

  /** Lấy nhật ký đồng bộ SCIM có lọc, tìm kiếm và phân trang, mới nhất trước */
  public async listPaginated(
    filter: ListScimSyncLogsFilter,
  ): Promise<PaginatedResult<ScimSyncLogEntity>> {
    if (!this.dataSource?.isInitialized) {
      return createPaginatedResult([], 0, filter.page ?? 1, filter.limit ?? 20);
    }

    const qb = this.repository.createQueryBuilder('log');

    if (filter.clientId !== undefined) {
      qb.andWhere('log.clientId = :clientId', { clientId: filter.clientId });
    }
    if (filter.resourceType?.trim()) {
      qb.andWhere('log.resourceType = :resourceType', {
        resourceType: filter.resourceType.trim(),
      });
    }
    if (filter.outcome?.trim()) {
      qb.andWhere('log.outcome = :outcome', {
        outcome: filter.outcome.trim().toUpperCase(),
      });
    }
    if (filter.operation?.trim()) {
      qb.andWhere('log.operation = :operation', {
        operation: filter.operation.trim().toUpperCase(),
      });
    }
    if (filter.externalId?.trim()) {
      qb.andWhere('log.externalId = :externalId', {
        externalId: filter.externalId.trim(),
      });
    }
    if (filter.search?.trim()) {
      const term = `%${filter.search.trim().toLowerCase()}%`;
      qb.andWhere(
        "(LOWER(COALESCE(log.externalId, '')) LIKE :term OR LOWER(COALESCE(log.resourceId, '')) LIKE :term OR LOWER(COALESCE(log.errorMessage, '')) LIKE :term OR LOWER(log.httpPath) LIKE :term)",
        { term },
      );
    }

    qb.orderBy('log.id', 'DESC');
    const result = await this.paginateQueryBuilder(qb, filter);
    return createPaginatedResult(result.items, result.nullableTotal, result.page, result.limit);
  }
}

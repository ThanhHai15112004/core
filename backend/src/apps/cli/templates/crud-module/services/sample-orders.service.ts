import { Injectable } from '@nestjs/common';
import { createPaginatedResult } from '@packages/http/index.js';
import { NotFoundAppException } from '@packages/kernel/index.js';
import { AuditLogService, type UserIdentity } from '@packages/security/index.js';
import type { SampleOrdersEntity } from '../entities/sample-orders.entity.js';
import { SampleOrdersMapper } from '../mappers/sample-orders.mapper.js';
import { SampleOrdersRepository } from '../repositories/sample-orders.repository.js';
import type {
  CreateSampleOrdersInput,
  ListSampleOrdersQuery,
  UpdateSampleOrdersInput,
} from '../requests/sample-orders.requests.js';
import type { SampleOrdersResponse } from '../responses/sample-orders.response.js';

@Injectable()
export class SampleOrdersService {
  constructor(
    private readonly repository: SampleOrdersRepository,
    private readonly mapper: SampleOrdersMapper,
    private readonly auditLogService: AuditLogService,
  ) {}

  /** Lấy danh sách có phân trang và tìm kiếm. */
  public async list(query: ListSampleOrdersQuery) {
    const page = await this.repository.findPage(query);
    return createPaginatedResult(
      this.mapper.toResponseList(page.items),
      page.nullableTotal,
      page.page,
      page.limit,
    );
  }

  /** Lấy một bản ghi theo id, không có thì báo lỗi 404. */
  public async getById(id: number): Promise<SampleOrdersResponse> {
    return this.mapper.toResponse(await this.findOrThrow(id));
  }

  /** Tạo bản ghi mới rồi ghi nhật ký. */
  public async create(
    dto: CreateSampleOrdersInput,
    actor?: UserIdentity,
  ): Promise<SampleOrdersResponse> {
    const saved = await this.repository.saveEntity({
      title: dto.title,
      description: dto.description ?? null,
    });

    const created = this.mapper.toResponse(saved);
    await this.recordAudit('create', created.id, { after: created }, actor);
    return created;
  }

  /** Chỉ sửa những trường được gửi lên. */
  public async update(
    id: number,
    dto: UpdateSampleOrdersInput,
    actor?: UserIdentity,
  ): Promise<SampleOrdersResponse> {
    const entity = await this.findOrThrow(id);
    const before = this.mapper.toResponse(entity);

    if (dto.title !== undefined) entity.title = dto.title;
    if (dto.description !== undefined) entity.description = dto.description;

    const updated = this.mapper.toResponse(await this.repository.saveEntity(entity));
    await this.recordAudit('update', id, { before, after: updated }, actor);
    return updated;
  }

  /** Xóa mềm: bản ghi được ẩn đi, dữ liệu vẫn còn trong database. */
  public async remove(id: number, actor?: UserIdentity): Promise<{ deleted: true; id: number }> {
    const before = await this.getById(id);
    await this.repository.softDeleteById(id);
    await this.recordAudit('delete', id, { before }, actor);
    return { deleted: true, id };
  }

  /** Tìm bản ghi để sửa hoặc xóa, không có thì báo lỗi 404. */
  private async findOrThrow(id: number): Promise<SampleOrdersEntity> {
    const entity = await this.repository.findById(id);
    if (!entity) {
      throw new NotFoundAppException('sample-orders.notFound', { id });
    }
    return entity;
  }

  /** Ghi nhật ký kiểm toán: ai làm gì, dữ liệu trước và sau. */
  private async recordAudit(
    action: 'create' | 'update' | 'delete',
    id: number,
    data: { before?: SampleOrdersResponse; after?: SampleOrdersResponse },
    actor?: UserIdentity,
  ): Promise<void> {
    await this.auditLogService.record({
      actor,
      module: 'sample-orders',
      feature: 'management',
      action: `sample-orders.${action}`,
      resourceType: 'sample-orders',
      resourceId: id,
      beforeData: data.before ?? null,
      afterData: data.after ?? null,
    });
  }
}

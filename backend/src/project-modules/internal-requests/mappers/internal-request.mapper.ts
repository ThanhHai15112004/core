import { Injectable } from '@nestjs/common';
import type { EntityMapperContract } from '@packages/database/index.js';
import { safeJsonParse } from '@packages/kernel/index.js';
import type { InternalRequestEntity } from '../entities/internal-request.entity.js';
import type { InternalRequestResponse } from '../responses/internal-requests.response.js';

@Injectable()
export class InternalRequestMapper implements EntityMapperContract<
  InternalRequestEntity,
  InternalRequestResponse
> {
  /** Đổi yêu cầu nội bộ từ DB sang dạng trả về cho API */
  public toResponse(entity: InternalRequestEntity): InternalRequestResponse {
    const rawIds =
      (entity.attachmentFileIdsJson
        ? safeJsonParse<unknown[]>(entity.attachmentFileIdsJson, [])
        : []) ?? [];
    const attachmentFileIds = rawIds
      .map((val) => Number(val))
      .filter((num) => Number.isInteger(num) && num > 0);

    return {
      id: entity.id,
      code: entity.code,
      title: entity.title,
      description: entity.description ?? null,
      categoryCode: entity.categoryCode,
      priorityCode: entity.priorityCode,
      statusCode: entity.statusCode,
      estimatedAmount:
        entity.estimatedAmount !== null && entity.estimatedAmount !== undefined
          ? Number(entity.estimatedAmount)
          : null,
      requesterId: entity.requesterId,
      organizationUnitId: entity.organizationUnitId ?? null,
      assigneeId: entity.assigneeId ?? null,
      approverId: entity.approverId ?? null,
      attachmentFileIds,
      decisionNote: entity.decisionNote ?? null,
      submittedAt: entity.submittedAt ? entity.submittedAt.toISOString() : null,
      decidedAt: entity.decidedAt ? entity.decidedAt.toISOString() : null,
      dueDate: entity.dueDate ? entity.dueDate.toISOString() : null,
      version: entity.version ?? 1,
      createdAt:
        entity.createdAt instanceof Date
          ? entity.createdAt.toISOString()
          : String(entity.createdAt),
      updatedAt:
        entity.updatedAt instanceof Date
          ? entity.updatedAt.toISOString()
          : String(entity.updatedAt),
    };
  }

  /** Đổi danh sách yêu cầu nội bộ từ DB sang dạng trả về cho API */
  public toResponseList(entities: InternalRequestEntity[]): InternalRequestResponse[] {
    return entities.map((item) => this.toResponse(item));
  }
}

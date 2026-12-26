import { Injectable } from '@nestjs/common';
import type { EntityMapperContract } from '@packages/database/index.js';
import type { SampleOrdersEntity } from '../entities/sample-orders.entity.js';
import type { SampleOrdersResponse } from '../responses/sample-orders.response.js';

/** Chọn những cột được trả ra API. */
@Injectable()
export class SampleOrdersMapper implements EntityMapperContract<
  SampleOrdersEntity,
  SampleOrdersResponse
> {
  /** Đổi một dòng trong database thành dữ liệu trả ra API. */
  public toResponse(entity: SampleOrdersEntity): SampleOrdersResponse {
    return {
      id: entity.id,
      title: entity.title,
      description: entity.description,
      createdAt: entity.createdAt.toISOString(),
      updatedAt: entity.updatedAt.toISOString(),
    };
  }

  /** Đổi nhiều dòng cùng lúc, dùng cho API danh sách. */
  public toResponseList(entities: SampleOrdersEntity[]): SampleOrdersResponse[] {
    return entities.map((entity) => this.toResponse(entity));
  }
}

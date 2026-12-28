import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { ModuleOwner, parseOrThrow } from '@packages/http/index.js';
import { CurrentUser, RequirePermissions, type UserIdentity } from '@packages/security/index.js';
import {
  createSampleOrdersSchema,
  listSampleOrdersQuerySchema,
  updateSampleOrdersSchema,
} from '../requests/sample-orders.requests.js';
import { SAMPLE_ORDERS_ROUTES as ROUTES } from '../routes/sample-orders.routes.js';
import { SampleOrdersService } from '../services/sample-orders.service.js';

/** Chỉ kiểm tra quyền và dữ liệu gửi lên, phần còn lại nằm ở service. */
@ModuleOwner('sample-orders')
@Controller(ROUTES.PREFIX)
export class SampleOrdersController {
  constructor(private readonly service: SampleOrdersService) {}

  /** Xem danh sách, có phân trang và tìm kiếm. */
  @RequirePermissions('sample-orders.read')
  @Get(ROUTES.ROOT)
  public list(@Query() query: Record<string, unknown>) {
    return this.service.list(parseOrThrow(listSampleOrdersQuerySchema, query, 'query'));
  }

  /** Xem chi tiết một bản ghi. */
  @RequirePermissions('sample-orders.read')
  @Get(ROUTES.BY_ID)
  public getById(@Param('id', ParseIntPipe) id: number) {
    return this.service.getById(id);
  }

  /** Tạo bản ghi mới. */
  @RequirePermissions('sample-orders.create')
  @Post(ROUTES.ROOT)
  public create(@Body() body: unknown, @CurrentUser() actor?: UserIdentity) {
    return this.service.create(parseOrThrow(createSampleOrdersSchema, body), actor);
  }

  /** Sửa bản ghi, chỉ những trường được gửi lên. */
  @RequirePermissions('sample-orders.update')
  @Patch(ROUTES.BY_ID)
  public update(
    @Param('id', ParseIntPipe) id: number,
    @Body() body: unknown,
    @CurrentUser() actor?: UserIdentity,
  ) {
    return this.service.update(id, parseOrThrow(updateSampleOrdersSchema, body), actor);
  }

  /** Xóa bản ghi. */
  @RequirePermissions('sample-orders.delete')
  @Delete(ROUTES.BY_ID)
  public remove(@Param('id', ParseIntPipe) id: number, @CurrentUser() actor?: UserIdentity) {
    return this.service.remove(id, actor);
  }
}

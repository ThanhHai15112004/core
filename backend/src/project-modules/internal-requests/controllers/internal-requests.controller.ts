import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { parseOrThrow } from '@packages/http/index.js';
import { CurrentUser, RequirePermissions, type UserIdentity } from '@packages/security/index.js';
import { INTERNAL_REQUESTS_PERMISSIONS } from '../constants/internal-requests.constants.js';
import {
  bulkImportInternalRequestsSchema,
  createInternalRequestSchema,
  decideInternalRequestSchema,
  exportInternalRequestsQuerySchema,
  listInternalRequestsQuerySchema,
  previewImportInternalRequestsSchema,
  updateInternalRequestSchema,
} from '../requests/internal-requests.requests.js';
import { INTERNAL_REQUESTS_ROUTES as R } from '../routes/internal-requests.routes.js';
import { InternalRequestsService } from '../services/internal-requests.service.js';

@Controller(R.PREFIX)
export class InternalRequestsController {
  constructor(private readonly service: InternalRequestsService) {}

  /** API lấy danh sách yêu cầu nội bộ có phân trang và lọc */
  @RequirePermissions(INTERNAL_REQUESTS_PERMISSIONS.READ)
  @Get(R.ROOT)
  public list(@Query() rawQuery: Record<string, unknown>, @CurrentUser() actor?: UserIdentity) {
    const query = parseOrThrow(listInternalRequestsQuerySchema, rawQuery, 'query');
    return this.service.list(query, actor);
  }

  /** API đếm yêu cầu nội bộ theo từng trạng thái và tổng số tiền dự kiến */
  @RequirePermissions(INTERNAL_REQUESTS_PERMISSIONS.READ)
  @Get(R.STATS)
  public getStats(@CurrentUser() actor?: UserIdentity) {
    return this.service.getStats(actor);
  }

  /** API tải tệp mẫu để nhập yêu cầu nội bộ hàng loạt, dạng Excel hoặc CSV */
  @RequirePermissions(INTERNAL_REQUESTS_PERMISSIONS.IMPORT)
  @Get(R.IMPORT_TEMPLATE)
  public downloadImportTemplate(@Query('format') formatRaw?: string) {
    const format = formatRaw === 'csv' ? 'csv' : 'xlsx';
    return this.service.exportImportTemplate(format);
  }

  /** API xem trước tệp nhập yêu cầu nội bộ: báo ô sai và mã trùng, chưa lưu gì */
  @RequirePermissions(INTERNAL_REQUESTS_PERMISSIONS.IMPORT)
  @Post(R.IMPORT_PREVIEW)
  @HttpCode(HttpStatus.OK)
  public previewImport(@Body() body?: unknown) {
    const dto = parseOrThrow(previewImportInternalRequestsSchema, body ?? {});
    return this.service.previewImport(dto);
  }

  /** API nhập yêu cầu nội bộ hàng loạt từ tệp hoặc danh sách */
  @RequirePermissions(INTERNAL_REQUESTS_PERMISSIONS.IMPORT)
  @Post(R.IMPORT_EXECUTE)
  @HttpCode(HttpStatus.OK)
  public bulkImport(@Body() body?: unknown, @CurrentUser() actor?: UserIdentity) {
    const dto = parseOrThrow(bulkImportInternalRequestsSchema, body ?? {});
    return this.service.bulkImport(dto, actor);
  }

  /** API xuất danh sách yêu cầu nội bộ ra Excel hoặc CSV theo bộ lọc */
  @RequirePermissions(INTERNAL_REQUESTS_PERMISSIONS.EXPORT)
  @Get(R.EXPORT)
  public exportRequests(
    @Query() rawQuery: Record<string, unknown>,
    @CurrentUser() actor?: UserIdentity,
  ) {
    const query = parseOrThrow(exportInternalRequestsQuerySchema, rawQuery, 'query');
    return this.service.exportRequests(query, actor);
  }

  /** API xem chi tiết một yêu cầu nội bộ; ngoài phạm vi dữ liệu thì báo lỗi */
  @RequirePermissions(INTERNAL_REQUESTS_PERMISSIONS.READ)
  @Get(R.BY_ID)
  public getById(@Param('id', ParseIntPipe) id: number, @CurrentUser() actor?: UserIdentity) {
    return this.service.findById(id, actor);
  }

  /** API tạo yêu cầu nội bộ, lưu nháp hoặc gửi duyệt luôn */
  @RequirePermissions(INTERNAL_REQUESTS_PERMISSIONS.CREATE)
  @Post(R.ROOT)
  @HttpCode(HttpStatus.CREATED)
  public create(@Body() body?: unknown, @CurrentUser() actor?: UserIdentity) {
    const dto = parseOrThrow(createInternalRequestSchema, body ?? {});
    return this.service.create(dto, actor);
  }

  /** API sửa yêu cầu nội bộ; chỉ sửa được bản nháp hoặc bản bị từ chối */
  @RequirePermissions(INTERNAL_REQUESTS_PERMISSIONS.UPDATE)
  @Patch(R.BY_ID)
  public update(
    @Param('id', ParseIntPipe) id: number,
    @Body() body?: unknown,
    @CurrentUser() actor?: UserIdentity,
  ) {
    const dto = parseOrThrow(updateInternalRequestSchema, body ?? {});
    return this.service.update(id, dto, actor);
  }

  /** API gửi yêu cầu nội bộ đi duyệt */
  @RequirePermissions(INTERNAL_REQUESTS_PERMISSIONS.UPDATE)
  @Post(R.SUBMIT)
  @HttpCode(HttpStatus.OK)
  public submit(@Param('id', ParseIntPipe) id: number, @CurrentUser() actor?: UserIdentity) {
    return this.service.submit(id, actor);
  }

  /** API duyệt một yêu cầu nội bộ đang chờ duyệt */
  @RequirePermissions(INTERNAL_REQUESTS_PERMISSIONS.APPROVE)
  @Post(R.APPROVE)
  @HttpCode(HttpStatus.OK)
  public approve(
    @Param('id', ParseIntPipe) id: number,
    @Body() body?: unknown,
    @CurrentUser() actor?: UserIdentity,
  ) {
    const dto = parseOrThrow(decideInternalRequestSchema, body ?? {});
    return this.service.approve(id, dto, actor);
  }

  /** API từ chối một yêu cầu nội bộ, bắt buộc có lý do */
  @RequirePermissions(INTERNAL_REQUESTS_PERMISSIONS.APPROVE)
  @Post(R.REJECT)
  @HttpCode(HttpStatus.OK)
  public reject(
    @Param('id', ParseIntPipe) id: number,
    @Body() body?: unknown,
    @CurrentUser() actor?: UserIdentity,
  ) {
    const dto = parseOrThrow(decideInternalRequestSchema, body ?? {});
    return this.service.reject(id, dto, actor);
  }

  /** API xóa mềm một yêu cầu nội bộ; yêu cầu đã duyệt thì không xóa được */
  @RequirePermissions(INTERNAL_REQUESTS_PERMISSIONS.DELETE)
  @Delete(R.BY_ID)
  public remove(@Param('id', ParseIntPipe) id: number, @CurrentUser() actor?: UserIdentity) {
    return this.service.remove(id, actor);
  }
}

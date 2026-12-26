import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
  Post,
  Put,
  Query,
} from '@nestjs/common';
import { RequireRoles, parseOrThrow } from '@packages/http/index.js';
import {
  AssignIncidentOwnerSchema,
  CreateIncidentSchema,
  CreateOwnerMappingSchema,
  CreateRunbookSchema,
  IncidentNoteActionSchema,
  ListIncidentsQuerySchema,
  ListOwnerMappingsQuerySchema,
  ListPostmortemsQuerySchema,
  ListRunbooksQuerySchema,
  ListSiemLogsQuerySchema,
  MitigateIncidentSchema,
  PositiveIdParamSchema,
  ResolveIncidentSchema,
  SeverityParamSchema,
  TestSiemConnectionSchema,
  UpdateOwnerMappingSchema,
  UpdateRunbookSchema,
  UpdateSeverityPolicySchema,
  UpsertPostmortemSchema,
} from '../requests/incidents-ops.requests.js';
import { INCIDENTS_OPS_ROUTES as R } from '../routes/incidents-ops.routes.js';
import { IncidentGovernanceService } from '../services/incident-governance.service.js';
import { IncidentLifecycleService } from '../services/incident-lifecycle.service.js';
import { SiemDispatcherService } from '../services/siem-dispatcher.service.js';

/** API Quản lý sự cố & SIEM (Mục 12.6) cho System Console (`/ops/incidents/*`). */
@RequireRoles('super_admin', 'SUPER_ADMIN')
@Controller(R.PREFIX)
export class IncidentsOpsController {
  constructor(
    private readonly governance: IncidentGovernanceService,
    private readonly lifecycle: IncidentLifecycleService,
    private readonly siem: SiemDispatcherService,
  ) {}

  /** Lấy số liệu tổng quan sự cố và tình trạng gửi cảnh báo sang SIEM trong 24 giờ */
  @Get(R.OVERVIEW)
  public overview() {
    return this.lifecycle.getOverview();
  }

  /** Lấy chính sách xử lý theo mức độ sự cố (P1–P4) với hạn phản hồi và hạn khắc phục */
  @Get(R.POLICIES)
  public listPolicies() {
    return this.governance.listSeverityPolicies();
  }

  /** Sửa hạn phản hồi, hạn khắc phục và cách leo thang của một mức độ sự cố */
  @Patch(R.POLICY_BY_SEVERITY)
  public updatePolicy(@Param('severity') rawSeverity: string, @Body() body: unknown) {
    const severity = parseOrThrow(SeverityParamSchema, rawSeverity, 'params');
    const input = parseOrThrow(UpdateSeverityPolicySchema, body, 'body');
    return this.governance.updateSeverityPolicy(severity, input);
  }

  /** Lấy danh sách tài liệu hướng dẫn xử lý sự cố, có lọc và phân trang */
  @Get(R.RUNBOOKS)
  public listRunbooks(@Query() raw: Record<string, unknown>) {
    const filter = parseOrThrow(ListRunbooksQuerySchema, raw, 'query');
    return this.governance.listRunbooks(filter);
  }

  /** Lấy một tài liệu hướng dẫn xử lý sự cố theo id; không có thì báo lỗi 404 */
  @Get(R.RUNBOOK_BY_ID)
  public getRunbook(@Param('id') rawId: string) {
    const id = parseOrThrow(PositiveIdParamSchema, rawId, 'params');
    return this.governance.getRunbookById(id);
  }

  /** Tạo tài liệu hướng dẫn xử lý sự cố; trùng mã thì báo lỗi */
  @Post(R.RUNBOOKS)
  public createRunbook(@Body() body: unknown) {
    const input = parseOrThrow(CreateRunbookSchema, body, 'body');
    return this.governance.createRunbook(input);
  }

  /** Sửa tài liệu hướng dẫn xử lý sự cố, chỉ đổi các trường được gửi lên */
  @Patch(R.RUNBOOK_BY_ID)
  public updateRunbook(@Param('id') rawId: string, @Body() body: unknown) {
    const id = parseOrThrow(PositiveIdParamSchema, rawId, 'params');
    const input = parseOrThrow(UpdateRunbookSchema, body, 'body');
    return this.governance.updateRunbook(id, input);
  }

  /** Xóa mềm một tài liệu hướng dẫn xử lý sự cố */
  @Delete(R.RUNBOOK_BY_ID)
  public deleteRunbook(@Param('id') rawId: string) {
    const id = parseOrThrow(PositiveIdParamSchema, rawId, 'params');
    return this.governance.deleteRunbook(id);
  }

  /** Lấy danh sách phân công người phụ trách theo từng loại cảnh báo */
  @Get(R.OWNERS)
  public listOwners(@Query() raw: Record<string, unknown>) {
    const filter = parseOrThrow(ListOwnerMappingsQuerySchema, raw, 'query');
    return this.governance.listOwnerMappings(filter);
  }

  /** Phân công người phụ trách cho một loại cảnh báo; cảnh báo đã có người phụ trách thì báo lỗi */
  @Post(R.OWNERS)
  public createOwnerMapping(@Body() body: unknown) {
    const input = parseOrThrow(CreateOwnerMappingSchema, body, 'body');
    return this.governance.createOwnerMapping(input);
  }

  /** Sửa phân công người phụ trách, tài liệu hướng dẫn hoặc kênh báo của một loại cảnh báo */
  @Patch(R.OWNER_BY_ID)
  public updateOwnerMapping(@Param('id') rawId: string, @Body() body: unknown) {
    const id = parseOrThrow(PositiveIdParamSchema, rawId, 'params');
    const input = parseOrThrow(UpdateOwnerMappingSchema, body, 'body');
    return this.governance.updateOwnerMapping(id, input);
  }

  /** Xóa mềm phân công người phụ trách của một loại cảnh báo */
  @Delete(R.OWNER_BY_ID)
  public deleteOwnerMapping(@Param('id') rawId: string) {
    const id = parseOrThrow(PositiveIdParamSchema, rawId, 'params');
    return this.governance.deleteOwnerMapping(id);
  }

  /** Lấy 25 sự cố có cảnh báo lặp lại nhiều nhất */
  @Get(R.REPEATED_ALERTS)
  public listRepeatedAlerts() {
    return this.lifecycle.listRepeatedAlerts(25);
  }

  /** Lấy danh sách báo cáo rút kinh nghiệm sau sự cố, có lọc và phân trang */
  @Get(R.POSTMORTEMS)
  public listPostmortems(@Query() raw: Record<string, unknown>) {
    const filter = parseOrThrow(ListPostmortemsQuerySchema, raw, 'query');
    return this.lifecycle.listPostmortems(filter);
  }

  /** Lấy nhật ký gửi cảnh báo sang hệ thống giám sát an ninh (SIEM), có lọc và phân trang */
  @Get(R.SIEM_LOGS)
  public listSiemLogs(@Query() raw: Record<string, unknown>) {
    const filter = parseOrThrow(ListSiemLogsQuerySchema, raw, 'query');
    return this.siem.listLogs(filter);
  }

  /** Gửi thử một sự kiện sang SIEM để kiểm tra kết nối, rồi xóa cache trang tổng quan */
  @Post(R.SIEM_TEST)
  @HttpCode(HttpStatus.OK)
  public async testSiemConnection(@Body() body: unknown) {
    const input = parseOrThrow(TestSiemConnectionSchema, body ?? {}, 'body');
    try {
      return await this.siem.testConnection(input);
    } finally {
      this.lifecycle.clearOverviewCache();
    }
  }

  /** Lấy danh sách sự cố có lọc theo mức độ, trạng thái, người phụ trách và phân trang */
  @Get(R.INCIDENTS_ROOT)
  public listIncidents(@Query() raw: Record<string, unknown>) {
    const filter = parseOrThrow(ListIncidentsQuerySchema, raw, 'query');
    return this.lifecycle.listIncidents(filter);
  }

  /** Tạo sự cố thủ công; trùng sự cố đang mở gần đây thì gộp vào sự cố đó */
  @Post(R.INCIDENTS_ROOT)
  public createIncident(@Body() body: unknown) {
    const input = parseOrThrow(CreateIncidentSchema, body, 'body');
    return this.lifecycle.createManualIncident(input);
  }

  /** Lấy chi tiết sự cố kèm tài liệu hướng dẫn và báo cáo rút kinh nghiệm; không có thì báo lỗi */
  @Get(R.INCIDENT_BY_ID)
  public getIncident(@Param('id') rawId: string) {
    const id = parseOrThrow(PositiveIdParamSchema, rawId, 'params');
    return this.lifecycle.getIncidentDetail(id);
  }

  /** Xác nhận đã tiếp nhận sự cố; sự cố đã xử lý xong hoặc đã đóng thì báo lỗi */
  @Post(R.INCIDENT_ACK)
  @HttpCode(HttpStatus.OK)
  public acknowledgeIncident(@Param('id') rawId: string, @Body() body: unknown) {
    const id = parseOrThrow(PositiveIdParamSchema, rawId, 'params');
    const input = parseOrThrow(IncidentNoteActionSchema, body ?? {}, 'body');
    return this.lifecycle.acknowledge(id, input);
  }

  /** Đánh dấu sự cố đã được khống chế tạm thời, kèm mô tả cách khắc phục */
  @Post(R.INCIDENT_MITIGATE)
  @HttpCode(HttpStatus.OK)
  public mitigateIncident(@Param('id') rawId: string, @Body() body: unknown) {
    const id = parseOrThrow(PositiveIdParamSchema, rawId, 'params');
    const input = parseOrThrow(MitigateIncidentSchema, body, 'body');
    return this.lifecycle.mitigate(id, input);
  }

  /** Đánh dấu sự cố đã xử lý xong, bắt buộc có nguyên nhân gốc và cách khắc phục */
  @Post(R.INCIDENT_RESOLVE)
  @HttpCode(HttpStatus.OK)
  public resolveIncident(@Param('id') rawId: string, @Body() body: unknown) {
    const id = parseOrThrow(PositiveIdParamSchema, rawId, 'params');
    const input = parseOrThrow(ResolveIncidentSchema, body, 'body');
    return this.lifecycle.resolve(id, input);
  }

  /** Đóng sự cố; chỉ đóng được sự cố đã xử lý xong */
  @Post(R.INCIDENT_CLOSE)
  @HttpCode(HttpStatus.OK)
  public closeIncident(@Param('id') rawId: string, @Body() body: unknown) {
    const id = parseOrThrow(PositiveIdParamSchema, rawId, 'params');
    const input = parseOrThrow(IncidentNoteActionSchema, body ?? {}, 'body');
    return this.lifecycle.close(id, input);
  }

  /** Đổi người phụ trách sự cố và ghi lại vào dòng thời gian */
  @Post(R.INCIDENT_ASSIGN_OWNER)
  @HttpCode(HttpStatus.OK)
  public assignOwner(@Param('id') rawId: string, @Body() body: unknown) {
    const id = parseOrThrow(PositiveIdParamSchema, rawId, 'params');
    const input = parseOrThrow(AssignIncidentOwnerSchema, body, 'body');
    return this.lifecycle.assignOwner(id, input);
  }

  /** Lấy báo cáo rút kinh nghiệm của một sự cố; chưa viết thì báo lỗi */
  @Get(R.INCIDENT_POSTMORTEM)
  public getPostmortem(@Param('id') rawId: string) {
    const id = parseOrThrow(PositiveIdParamSchema, rawId, 'params');
    return this.lifecycle.getPostmortem(id);
  }

  /** Tạo hoặc sửa báo cáo rút kinh nghiệm của một sự cố, mới tạo thì ở trạng thái nháp */
  @Put(R.INCIDENT_POSTMORTEM)
  public upsertPostmortem(@Param('id') rawId: string, @Body() body: unknown) {
    const id = parseOrThrow(PositiveIdParamSchema, rawId, 'params');
    const input = parseOrThrow(UpsertPostmortemSchema, body, 'body');
    return this.lifecycle.upsertPostmortem(id, input);
  }

  /** Công bố báo cáo rút kinh nghiệm của một sự cố và báo cho module khác biết */
  @Post(R.INCIDENT_POSTMORTEM_PUBLISH)
  @HttpCode(HttpStatus.OK)
  public publishPostmortem(@Param('id') rawId: string, @Body() body: unknown) {
    const id = parseOrThrow(PositiveIdParamSchema, rawId, 'params');
    const input = parseOrThrow(IncidentNoteActionSchema, body ?? {}, 'body');
    return this.lifecycle.publishPostmortem(id, input.actorUserId);
  }
}

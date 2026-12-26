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
  Query,
} from '@nestjs/common';
import { RequireRoles, parseOrThrow } from '@packages/http/index.js';
import {
  AlertEventActionSchema,
  CreateAlertRuleSchema,
  ListAlertEventsQuerySchema,
  ListAlertRulesQuerySchema,
  METRICS_RANGE_MINUTES,
  MetricsOverviewQuerySchema,
  RuleIdParamSchema,
  TestAlertRuleSchema,
  UpdateAlertRuleSchema,
} from '../requests/metrics-ops.requests.js';
import { METRICS_OPS_ROUTES as R } from '../routes/metrics-ops.routes.js';
import { AlertEvaluatorService } from '../services/alert-evaluator.service.js';
import { AlertEventsService } from '../services/alert-events.service.js';
import { AlertRulesService } from '../services/alert-rules.service.js';
import { MetricsOpsService } from '../services/metrics-ops.service.js';

/** API tổng hợp Metrics & Cảnh báo (Mục 12.3) cho System Console (`/ops/metrics/*`). */
@RequireRoles('super_admin', 'SUPER_ADMIN')
@Controller(R.PREFIX)
export class MetricsOpsController {
  constructor(
    private readonly metricsOps: MetricsOpsService,
    private readonly rulesService: AlertRulesService,
    private readonly eventsService: AlertEventsService,
    private readonly evaluator: AlertEvaluatorService,
  ) {}

  /** API xem tổng quan số liệu hệ thống trong khoảng thời gian đã chọn, kèm số cảnh báo đang mở */
  @Get(R.OVERVIEW)
  public overview(@Query() raw: Record<string, unknown>) {
    const q = parseOrThrow(MetricsOverviewQuerySchema, raw, 'query');
    return this.metricsOps.getOverview(METRICS_RANGE_MINUTES[q.range]);
  }

  /** API xem số request và tỷ lệ lỗi của từng module trong khoảng thời gian đã chọn */
  @Get(R.ERRORS_BY_MODULE)
  public errorsByModule(@Query() raw: Record<string, unknown>) {
    const q = parseOrThrow(MetricsOverviewQuerySchema, raw, 'query');
    return this.metricsOps.getErrorsByModule(METRICS_RANGE_MINUTES[q.range]);
  }

  /** API xem tốc độ phản hồi của Redis và các dịch vụ bên ngoài trong khoảng thời gian đã chọn */
  @Get(R.DEPENDENCIES)
  public dependencies(@Query() raw: Record<string, unknown>) {
    const q = parseOrThrow(MetricsOverviewQuerySchema, raw, 'query');
    return this.metricsOps.getDependencies(METRICS_RANGE_MINUTES[q.range]);
  }

  /** API lấy danh sách quy tắc cảnh báo theo bộ lọc, có phân trang */
  @Get(R.ALERT_RULES)
  public listRules(@Query() raw: Record<string, unknown>) {
    const filter = parseOrThrow(ListAlertRulesQuerySchema, raw, 'query');
    return this.rulesService.listPaginated(filter);
  }

  /** API tạo quy tắc cảnh báo mới */
  @Post(R.ALERT_RULES)
  public createRule(@Body() body: unknown) {
    const input = parseOrThrow(CreateAlertRuleSchema, body, 'body');
    return this.rulesService.create(input);
  }

  /** API sửa một quy tắc cảnh báo theo id */
  @Patch(R.ALERT_RULE_BY_ID)
  public updateRule(@Param('id') rawId: string, @Body() body: unknown) {
    const id = parseOrThrow(RuleIdParamSchema, rawId, 'params');
    const input = parseOrThrow(UpdateAlertRuleSchema, body, 'body');
    return this.rulesService.update(id, input);
  }

  /** API xóa mềm một quy tắc cảnh báo; quy tắc của hệ thống thì không cho xóa */
  @Delete(R.ALERT_RULE_BY_ID)
  public deleteRule(@Param('id') rawId: string) {
    const id = parseOrThrow(RuleIdParamSchema, rawId, 'params');
    return this.rulesService.delete(id);
  }

  /** API chạy thử một quy tắc cảnh báo với số liệu hiện tại, có thể gửi thử cảnh báo thật */
  @Post(R.ALERT_RULE_TEST)
  @HttpCode(HttpStatus.OK)
  public testRule(@Param('id') rawId: string, @Body() body: unknown) {
    const id = parseOrThrow(RuleIdParamSchema, rawId, 'params');
    const input = parseOrThrow(TestAlertRuleSchema, body ?? {}, 'body');
    return this.evaluator.testRule(id, input.dispatch);
  }

  /** API lấy danh sách cảnh báo đã phát sinh theo bộ lọc, có phân trang */
  @Get(R.ALERT_EVENTS)
  public listEvents(@Query() raw: Record<string, unknown>) {
    const filter = parseOrThrow(ListAlertEventsQuerySchema, raw, 'query');
    return this.eventsService.listPaginated(filter);
  }

  /** API xác nhận đã tiếp nhận một cảnh báo, có thể kèm ghi chú */
  @Post(R.ALERT_EVENT_ACK)
  @HttpCode(HttpStatus.OK)
  public acknowledgeEvent(@Param('id') rawId: string, @Body() body: unknown) {
    const id = parseOrThrow(RuleIdParamSchema, rawId, 'params');
    const input = parseOrThrow(AlertEventActionSchema, body ?? {}, 'body');
    return this.eventsService.acknowledge(id, input);
  }

  /** API đánh dấu một cảnh báo đã xử lý xong, có thể kèm ghi chú */
  @Post(R.ALERT_EVENT_RESOLVE)
  @HttpCode(HttpStatus.OK)
  public resolveEvent(@Param('id') rawId: string, @Body() body: unknown) {
    const id = parseOrThrow(RuleIdParamSchema, rawId, 'params');
    const input = parseOrThrow(AlertEventActionSchema, body ?? {}, 'body');
    return this.eventsService.resolve(id, input);
  }

  /** API kiểm tra ngay mọi quy tắc cảnh báo đang bật, không chờ đến lượt chạy định kỳ */
  @Post(R.ALERTS_EVALUATE)
  @HttpCode(HttpStatus.OK)
  public evaluateNow() {
    return this.evaluator.evaluateAll();
  }
}

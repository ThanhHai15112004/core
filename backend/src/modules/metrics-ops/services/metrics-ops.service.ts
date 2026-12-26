import { Injectable } from '@nestjs/common';
import type { IMetricsOpsPublicService } from '../contracts/index.js';
import type {
  AlertEvaluationSummaryView,
  AlertEventView,
  AlertRuleView,
  MetricsOverviewView,
  ModuleErrorMetricItem,
  ProviderLatencyMetricItem,
  RedisDependencyLatencySummary,
} from '../types/metrics-ops.types.js';
import { AlertEvaluatorService } from './alert-evaluator.service.js';
import { AlertEventsService } from './alert-events.service.js';
import { AlertRulesService } from './alert-rules.service.js';
import { MetricsCollectorQueryService } from './metrics-collector-query.service.js';

@Injectable()
export class MetricsOpsService implements IMetricsOpsPublicService {
  constructor(
    private readonly collector: MetricsCollectorQueryService,
    private readonly rulesService: AlertRulesService,
    private readonly eventsService: AlertEventsService,
    private readonly evaluator: AlertEvaluatorService,
  ) {}

  /** Lấy tổng quan số liệu hệ thống kèm số cảnh báo đang mở theo mức độ */
  public async getOverview(rangeMinutes = 15): Promise<MetricsOverviewView> {
    const [overview, activeAlerts] = await Promise.all([
      this.collector.getOverview(rangeMinutes),
      this.eventsService.countActiveBySeverity(),
    ]);
    return {
      ...overview,
      activeAlerts,
    };
  }

  /** Lấy số request và tỷ lệ lỗi của từng module trong khoảng thời gian, mặc định 15 phút */
  public async getErrorsByModule(rangeMinutes = 15): Promise<readonly ModuleErrorMetricItem[]> {
    return this.collector.getErrorsByModule(rangeMinutes);
  }

  /** Lấy tốc độ phản hồi của Redis và dịch vụ bên ngoài trong khoảng thời gian, mặc định 15 phút */
  public async getDependencies(rangeMinutes = 15): Promise<{
    readonly redis: RedisDependencyLatencySummary;
    readonly providers: readonly ProviderLatencyMetricItem[];
  }> {
    return this.collector.getDependencies(rangeMinutes);
  }

  /** Lấy các quy tắc cảnh báo đang bật */
  public async listRules(): Promise<readonly AlertRuleView[]> {
    return this.rulesService.listAll();
  }

  /** Lấy các cảnh báo chưa xử lý xong */
  public async listActiveEvents(): Promise<readonly AlertEventView[]> {
    return this.eventsService.listOpenViews();
  }

  /** Kiểm tra ngay mọi quy tắc cảnh báo đang bật và trả về kết quả tóm tắt */
  public async evaluateAlerts(): Promise<AlertEvaluationSummaryView> {
    return this.evaluator.evaluateAll();
  }
}

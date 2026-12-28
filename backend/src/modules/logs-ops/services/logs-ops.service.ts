import { Injectable } from '@nestjs/common';
import { CoreConfigService } from '@packages/config/index.js';
import { LogsStoreService } from './logs-store.service.js';
import { LogsOverviewService } from './logs-overview.service.js';
import { LogsSeriesService } from './logs-series.service.js';
import { LogsExplorerService } from './logs-explorer.service.js';
import { LogsErrorsService } from './logs-errors.service.js';
import { LogsTracesService } from './logs-traces.service.js';
import { LogsExportService } from './logs-export.service.js';
import { LogsConfigService } from './logs-config.service.js';
import { LogsReportService } from './logs-report.service.js';
import type { ExportFormat, OperationContext, OverrideLevel } from '../helpers/log-options.js';
import type { LogFilter } from '../helpers/log-query.helper.js';
import type {
  ErrorGroupDetailDto,
  ErrorGroupsDto,
  LevelStateDto,
  LogDetailDto,
  LogSearchDto,
  LogTailDto,
  LogsConfigDto,
  LogsOverviewDto,
  LogsRange,
  LogsReportDto,
  LogsSeriesDto,
  RecentTraceSummaryDto,
  SlowRequestsDto,
  TraceDto,
} from '../responses/logs-ops.response.js';

export {
  LOGS_RANGES,
  LEVEL_DURATIONS_MIN,
  OVERRIDE_LEVELS,
  type OverrideLevel,
  type ExportFormat,
  type OperationContext,
} from '../helpers/log-options.js';

/**
 * Logs — Investigation Center trên Redis Stream `logs:<env>`: tổng quan / biểu đồ / nhóm lỗi / báo cáo được tính
 * khi đọc từ `LOG_SCAN_LIMIT` log gần nhất (không lưu counter riêng). Explorer, live tail, chi tiết, trace theo
 * ID, export, đổi level tạm thời và audit.
 * Đây là cửa vào chung; phần việc của từng màn nằm trong `logs-<màn>.service.ts`.
 */
@Injectable()
export class LogsOpsService {
  constructor(
    private readonly config: CoreConfigService,
    private readonly store: LogsStoreService,
    private readonly overview: LogsOverviewService,
    private readonly series: LogsSeriesService,
    private readonly explorer: LogsExplorerService,
    private readonly errors: LogsErrorsService,
    private readonly traces: LogsTracesService,
    private readonly exporter: LogsExportService,
    private readonly logsConfig: LogsConfigService,
    private readonly report: LogsReportService,
  ) {}

  /** Cho biết kho log có đang đọc được hay không (Redis đã kết nối) */
  public get available(): boolean {
    return this.store.isAvailable();
  }

  /** Cho biết cấu hình có bật xem nhật ký thao tác quản trị hay không */
  public get auditEnabled(): boolean {
    return this.config.logs.audit;
  }

  /** Tín hiệu gọn cho sidebar monitoring */
  public getSidebarSignal(range: LogsRange = '15m', now = Date.now()) {
    return this.overview.getSidebarSignal(range, now);
  }

  /** Số liệu màn Tổng quan */
  public getOverview(range: LogsRange, now = Date.now()): Promise<LogsOverviewDto> {
    return this.overview.getOverview(range, now);
  }

  /** Biểu đồ số log theo thời gian */
  public getSeries(range: LogsRange, now = Date.now()): Promise<LogsSeriesDto> {
    return this.series.getSeries(range, now);
  }

  /** Tìm log */
  public search(filter: LogFilter, cursor: string | null, limit: number): Promise<LogSearchDto> {
    return this.explorer.search(filter, cursor, limit);
  }

  /** Log mới đến (live mode) */
  public tail(filter: LogFilter, after: string | null, limit: number): Promise<LogTailDto> {
    return this.explorer.tail(filter, after, limit);
  }

  /** Danh sách request chậm */
  public getSlowRequests(range: LogsRange, limit = 50): Promise<SlowRequestsDto> {
    return this.explorer.getSlowRequests(range, limit);
  }

  /** Xuất log ra tệp */
  public exportLogs(
    filter: LogFilter,
    format: ExportFormat,
    requested: number,
    filterSummary: string,
    ctx: OperationContext,
  ): Promise<{ body: string; count: number; contentType: string; fileName: string }> {
    return this.exporter.exportLogs(filter, format, requested, filterSummary, ctx);
  }

  /** Chi tiết một log */
  public getEntry(id: string): Promise<LogDetailDto> {
    return this.explorer.getEntry(id);
  }

  /** Danh sách nhóm lỗi */
  public getErrors(range: LogsRange, q: string | null, now = Date.now()): Promise<ErrorGroupsDto> {
    return this.errors.getErrors(range, q, now);
  }

  /** Chi tiết một nhóm lỗi */
  public getErrorGroup(
    fingerprint: string,
    range: LogsRange,
    now = Date.now(),
  ): Promise<ErrorGroupDetailDto> {
    return this.errors.getErrorGroup(fingerprint, range, now);
  }

  /** Danh sách trace gần đây */
  public getRecentTraces(limit = 20): Promise<RecentTraceSummaryDto[]> {
    return this.traces.getRecentTraces(limit);
  }

  /** Đường đi của một yêu cầu theo ID */
  public getTrace(id: string): Promise<TraceDto> {
    return this.traces.getTrace(id);
  }

  /** Báo cáo hôm nay so với hôm qua */
  public getReport(now = Date.now()): Promise<LogsReportDto> {
    return this.report.getReport(now);
  }

  /** Cấu hình log đang chạy */
  public getConfig(now = Date.now()): Promise<LogsConfigDto> {
    return this.logsConfig.getConfig(now);
  }

  /** Đổi mức log tạm thời */
  public setLevel(
    input: { runtime: string; level: OverrideLevel; durationMin: number | null; modules: string[] },
    ctx: OperationContext,
    now = Date.now(),
  ): Promise<LevelStateDto> {
    return this.logsConfig.setLevel(input, ctx, now);
  }

  /** Trả mức log về mặc định */
  public revertLevel(
    runtime: string,
    ctx: OperationContext,
    now = Date.now(),
  ): Promise<LevelStateDto> {
    return this.logsConfig.revertLevel(runtime, ctx, now);
  }
}

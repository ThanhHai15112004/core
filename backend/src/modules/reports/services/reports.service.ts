import { Inject, Injectable, Logger, type OnModuleInit, Optional } from '@nestjs/common';
import {
  ExportRegistryService,
  NotFoundAppException,
  ReportRegistryService,
  assertDatasetModuleEnabled,
  assertDistinctReportPermission,
  defaultExportRegistry,
  defaultReportRegistry,
  normalizeReportParameters,
  safeJsonParse,
  safeJsonParseObject,
  safeJsonParseStringArray,
  type ExportFormat,
  type RegisteredReportDefinition,
  type ReportDeliveryChannel,
  type ReportExecutionHistoryRecord,
  type ReportScheduleRecord,
} from '@packages/kernel/index.js';
import { DatabaseConnectionService } from '@packages/database/index.js';
import type { UserIdentity } from '@packages/security/index.js';
import {
  EXPORTS_PUBLIC_SERVICE,
  type IExportsPublicService,
} from '@modules/exports/contracts/index.js';
import type { IReportsPublicService } from '../contracts/index.js';
import type { ReportHistoryEntity } from '../entities/report-history.entity.js';
import type { ReportScheduleEntity } from '../entities/report-schedule.entity.js';
import { ReportHistoryRepository } from '../repositories/report-history.repository.js';
import { ReportScheduleRepository } from '../repositories/report-schedule.repository.js';
import type {
  CreateReportScheduleRequest,
  ListReportHistoriesQuery,
  ListReportSchedulesQuery,
  ListReportsQuery,
  RunReportRequest,
  UpdateReportScheduleRequest,
} from '../requests/reports.requests.js';
import type { ReportExecutionResponse } from '../responses/reports.response.js';

@Injectable()
export class ReportsService implements IReportsPublicService, OnModuleInit {
  private readonly logger = new Logger(ReportsService.name);
  private readonly reportRegistry: ReportRegistryService;
  private readonly exportRegistry: ExportRegistryService;

  constructor(
    @Optional() private readonly scheduleRepository?: ReportScheduleRepository,
    @Optional() private readonly historyRepository?: ReportHistoryRepository,
    @Optional() reportRegistry?: ReportRegistryService,
    @Optional() exportRegistry?: ExportRegistryService,
    @Optional()
    @Inject(EXPORTS_PUBLIC_SERVICE)
    private readonly exportsService?: IExportsPublicService,
    @Optional() private readonly database?: DatabaseConnectionService,
  ) {
    this.reportRegistry = reportRegistry ?? defaultReportRegistry;
    this.exportRegistry = exportRegistry ?? defaultExportRegistry;
    this.ensureInjectedReportAdaptersRegistered();
  }

  /** Khi khởi động, nạp các lịch gửi báo cáo định kỳ từ database vào RAM */
  public async onModuleInit(): Promise<void> {
    this.database?.onConnected('report schedules', () => this.hydrateSchedulesFromDb());
    await this.hydrateSchedulesFromDb();
  }

  /** Thay danh sách lịch trong RAM bằng danh sách trong database, lịch đã xóa sẽ không chạy nữa */
  public async hydrateSchedulesFromDb(filter?: {
    readonly module?: string | undefined;
  }): Promise<number> {
    // Database chưa kết nối hoặc đọc lỗi thì giữ nguyên danh sách đang có
    if (!this.scheduleRepository || this.scheduleRepository.isConnected?.() === false) return 0;
    const moduleFilter = filter?.module ? { module: filter.module } : undefined;
    const entities = await this.scheduleRepository.listFiltered(moduleFilter).catch(() => null);
    if (!entities) return 0;

    for (const schedule of this.reportRegistry.listSchedules(moduleFilter)) {
      this.reportRegistry.deleteSchedule(schedule.id);
    }
    for (const entity of entities) {
      this.reportRegistry.upsertHydratedSchedule(this.mapScheduleEntityToRecord(entity));
    }
    return entities.length;
  }

  /** Nạp danh mục báo cáo mà các module khai báo trong file manifest vào sổ đăng ký báo cáo */
  private ensureInjectedReportAdaptersRegistered(): void {
    this.reportRegistry.syncFromManifests();
  }

  /** 8.4.1 — Danh sách các báo cáo & dashboard đã đăng ký trên toàn hệ thống */
  public listAvailableReports(query?: ListReportsQuery): RegisteredReportDefinition[] {
    this.ensureInjectedReportAdaptersRegistered();

    return this.reportRegistry.listReports({
      ...(query?.module ? { module: query.module } : {}),
      ...(query?.category ? { category: query.category } : {}),
    });
  }

  /**
   * 8.4.2 → 8.4.9 — Thực thi báo cáo / dashboard qua `ReportRegistryService` (hỗ trợ Queue cho báo cáo nặng, Read Replica, Cache & file tạm)
   * và lưu lịch sử vào bảng `report_histories`.
   */
  public async runReport(
    request: Partial<RunReportRequest> = {},
    actor?: UserIdentity,
  ): Promise<ReportExecutionResponse> {
    this.ensureInjectedReportAdaptersRegistered();
    const reportCode = (request.reportCode ?? 'users.summary_dashboard').trim().toLowerCase();
    const reportDef =
      this.reportRegistry.getReport(reportCode) ?? defaultReportRegistry.getReport(reportCode);
    const targetModule = reportDef?.module ?? reportCode.split('.')[0] ?? 'users';
    assertDatasetModuleEnabled(targetModule);

    const executor =
      this.reportRegistry.resolveWorkerExecutor({
        reportCode,
        module: targetModule,
      }) ??
      defaultReportRegistry.resolveWorkerExecutor({
        reportCode,
        module: targetModule,
      });

    if (executor) {
      const rawResult =
        typeof executor.runReport === 'function'
          ? await executor.runReport(request as unknown as Readonly<Record<string, unknown>>, actor)
          : ((await executor.executeReport({
              reportCode,
              request: request as unknown as Readonly<Record<string, unknown>>,
              ...(request.format ? { format: request.format } : {}),
              ...(actor?.id !== undefined ? { actorId: actor.id } : {}),
              actor,
              jobId: `rpt_${Date.now()}`,
            })) as unknown as Readonly<Record<string, unknown>>);

      const historyId = Number(rawResult['historyId'] ?? 0);
      if (historyId > 0) {
        const memHistory =
          this.reportRegistry.getHistoryById(historyId) ??
          defaultReportRegistry.getHistoryById(historyId);
        const savedId = memHistory ? await this.persistHistoryToDb(memHistory) : null;
        if (savedId) {
          return { ...rawResult, historyId: savedId } as unknown as ReportExecutionResponse;
        }
      }
      return rawResult as unknown as ReportExecutionResponse;
    }

    throw new NotFoundAppException('reports.reportNotFound', {
      reportCode: request.reportCode ?? 'unknown',
    });
  }

  /** 8.4.5 — Lên lịch gửi báo cáo định kỳ (`DAILY` / `WEEKLY` / `MONTHLY`) trực tiếp qua `ReportRegistryService` và lưu vào bảng `report_schedules` */
  public async createReportSchedule(
    dto: CreateReportScheduleRequest,
    actor?: UserIdentity,
  ): Promise<ReportScheduleRecord> {
    this.ensureInjectedReportAdaptersRegistered();
    const reportCode = (dto.reportCode ?? 'users.summary_dashboard').trim().toLowerCase();
    const reportDef =
      this.reportRegistry.getReport(reportCode) ?? defaultReportRegistry.getReport(reportCode);
    if (!reportDef) {
      throw new NotFoundAppException('reports.reportNotFound', { reportCode });
    }

    assertDistinctReportPermission(reportDef.requiredPermission, actor);

    const record = this.reportRegistry.createSchedule({
      reportCode: reportDef.code,
      module: reportDef.module,
      name: dto.name,
      frequency: dto.frequency,
      cronExpression: dto.cronExpression,
      hour: dto.hour,
      minute: dto.minute,
      dayOfWeek: dto.dayOfWeek ?? null,
      dayOfMonth: dto.dayOfMonth ?? null,
      timezone: dto.timezone ?? actor?.preferredTimezone ?? 'Asia/Ho_Chi_Minh',
      format: dto.format ?? 'xlsx',
      parameters: dto.parameters,
      channels: dto.channels ?? ['EMAIL', 'IN_APP'],
      recipientEmails: dto.recipientEmails ?? (actor?.email ? [actor.email] : []),
      recipientUserIds:
        dto.recipientUserIds && dto.recipientUserIds.length > 0
          ? dto.recipientUserIds
          : actor?.id
            ? [actor.id]
            : [],
      ttlSeconds: dto.ttlSeconds ?? 3600,
      actorId: actor?.id ?? null,
      isActive: dto.isActive ?? true,
    });

    const persistedEntity = await this.saveScheduleRow(record).catch((error: unknown) => {
      // Lưu hỏng thì bỏ lịch khỏi RAM và báo lỗi, không để lịch chỉ sống tới lần khởi động lại
      this.reportRegistry.deleteSchedule(record.id);
      throw error;
    });
    if (persistedEntity && Number(persistedEntity.id) !== record.id) {
      return (
        this.reportRegistry.rebindScheduleId(record.id, Number(persistedEntity.id)) ?? {
          ...record,
          id: Number(persistedEntity.id),
        }
      );
    }
    return record;
  }

  /** 8.4.5 — Xem danh sách lịch gửi báo cáo định kỳ từ bảng `report_schedules` & Registry */
  public async listReportSchedules(
    query?: ListReportSchedulesQuery,
  ): Promise<ReportScheduleRecord[]> {
    const filter = {
      ...(query?.module ? { module: query.module } : {}),
      ...(query?.reportCode ? { reportCode: query.reportCode } : {}),
      ...(query?.frequency ? { frequency: query.frequency } : {}),
      ...(query?.isActive !== undefined ? { isActive: query.isActive } : {}),
    };

    const memList = this.reportRegistry.listSchedules(filter);
    if (!this.scheduleRepository) {
      return memList;
    }

    const dbEntities = await this.scheduleRepository.listFiltered(filter).catch(() => []);
    if (dbEntities.length === 0) {
      return memList;
    }

    const byId = new Map<number, ReportScheduleRecord>();
    for (const entity of dbEntities) {
      const mapped = this.mapScheduleEntityToRecord(entity);
      byId.set(mapped.id, mapped);
    }
    for (const mem of memList) {
      if (!byId.has(mem.id)) {
        byId.set(mem.id, mem);
      }
    }

    return [...byId.values()].sort((a, b) => b.id - a.id);
  }

  /** Xem chi tiết 1 lịch gửi báo cáo định kỳ theo ID */
  public async getReportScheduleById(scheduleId: number): Promise<ReportScheduleRecord> {
    const mem = this.reportRegistry.getScheduleById(scheduleId);
    if (mem) {
      return mem;
    }

    if (this.scheduleRepository) {
      const entity = await this.scheduleRepository.findById(scheduleId).catch((err) => {
        this.logger.warn(
          `Failed to query report schedule #${scheduleId}: ${err instanceof Error ? err.message : String(err)}`,
        );
        return null;
      });
      if (entity) {
        return this.mapScheduleEntityToRecord(entity);
      }
    }

    throw new NotFoundAppException('reports.reportScheduleNotFound', { id: scheduleId });
  }

  /** Cập nhật cấu hình lịch gửi báo cáo định kỳ (Sửa) và đồng bộ xuống bảng `report_schedules` */
  public async updateReportSchedule(
    scheduleId: number,
    dto: UpdateReportScheduleRequest,
  ): Promise<ReportScheduleRecord> {
    const scheduleBefore = this.reportRegistry.getScheduleById(scheduleId);
    const updatedMem = this.reportRegistry.updateSchedule(scheduleId, {
      ...(dto.name !== undefined ? { name: dto.name } : {}),
      ...(dto.frequency !== undefined ? { frequency: dto.frequency } : {}),
      ...(dto.cronExpression !== undefined ? { cronExpression: dto.cronExpression } : {}),
      ...(dto.hour !== undefined ? { hour: dto.hour } : {}),
      ...(dto.minute !== undefined ? { minute: dto.minute } : {}),
      ...(dto.dayOfWeek !== undefined ? { dayOfWeek: dto.dayOfWeek } : {}),
      ...(dto.dayOfMonth !== undefined ? { dayOfMonth: dto.dayOfMonth } : {}),
      ...(dto.timezone !== undefined ? { timezone: dto.timezone } : {}),
      ...(dto.format !== undefined ? { format: dto.format } : {}),
      ...(dto.parameters !== undefined ? { parameters: dto.parameters } : {}),
      ...(dto.channels !== undefined ? { channels: dto.channels } : {}),
      ...(dto.recipientEmails !== undefined ? { recipientEmails: dto.recipientEmails } : {}),
      ...(dto.recipientUserIds !== undefined ? { recipientUserIds: dto.recipientUserIds } : {}),
      ...(dto.ttlSeconds !== undefined ? { ttlSeconds: dto.ttlSeconds } : {}),
      ...(dto.isActive !== undefined ? { isActive: dto.isActive } : {}),
    });

    if (scheduleBefore && updatedMem) {
      await this.persistScheduleToDb(updatedMem).catch((error: unknown) => {
        // Lưu hỏng thì trả lịch trong RAM về như trước rồi báo lỗi
        this.reportRegistry.deleteSchedule(scheduleId);
        this.reportRegistry.upsertHydratedSchedule(scheduleBefore);
        throw error;
      });
      return updatedMem;
    }

    if (this.scheduleRepository) {
      const updatedDb = await this.scheduleRepository
        .updateById(scheduleId, {
          ...(dto.name !== undefined ? { name: dto.name.trim() } : {}),
          ...(dto.frequency !== undefined ? { frequency: dto.frequency } : {}),
          ...(dto.cronExpression !== undefined ? { cronExpression: dto.cronExpression } : {}),
          ...(dto.hour !== undefined ? { hour: dto.hour } : {}),
          ...(dto.minute !== undefined ? { minute: dto.minute } : {}),
          ...(dto.dayOfWeek !== undefined ? { dayOfWeek: dto.dayOfWeek } : {}),
          ...(dto.dayOfMonth !== undefined ? { dayOfMonth: dto.dayOfMonth } : {}),
          ...(dto.timezone !== undefined ? { timezone: dto.timezone } : {}),
          ...(dto.format !== undefined ? { format: dto.format } : {}),
          ...(dto.parameters !== undefined
            ? { parametersJson: JSON.stringify(normalizeReportParameters(dto.parameters)) }
            : {}),
          ...(dto.channels !== undefined ? { channelsJson: JSON.stringify(dto.channels) } : {}),
          ...(dto.recipientEmails !== undefined
            ? { recipientEmailsJson: JSON.stringify(dto.recipientEmails) }
            : {}),
          ...(dto.recipientUserIds !== undefined
            ? { recipientUserIdsJson: JSON.stringify(dto.recipientUserIds) }
            : {}),
          ...(dto.ttlSeconds !== undefined ? { ttlSeconds: dto.ttlSeconds } : {}),
          ...(dto.isActive !== undefined ? { isActive: dto.isActive } : {}),
        })
        .catch(() => null);

      if (updatedDb) {
        return this.mapScheduleEntityToRecord(updatedDb);
      }
    }

    throw new NotFoundAppException('reports.reportScheduleNotFound', { id: scheduleId });
  }

  /** Xóa lịch gửi báo cáo định kỳ khỏi Registry và bảng `report_schedules` (Xóa) */
  public async deleteReportSchedule(scheduleId: number): Promise<{
    readonly deleted: true;
    readonly id: number;
  }> {
    // Xóa trong database trước: database từ chối thì báo lỗi, không báo là đã xóa
    const deletedDb = this.scheduleRepository
      ? await this.scheduleRepository.deleteById(scheduleId)
      : false;
    const deletedMem = this.reportRegistry.deleteSchedule(scheduleId);

    if (!deletedMem && !deletedDb) {
      throw new NotFoundAppException('reports.reportScheduleNotFound', { id: scheduleId });
    }

    return { deleted: true, id: scheduleId };
  }

  /** 8.4.5 & 8.4.6 — Kích hoạt thực thi các lịch báo cáo đã đến hạn (nạp từ DB `report_schedules` để chạy liên tiến trình) */
  public async triggerDueReportSchedules(
    now: Date = new Date(),
    options?: { readonly module?: string | undefined },
  ): Promise<{
    readonly triggeredCount: number;
    readonly results: ReadonlyArray<{
      readonly scheduleId: number;
      readonly reportCode: string;
      readonly historyId: number;
      readonly nextRunAt: string;
      readonly downloadUrl: string | null;
      readonly expiresAt: string | null;
      readonly notifiedChannels: readonly ReportDeliveryChannel[];
    }>;
  }> {
    this.ensureInjectedReportAdaptersRegistered();
    await this.hydrateSchedulesFromDb(options);

    const res = await this.reportRegistry.triggerDueSchedules(now, options);
    // Lấy sẵn mọi bản ghi trước khi lưu, vì lưu xong ID trong RAM sẽ đổi
    const runs = res.results.map((item) => ({
      item,
      history:
        this.reportRegistry.getHistoryById(item.historyId) ??
        defaultReportRegistry.getHistoryById(item.historyId),
    }));

    const results = [];
    for (const { item, history } of runs) {
      const sched = this.reportRegistry.listSchedules().find((s) => s.id === item.scheduleId);
      if (sched) {
        await this.persistScheduleToDb(sched).catch((error: unknown) =>
          this.logger.warn(
            `Failed to save report schedule #${sched.id}: ${error instanceof Error ? error.message : String(error)}`,
          ),
        );
      }
      const savedId = history ? await this.persistHistoryToDb(history) : null;
      results.push(savedId ? { ...item, historyId: savedId } : item);
    }

    return { ...res, results };
  }

  /** 8.4.7 — Xem danh sách lịch sử chạy báo cáo từ bảng `report_histories` & Registry */
  public async listReportHistories(
    query?: ListReportHistoriesQuery,
  ): Promise<ReportExecutionHistoryRecord[]> {
    const filter = {
      ...(query?.module ? { module: query.module } : {}),
      ...(query?.reportCode ? { reportCode: query.reportCode } : {}),
      ...(query?.actorId !== undefined ? { actorId: query.actorId } : {}),
      ...(query?.status ? { status: query.status } : {}),
      ...(query?.executionMode ? { executionMode: query.executionMode } : {}),
      ...(query?.limit !== undefined ? { limit: query.limit } : {}),
    };

    const memList = this.reportRegistry.listHistories(filter);
    if (!this.historyRepository) {
      return memList;
    }

    const dbEntities = await this.historyRepository.listFiltered(filter).catch(() => []);
    if (dbEntities.length === 0) {
      return memList;
    }

    const byId = new Map<number, ReportExecutionHistoryRecord>();
    for (const entity of dbEntities) {
      const mapped = this.mapHistoryEntityToRecord(entity);
      byId.set(mapped.id, mapped);
    }
    for (const mem of memList) {
      if (!byId.has(mem.id)) {
        byId.set(mem.id, mem);
      }
    }

    const limit = Math.max(1, Math.min(200, query?.limit ?? 50));
    return [...byId.values()].sort((a, b) => b.id - a.id).slice(0, limit);
  }

  /** 8.4.7 — Xem chi tiết 1 bản ghi lịch sử chạy báo cáo theo ID */
  public async getReportHistoryById(historyId: number): Promise<ReportExecutionHistoryRecord> {
    const mem = this.reportRegistry.getHistoryById(historyId);
    if (mem) {
      return mem;
    }

    if (this.historyRepository) {
      const entity = await this.historyRepository.findById(historyId).catch(() => null);
      if (entity) {
        return this.mapHistoryEntityToRecord(entity);
      }
    }

    throw new NotFoundAppException('reports.reportHistoryNotFound', { id: historyId });
  }

  /** Xóa bản ghi lịch sử chạy báo cáo khỏi Registry và bảng `report_histories` (Xóa) */
  public async deleteReportHistory(historyId: number): Promise<{
    readonly deleted: true;
    readonly id: number;
  }> {
    // Xóa trong database trước: database từ chối thì báo lỗi, không báo là đã xóa
    const deletedDb = this.historyRepository
      ? await this.historyRepository.deleteById(historyId)
      : false;
    const deletedMem = this.reportRegistry.deleteHistory(historyId);

    if (!deletedMem && !deletedDb) {
      throw new NotFoundAppException('reports.reportHistoryNotFound', { id: historyId });
    }

    return { deleted: true, id: historyId };
  }

  /** 8.4.6 — Tải xuống file báo cáo tạm thời qua token (hỗ trợ đa tiến trình qua DB fallback & tự động chặn khi hết hạn) */
  public async downloadTemporaryReport(
    token: string,
    now: Date = new Date(),
  ): Promise<{
    readonly token: string;
    readonly downloadUrl: string;
    readonly fileName: string;
    readonly contentType: string;
    readonly format: ExportFormat;
    readonly totalExported: number;
    readonly sizeBytes: number;
    readonly createdAt: string;
    readonly expiresAt: string;
    readonly csvContent?: string;
    readonly xlsxBase64?: string;
    readonly pdfBase64?: string;
  }> {
    this.reportRegistry.purgeExpiredReportArtifacts(now);
    if (this.exportRegistry.getTemporaryArtifactByToken(token, now)) {
      return this.exportRegistry.formatTemporaryArtifactDownload(token, {
        now,
        expiredErrorKey: 'reports.reportFileExpired',
      });
    }
    if (
      this.exportRegistry !== defaultExportRegistry &&
      defaultExportRegistry.getTemporaryArtifactByToken(token, now)
    ) {
      return defaultExportRegistry.formatTemporaryArtifactDownload(token, {
        now,
        expiredErrorKey: 'reports.reportFileExpired',
      });
    }

    if (this.exportsService) {
      try {
        return await this.exportsService.downloadTemporaryExport(token, now);
      } catch {
        throw new NotFoundAppException('reports.reportFileExpired', { token });
      }
    }

    throw new NotFoundAppException('reports.reportFileExpired', { token });
  }

  /** 8.4.6 — Dọn dẹp toàn bộ file báo cáo tạm đã hết hạn ở cả RAM và Database (`report_histories` & `export_histories`) */
  public async purgeExpiredReports(now: Date = new Date()): Promise<{
    readonly purgedCount: number;
    readonly purgedTokens: readonly string[];
    readonly purgedHistoryIds: readonly number[];
  }> {
    const memPurged = this.reportRegistry.purgeExpiredReportArtifacts(now);
    const dbPurgedCount = this.historyRepository
      ? await this.historyRepository.markExpiredByNow(now).catch(() => 0)
      : 0;
    return {
      purgedCount: Math.max(memPurged.purgedCount, dbPurgedCount),
      purgedTokens: [],
      purgedHistoryIds: memPurged.purgedHistoryIds,
    };
  }

  /** Cập nhật lịch đã có trong database; lịch đã bị xóa thì không tạo lại, lưu hỏng thì báo lỗi */
  public async persistScheduleToDb(record: ReportScheduleRecord): Promise<void> {
    const existing = await this.scheduleRepository?.findById(record.id);
    if (existing) {
      await this.saveScheduleRow(record, existing.id);
    }
  }

  /** Ghi một dòng lịch gửi báo cáo (không có ID là thêm mới); không có database thì trả null */
  private async saveScheduleRow(
    record: ReportScheduleRecord,
    existingId?: number,
  ): Promise<ReportScheduleEntity | null> {
    if (!this.scheduleRepository) return null;
    return this.scheduleRepository.saveEntity({
      ...(existingId !== undefined ? { id: existingId } : {}),
      reportCode: record.reportCode,
      module: record.module,
      name: record.name,
      frequency: record.frequency,
      cronExpression: record.cronExpression,
      hour: record.hour,
      minute: record.minute,
      dayOfWeek: record.dayOfWeek,
      dayOfMonth: record.dayOfMonth,
      timezone: record.timezone,
      format: record.format,
      parametersJson: JSON.stringify(record.parameters),
      channelsJson: JSON.stringify(record.channels),
      recipientEmailsJson: JSON.stringify(record.recipientEmails),
      recipientUserIdsJson: JSON.stringify(record.recipientUserIds),
      ttlSeconds: record.ttlSeconds,
      isActive: record.isActive,
      actorId: record.actorId,
      lastRunAt: record.lastRunAt ? new Date(record.lastRunAt) : null,
      nextRunAt: new Date(record.nextRunAt),
    });
  }

  /** Lưu lịch sử chạy báo cáo xuống database, kèm file kết quả để tải về; lỗi thì bỏ qua */
  public async persistHistoryToDb(record: ReportExecutionHistoryRecord): Promise<number | null> {
    let savedId: number | null = null;
    if (this.historyRepository) {
      try {
        const existing =
          (record.downloadToken
            ? await this.historyRepository.findByToken(record.downloadToken)
            : null) ??
          (record.jobId && typeof this.historyRepository.findByJobId === 'function'
            ? await this.historyRepository.findByJobId(record.jobId)
            : null);

        const saved = await this.historyRepository.saveEntity({
          ...(existing ? { id: existing.id } : {}),
          reportCode: record.reportCode,
          module: record.module,
          reportName: record.reportName,
          actorId: record.actorId,
          jobId: record.jobId,
          scheduleId: record.scheduleId,
          parametersJson: JSON.stringify(record.parameters),
          executionMode: record.executionMode,
          dataSourceUsed: record.dataSourceUsed,
          cacheHit: record.cacheHit,
          cacheKey: record.cacheKey,
          status: record.status,
          format: record.format,
          fileName: record.fileName,
          totalRecords: record.totalRecords,
          summaryJson: JSON.stringify(record.summary ?? {}),
          downloadToken: record.downloadToken,
          downloadUrl: record.downloadUrl,
          expiresAt: record.expiresAt ? new Date(record.expiresAt) : null,
          isExpired: record.isExpired,
          notifiedChannelsJson: JSON.stringify(record.notifiedChannels ?? []),
          recipientEmailsJson: JSON.stringify(record.recipientEmails ?? []),
          recipientUserIdsJson: JSON.stringify(record.recipientUserIds ?? []),
          errorMessage: record.errorMessage,
          startedAt: new Date(record.startedAt),
          completedAt: record.completedAt ? new Date(record.completedAt) : null,
          durationMs: record.durationMs,
        });
        savedId = Number(saved.id);
        this.reportRegistry.rebindHistoryId(record, savedId);
      } catch {
        // Fallback an toàn cho môi trường test không bật DB
      }
    }

    // Lưu đồng bộ nội dung file tạm báo cáo vào `export_histories` để tải xuống liên tiến trình (API <-> Worker)
    if (record.downloadToken && this.exportsService) {
      const artifact =
        this.exportRegistry.getTemporaryArtifactByToken(record.downloadToken) ??
        defaultExportRegistry.getTemporaryArtifactByToken(record.downloadToken);
      if (artifact) {
        await this.exportsService
          .persistHistoryRecordToDb({
            id: 0,
            jobId: record.jobId ? `report:${record.jobId}` : null,
            profileCode: `report:${record.reportCode}`,
            module: record.module,
            fileName: record.fileName ?? artifact.fileName,
            format: record.format ?? artifact.format,
            actorId: record.actorId,
            status: record.isExpired ? 'EXPIRED' : 'COMPLETED',
            filters: record.parameters as unknown as Readonly<Record<string, unknown>>,
            totalExported: record.totalRecords,
            processedRows: record.totalRecords,
            maxRowsApplied: Math.max(1, record.totalRecords),
            downloadToken: record.downloadToken,
            downloadUrl: record.downloadUrl ?? artifact.downloadUrl,
            expiresAt: record.expiresAt ?? artifact.expiresAt,
            isExpired: record.isExpired,
            notifiedAt: record.completedAt,
            errorMessage: record.errorMessage,
            createdAt: record.startedAt,
            completedAt: record.completedAt,
          })
          .catch(() => undefined);
      }
    }
    return savedId;
  }

  /** Đổi lịch gửi báo cáo từ dạng lưu database sang dạng dùng trong hệ thống */
  private mapScheduleEntityToRecord(entity: ReportScheduleEntity): ReportScheduleRecord {
    const rawParams = safeJsonParseObject<Record<string, unknown>>(entity.parametersJson);
    const channels = safeJsonParse<ReportDeliveryChannel[]>(entity.channelsJson, []) ?? [];
    const recipientEmails = safeJsonParseStringArray(entity.recipientEmailsJson);
    const recipientUserIds = safeJsonParse<number[]>(entity.recipientUserIdsJson, []) ?? [];

    return {
      id: Number(entity.id),
      reportCode: entity.reportCode,
      module: entity.module,
      name: entity.name,
      frequency: entity.frequency,
      cronExpression: entity.cronExpression,
      hour: entity.hour,
      minute: entity.minute,
      dayOfWeek: entity.dayOfWeek,
      dayOfMonth: entity.dayOfMonth,
      timezone: entity.timezone,
      format: entity.format,
      parameters: normalizeReportParameters(rawParams),
      channels: channels.length > 0 ? channels : ['EMAIL', 'IN_APP'],
      recipientEmails,
      recipientUserIds,
      ttlSeconds: entity.ttlSeconds,
      actorId: entity.actorId,
      isActive: entity.isActive,
      lastRunAt:
        entity.lastRunAt instanceof Date
          ? entity.lastRunAt.toISOString()
          : entity.lastRunAt
            ? String(entity.lastRunAt)
            : null,
      nextRunAt:
        entity.nextRunAt instanceof Date
          ? entity.nextRunAt.toISOString()
          : String(entity.nextRunAt),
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

  /** Đổi lịch sử chạy báo cáo từ dạng lưu database sang dạng dùng trong hệ thống */
  private mapHistoryEntityToRecord(entity: ReportHistoryEntity): ReportExecutionHistoryRecord {
    const rawParams = safeJsonParseObject<Record<string, unknown>>(entity.parametersJson);
    const summary = safeJsonParseObject<Record<string, unknown>>(entity.summaryJson);
    const notifiedChannels =
      safeJsonParse<ReportDeliveryChannel[]>(entity.notifiedChannelsJson, []) ?? [];
    const recipientEmails = safeJsonParseStringArray(entity.recipientEmailsJson);
    const recipientUserIds = safeJsonParse<number[]>(entity.recipientUserIdsJson, []) ?? [];

    return {
      id: Number(entity.id),
      reportCode: entity.reportCode,
      module: entity.module,
      reportName: entity.reportName,
      actorId: entity.actorId,
      jobId: entity.jobId,
      scheduleId: entity.scheduleId,
      parameters: normalizeReportParameters(rawParams),
      executionMode: entity.executionMode,
      dataSourceUsed: entity.dataSourceUsed,
      cacheHit: entity.cacheHit,
      cacheKey: entity.cacheKey,
      status: entity.status,
      format: entity.format,
      fileName: entity.fileName,
      totalRecords: entity.totalRecords,
      summary,
      downloadToken: entity.downloadToken,
      downloadUrl: entity.downloadUrl,
      expiresAt:
        entity.expiresAt instanceof Date
          ? entity.expiresAt.toISOString()
          : entity.expiresAt
            ? String(entity.expiresAt)
            : null,
      isExpired: entity.isExpired,
      notifiedChannels,
      recipientEmails,
      recipientUserIds,
      errorMessage: entity.errorMessage,
      startedAt:
        entity.startedAt instanceof Date
          ? entity.startedAt.toISOString()
          : String(entity.startedAt),
      completedAt:
        entity.completedAt instanceof Date
          ? entity.completedAt.toISOString()
          : entity.completedAt
            ? String(entity.completedAt)
            : null,
      durationMs: entity.durationMs,
    };
  }
}

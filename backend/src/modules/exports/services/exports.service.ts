import { Injectable, Logger, Optional, type OnModuleInit } from '@nestjs/common';
import { CacheInvalidationService } from '@packages/cache/index.js';
import {
  DataGovernanceHookRegistry,
  ExportRegistryService,
  ForbiddenAppException,
  HTTP_ERROR_CODE,
  NotFoundAppException,
  assertDatasetModuleEnabled,
  buildCsvContent,
  buildMinimalTabularPdfBuffer,
  buildXlsxBuffer,
  defaultDataGovernanceHookRegistry,
  defaultExportRegistry,
  parseCsvToMatrix,
  parseXlsxToMatrix,
  resolveExportContentType,
  resolveExportFormat,
  safeJsonParseObject,
  type ExportFormat,
  type ExportHistoryQueryFilter,
  type ExportHistoryRecord,
  type ExportProgressSnapshot,
  type IPdfExportAdapter,
} from '@packages/kernel/index.js';
import { QUEUES } from '@packages/messaging/index.js';
import { JobProgressTrackerService } from '@packages/queue/index.js';
import { PlatformSecurityService, type UserIdentity } from '@packages/security/index.js';
import type { IExportsPublicService } from '../contracts/index.js';
import type { ExportHistoryEntity } from '../entities/export-history.entity.js';
import { ExportHistoryRepository } from '../repositories/export-history.repository.js';
import type {
  ExecuteExportQuery,
  ListExportHistoriesQuery,
  UpdateExportHistoryRequest,
} from '../requests/exports.requests.js';
import type { ExecuteExportResponse } from '../responses/exports.response.js';

/** Tin báo các máy chủ khác bỏ khỏi RAM lịch sử và file xuất của một người, khóa là id người đó */
const ACTOR_EXPORTS_ERASED_TOPIC = 'exports.actor-exports-erased';

@Injectable()
export class ExportsService implements IExportsPublicService, OnModuleInit {
  private readonly logger = new Logger(ExportsService.name);
  private readonly exportRegistry: ExportRegistryService;
  private readonly governanceHooks: DataGovernanceHookRegistry;

  constructor(
    @Optional() private readonly historyRepository?: ExportHistoryRepository,
    @Optional() exportRegistry?: ExportRegistryService,
    @Optional() private readonly platformSecurityService?: PlatformSecurityService,
    @Optional() governanceHooks?: DataGovernanceHookRegistry,
    @Optional() private readonly progressTracker?: JobProgressTrackerService,
    @Optional() private readonly cacheInvalidation?: CacheInvalidationService,
  ) {
    this.exportRegistry = exportRegistry ?? defaultExportRegistry;
    this.governanceHooks = governanceHooks ?? defaultDataGovernanceHookRegistry;
  }

  /** Khi khởi động: nghe tin máy chủ khác vừa xóa các lần xuất của một người để bỏ bản trong RAM */
  public onModuleInit(): void {
    this.cacheInvalidation?.subscribe(ACTOR_EXPORTS_ERASED_TOPIC, ({ key }) => {
      this.forgetHistoriesOfActor(Number(key));
    });
  }

  /** Để trống, không làm gì: mỗi module đã tự đăng ký phần xuất dữ liệu của mình */
  private ensureDefaultExecutorsRegistered(): void {
    // Executors are registered declaratively by each module via ExportRegistryService
  }

  /** 8.3.3 — Đăng ký hoặc thay thế Pluggable PDF Adapter dùng chung */
  public registerPdfAdapter(adapter: IPdfExportAdapter): void {
    this.exportRegistry.registerPdfAdapter(adapter);
  }

  /**
   * 8.3.1 → 8.3.8 — Thực thi Xuất dữ liệu theo `profileCode` qua `ExportRegistryService` (Excel `.xlsx`, CSV `.csv` hoặc PDF `.pdf`),
   * giữ đúng bộ lọc & Data Scope, hỗ trợ chạy nền qua Queue và lưu lịch sử vào bảng `export_histories`.
   */
  public async executeExport(
    profileCode: string,
    query: ExecuteExportQuery,
    actor?: UserIdentity,
  ): Promise<ExecuteExportResponse> {
    this.ensureDefaultExecutorsRegistered();
    const cleanProfile = profileCode.trim().toLowerCase();

    const executor =
      this.exportRegistry.resolveWorkerExecutor({ profileCode: cleanProfile }) ??
      defaultExportRegistry.resolveWorkerExecutor({ profileCode: cleanProfile });
    if (!executor) {
      throw new NotFoundAppException('exports.profileNotFound', { profileCode: cleanProfile });
    }

    this.assertProfilePermission(executor.requiredPermission, actor);
    assertDatasetModuleEnabled(executor.module);

    const jobResult = await executor.executeExport({
      query: query as unknown as Readonly<Record<string, unknown>>,
      format: query.format,
      notifyOnComplete: query.notifyOnComplete,
      ...(actor?.id !== undefined ? { actorId: actor.id } : {}),
      actor,
      jobId: `exp_${Date.now()}`,
    });

    const sensitiveEvaluator = this.governanceHooks.getSensitiveFieldEvaluator();
    let effectiveCsvContent = jobResult.csvContent ?? '';
    let effectiveXlsxBase64 = jobResult.xlsxBase64 ?? '';
    let effectivePdfBase64 = jobResult.pdfBase64;
    let wasSanitized = false;

    if (sensitiveEvaluator?.sanitizeCsvExport) {
      let sourceCsvForMasking = effectiveCsvContent;
      if (!sourceCsvForMasking && effectiveXlsxBase64) {
        try {
          const matrix = parseXlsxToMatrix(Buffer.from(effectiveXlsxBase64, 'base64'));
          if (matrix.length > 0) {
            sourceCsvForMasking = buildCsvContent(matrix[0]!, matrix.slice(1));
          }
        } catch {
          sourceCsvForMasking = '';
        }
      }

      if (sourceCsvForMasking) {
        const sanitized = await sensitiveEvaluator.sanitizeCsvExport({
          moduleName: executor.module,
          profileCode: cleanProfile,
          csvContent: sourceCsvForMasking,
          actor,
        });
        if (sanitized.csvContent !== undefined && sanitized.csvContent !== sourceCsvForMasking) {
          wasSanitized = true;
          if (effectiveCsvContent) {
            effectiveCsvContent = sanitized.csvContent;
          }
          // Tái tạo bản XLSX & PDF từ dữ liệu đã che trường nhạy cảm (14.5.2) để không lọt PII ở mọi định dạng
          const sanitizedMatrix = parseCsvToMatrix(sanitized.csvContent);
          if (sanitizedMatrix.length > 0) {
            const headers = sanitizedMatrix[0]!;
            const dataRows = sanitizedMatrix.slice(1);
            if (effectiveXlsxBase64) {
              effectiveXlsxBase64 = buildXlsxBuffer(headers, dataRows, {
                sheetName: cleanProfile.slice(0, 31) || 'Export',
              }).toString('base64');
            }
            if (effectivePdfBase64 !== undefined) {
              effectivePdfBase64 = buildMinimalTabularPdfBuffer(headers, dataRows, {
                title: cleanProfile,
              }).toString('base64');
            }
          }
        }
      }
    }

    const resolvedFormat = resolveExportFormat(jobResult.format ?? query.format, 'csv');
    const resolvedContentType = jobResult.contentType ?? resolveExportContentType(resolvedFormat);

    if (typeof jobResult.historyId === 'number') {
      const memRecord =
        this.exportRegistry.getHistoryById(jobResult.historyId) ??
        defaultExportRegistry.getHistoryById(jobResult.historyId);
      const response: ExecuteExportResponse = {
        fileName: jobResult.fileName ?? `${cleanProfile}_export.${resolvedFormat}`,
        contentType: resolvedContentType,
        format: resolvedFormat,
        totalExported: jobResult.totalExported,
        ...(jobResult.maxRowsAllowed !== undefined
          ? { maxRowsAllowed: jobResult.maxRowsAllowed }
          : {}),
        ...(jobResult.appliedLimitPolicy !== undefined
          ? { appliedLimitPolicy: jobResult.appliedLimitPolicy }
          : {}),
        csvContent: effectiveCsvContent,
        xlsxBase64: effectiveXlsxBase64,
        ...(effectivePdfBase64 !== undefined ? { pdfBase64: effectivePdfBase64 } : {}),
        historyId: jobResult.historyId,
        jobId: jobResult.jobId ?? memRecord?.jobId ?? null,
        status: jobResult.status ?? memRecord?.status ?? 'COMPLETED',
        downloadToken: jobResult.downloadToken ?? memRecord?.downloadToken ?? null,
        downloadUrl: jobResult.downloadUrl ?? memRecord?.downloadUrl ?? null,
        expiresAt: jobResult.expiresAt ?? memRecord?.expiresAt ?? null,
        notifiedAt: jobResult.notifiedAt ?? memRecord?.notifiedAt ?? null,
      };
      if (wasSanitized && response.downloadToken) {
        const sanitizedBuf =
          resolvedFormat === 'xlsx'
            ? Buffer.from(effectiveXlsxBase64, 'base64')
            : resolvedFormat === 'pdf'
              ? Buffer.from(effectivePdfBase64 ?? '', 'base64')
              : Buffer.from(effectiveCsvContent, 'utf8');
        this.exportRegistry.updateStoredArtifactBuffer?.(response.downloadToken, sanitizedBuf);
      }
      const savedId = memRecord ? await this.persistHistoryRecordToDb(memRecord, response) : null;
      const savedResponse = savedId ? { ...response, historyId: savedId } : response;
      await this.recordExportSecurityEvent(executor.module, cleanProfile, savedResponse, actor);
      return savedResponse;
    }

    const started = this.exportRegistry.startExportHistory({
      profileCode: executor.profileCode,
      module: executor.module,
      fileName: jobResult.fileName ?? `${cleanProfile}_export.${resolvedFormat}`,
      format: resolvedFormat,
      actorId: actor?.id ?? null,
      filters: query as unknown as Readonly<Record<string, unknown>>,
      totalExported: jobResult.totalExported,
      processedRows: jobResult.totalExported,
      status: 'COMPLETED',
    });
    const artifactBuffer =
      resolvedFormat === 'xlsx'
        ? Buffer.from(effectiveXlsxBase64, 'base64')
        : resolvedFormat === 'pdf'
          ? Buffer.from(effectivePdfBase64 ?? '', 'base64')
          : Buffer.from(effectiveCsvContent, 'utf8');
    const artifact = this.exportRegistry.storeTemporaryArtifact({
      profileCode: executor.profileCode,
      module: executor.module,
      fileName: started.fileName,
      format: resolvedFormat,
      contentType: resolvedContentType,
      totalExported: jobResult.totalExported,
      buffer: artifactBuffer,
      actorId: actor?.id ?? null,
      historyId: started.id,
      jobId: started.jobId,
      baseDownloadPath: '/api/v1/exports/downloads',
    });

    const response: ExecuteExportResponse = {
      fileName: started.fileName,
      contentType: resolvedContentType,
      format: resolvedFormat,
      totalExported: jobResult.totalExported,
      csvContent: effectiveCsvContent,
      xlsxBase64: effectiveXlsxBase64,
      ...(effectivePdfBase64 !== undefined ? { pdfBase64: effectivePdfBase64 } : {}),
      historyId: started.id,
      jobId: started.jobId,
      status: 'COMPLETED',
      downloadToken: artifact.token,
      downloadUrl: artifact.downloadUrl,
      expiresAt: artifact.expiresAt,
    };
    const memRecord = this.exportRegistry.getHistoryById(started.id) ?? started;
    const savedId = await this.persistHistoryRecordToDb(memRecord, response);
    const savedResponse = savedId ? { ...response, historyId: savedId } : response;
    await this.recordExportSecurityEvent(executor.module, cleanProfile, savedResponse, actor);
    return savedResponse;
  }

  /** Ghi sự kiện bảo mật khi có người xuất dữ liệu; bỏ qua module users, lỗi thì không chặn việc xuất */
  private async recordExportSecurityEvent(
    moduleName: string,
    profileCode: string,
    response: ExecuteExportResponse,
    actor?: UserIdentity,
  ): Promise<void> {
    if (!this.platformSecurityService || moduleName === 'users') {
      return;
    }
    try {
      await this.platformSecurityService.recordSecurityEvent({
        eventType: 'DATA_EXPORT',
        module: moduleName,
        feature: 'exports',
        action: 'DATA_EXPORTED',
        actorId: actor?.id ?? null,
        resourceType: 'export_history',
        resourceId: response.historyId ?? response.fileName,
        exportedRowCount: response.totalExported,
        reason: `Exported ${response.totalExported} row(s) via profile '${profileCode}' (${response.format.toUpperCase()})`,
        metadata: {
          profileCode,
          format: response.format,
          fileName: response.fileName,
          totalExported: response.totalExported,
        },
        persistToAuditLog: false,
      });
    } catch {
      // Non-blocking security event recording
    }
  }

  /** Báo lỗi 403 nếu thiếu cả quyền xuất chung lẫn quyền của loại xuất này; không rõ người dùng thì cho qua */
  private assertProfilePermission(requiredPermission?: string, actor?: UserIdentity): void {
    if (!requiredPermission || !actor || !Array.isArray(actor.permissions)) {
      return;
    }
    const perms = new Set(actor.permissions);
    if (
      perms.has('*') ||
      perms.has('system.admin') ||
      perms.has('exports.execute') ||
      perms.has('exports.manage') ||
      perms.has(requiredPermission)
    ) {
      return;
    }
    throw new ForbiddenAppException(HTTP_ERROR_CODE.FORBIDDEN, [
      {
        requiredPermissions: ['exports.execute', requiredPermission],
        missingPermissions: [requiredPermission],
      },
    ]);
  }

  /** Người có quyền đọc hoặc quản lý export (hoặc lời gọi nội bộ) thì xem được của mọi người */
  private canSeeAllExports(actor?: UserIdentity): boolean {
    if (!actor) return true;
    return ['*', 'system.admin', 'exports.read', 'exports.manage'].some((permission) =>
      actor.permissions?.includes(permission),
    );
  }

  /** Người thường chỉ được đụng tới file do chính mình xuất, file khác coi như không tồn tại */
  private async assertOwnsExport(token: string, actor: UserIdentity, now: Date): Promise<void> {
    const owner =
      this.exportRegistry.getTemporaryArtifactByToken(token, now) ??
      (await this.historyRepository?.findByToken(token).catch(() => null));
    if (owner?.actorId !== actor.id) {
      throw new NotFoundAppException('exports.exportFileExpired', { token });
    }
  }

  /** Xem tiến độ export, chặn xem link tải của người khác */
  public async getJobProgress(
    jobIdOrHistoryId: string | number,
    actor?: UserIdentity,
  ): Promise<ExportProgressSnapshot> {
    const progress = await this.readJobProgress(jobIdOrHistoryId);
    if (actor && !this.canSeeAllExports(actor) && progress.downloadToken) {
      await this.assertOwnsExport(progress.downloadToken, actor, new Date());
    }
    return progress;
  }

  /** 8.3.4 — Xem tiến độ thực thi Export theo `jobId` hoặc `historyId` (tự động đồng bộ từ RAM, Redis & DB liên tiến trình) */
  private async readJobProgress(
    jobIdOrHistoryId: string | number,
  ): Promise<ExportProgressSnapshot> {
    const key = String(jobIdOrHistoryId).trim();
    const memProgress = this.exportRegistry.getProgress(jobIdOrHistoryId);
    const isMemTerminal =
      memProgress !== null &&
      (memProgress.status === 'COMPLETED' ||
        memProgress.status === 'FAILED' ||
        memProgress.status === 'EXPIRED' ||
        memProgress.status === 'CANCELLED');

    let dbRecord: ExportHistoryRecord | null = null;
    if ((!memProgress || !isMemTerminal) && this.historyRepository) {
      const asNum = Number(key);
      const entity =
        (await this.historyRepository.findByJobId(key).catch(() => null)) ??
        (Number.isInteger(asNum) && asNum > 0
          ? await this.historyRepository.findById(asNum).catch(() => null)
          : null);
      if (entity) {
        dbRecord = this.mapEntityToRecord(entity);
      }
    }

    const effectiveJobId = dbRecord?.jobId ?? memProgress?.jobId ?? key;
    const redisSnap =
      !isMemTerminal && this.progressTracker && effectiveJobId
        ? await this.progressTracker
            .getProgressSnapshot(QUEUES.SYSTEM_HEAVY, effectiveJobId)
            .catch(() => null)
        : null;

    if (dbRecord) {
      const dbIsTerminal =
        dbRecord.status === 'COMPLETED' ||
        dbRecord.status === 'FAILED' ||
        dbRecord.status === 'EXPIRED' ||
        dbRecord.status === 'CANCELLED';
      if (
        !memProgress ||
        dbIsTerminal ||
        dbRecord.processedRows > memProgress.processedRows ||
        (dbRecord.status === 'PROCESSING' && memProgress.status === 'QUEUED')
      ) {
        const redisProcessed = redisSnap?.processed ?? 0;
        const useRedis =
          !dbIsTerminal && redisSnap !== null && redisProcessed > dbRecord.processedRows;
        const totalRows = useRedis
          ? Math.max(dbRecord.totalExported, redisSnap.total ?? 0)
          : dbRecord.totalExported;
        const processedRows = useRedis ? redisProcessed : dbRecord.processedRows;
        const percent = dbIsTerminal
          ? 100
          : totalRows > 0
            ? Math.min(100, Math.max(0, Math.round((processedRows / totalRows) * 100)))
            : (redisSnap?.percent ?? 0);

        return {
          jobId: dbRecord.jobId ?? key,
          historyId: dbRecord.id,
          profileCode: dbRecord.profileCode,
          format: dbRecord.format,
          status: useRedis ? 'PROCESSING' : dbRecord.status,
          totalRows,
          processedRows,
          remainingRows: Math.max(0, totalRows - processedRows),
          percent,
          downloadToken: dbRecord.downloadToken,
          downloadUrl: dbRecord.downloadUrl,
          expiresAt: dbRecord.expiresAt,
          notifiedAt: dbRecord.notifiedAt,
          startedAt: dbRecord.createdAt,
          finishedAt: dbRecord.completedAt,
        };
      }
    }

    if (memProgress) {
      if (!isMemTerminal && redisSnap && (redisSnap.processed ?? 0) > memProgress.processedRows) {
        const totalRows = Math.max(memProgress.totalRows, redisSnap.total ?? 0);
        const processedRows = redisSnap.processed ?? memProgress.processedRows;
        return {
          ...memProgress,
          status: processedRows >= totalRows && totalRows > 0 ? 'COMPLETED' : 'PROCESSING',
          totalRows,
          processedRows,
          remainingRows: Math.max(0, totalRows - processedRows),
          percent:
            redisSnap.percent ??
            (totalRows > 0 ? Math.min(100, Math.round((processedRows / totalRows) * 100)) : 0),
        };
      }
      return memProgress;
    }

    if (redisSnap) {
      const totalRows = Math.max(0, redisSnap.total ?? 0);
      const processedRows = Math.max(0, redisSnap.processed ?? 0);
      const percent =
        redisSnap.percent ??
        (totalRows > 0 ? Math.min(100, Math.round((processedRows / totalRows) * 100)) : 0);
      return {
        jobId: key,
        historyId: 0,
        profileCode: 'unknown',
        format: 'csv',
        status: percent >= 100 ? 'COMPLETED' : 'PROCESSING',
        totalRows,
        processedRows,
        remainingRows: Math.max(0, totalRows - processedRows),
        percent,
        downloadToken: null,
        downloadUrl: null,
        expiresAt: null,
        notifiedAt: null,
        startedAt: new Date(redisSnap.updatedAt).toISOString(),
        finishedAt: percent >= 100 ? new Date(redisSnap.updatedAt).toISOString() : null,
      };
    }

    throw new NotFoundAppException('exports.exportJobNotFound', { id: jobIdOrHistoryId });
  }

  /** 8.3.7 — Tra cứu danh sách lịch sử Export (từ bảng `export_histories` kết hợp Registry) */
  public async listHistories(
    query?: ListExportHistoriesQuery,
    actor?: UserIdentity,
  ): Promise<ExportHistoryRecord[]> {
    const filter: ExportHistoryQueryFilter = {
      ...(query?.profileCode ? { profileCode: query.profileCode } : {}),
      ...(query?.module ? { module: query.module } : {}),
      ...(query?.actorId !== undefined ? { actorId: query.actorId } : {}),
      ...(query?.format ? { format: query.format } : {}),
      ...(query?.status ? { status: query.status } : {}),
      ...(query?.includeExpired !== undefined ? { includeExpired: query.includeExpired } : {}),
      ...(query?.limit !== undefined ? { limit: query.limit } : {}),
      ...(actor && !this.canSeeAllExports(actor) ? { actorId: actor.id } : {}),
    };

    const memList = this.exportRegistry.listHistories(filter);
    if (!this.historyRepository) {
      return memList;
    }

    const dbEntities = await this.historyRepository.listFiltered(filter).catch(() => []);
    if (dbEntities.length === 0) {
      return memList;
    }

    const byId = new Map<number, ExportHistoryRecord>();
    for (const entity of dbEntities) {
      const mapped = this.mapEntityToRecord(entity);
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

  /** 8.3.7 — Xem chi tiết 1 bản ghi lịch sử Export theo ID */
  public async getHistoryById(
    historyId: number,
    actor?: UserIdentity,
  ): Promise<ExportHistoryRecord> {
    const record = await this.findHistory(historyId);
    const isHidden = actor && !this.canSeeAllExports(actor) && record?.actorId !== actor.id;
    if (!record || isHidden) {
      throw new NotFoundAppException('exports.exportHistoryNotFound', { id: historyId });
    }
    return record;
  }

  /** Tìm một bản ghi export, ưu tiên database vì đó là ID người dùng nhìn thấy */
  private async findHistory(historyId: number): Promise<ExportHistoryRecord | null> {
    if (this.historyRepository) {
      const entity = await this.historyRepository.findById(historyId).catch((err) => {
        this.logger.warn(
          `Failed to query export history #${historyId}: ${err instanceof Error ? err.message : String(err)}`,
        );
        return null;
      });
      if (entity) {
        return this.mapEntityToRecord(entity);
      }
    }

    return this.exportRegistry.getHistoryById(historyId);
  }

  /** Cập nhật thông tin hoặc trạng thái của một bản ghi lịch sử Export (Sửa) */
  public async updateHistory(
    historyId: number,
    patch: UpdateExportHistoryRequest,
    actor?: UserIdentity,
  ): Promise<ExportHistoryRecord> {
    if (actor && !this.canSeeAllExports(actor)) {
      await this.getHistoryById(historyId, actor);
    }

    const updatedMem = this.exportRegistry.updateExportHistory(historyId, {
      ...(patch.status !== undefined ? { status: patch.status } : {}),
      ...(patch.fileName !== undefined ? { fileName: patch.fileName } : {}),
      ...(patch.totalExported !== undefined ? { totalExported: patch.totalExported } : {}),
      ...(patch.processedRows !== undefined ? { processedRows: patch.processedRows } : {}),
      ...(patch.isExpired !== undefined ? { isExpired: patch.isExpired } : {}),
      ...(patch.errorMessage !== undefined ? { errorMessage: patch.errorMessage } : {}),
    });

    if (updatedMem) {
      await this.persistHistoryRecordToDb(updatedMem);
      return updatedMem;
    }

    if (this.historyRepository) {
      const updatedDb = await this.historyRepository
        .updateById(historyId, {
          ...(patch.status !== undefined
            ? {
                status: patch.status === 'CANCELLED' ? 'FAILED' : patch.status,
              }
            : {}),
          ...(patch.fileName !== undefined ? { fileName: patch.fileName } : {}),
          ...(patch.totalExported !== undefined ? { totalExported: patch.totalExported } : {}),
          ...(patch.processedRows !== undefined ? { processedRows: patch.processedRows } : {}),
          ...(patch.isExpired !== undefined ? { isExpired: patch.isExpired } : {}),
          ...(patch.errorMessage !== undefined ? { errorMessage: patch.errorMessage } : {}),
        })
        .catch(() => null);

      if (updatedDb) {
        return this.mapEntityToRecord(updatedDb);
      }
    }

    throw new NotFoundAppException('exports.exportHistoryNotFound', { id: historyId });
  }

  /** Xóa một bản ghi lịch sử Export và thu hồi tệp tạm liên quan khỏi Registry & Database (Xóa) */
  public async deleteHistory(
    historyId: number,
    actor?: UserIdentity,
  ): Promise<{
    readonly deleted: true;
    readonly id: number;
  }> {
    if (actor && !this.canSeeAllExports(actor)) {
      await this.getHistoryById(historyId, actor);
    }

    // Xóa trong database trước: database từ chối thì báo lỗi, không báo là đã xóa
    const deletedDb = this.historyRepository
      ? await this.historyRepository.deleteById(historyId)
      : false;
    const deletedMem = this.exportRegistry.deleteHistory(historyId);

    if (!deletedMem && !deletedDb) {
      throw new NotFoundAppException('exports.exportHistoryNotFound', { id: historyId });
    }

    return { deleted: true, id: historyId };
  }

  /** Xóa mọi lần xuất do một người tạo, kèm file đã lưu; bản đang bị tạm giữ pháp lý thì giữ lại */
  public async eraseHistoriesOfActor(
    actorId: number,
  ): Promise<{ readonly erasedCount: number; readonly heldCount: number }> {
    // Bước 1: tìm các lần xuất của người này, để riêng bản đang bị tạm giữ pháp lý
    const savedIds = (await this.historyRepository?.findIdsByActor(actorId)) ?? [];
    const heldIds = await this.findHeldHistoryIds(actorId, savedIds);
    const idsToErase = savedIds.filter((id) => !heldIds.has(id));

    // Bước 2: xóa trong database trước; database từ chối thì báo lỗi, bản trong RAM giữ nguyên
    await this.historyRepository?.deleteByIds(idsToErase);

    // Bước 3: bỏ bản trong RAM ở máy này và báo các máy chủ khác bỏ theo
    const forgottenIds = this.forgetHistoriesOfActor(actorId).filter((id) => !heldIds.has(id));
    await this.cacheInvalidation?.publish(ACTOR_EXPORTS_ERASED_TOPIC, { key: String(actorId) });

    const erasedIds = new Set([...idsToErase, ...forgottenIds]);
    return { erasedCount: erasedIds.size, heldCount: heldIds.size };
  }

  /** Tìm trong các lần xuất của một người những bản đang bị tạm giữ pháp lý */
  private async findHeldHistoryIds(
    actorId: number,
    historyIds: readonly number[],
  ): Promise<Set<number>> {
    const heldIds = new Set<number>();
    const legalHoldGuard = this.governanceHooks.getLegalHoldGuard();
    if (!legalHoldGuard) return heldIds;

    for (const id of historyIds) {
      const { onHold } = await legalHoldGuard.checkLegalHold({
        userId: actorId,
        resourceType: 'exports',
        resourceId: id,
      });
      if (onHold) heldIds.add(id);
    }
    return heldIds;
  }

  /** Bỏ khỏi RAM mọi lần xuất của một người kèm file tạm; bản bị giữ vẫn còn trong database */
  private forgetHistoriesOfActor(actorId: number): number[] {
    const forgottenIds: number[] = [];
    // Kho trong RAM trả mỗi lượt tối đa 200 bản, nên lấy tới khi hết
    const nextCopies = () =>
      this.exportRegistry.listHistories({ actorId, includeExpired: true, limit: 200 });
    for (let copies = nextCopies(); copies.length > 0; copies = nextCopies()) {
      for (const copy of copies) {
        this.exportRegistry.deleteHistory(copy.id);
        forgottenIds.push(copy.id);
      }
    }
    return forgottenIds;
  }

  /**
   * 8.3.5 & 8.3.8 — Tải xuống file Export qua đường dẫn tạm thời (`token`).
   * Tự động thu hồi khi quá hạn `expiresAt` và trả lỗi `exports.exportFileExpired`.
   */
  public async downloadTemporaryExport(
    token: string,
    now: Date = new Date(),
    actor?: UserIdentity,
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
    if (actor && !this.canSeeAllExports(actor)) {
      await this.assertOwnsExport(token, actor, now);
    }

    if (this.exportRegistry.getTemporaryArtifactByToken(token, now)) {
      return this.exportRegistry.formatTemporaryArtifactDownload(token, {
        now,
        expiredErrorKey: 'exports.exportFileExpired',
      });
    }

    if (this.historyRepository) {
      const entity = await this.historyRepository.findByToken(token).catch(() => null);
      if (entity && !entity.isExpired && entity.expiresAt && entity.filePayloadBase64) {
        if (entity.expiresAt.getTime() <= now.getTime()) {
          await this.historyRepository
            .saveEntity({
              id: entity.id,
              isExpired: true,
              status: 'EXPIRED',
              downloadUrl: null,
              filePayloadBase64: null,
            })
            .catch(() => null);
          throw new NotFoundAppException('exports.exportFileExpired', { token });
        }

        const buf = Buffer.from(entity.filePayloadBase64, 'base64');
        return {
          token: entity.downloadToken ?? token,
          downloadUrl: entity.downloadUrl ?? `/api/v1/exports/downloads/${token}`,
          fileName: entity.fileName,
          contentType: entity.contentType ?? 'application/octet-stream',
          format: entity.format,
          totalExported: entity.totalExported,
          sizeBytes: entity.fileSizeBytes || buf.byteLength,
          createdAt: entity.startedAt.toISOString(),
          expiresAt: entity.expiresAt.toISOString(),
          ...(entity.format === 'csv'
            ? { csvContent: buf.toString('utf8') }
            : entity.format === 'xlsx'
              ? { xlsxBase64: entity.filePayloadBase64 }
              : { pdfBase64: entity.filePayloadBase64 }),
        };
      }
    }

    throw new NotFoundAppException('exports.exportFileExpired', { token });
  }

  /** 8.3.8 — Dọn dẹp toàn bộ các file Export tạm thời đã hết hạn (`expiresAt <= now`) */
  public async purgeExpiredExports(now: Date = new Date()): Promise<{
    readonly purgedCount: number;
    readonly purgedTokens: readonly string[];
    readonly purgedHistoryIds: readonly number[];
  }> {
    const memPurged = this.exportRegistry.purgeExpiredArtifacts(now);
    const dbPurgedCount = this.historyRepository
      ? await this.historyRepository.markExpiredByNow(now).catch(() => 0)
      : 0;
    return {
      purgedCount: Math.max(memPurged.purgedCount, dbPurgedCount),
      purgedTokens: memPurged.purgedTokens,
      purgedHistoryIds: memPurged.purgedHistoryIds,
    };
  }

  /** Lưu lịch sử export và file tạm xuống database, trả về ID database cấp (null nếu không lưu được) */
  public async persistHistoryRecordToDb(
    record: ExportHistoryRecord,
    payload?: ExecuteExportResponse,
  ): Promise<number | null> {
    if (!this.historyRepository) return null;
    try {
      const existing =
        (record.downloadToken
          ? await this.historyRepository.findByToken(record.downloadToken)
          : null) ?? (record.jobId ? await this.historyRepository.findByJobId(record.jobId) : null);

      let payloadBase64: string | null = null;
      if (payload) {
        if (record.format === 'csv' && payload.csvContent) {
          payloadBase64 = Buffer.from(payload.csvContent, 'utf8').toString('base64');
        } else if (record.format === 'xlsx' && payload.xlsxBase64) {
          payloadBase64 = payload.xlsxBase64;
        } else if (record.format === 'pdf' && payload.pdfBase64) {
          payloadBase64 = payload.pdfBase64;
        }
      }

      const memArtifact = record.downloadToken
        ? (this.exportRegistry.getTemporaryArtifactByToken(record.downloadToken) ??
          defaultExportRegistry.getTemporaryArtifactByToken(record.downloadToken))
        : null;

      if (!payloadBase64 && memArtifact?.buffer) {
        payloadBase64 = memArtifact.buffer.toString('base64');
      }

      if (!payloadBase64 && !record.isExpired && existing?.filePayloadBase64) {
        payloadBase64 = existing.filePayloadBase64;
      }

      const resolvedContentType =
        payload?.contentType ??
        memArtifact?.contentType ??
        existing?.contentType ??
        resolveExportContentType(record.format);

      const saved = await this.historyRepository.saveEntity({
        ...(existing ? { id: existing.id } : {}),
        profileCode: record.profileCode,
        module: record.module,
        fileName: record.fileName,
        format: record.format,
        status: record.status,
        jobId: record.jobId,
        // Dòng đã lưu giữ nguyên chủ file, vì quyền tải dựa vào người này
        actorId: existing?.actorId ?? record.actorId,
        filtersJson: JSON.stringify(record.filters ?? {}),
        totalExported: record.totalExported,
        processedRows: record.processedRows,
        maxRowsApplied: record.maxRowsApplied,
        downloadToken: record.downloadToken,
        downloadUrl: record.downloadUrl,
        contentType: resolvedContentType,
        fileSizeBytes: payloadBase64
          ? Buffer.from(payloadBase64, 'base64').byteLength
          : (existing?.fileSizeBytes ?? 0),
        filePayloadBase64: record.isExpired ? null : payloadBase64,
        expiresAt: record.expiresAt ? new Date(record.expiresAt) : null,
        isExpired: record.isExpired,
        notifiedAt: record.notifiedAt ? new Date(record.notifiedAt) : null,
        errorMessage: record.errorMessage,
        startedAt: new Date(record.createdAt),
        completedAt: record.completedAt ? new Date(record.completedAt) : null,
      });
      const savedId = Number(saved.id);
      this.exportRegistry.rebindHistoryId(record, savedId);
      return savedId;
    } catch {
      // Fallback an toàn cho môi trường test không bật DB
      return null;
    }
  }

  /** Đổi dòng lịch sử xuất file trong database sang dạng trả cho API */
  private mapEntityToRecord(entity: ExportHistoryEntity): ExportHistoryRecord {
    const filters = safeJsonParseObject<Record<string, unknown>>(entity.filtersJson);
    return {
      id: Number(entity.id),
      jobId: entity.jobId,
      profileCode: entity.profileCode,
      module: entity.module,
      fileName: entity.fileName,
      format: entity.format,
      actorId: entity.actorId,
      status: entity.status,
      filters,
      totalExported: entity.totalExported,
      processedRows: entity.processedRows,
      maxRowsApplied: entity.maxRowsApplied,
      downloadToken: entity.downloadToken,
      downloadUrl: entity.downloadUrl,
      expiresAt:
        entity.expiresAt instanceof Date
          ? entity.expiresAt.toISOString()
          : entity.expiresAt
            ? String(entity.expiresAt)
            : null,
      isExpired: entity.isExpired,
      notifiedAt:
        entity.notifiedAt instanceof Date
          ? entity.notifiedAt.toISOString()
          : entity.notifiedAt
            ? String(entity.notifiedAt)
            : null,
      errorMessage: entity.errorMessage,
      createdAt:
        entity.startedAt instanceof Date
          ? entity.startedAt.toISOString()
          : String(entity.startedAt),
      completedAt:
        entity.completedAt instanceof Date
          ? entity.completedAt.toISOString()
          : entity.completedAt
            ? String(entity.completedAt)
            : null,
    };
  }
}

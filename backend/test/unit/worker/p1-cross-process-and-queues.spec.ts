import type { Job } from 'bullmq';
import { CoreConfigService } from '@packages/config/index.js';
import { MetricsRegistryService } from '@packages/metrics/index.js';
import {
  BaseMessagePublisherProvider,
  QUEUES,
  serializeMessage,
} from '@packages/messaging/index.js';
import {
  CUSTOM_FIELD_DATA_TYPE,
  CUSTOM_FIELD_STATUS,
  CustomFieldRegistryService,
  ExportRegistryService,
  ImportRegistryService,
  MENU_POSITION,
  MENU_STATUS,
  MENU_TYPE,
  MenuRegistryService,
  PROVIDER_HEALTH_STATUS,
  PROVIDER_ROLE,
  PROVIDER_STATUS,
  PROVIDER_TYPE,
  ProviderRegistryService,
  ReportRegistryService,
  SearchRegistryService,
  SettingRegistryService,
  normalizeReportParameters,
  type SearchDocumentRecord,
} from '@packages/kernel/index.js';
import type { BaseCacheProvider, CacheInvalidationService } from '@packages/cache/index.js';
import { FieldEncryptionService } from '@packages/security/index.js';
import { CriticalProcessor } from '@apps/worker/processors/critical/critical.processor.js';
import { NotificationsProcessor } from '@apps/worker/processors/notifications/notifications.processor.js';
import { HeavyJobProcessor } from '@apps/worker/processors/heavy/heavy-job.processor.js';
import { SystemProcessor } from '@apps/worker/processors/system/system.processor.js';
import { WORKER_FEATURE_MODULE_LOADERS } from '@apps/runtime-module.loaders.js';
import { WorkerModule } from '@apps/worker/worker.module.js';
import { SequencesModule } from '@modules/sequences/index.js';
import { ProviderRegistryModule } from '@modules/provider-registry/index.js';
import { ProviderEntriesService } from '@modules/provider-registry/services/provider-entries.service.js';
import type { INotificationsPublicService } from '@modules/notifications/contracts/index.js';
import {
  NOTIFICATION_CHANNEL,
  NOTIFICATION_DELIVERY_STATUS,
  NOTIFICATION_ERROR_TYPE,
  NotificationChannelAdapterRegistry,
  type INotificationChannelProviderAdapter,
} from '@modules/notification-delivery/index.js';
import type { NotificationDeliveryEntity } from '@modules/notification-delivery/entities/notification-delivery.entity.js';
import { ImportsService } from '@modules/imports/services/imports.service.js';
import type { ImportHistoryRepository } from '@modules/imports/repositories/import-history.repository.js';
import type { ImportHistoryEntity } from '@modules/imports/entities/import-history.entity.js';
import { ExportsService } from '@modules/exports/services/exports.service.js';
import type { ExportHistoryRepository } from '@modules/exports/repositories/export-history.repository.js';
import type { ExportHistoryEntity } from '@modules/exports/entities/export-history.entity.js';
import { ReportsService } from '@modules/reports/services/reports.service.js';
import type { ReportScheduleRepository } from '@modules/reports/repositories/report-schedule.repository.js';
import type { ReportHistoryRepository } from '@modules/reports/repositories/report-history.repository.js';
import type { ReportScheduleEntity } from '@modules/reports/entities/report-schedule.entity.js';
import { SearchService } from '@modules/search/services/search.service.js';
import type { SearchDocumentRepository } from '@modules/search/repositories/search-document.repository.js';
import type { SearchSyncHistoryRepository } from '@modules/search/repositories/search-sync-history.repository.js';
import { UserSearchService } from '@modules/users/search/user-search.service.js';
import type { UsersService } from '@modules/users/services/users.service.js';
import { CustomFieldsService } from '@modules/custom-fields/services/custom-fields.service.js';
import type { CustomFieldValueRepository } from '@modules/custom-fields/repositories/custom-field-value.repository.js';
import { MenusService } from '@modules/navigation/services/menus.service.js';
import { buildNotificationDelivery } from '../modules/build-notification-delivery.js';

function createMockBullJob(id: string, queueName: string, topic: string, payload: unknown): Job {
  const job = {
    id,
    name: topic,
    queueName,
    data: serializeMessage(topic, payload),
    opts: { attempts: 3 },
    timestamp: Date.now() - 100,
    attemptsMade: 0,
    attemptsStarted: 1,
    progress: 0,
    updateProgress: async (p: unknown) => {
      job.progress = p as number;
    },
    log: async () => undefined,
  };
  return job as unknown as Job;
}

describe('P1 Regression Suite — Queue Routing, Cross-Process Phase 8 State, SQL Search/CustomFields, Menus L2 & Worker ProviderRegistry', () => {
  const config = new CoreConfigService();
  const metrics = new MetricsRegistryService({ runtime: 'worker' });

  it('P1-1: CriticalProcessor delivers OTP jobs using recipientAddress payload field from NotificationAdaptersProvider', async () => {
    const sentRequests: Array<{ channel: number; destination: string; body: string }> = [];
    const adapterRegistry = new NotificationChannelAdapterRegistry();
    const captureAdapter = (channel: 2 | 3): INotificationChannelProviderAdapter => ({
      channel,
      async send(req) {
        sentRequests.push({
          channel: req.channel,
          destination: req.destination,
          body: req.body,
        });
        return {
          success: true,
          status: 'DELIVERED',
          providerCode: req.providerCode,
          providerMessageId: `msg_${channel}_${Date.now()}`,
          errorType: NOTIFICATION_ERROR_TYPE.NONE,
          errorCode: null,
          errorMessage: null,
          shouldSuppressDestination: false,
        };
      },
    });
    adapterRegistry.registerAdapter(
      NOTIFICATION_CHANNEL.EMAIL,
      captureAdapter(NOTIFICATION_CHANNEL.EMAIL),
    );
    adapterRegistry.registerAdapter(
      NOTIFICATION_CHANNEL.SMS,
      captureAdapter(NOTIFICATION_CHANNEL.SMS),
    );

    const processor = new CriticalProcessor(config, metrics, undefined, adapterRegistry);

    const emailJob = createMockBullJob('otp-email-1', QUEUES.SYSTEM_CRITICAL, 'auth.otp.email', {
      userId: 7,
      recipientAddress: 'security@core.vn',
      channel: 'EMAIL',
      code: '112233',
      templateCode: 'AUTH_EMAIL_OTP',
    });
    const emailRes = (await processor.process(emailJob)) as { deliveredCount: number };
    expect(emailRes.deliveredCount).toBe(1);

    const smsJob = createMockBullJob('otp-sms-1', QUEUES.SYSTEM_CRITICAL, 'auth.otp.sms', {
      userId: 7,
      recipientAddress: '+84901234567',
      channel: 'SMS',
      code: '998877',
      templateCode: 'AUTH_SMS_OTP',
    });
    const smsRes = (await processor.process(smsJob)) as { deliveredCount: number };
    expect(smsRes.deliveredCount).toBe(1);

    expect(sentRequests).toHaveLength(2);
    expect(sentRequests[0]?.destination).toBe('security@core.vn');
    expect(sentRequests[0]?.body).toContain('112233');
    expect(sentRequests[1]?.destination).toBe('+84901234567');
    expect(sentRequests[1]?.body).toContain('998877');
  });

  it('P1-2: NotificationsProcessor delegates notifications.dispatch to NotificationsService and never fabricates deliveredCount=1 on empty batch', async () => {
    const dispatchedCalls: unknown[] = [];
    const mockNotificationsPublic = {
      dispatch: async (input: unknown) => {
        dispatchedCalls.push(input);
        return {
          id: 501,
          code: 'NTF-2026-000501',
          totalTargeted: 1,
          totalDelivered: 1,
        };
      },
    } as unknown as INotificationsPublicService;

    const processor = new NotificationsProcessor(
      config,
      metrics,
      undefined,
      undefined,
      mockNotificationsPublic,
    );

    const exportNotifJob = createMockBullJob(
      'notif-exp-1',
      QUEUES.SYSTEM_NOTIFICATIONS,
      'notifications.dispatch',
      {
        title: 'Export hoàn tất',
        content: 'Tệp danh sách nhân viên đã sẵn sàng tải xuống.',
        category: 'SYSTEM',
        priority: 'NORMAL',
        targetType: 'SINGLE_USER',
        userId: 42,
        actionUrl: '/api/v1/exports/downloads/tok_abc',
        referenceModule: 'users',
        referenceType: 'user_export',
        referenceId: '101',
      },
    );

    const dispatchRes = (await processor.process(exportNotifJob)) as {
      deliveredCount: number;
      notificationCode: string;
    };
    expect(dispatchedCalls).toHaveLength(1);
    expect(dispatchedCalls[0]).toMatchObject({
      title: 'Export hoàn tất',
      targetType: 'SINGLE_USER',
      userId: 42,
      actionUrl: '/api/v1/exports/downloads/tok_abc',
    });
    expect(dispatchRes.deliveredCount).toBe(1);
    expect(dispatchRes.notificationCode).toBe('NTF-2026-000501');

    // Empty recipients on non-domain topic must honestly report deliveredCount=0
    const emptyJob = createMockBullJob(
      'notif-empty-1',
      QUEUES.SYSTEM_NOTIFICATIONS,
      'notifications.dispatch_batch',
      {
        channel: 'EMAIL',
        recipients: [],
      },
    );
    const emptyRes = (await processor.process(emptyJob)) as {
      deliveredCount: number;
      processed: number;
    };
    expect(emptyRes.deliveredCount).toBe(0);
    expect(emptyRes.processed).toBe(0);
  });

  it('P1-3: UserSearchService & SearchService forward async=true to QUEUES.SYSTEM_HEAVY with correct publish(topic, payload, queue) order, and SQL Search queries search_documents on cold API instance', async () => {
    const searchRegistry = new SearchRegistryService();
    const published: Array<{ topic: string; payload: Record<string, unknown>; queue: string }> = [];
    const mockPublisher = {
      publish: async (topic: string, payload: Record<string, unknown>, queue: string) => {
        published.push({ topic, payload, queue });
        return {
          id: `bull_${published.length}`,
          topic,
          payload,
          timestamp: new Date().toISOString(),
        };
      },
    } as unknown as BaseMessagePublisherProvider;

    const mockUsersService = {
      findAll: async () => ({
        data: [
          {
            id: 11,
            username: 'nguyenvana',
            email: 'vana@core.vn',
            fullName: 'Nguyễn Văn An',
            employeeCode: 'EMP-11',
            phone: '0900000011',
            status: 1,
            primaryOrganizationUnitId: 5,
            roles: [],
            organizationUnits: [],
            createdAt: '2026-01-01T00:00:00.000Z',
            updatedAt: '2026-01-02T00:00:00.000Z',
          },
        ],
        meta: {
          page: 1,
          limit: 500,
          total: 1,
          totalPages: 1,
          hasNextPage: false,
          hasPreviousPage: false,
        },
      }),
    } as unknown as UsersService;

    const dbDocsStore = new Map<string, Record<string, unknown>>();
    const savedHistories: Array<Record<string, unknown>> = [];

    const mockDocRepo = {
      isDbAvailable: () => true,
      findByDocumentKey: async (key: string) => dbDocsStore.get(key) ?? null,
      saveEntity: async (entity: Record<string, unknown>) => {
        const key = String(entity['documentKey']);
        const saved = { id: dbDocsStore.size + 1, ...entity };
        dbDocsStore.set(key, saved);
        return saved;
      },
      deleteByFilter: async () => {
        const c = dbDocsStore.size;
        dbDocsStore.clear();
        return c;
      },
      countByFilter: async () => dbDocsStore.size,
      searchDocuments: async (q: { keyword: string }) => {
        const kw = q.keyword.toLowerCase();
        return [...dbDocsStore.values()].filter((d) =>
          String(d['searchableText'] ?? '')
            .toLowerCase()
            .includes(kw),
        );
      },
    } as unknown as SearchDocumentRepository;

    const mockSyncHistoryRepo = {
      findByJobId: async (jobId: string) =>
        savedHistories.find((h) => h['jobId'] === jobId) ?? null,
      findById: async (id: number) => savedHistories.find((h) => h['id'] === id) ?? null,
      saveEntity: async (entity: Record<string, unknown>) => {
        const idx = savedHistories.findIndex((h) => h['id'] === entity['id']);
        if (idx >= 0) {
          savedHistories[idx] = { ...savedHistories[idx], ...entity };
          return savedHistories[idx];
        }
        const created = { id: savedHistories.length + 1, ...entity };
        savedHistories.push(created);
        return created;
      },
    } as unknown as SearchSyncHistoryRepository;

    // 1. Register UserSearchService + SearchService (API instance)
    new UserSearchService(mockUsersService, searchRegistry, undefined, mockPublisher, null);
    const apiSearchService = new SearchService(
      mockDocRepo,
      mockSyncHistoryRepo,
      undefined,
      searchRegistry,
    );

    // 2. Call SearchService.syncSearchIndex({ async: true }) -> must enqueue onto QUEUES.SYSTEM_HEAVY
    const queuedSync = await apiSearchService.syncSearchIndex(
      { userIds: [11], async: true },
      { id: 1, roles: ['admin'], permissions: ['users.update'] },
    );
    expect(queuedSync.status).toBe('QUEUED');
    expect(published).toHaveLength(1);
    expect(published[0]?.topic).toBe('users.search_sync');
    expect(published[0]?.queue).toBe(QUEUES.SYSTEM_HEAVY);

    // 3. Call SearchService.rebuildSearchIndex({ async: true }) -> must enqueue onto QUEUES.SYSTEM_HEAVY
    const queuedRebuild = await apiSearchService.rebuildSearchIndex(
      { module: 'users', async: true },
      { id: 1, roles: ['admin'], permissions: ['users.update'] },
    );
    expect(queuedRebuild.status).toBe('QUEUED');
    expect(published).toHaveLength(2);
    expect(published[1]?.topic).toBe('users.search_rebuild');
    expect(published[1]?.queue).toBe(QUEUES.SYSTEM_HEAVY);

    // 4. Separate Worker process with EMPTY RAM executes the queued rebuild job (cross-process historyId=999)
    const workerSearchRegistry = new SearchRegistryService();
    new UserSearchService(mockUsersService, workerSearchRegistry, undefined, null, null);
    const workerSearchService = new SearchService(
      mockDocRepo,
      mockSyncHistoryRepo,
      undefined,
      workerSearchRegistry,
    );
    const heavyProcessor = new HeavyJobProcessor(
      config,
      metrics,
      undefined,
      undefined,
      undefined,
      undefined,
      undefined,
      undefined,
      undefined,
      undefined,
      undefined,
      workerSearchRegistry,
      undefined,
      undefined,
      undefined,
      workerSearchService,
    );

    const rebuildJob = createMockBullJob('bull_2', QUEUES.SYSTEM_HEAVY, 'users.search_rebuild', {
      operation: 'search_rebuild',
      executeInWorker: true,
      module: 'users',
      historyId: 999, // Does NOT exist in Worker RAM
    });
    const workerRes = (await heavyProcessor.process(rebuildJob)) as { indexedCount: number };
    expect(workerRes.indexedCount).toBe(1);
    expect(dbDocsStore.size).toBe(1);

    // 5. Cold API instance #2 with ZERO RAM documents queries SQL search_documents directly (unaccented Vietnamese!)
    const coldRegistry = new SearchRegistryService();
    coldRegistry.registerSearchableEntity({
      code: 'users.account',
      module: 'users',
      entityType: 'user',
      name: 'Users',
      requiredPermission: 'users.read',
      searchableFields: ['fullName', 'email'],
      titleField: 'fullName',
    });
    const coldSearchService = new SearchService(
      mockDocRepo,
      mockSyncHistoryRepo,
      undefined,
      coldRegistry,
    );
    const sqlResult = await coldSearchService.searchGlobal(
      { keyword: 'nguyen van an', module: 'users' },
      { id: 1, roles: ['admin'], permissions: ['users.read'] },
    );
    expect(sqlResult.driverUsed).toBe('DATABASE');
    expect(sqlResult.total).toBe(1);
    expect((sqlResult.hits[0] as SearchDocumentRecord | undefined)?.id).toBe(11);
  });

  it('P1-4: Cross-process Imports, Exports & Reports persist DB state, serve artifacts from DB on cold API instance, and purge/trigger schedules from DB', async () => {
    // --- A. IMPORTS: Worker with empty RAM updates API's DB row & API getJobProgress reads DB ---
    const importDbRows: ImportHistoryEntity[] = [
      {
        id: 77,
        profileCode: 'users',
        module: 'users',
        fileName: 'users.csv',
        format: 'csv',
        duplicateStrategy: 'SKIP',
        columnMappingJson: null,
        status: 'QUEUED',
        jobId: 'imp-job-77',
        actorId: 1,
        totalRows: 2,
        processedRows: 0,
        createdCount: 0,
        updatedCount: 0,
        skippedCount: 0,
        failedCount: 0,
        errorsJson: '[]',
        startedAt: new Date('2026-10-01T00:00:00.000Z'),
        completedAt: null,
      } as ImportHistoryEntity,
    ];
    const mockImportRepo = {
      findByJobId: async (jobId: string) => importDbRows.find((r) => r.jobId === jobId) ?? null,
      findById: async (id: number) => importDbRows.find((r) => r.id === id) ?? null,
      saveEntity: async (patch: Partial<ImportHistoryEntity>) => {
        const idx = importDbRows.findIndex((r) => r.id === patch.id);
        if (idx >= 0) {
          importDbRows[idx] = { ...importDbRows[idx]!, ...patch };
          return importDbRows[idx]!;
        }
        const created = { id: 78, ...patch } as ImportHistoryEntity;
        importDbRows.push(created);
        return created;
      },
    } as unknown as ImportHistoryRepository;

    // Worker has EMPTY ImportRegistryService (API's historyId 77 is NOT in Worker RAM)
    const workerImportRegistry = new ImportRegistryService();
    workerImportRegistry.registerWorkerExecutor({
      profileCode: 'users',
      module: 'users',
      topic: 'users.import',
      parseImportRows: (input) => (input.items ?? []) as unknown[],
      executeChunkImport: async (input) => ({
        importedCount: input.items?.length ?? 0,
        updatedCount: 0,
        skippedCount: 0,
        failedCount: 0,
        errors: [],
      }),
    });
    const workerImportsService = new ImportsService(mockImportRepo, workerImportRegistry);
    const workerHeavyImport = new HeavyJobProcessor(
      config,
      metrics,
      undefined,
      undefined,
      undefined,
      undefined,
      undefined,
      undefined,
      workerImportRegistry,
      undefined,
      undefined,
      undefined,
      workerImportsService,
    );

    const impJob = createMockBullJob('imp-job-77', QUEUES.SYSTEM_HEAVY, 'users.import', {
      operation: 'import',
      profileCode: 'users',
      module: 'users',
      historyId: 77,
      items: [{ username: 'u1' }, { username: 'u2' }],
    });
    await workerHeavyImport.process(impJob);

    expect(importDbRows[0]?.status).toBe('COMPLETED');
    expect(importDbRows[0]?.processedRows).toBe(2);
    expect(importDbRows[0]?.createdCount).toBe(2);

    // Cold API instance (with stale QUEUED in its own RAM) queries getJobProgress -> sees COMPLETED from DB!
    const apiImportRegistry = new ImportRegistryService();
    apiImportRegistry.startImportHistory({
      profileCode: 'users',
      module: 'users',
      format: 'csv',
      duplicateStrategy: 'SKIP',
      totalRows: 2,
      jobId: 'imp-job-77',
      status: 'QUEUED',
    });
    const apiImportsService = new ImportsService(mockImportRepo, apiImportRegistry);
    const liveImportProgress = await apiImportsService.getJobProgress('imp-job-77');
    expect(liveImportProgress.status).toBe('COMPLETED');
    expect(liveImportProgress.processedRows).toBe(2);
    expect(liveImportProgress.percent).toBe(100);

    // --- B. EXPORTS: Worker persists artifact payload to DB without 2nd arg; cold API downloads from DB ---
    const exportDbRows: ExportHistoryEntity[] = [];
    let dbMarkedExpiredCount = 0;
    const mockExportRepo = {
      findByToken: async (tok: string) => exportDbRows.find((r) => r.downloadToken === tok) ?? null,
      findByJobId: async (jobId: string) => exportDbRows.find((r) => r.jobId === jobId) ?? null,
      findById: async (id: number) => exportDbRows.find((r) => r.id === id) ?? null,
      saveEntity: async (patch: Partial<ExportHistoryEntity>) => {
        const idx = exportDbRows.findIndex((r) => r.id === patch.id);
        if (idx >= 0) {
          exportDbRows[idx] = { ...exportDbRows[idx]!, ...patch };
          return exportDbRows[idx]!;
        }
        const created = { id: exportDbRows.length + 1, ...patch } as ExportHistoryEntity;
        exportDbRows.push(created);
        return created;
      },
      markExpiredByNow: async (now: Date) => {
        let count = 0;
        for (const row of exportDbRows) {
          if (!row.isExpired && row.expiresAt && row.expiresAt.getTime() <= now.getTime()) {
            row.isExpired = true;
            row.status = 'EXPIRED';
            row.filePayloadBase64 = null;
            count += 1;
          }
        }
        dbMarkedExpiredCount += count;
        return count;
      },
    } as unknown as ExportHistoryRepository;

    const workerExportRegistry = new ExportRegistryService();
    const workerExportsService = new ExportsService(mockExportRepo, workerExportRegistry);
    const expHistory = workerExportRegistry.startExportHistory({
      profileCode: 'users',
      module: 'users',
      fileName: 'users_export.csv',
      format: 'csv',
      jobId: 'exp-job-88',
      totalExported: 2,
      processedRows: 2,
      status: 'COMPLETED',
    });
    const expArtifact = workerExportRegistry.storeTemporaryArtifact({
      profileCode: 'users',
      module: 'users',
      fileName: 'users_export.csv',
      format: 'csv',
      contentType: 'text/csv; charset=utf-8',
      totalExported: 2,
      buffer: Buffer.from('id,username\n1,alice\n2,bob\n', 'utf8'),
      historyId: expHistory.id,
      jobId: 'exp-job-88',
      ttlSeconds: 300,
    });
    const updatedExpHistory = workerExportRegistry.getHistoryById(expHistory.id)!;

    // Call persistHistoryRecordToDb WITHOUT 2nd payload argument (just like HeavyJobProcessor does!)
    await workerExportsService.persistHistoryRecordToDb(updatedExpHistory);
    expect(exportDbRows).toHaveLength(1);
    expect(exportDbRows[0]?.filePayloadBase64).toBeTruthy();

    // Cold API instance (completely empty ExportRegistryService) downloads via token from DB!
    const coldApiExportRegistry = new ExportRegistryService();
    const coldApiExportsService = new ExportsService(mockExportRepo, coldApiExportRegistry);
    const downloadedExport = await coldApiExportsService.downloadTemporaryExport(expArtifact.token);
    expect(downloadedExport.csvContent).toContain('1,alice');

    // Cold API getJobProgress reads COMPLETED from DB
    const expProgress = await coldApiExportsService.getJobProgress('exp-job-88');
    expect(expProgress.status).toBe('COMPLETED');
    expect(expProgress.downloadToken).toBe(expArtifact.token);

    // --- C. REPORTS: Worker hydrates report_schedules from DB, runs schedule, persists temporary report payload, and cold API downloads from DB ---
    const reportScheduleRows: ReportScheduleEntity[] = [
      {
        id: 301,
        reportCode: 'users.security_compliance',
        module: 'users',
        name: 'Daily Compliance Report',
        frequency: 'DAILY',
        cronExpression: '0 8 * * *',
        hour: 8,
        minute: 0,
        dayOfWeek: null,
        dayOfMonth: null,
        timezone: 'Asia/Ho_Chi_Minh',
        format: 'csv',
        parametersJson: '{}',
        channelsJson: '["IN_APP"]',
        recipientEmailsJson: '[]',
        recipientUserIdsJson: '[1]',
        ttlSeconds: 600,
        actorId: 1,
        isActive: true,
        lastRunAt: null,
        nextRunAt: new Date('2026-10-01T01:00:00.000Z'),
        createdAt: new Date('2026-09-01T00:00:00.000Z'),
        updatedAt: new Date('2026-09-01T00:00:00.000Z'),
      } as ReportScheduleEntity,
    ];
    const mockScheduleRepo = {
      listFiltered: async () => reportScheduleRows,
      findById: async (id: number) => reportScheduleRows.find((s) => s.id === id) ?? null,
      saveEntity: async (patch: Partial<ReportScheduleEntity>) => {
        const idx = reportScheduleRows.findIndex((s) => s.id === patch.id);
        if (idx >= 0) {
          reportScheduleRows[idx] = { ...reportScheduleRows[idx]!, ...patch };
          return reportScheduleRows[idx]!;
        }
        return patch as ReportScheduleEntity;
      },
    } as unknown as ReportScheduleRepository;
    const mockReportHistoryRepo = {
      findByToken: async () => null,
      findByJobId: async () => null,
      findById: async () => null,
      saveEntity: async (e: unknown) => e,
      markExpiredByNow: async () => 0,
    } as unknown as ReportHistoryRepository;

    const workerReportRegistry = new ReportRegistryService(workerExportRegistry);
    workerReportRegistry.registerWorkerExecutor({
      module: 'users',
      reportCodes: ['users.security_compliance'],
      executeReport: async (input) => {
        const rptHist = workerReportRegistry.startReportHistory({
          reportCode: input.reportCode,
          module: 'users',
          reportName: 'Security Compliance',
          parameters: normalizeReportParameters({}),
          executionMode: 'SCHEDULED',
          scheduleId: input.scheduleId ?? null,
          format: 'csv',
          status: 'COMPLETED',
        });
        const rptArt = workerExportRegistry.storeTemporaryArtifact({
          profileCode: `report:${input.reportCode}`,
          module: 'users',
          fileName: 'compliance.csv',
          format: 'csv',
          contentType: 'text/csv; charset=utf-8',
          totalExported: 5,
          buffer: Buffer.from('metric,value\nmfa_enabled,5\n', 'utf8'),
          baseDownloadPath: '/api/v1/reports/downloads',
          ttlSeconds: 600,
        });
        workerReportRegistry.updateReportHistory(rptHist.id, {
          status: 'COMPLETED',
          totalRecords: 5,
          downloadToken: rptArt.token,
          downloadUrl: rptArt.downloadUrl,
          expiresAt: rptArt.expiresAt,
          completedAt: new Date().toISOString(),
        });
        return {
          reportCode: input.reportCode,
          historyId: rptHist.id,
          totalRecords: 5,
          dataSourceUsed: 'PRIMARY',
          cacheHit: false,
          downloadToken: rptArt.token,
          downloadUrl: rptArt.downloadUrl,
          expiresAt: rptArt.expiresAt,
          notifiedChannels: ['IN_APP'],
        };
      },
    });

    const workerReportsService = new ReportsService(
      mockScheduleRepo,
      mockReportHistoryRepo,
      workerReportRegistry,
      workerExportRegistry,
      workerExportsService,
    );

    // SystemProcessor ticks -> hydrates DB schedule #301 -> executes -> persists artifact to DB!
    const sysProcessor = new SystemProcessor(
      config,
      metrics,
      undefined,
      undefined,
      undefined,
      workerExportRegistry,
      workerReportRegistry,
      undefined,
      undefined,
      undefined,
      undefined,
      undefined,
      undefined,
      undefined,
      undefined,
      undefined,
      undefined,
      undefined,
      undefined,
      undefined,
      coldApiExportsService,
      workerReportsService,
    );

    const tickJob = createMockBullJob('tick-1', QUEUES.SYSTEM_EVENTS, 'system.maintenance.tick', {
      now: '2026-10-02T00:00:00.000Z',
    });
    const tickRes = (await sysProcessor.process(tickJob)) as {
      triggeredReportSchedulesCount: number;
      triggeredReportSchedules: ReadonlyArray<{ downloadUrl: string | null }>;
      purgedExportArtifactsCount: number;
    };
    expect(tickRes.triggeredReportSchedulesCount).toBe(1);
    const reportUrl = tickRes.triggeredReportSchedules[0]?.downloadUrl ?? '';
    const reportToken = reportUrl.split('/').pop()!;

    // Cold API instance (completely empty RAM) downloads the scheduled report via token from DB!
    const coldApiReportRegistry = new ReportRegistryService(coldApiExportRegistry);
    const coldApiReportsService = new ReportsService(
      mockScheduleRepo,
      mockReportHistoryRepo,
      coldApiReportRegistry,
      coldApiExportRegistry,
      coldApiExportsService,
    );
    const downloadedReport = await coldApiReportsService.downloadTemporaryReport(reportToken);
    expect(downloadedReport.csvContent).toContain('mfa_enabled,5');

    // Maintenance tick in the far future purges expired DB exports via ExportsService!
    const futureTickJob = createMockBullJob(
      'tick-2',
      QUEUES.SYSTEM_EVENTS,
      'system.maintenance.tick',
      { now: '2099-01-01T00:00:00.000Z' },
    );
    await sysProcessor.process(futureTickJob);
    expect(dbMarkedExpiredCount).toBeGreaterThanOrEqual(2);
  });

  it('keeps the RAM history moving after the first chunk and hands the requesting actor to the import', async () => {
    const savedRow = { id: 500 } as ImportHistoryEntity;
    const importRepo = {
      findByJobId: async () => (savedRow.jobId ? savedRow : null),
      saveEntity: async (patch: Partial<ImportHistoryEntity>) =>
        Object.assign(savedRow, patch, { id: 500 }),
    } as unknown as ImportHistoryRepository;
    const registry = new ImportRegistryService();
    const receivedActors: unknown[] = [];
    registry.registerWorkerExecutor({
      profileCode: 'users',
      module: 'users',
      topic: 'users.import',
      parseImportRows: (input) => (input.items ?? []) as unknown[],
      executeChunkImport: async (input) => {
        receivedActors.push(input.actor);
        return {
          importedCount: input.items?.length ?? 0,
          skippedCount: 0,
          failedCount: 0,
          errors: [],
        };
      },
    });
    const history = registry.startImportHistory({
      profileCode: 'users',
      module: 'users',
      format: 'json',
      duplicateStrategy: 'SKIP',
      totalRows: 3,
      jobId: 'imp-shared-ram',
      status: 'QUEUED',
    });
    const processor = new HeavyJobProcessor(
      config,
      metrics,
      undefined,
      undefined,
      undefined,
      undefined,
      undefined,
      undefined,
      registry,
      undefined,
      undefined,
      undefined,
      new ImportsService(importRepo, registry),
    );
    const actor = { id: 22, roles: ['staff'], permissions: [], organizationUnitIds: [20] };

    await processor.process(
      createMockBullJob('imp-shared-ram', QUEUES.SYSTEM_HEAVY, 'users.import', {
        operation: 'import',
        profileCode: 'users',
        historyId: history.id,
        chunkSize: 1,
        items: [{ username: 'u1' }, { username: 'u2' }, { username: 'u3' }],
        actorId: actor.id,
        actor,
      }),
    );

    expect(registry.getHistoryById(500)).toMatchObject({ status: 'COMPLETED', processedRows: 3 });
    expect(savedRow).toMatchObject({ status: 'COMPLETED', processedRows: 3 });
    expect(receivedActors).toEqual([actor, actor, actor]);
  });

  it('P1-5: CustomFields persists values via registry hook and runs indexed SQL filter on custom_field_values', async () => {
    const cfRegistry = new CustomFieldRegistryService();
    cfRegistry.registerExtensibleEntity({
      code: 'users.user',
      module: 'users',
      entityType: 'user',
      name: 'Users',
    });
    cfRegistry.createFieldDefinition({
      entityCode: 'users.user',
      fieldKey: 'cost_center',
      name: 'Cost Center',
      dataType: CUSTOM_FIELD_DATA_TYPE.TEXT,
      isIndexed: true,
      status: CUSTOM_FIELD_STATUS.ACTIVE,
    });
    cfRegistry.createFieldDefinition({
      entityCode: 'users.user',
      fieldKey: 'internal_note',
      name: 'Internal Note',
      dataType: CUSTOM_FIELD_DATA_TYPE.TEXT,
      isIndexed: false,
      status: CUSTOM_FIELD_STATUS.ACTIVE,
    });

    const persistedRows: Array<Record<string, unknown>> = [];
    const sqlFilterCalls: Array<{ entityCode: string; conditions: readonly unknown[] }> = [];
    const mockValueRepo = {
      isDbAvailable: () => true,
      upsertValue: async (payload: Record<string, unknown>) => {
        persistedRows.push(payload);
        return payload;
      },
      findByEntityAndRecord: async () => [],
      findByEntityAndRecords: async () => [],
      filterRecordIdsByIndexedConditions: async (
        entityCode: string,
        conditions: readonly unknown[],
      ) => {
        sqlFilterCalls.push({ entityCode, conditions });
        return ['101', '202'];
      },
    } as unknown as CustomFieldValueRepository;

    const cfService = new CustomFieldsService(
      cfRegistry,
      new SettingRegistryService(),
      new FieldEncryptionService(config),
      undefined,
      undefined,
      mockValueRepo,
    );

    // Users/Organizations write-through via setRecordCustomFieldsAndPersist hits DB repo!
    await cfRegistry.setRecordCustomFieldsAndPersist({
      entityCode: 'users.user',
      recordId: 101,
      values: { cost_center: 'CC-HN-01' },
      mode: 'update',
      actor: { id: 1, bypassPermissionCheck: true },
    });
    expect(persistedRows).toHaveLength(1);
    expect(persistedRows[0]).toMatchObject({
      entityCode: 'users.user',
      recordId: '101',
      fieldKey: 'cost_center',
      valueText: 'CC-HN-01',
    });

    // Indexed filter calls SQL repository directly!
    const filterRes = await cfService.filterRecordsEndpoint(
      {
        entityCode: 'users.user',
        filters: [{ fieldKey: 'cost_center', operator: 'eq', value: 'CC-HN-01' }],
      },
      { id: 1, bypassPermissionCheck: true },
    );
    expect(sqlFilterCalls).toHaveLength(1);
    expect(filterRes.matchedRecordIds).toEqual(['101', '202']);

    // Non-indexed field is still strictly rejected before hitting SQL!
    await expect(
      cfService.filterRecordsEndpoint(
        {
          entityCode: 'users.user',
          filters: [{ fieldKey: 'internal_note', operator: 'eq', value: 'secret' }],
        },
        { id: 1, bypassPermissionCheck: true },
      ),
    ).rejects.toThrow();
  });

  it('P1-6: MenusService reads Redis L2 cache on cold instance and broadcasts/handles cross-instance pub/sub invalidation', async () => {
    const l2Store = new Map<string, unknown>();
    let prefixDeletedCount = 0;
    const mockCacheProvider = {
      get: async <T>(key: string) => (l2Store.has(key) ? (l2Store.get(key) as T) : null),
      set: async (key: string, val: unknown) => {
        l2Store.set(key, val);
      },
      delete: async (key: string) => {
        l2Store.delete(key);
      },
      deleteByPrefix: async (prefix: string) => {
        let count = 0;
        for (const k of [...l2Store.keys()]) {
          if (k.startsWith(prefix)) {
            l2Store.delete(k);
            count += 1;
          }
        }
        prefixDeletedCount += count;
        return count;
      },
    } as unknown as BaseCacheProvider;

    const subscribers = new Map<string, Set<() => Promise<void> | void>>();
    const mockInvalidation = {
      subscribe: (topic: string, handler: () => Promise<void> | void) => {
        const set = subscribers.get(topic) ?? new Set();
        set.add(handler);
        subscribers.set(topic, set);
        return () => set.delete(handler);
      },
      publish: async (topic: string) => {
        const set = subscribers.get(topic);
        if (set) {
          for (const fn of set) {
            await fn();
          }
        }
        return true;
      },
    } as unknown as CacheInvalidationService;

    const reg1 = new MenuRegistryService();
    reg1.registerMenu({
      id: 1,
      code: 'DASHBOARD',
      module: 'core',
      name: 'Dashboard',
      status: MENU_STATUS.ACTIVE,
      type: MENU_TYPE.ITEM,
      link: '/dashboard',
      linkApi: null,
      parent: null,
      numOrder: 1,
      icon: null,
      key: 'dashboard.read',
      position: MENU_POSITION.SIDEBAR,
    });
    const service1 = new MenusService(null, reg1, null, mockCacheProvider, mockInvalidation);

    // Instance 1 builds tree -> writes L2 cache
    const res1 = await service1.getAuthorizedMenuTree({
      position: MENU_POSITION.SIDEBAR,
      permissions: ['dashboard.read'],
    });
    expect(res1.fromCache).toBe(false);
    expect(res1.totalNodes).toBe(1);
    expect(l2Store.size).toBe(1);

    // Cold instance 2 (empty L1 treeCache) reads L2 cache directly -> fromCache === true!
    const reg2 = new MenuRegistryService();
    reg2.registerMenu({
      id: 1,
      code: 'DASHBOARD',
      module: 'core',
      name: 'Dashboard',
      status: MENU_STATUS.ACTIVE,
      type: MENU_TYPE.ITEM,
      link: '/dashboard',
      linkApi: null,
      parent: null,
      numOrder: 1,
      icon: null,
      key: 'dashboard.read',
      position: MENU_POSITION.SIDEBAR,
    });
    const service2 = new MenusService(null, reg2, null, mockCacheProvider, mockInvalidation);
    const res2 = await service2.getAuthorizedMenuTree({
      position: MENU_POSITION.SIDEBAR,
      permissions: ['dashboard.read'],
    });
    expect(res2.fromCache).toBe(true);
    expect(res2.totalNodes).toBe(1);

    // Invalidation on instance 1 clears L2 by prefix AND invalidates instance 2 L1 via pub/sub!
    const versionBefore = reg2.getCacheVersion();
    await service1.invalidateCache();
    expect(prefixDeletedCount).toBeGreaterThanOrEqual(1);
    expect(l2Store.size).toBe(0);
    expect(reg2.getCacheVersion()).toBeGreaterThan(versionBefore);
  });

  it('registers SequencesModule in every Worker module list so codes come from the DB counter, not RAM', async () => {
    expect(await WORKER_FEATURE_MODULE_LOADERS['sequences']?.()).toBe(SequencesModule);
    expect(Reflect.getMetadata('imports', WorkerModule)).toContain(SequencesModule);
  });

  it('P1-7: ProviderRegistryModule is registered in Worker runtime, syncs cross-instance via pub/sub, and retryDueDeliveries respects paused providers', async () => {
    expect(await WORKER_FEATURE_MODULE_LOADERS['provider-registry']?.()).toBe(
      ProviderRegistryModule,
    );

    // Cross-instance pub/sub snapshot sync between API and Worker ProviderEntriesService
    const subscribers = new Map<string, Set<() => Promise<void> | void>>();
    const mockInvalidation = {
      subscribe: (topic: string, handler: () => Promise<void> | void) => {
        const set = subscribers.get(topic) ?? new Set();
        set.add(handler);
        subscribers.set(topic, set);
        return () => set.delete(handler);
      },
      publish: async (topic: string) => {
        const set = subscribers.get(topic);
        if (set) {
          for (const fn of set) {
            await fn();
          }
        }
        return true;
      },
    } as unknown as CacheInvalidationService;

    let workerSyncCalls = 0;
    const workerEntriesService = new ProviderEntriesService(
      {
        listAll: async () => {
          workerSyncCalls += 1;
          return [];
        },
      } as never,
      { listAll: async () => [] } as never,
      {} as never,
      new ProviderRegistryService(),
      new SettingRegistryService(),
      undefined,
      undefined,
      mockInvalidation,
    );
    const apiEntriesService = new ProviderEntriesService(
      { listAll: async () => [] } as never,
      { listAll: async () => [] } as never,
      {} as never,
      new ProviderRegistryService(),
      new SettingRegistryService(),
      undefined,
      undefined,
      mockInvalidation,
    );
    await apiEntriesService.afterEntryMutated();
    expect(workerSyncCalls).toBeGreaterThanOrEqual(1);
    workerEntriesService.onModuleDestroy();
    apiEntriesService.onModuleDestroy();

    // retryDueDeliveries must skip paused provider when fallback disallowed, and reroute when fallback allowed
    const providerRegistry = new ProviderRegistryService();
    providerRegistry.setPolicyProvider(() => ({
      fallbackEnabled: false,
      fallbackAllowedTypes: [],
      fallbackOnPaused: false,
      fallbackOnDown: false,
      fallbackOnDegraded: false,
      unitRoutingEnabled: true,
    }));
    providerRegistry.replaceSnapshot(
      [
        {
          id: 1,
          providerType: PROVIDER_TYPE.EMAIL,
          providerCode: 'SMTP_PRIMARY',
          driverCode: 'smtp',
          displayName: 'Primary SMTP',
          domainRefCode: 'SMTP_PRIMARY',
          httpServiceName: null,
          role: PROVIDER_ROLE.PRIMARY,
          isPrimary: true,
          priority: 1,
          fallbackAllowed: true,
          status: PROVIDER_STATUS.PAUSED,
          statusName: 'PAUSED',
          pausedAt: new Date().toISOString(),
          pausedReason: 'Maintenance pause',
          secretRef: null,
          hasEncryptedSecrets: false,
          config: {},
          healthStatus: PROVIDER_HEALTH_STATUS.HEALTHY,
          healthStatusName: 'HEALTHY',
          lastHealthCheckAt: null,
          lastHealthLatencyMs: null,
          lastHealthErrorCode: null,
        },
        {
          id: 2,
          providerType: PROVIDER_TYPE.EMAIL,
          providerCode: 'SES_BACKUP',
          driverCode: 'ses',
          displayName: 'Backup SES',
          domainRefCode: 'SES_BACKUP',
          httpServiceName: null,
          role: PROVIDER_ROLE.FALLBACK,
          isPrimary: false,
          priority: 2,
          fallbackAllowed: true,
          status: PROVIDER_STATUS.ACTIVE,
          statusName: 'ACTIVE',
          pausedAt: null,
          pausedReason: null,
          secretRef: null,
          hasEncryptedSecrets: false,
          config: {},
          healthStatus: PROVIDER_HEALTH_STATUS.HEALTHY,
          healthStatusName: 'HEALTHY',
          lastHealthCheckAt: null,
          lastHealthLatencyMs: null,
          lastHealthErrorCode: null,
        },
      ],
      [],
    );

    const sentProviders: string[] = [];
    const adapterRegistry = new NotificationChannelAdapterRegistry();
    adapterRegistry.registerAdapter(NOTIFICATION_CHANNEL.EMAIL, {
      channel: NOTIFICATION_CHANNEL.EMAIL,
      async send(req) {
        sentProviders.push(req.providerCode);
        return {
          success: true,
          status: 'DELIVERED',
          providerCode: req.providerCode,
          providerMessageId: `ok_${req.providerCode}`,
          errorType: NOTIFICATION_ERROR_TYPE.NONE,
          errorCode: null,
          errorMessage: null,
          shouldSuppressDestination: false,
        };
      },
    });

    const queuedDelivery = {
      id: 901,
      notificationId: 10,
      recipientId: 1,
      recipientUserId: 1,
      organizationUnitId: null,
      channel: NOTIFICATION_CHANNEL.EMAIL,
      providerCode: 'SMTP_PRIMARY',
      destination: 'ops@core.vn',
      renderedSubject: 'Retry Test',
      renderedBody: 'Body',
      idempotencyKey: 'retry-901',
      status: NOTIFICATION_DELIVERY_STATUS.QUEUED,
      attemptCount: 1,
      maxAttempts: 3,
      nextRetryAt: new Date(Date.now() - 10_000),
      currency: 'VND',
      segmentsCount: 1,
      estimatedCost: '0.0000',
    } as unknown as NotificationDeliveryEntity;

    const mockChannelsRepo = {
      findDueRetryDeliveries: async () => [queuedDelivery],
      holdForRetry: async () => true,
      saveEntity: async (e: NotificationDeliveryEntity) => e,
      recordQuotaDelta: async () => undefined,
    };
    const deliveryService = buildNotificationDelivery({
      channelsRepo: mockChannelsRepo as never,
      adapterRegistry,
      mapper: {
        toDeliveryItemView: (e: NotificationDeliveryEntity) => ({
          id: Number(e.id),
          status: Number(e.status),
          providerCode: e.providerCode,
        }),
      } as never,
      providerRegistry,
    });

    // 1. Paused primary + fallback disabled -> skipped cleanly, ZERO adapter sends!
    const resPaused = await deliveryService.retryDueDeliveries(new Date());
    expect(resPaused.retriedCount).toBe(0);
    expect(sentProviders).toHaveLength(0);

    // 2. Enable fallback on paused -> reroutes retry to SES_BACKUP!
    providerRegistry.setPolicyProvider(() => ({
      fallbackEnabled: true,
      fallbackAllowedTypes: [PROVIDER_TYPE.EMAIL],
      fallbackOnPaused: true,
      fallbackOnDown: true,
      fallbackOnDegraded: false,
      unitRoutingEnabled: true,
    }));
    const resFallback = await deliveryService.retryDueDeliveries(new Date());
    expect(resFallback.retriedCount).toBe(1);
    expect(resFallback.succeededCount).toBe(1);
    expect(sentProviders).toEqual(['SES_BACKUP']);
  });
});

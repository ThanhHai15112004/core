import { describe, expect, it, jest } from '@jest/globals';
import type { CoreConfigService } from '@packages/config/index.js';
import type {
  DatabaseConnectionService,
  DatabaseMonitoringService,
  DatabaseOperationsService,
  TransactionManager,
} from '@packages/database/index.js';
import { CoreI18nService, LocaleContext } from '@packages/i18n/index.js';
import {
  DomainEventBusService,
  SequenceRegistryService,
  SettingRegistryService,
} from '@packages/kernel/index.js';
import type { BaseStorageProvider } from '@packages/storage/index.js';
import type { BackupPolicyRepository } from '@modules/backup-ops/repositories/backup-policy.repository.js';
import type { BackupRecordRepository } from '@modules/backup-ops/repositories/backup-record.repository.js';
import type { BackupAlertService } from '@modules/backup-ops/services/backup-alert.service.js';
import { BackupOrchestratorService } from '@modules/backup-ops/services/backup-orchestrator.service.js';
import type { BackupRestoreDrillService } from '@modules/backup-ops/services/backup-restore-drill.service.js';
import type { DatabaseBackupEngineService } from '@modules/backup-ops/services/database-backup-engine.service.js';
import type { StorageBackupService } from '@modules/backup-ops/services/storage-backup.service.js';
import type { DatabaseMetricsService } from '@modules/database-ops/services/database-metrics.service.js';
import { DatabaseOpsService } from '@modules/database-ops/services/database-ops.service.js';
import type { DatabaseStoreService } from '@modules/database-ops/services/database-store.service.js';
import type { DrDrillRepository } from '@modules/dr-ops/repositories/dr-drill.repository.js';
import type { DrProfileRepository } from '@modules/dr-ops/repositories/dr-profile.repository.js';
import type { DrReconciliationReportRepository } from '@modules/dr-ops/repositories/dr-reconciliation-report.repository.js';
import type { DrSwitchExecutionRepository } from '@modules/dr-ops/repositories/dr-switch-execution.repository.js';
import type { DrSyncRunRepository } from '@modules/dr-ops/repositories/dr-sync-run.repository.js';
import type { DrAlertService } from '@modules/dr-ops/services/dr-alert.service.js';
import { DrProfileService } from '@modules/dr-ops/services/dr-profile.service.js';
import type { IncidentPostmortemRepository } from '@modules/incidents-ops/repositories/incident-postmortem.repository.js';
import type { IncidentRunbookRepository } from '@modules/incidents-ops/repositories/incident-runbook.repository.js';
import type { IncidentRepository } from '@modules/incidents-ops/repositories/incident.repository.js';
import type { SiemDispatchLogRepository } from '@modules/incidents-ops/repositories/siem-dispatch-log.repository.js';
import type { IncidentGovernanceService } from '@modules/incidents-ops/services/incident-governance.service.js';
import { IncidentLifecycleService } from '@modules/incidents-ops/services/incident-lifecycle.service.js';
import {
  ModuleOwnershipService,
  PilotFeedbackService,
  ProjectFleetService,
  ReleaseReadinessService,
  VersionCatalogService,
} from '@modules/system-ops/index.js';
import type { CorePilotFeedbackRepository } from '@modules/system-ops/repositories/core-pilot-feedback.repository.js';
import type { CoreProjectVersionRepository } from '@modules/system-ops/repositories/core-project-version.repository.js';

describe('Ops Services Caching & Mutation Invalidation', () => {
  it('BackupOrchestratorService caches getOverview() and invalidates on policy/action mutations', async () => {
    const config = {
      backup: {
        enabled: true,
        encryptionKey: '0123456789abcdef',
        encryptionEnabled: true,
        restoreExecutionEnabled: false,
      },
    } as unknown as CoreConfigService;
    const storage = { driverName: 'local' } as unknown as BaseStorageProvider;
    const policyRepo = {
      listAll: jest.fn(async () => []),
      findByCodeSafe: jest.fn(async () => null),
      saveEntity: jest.fn(async (input: Record<string, unknown>) => ({
        id: 1,
        ...input,
        createdAt: new Date(),
        updatedAt: new Date(),
      })),
    } as unknown as BackupPolicyRepository;
    const recordRepo = {
      getStatsSnapshot: jest.fn(async () => ({
        totalRecords: 0,
        successfulRecords: 0,
        failedRecords24h: 0,
        totalStoredBytes: 0,
        drillTotalCount: 0,
        drillPassedCount: 0,
      })),
      findLatestByTarget: jest.fn(async () => null),
    } as unknown as BackupRecordRepository;
    const storageBackup = {
      getVersioningStatus: jest.fn(async () => ({
        driver: 'local',
        supported: false,
        status: 'unsupported',
        bucket: null,
      })),
    } as unknown as StorageBackupService;

    const service = new BackupOrchestratorService(
      config,
      storage,
      policyRepo,
      recordRepo,
      {} as DatabaseBackupEngineService,
      storageBackup,
      {} as BackupRestoreDrillService,
      {} as BackupAlertService,
      undefined,
      undefined,
      new DomainEventBusService(),
    );

    await service.getOverview();
    await service.getOverview();
    expect(policyRepo.listAll).toHaveBeenCalledTimes(1);

    await service.createPolicy({
      code: 'DB_DAILY',
      name: 'DB Daily',
      targetType: 'DATABASE',
      scheduleCron: '0 2 * * *',
      timezone: 'UTC',
      isEnabled: true,
      encryptionEnabled: true,
      compressionEnabled: true,
      retentionDays: 7,
      maxKeepCount: 10,
      autoVerifyDrill: false,
      alertOnFailure: true,
      staleThresholdHours: 24,
      storagePrefix: 'backups',
    });

    await service.getOverview();
    expect(policyRepo.listAll).toHaveBeenCalledTimes(2);
  });

  it('DrProfileService caches getOverview() and invalidates on updateProfile() and invalidateOverviewCache()', async () => {
    const config = {
      dr: {
        enabled: true,
        liveSwitchEnabled: false,
        topologyMode: 'WARM_STANDBY',
        rpoTargetSeconds: 900,
        rtoTargetSeconds: 1800,
        primarySite: { code: 'p', name: 'Primary', region: 'ap-1', endpoint: '' },
        drSite: { code: 'd', name: 'DR', region: 'ap-2', endpoint: '' },
        syncCron: '*/15 * * * *',
        drillIntervalDays: 30,
        storage: { driver: 'local', localPath: '/tmp/dr' },
        db: { host: '' },
      },
      database: { readReplicas: [] },
    } as unknown as CoreConfigService;

    const profileEntity = {
      id: 1,
      code: 'DEFAULT',
      name: 'Default DR',
      isEnabled: true,
      topologyMode: 'WARM_STANDBY',
      rpoTargetSeconds: 900,
      rtoTargetSeconds: 1800,
      primarySiteCode: 'p',
      primarySiteName: 'Primary',
      primaryRegion: 'ap-1',
      primaryEndpoint: null,
      drSiteCode: 'd',
      drSiteName: 'DR',
      drRegion: 'ap-2',
      drEndpoint: null,
      activeSite: 'PRIMARY',
      operationalState: 'NORMAL',
      syncCron: '*/15 * * * *',
      drillIntervalDays: 30,
      lastSyncAt: null,
      lastRpoSeconds: null,
      lastDrillAt: null,
      lastRtoSeconds: null,
      nextDrillDueAt: new Date(Date.now() + 86_400_000),
      optionsJson: null,
      version: 1,
      createdAt: new Date(),
      updatedAt: new Date(),
      deletedAt: null,
    };

    const profileRepo = {
      findByCodeSafe: jest.fn(async () => profileEntity),
      isDatabaseReady: () => true,
      saveEntity: jest.fn(async (e: typeof profileEntity) => e),
    } as unknown as DrProfileRepository;
    const syncRepo = { findLatest: jest.fn(async () => null) } as unknown as DrSyncRunRepository;
    const reconcileRepo = {
      findLatest: jest.fn(async () => null),
    } as unknown as DrReconciliationReportRepository;
    const drillRepo = { findLatest: jest.fn(async () => null) } as unknown as DrDrillRepository;
    const switchRepo = {
      findActiveInProgress: jest.fn(async () => null),
    } as unknown as DrSwitchExecutionRepository;
    const alertService = {
      publishEvent: jest.fn(async () => undefined),
    } as unknown as DrAlertService;

    const service = new DrProfileService(
      config,
      profileRepo,
      syncRepo,
      switchRepo,
      reconcileRepo,
      drillRepo,
      alertService,
    );

    await service.getOverview();
    await service.getOverview();
    expect(syncRepo.findLatest).toHaveBeenCalledTimes(1);

    await service.updateProfile({ rpoTargetSeconds: 600 });
    await service.getOverview();
    expect(syncRepo.findLatest).toHaveBeenCalledTimes(2);

    service.invalidateOverviewCache();
    await service.getOverview();
    expect(syncRepo.findLatest).toHaveBeenCalledTimes(3);
  });

  it('IncidentLifecycleService caches getOverview() and invalidates on ingestAlert()', async () => {
    const settingRegistry = new SettingRegistryService();
    const sequenceRegistry = new SequenceRegistryService();
    const eventBus = new DomainEventBusService();

    const incidentRepo = {
      getStatsSnapshot: jest.fn(async () => ({
        openTotal: 1,
        openBySeverity: { P1: 0, P2: 1, P3: 0, P4: 0 },
        acknowledgedTotal: 0,
        mitigatedTotal: 0,
        resolvedLast24h: 0,
        slaBreachedCount: 0,
        repeatedSuppressed24h: 0,
        avgMttrSeconds24h: null,
      })),
      findActiveByFingerprint: jest.fn(async () => null),
      saveEntity: jest.fn(async (entity: Record<string, unknown>) => ({
        id: 1,
        ...entity,
        createdAt: new Date(),
        updatedAt: new Date(),
      })),
    } as unknown as IncidentRepository;
    const siemLogRepo = {
      countLast24h: jest.fn(async () => ({ sent: 0, failed: 0 })),
    } as unknown as SiemDispatchLogRepository;
    const governanceService = {
      resolveAlertRouting: jest.fn(async () => ({
        ownerUserId: 1,
        backupOwnerUserId: null,
        runbookId: null,
        severity: 'P2',
        responseSlaMinutes: 30,
      })),
    } as unknown as IncidentGovernanceService;
    const txManager = {
      runInTransaction: async <T>(fn: () => Promise<T>) => fn(),
    } as unknown as TransactionManager;

    const service = new IncidentLifecycleService(
      incidentRepo,
      {} as IncidentPostmortemRepository,
      {} as IncidentRunbookRepository,
      siemLogRepo,
      governanceService,
      txManager,
      undefined,
      settingRegistry,
      sequenceRegistry,
      eventBus,
    );

    await service.getOverview();
    await service.getOverview();
    expect(incidentRepo.getStatsSnapshot).toHaveBeenCalledTimes(1);

    await service.ingestAlert({
      source: 'MANUAL',
      alertCode: 'HIGH_ERROR_RATE',
      title: 'Spike 5xx',
    });

    await service.getOverview();
    expect(incidentRepo.getStatsSnapshot).toHaveBeenCalledTimes(2);
  });

  it('DatabaseOpsService caches getOverview() per locale + range and invalidates on sessionAction()', async () => {
    const snapshotCalls = jest.fn(async () => undefined);
    const connection = {
      driver: 'postgres',
      getStatus: () => ({
        state: 'connected',
        lastPingMs: 2,
        lastSuccessAt: new Date().toISOString(),
        lastError: null,
      }),
      connected: () => undefined,
      hasReadReplica: () => false,
    } as unknown as DatabaseConnectionService;
    const monitoring = {
      provider: {
        capabilities: [],
        serverInfo: async () => ({ version: '16.0' }),
        sessions: async () => [],
        transactions: async () => [],
        lockWaits: async () => [],
        tables: async () => [],
        storage: async () => ({ totalBytes: 0 }),
      },
      batch: async (
        fn: (
          part: (name: string, cb: (ctx: unknown) => Promise<unknown>) => Promise<unknown>,
        ) => Promise<unknown>,
      ) => {
        await snapshotCalls();
        return fn(async (_name, cb) => ({ available: true, data: await cb({}) }));
      },
      section: async (_cap: string, cb: (ctx: unknown) => Promise<unknown>) => ({
        available: true,
        data: await cb({}),
      }),
    } as unknown as DatabaseMonitoringService;
    const operations = {
      sessionAction: jest.fn(async () => undefined),
      testConnection: jest.fn(async () => ({ ok: true, latencyMs: 1 })),
    } as unknown as DatabaseOperationsService;
    const metrics = {
      stats: jest.fn(async () => ({
        queries: 10,
        queriesPerSec: 1,
        avgMs: 2,
        failed: 0,
        errorRatePercent: 0,
        poolPeak: 1,
      })),
    } as unknown as DatabaseMetricsService;
    const store = {
      events: jest.fn(async () => []),
      activeAlerts: jest.fn(async () => new Map()),
      connections: jest.fn(async () => new Map()),
      storageSnapshots: jest.fn(async () => []),
      errors: jest.fn(async () => []),
      isAvailable: () => false,
      tableIo: jest.fn(async () => new Map()),
    } as unknown as DatabaseStoreService;
    const config = {
      app: { env: 'test' },
      database: {
        database: 'core_test',
        maxConnections: 10,
        readReplicas: [],
        slowQueryMs: 500,
        longTransactionSec: 30,
        actionsEnabled: true,
        storageLimitGb: 0,
      },
    } as unknown as CoreConfigService;

    const service = new DatabaseOpsService(
      connection,
      monitoring,
      operations,
      metrics,
      store,
      config,
      new CoreI18nService(),
    );

    await LocaleContext.run('vi', () => service.getOverview('1h'));
    await LocaleContext.run('vi', () => service.getOverview('1h'));
    expect(snapshotCalls).toHaveBeenCalledTimes(1);

    // Different locale or different range uses distinct cache key
    await LocaleContext.run('en', () => service.getOverview('1h'));
    expect(snapshotCalls).toHaveBeenCalledTimes(2);

    await LocaleContext.run('vi', () => service.getOverview('15m'));
    expect(snapshotCalls).toHaveBeenCalledTimes(3);

    // Mutation clears cache
    await service.sessionAction('cancel', '123');
    await LocaleContext.run('vi', () => service.getOverview('1h'));
    expect(snapshotCalls).toHaveBeenCalledTimes(4);
  });

  it('ModuleOwnershipService, VersionCatalogService, and ReleaseReadinessService cache default reads', async () => {
    const ownership = new ModuleOwnershipService();
    const r1 = ownership.auditOwnership();
    const r2 = ownership.auditOwnership();
    expect(r2).toBe(r1);

    const catalog = new VersionCatalogService();
    const m1 = catalog.getCompatibilityMatrix();
    const m2 = catalog.getCompatibilityMatrix();
    expect(m2).toBe(m1);

    const fleet = new ProjectFleetService(catalog, {
      isDatabaseReady: () => false,
      findByProjectCodeSafe: async () => null,
      saveSafe: async () => null,
      listAllSafe: async () => [],
    } as unknown as CoreProjectVersionRepository);
    const feedback = new PilotFeedbackService({
      isDatabaseReady: () => false,
      findByCodeOrIdSafe: async () => null,
      saveSafe: async () => null,
      listAllSafe: async () => [],
    } as unknown as CorePilotFeedbackRepository);
    const readiness = new ReleaseReadinessService(catalog, ownership, fleet, feedback);

    const rep1 = await readiness.evaluateCoreV1Readiness();
    const rep2 = await readiness.evaluateCoreV1Readiness();
    expect(rep2).toBe(rep1);

    // Feedback mutation bumps version -> fresh evaluation
    await feedback.submitFeedback({
      projectCode: 'pilot-a',
      moduleName: 'users',
      severity: 'blocker',
      category: 'bug',
      reporter: 'qa',
      title: 'Blocker issue',
    });
    const rep3 = await readiness.evaluateCoreV1Readiness();
    expect(rep3).not.toBe(rep1);
    expect(rep3.readyForStable).toBe(false);
  });
});

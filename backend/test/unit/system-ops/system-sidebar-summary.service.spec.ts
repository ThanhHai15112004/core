import { describe, expect, it, jest } from '@jest/globals';
import { PackageStatus, defaultModuleStateRegistry } from '@packages/kernel/index.js';
import type { SecretRegistryService } from '@packages/security/index.js';
import type { BackupOrchestratorService } from '@modules/backup-ops/index.js';
import type { DrOrchestratorService } from '@modules/dr-ops/index.js';
import type { HttpClientOpsService } from '@modules/http-client-ops/index.js';
import type { IncidentLifecycleService } from '@modules/incidents-ops/index.js';
import type { JobsOpsService } from '@modules/jobs-ops/index.js';
import type { LogsOpsService } from '@modules/logs-ops/index.js';
import type { MessagingOpsService } from '@modules/messaging-ops/index.js';
import type { MetricsOpsService } from '@modules/metrics-ops/index.js';
import type { SchedulerOpsService } from '@modules/scheduler-ops/index.js';
import type { TrafficService } from '@modules/traffic/index.js';
import type { WorkerOpsService } from '@modules/worker-ops/index.js';
import type { PackageRegistryService } from '@modules/system-ops/services/package-registry.service.js';
import type { UpgradeOrchestratorService } from '@modules/system-ops/services/upgrade-orchestrator.service.js';
import { SystemSidebarSummaryService } from '@modules/system-ops/services/system-sidebar-summary.service.js';

function buildFullMocks() {
  const packageRegistry = {
    getAllSummaries: jest.fn(async () => [
      { statusReport: { status: PackageStatus.HEALTHY } },
      { statusReport: { status: PackageStatus.WARNING } },
      { statusReport: { status: PackageStatus.ERROR } },
    ]),
  };
  const secretRegistry = {
    listSecrets: jest.fn(async () => [
      { key: 'JWT_SECRET', present: true },
      { key: 'S3_KEY', present: false },
      { key: 'SMTP_PASS', present: false },
    ]),
  };
  const upgradeOrchestrator = {
    checkUpdates: jest.fn(async () => ({
      upgradableCount: 4,
      securityUpdateCount: 1,
    })),
  };
  const trafficService = {
    getSummary: jest.fn(async () => ({
      stats: { errorRatePercent: 2.35 },
      settings: { errorRateWarnPercent: 1, errorRateCritPercent: 5 },
    })),
    getInsights: jest.fn(async () => ({
      problems: [{ severity: 'warning' }, { severity: 'critical' }],
    })),
  };
  const metricsOps = {
    getOverview: jest.fn(async () => ({
      activeAlerts: { total: 5, critical: 1, warning: 3, info: 1 },
    })),
  };
  const incidentLifecycle = {
    getOverview: jest.fn(async () => ({
      openTotal: 4,
      openBySeverity: { P1: 1, P2: 1, P3: 2, P4: 0 },
      slaBreachedCount: 1,
    })),
  };
  const backupOrchestrator = {
    getOverview: jest.fn(async () => ({
      healthStatus: 'warning' as const,
      failedRecords24h: 2,
      latestDatabaseBackup: { status: 'FAILED' },
      latestStorageBackup: { status: 'SUCCESS' },
      stalePoliciesCount: 1,
    })),
  };
  const drOrchestrator = {
    getOverview: jest.fn(async () => ({
      effectiveEnabled: true,
      activeSwitch: { mode: 'DRY_RUN' as const },
      profile: { activeSite: 'PRIMARY' as const },
      healthStatus: 'warning',
      rpoStatus: 'BREACHED',
      rtoStatus: 'OK',
      drillOverdue: false,
    })),
  };
  const messagingOps = {
    getOverview: jest.fn(async () => ({
      health: { status: 'degraded' },
      kpis: { deadLetter: 7 },
      balance: { state: 'growing' },
    })),
    getDomainEvents: jest.fn(() => ({
      stats: { totalRequiredFailures: 2 },
    })),
  };
  const httpClientOps = {
    getOverview: jest.fn(() => ({
      status: 'warning',
      totals: {
        serviceCount: 6,
        openCircuits: 1,
        halfOpenCircuits: 2,
        activeRetryStorms: 1,
        errorRatePercent: 6.4,
      },
      retryStorm: {
        alerts: [{ active: true, severity: 'critical' }],
      },
    })),
  };
  const workerOps = {
    getOverview: jest.fn(async () => ({
      health: { status: 'degraded' },
      queues: {
        available: true,
        data: [{ status: 'no_consumer' }, { status: 'active' }],
      },
      failures: { stalled: 3 },
      kpis: { failed: 5 },
      rates: { state: 'growing' },
    })),
  };
  const schedulerOps = {
    getOverview: jest.fn(async () => ({
      health: { status: 'degraded' },
      kpis: { failedToday: 2 },
      concentration: [{ hour: 2 }],
    })),
    getMissedExecutions: jest.fn(async () => [{ id: 'm1' }, { id: 'm2' }]),
  };
  const jobsOps = {
    getOverview: jest.fn(async () => ({
      status: 'critical',
      kpis: { stalled: 2, failedNow: 9 },
      problems: [{ id: 'p1' }],
    })),
  };
  const logsOps = {
    getOverview: jest.fn(async () => ({
      status: 'degraded',
      kpis: { fatal: 1, errors: 12 },
      levelsActive: [{ runtime: 'api', level: 'DEBUG', modules: ['auth'] }],
    })),
  };

  return {
    packageRegistry,
    secretRegistry,
    upgradeOrchestrator,
    trafficService,
    metricsOps,
    incidentLifecycle,
    backupOrchestrator,
    drOrchestrator,
    messagingOps,
    httpClientOps,
    workerOps,
    schedulerOps,
    jobsOps,
    logsOps,
  };
}

type SummaryMocks = ReturnType<typeof buildFullMocks>;
type PartialSummaryMocks = {
  [K in keyof SummaryMocks]?: SummaryMocks[K] | undefined;
};

function createService(mocks: PartialSummaryMocks): SystemSidebarSummaryService {
  return new SystemSidebarSummaryService(
    mocks.packageRegistry as unknown as PackageRegistryService,
    mocks.secretRegistry as unknown as SecretRegistryService,
    mocks.upgradeOrchestrator as unknown as UpgradeOrchestratorService,
    mocks.trafficService as unknown as TrafficService,
    mocks.metricsOps as unknown as MetricsOpsService,
    mocks.incidentLifecycle as unknown as IncidentLifecycleService,
    mocks.backupOrchestrator as unknown as BackupOrchestratorService,
    mocks.drOrchestrator as unknown as DrOrchestratorService,
    mocks.messagingOps as unknown as MessagingOpsService,
    mocks.httpClientOps as unknown as HttpClientOpsService,
    mocks.workerOps as unknown as WorkerOpsService,
    mocks.schedulerOps as unknown as SchedulerOpsService,
    mocks.jobsOps as unknown as JobsOpsService,
    mocks.logsOps as unknown as LogsOpsService,
  );
}

describe('SystemSidebarSummaryService', () => {
  it('aggregates all 14 sidebar sections from ops services', async () => {
    const mocks = buildFullMocks();
    const service = createService(mocks);

    const summary = await service.getSummary();

    expect(summary.generatedAt).toBeTruthy();
    expect(summary.secrets).toEqual({ total: 3, missing: 2 });
    expect(summary.updates).toEqual({ upgradableCount: 4, securityUpdateCount: 1 });
    expect(summary.packages).toEqual({ errorCount: 1, warnCount: 1 });
    expect(summary.traffic).toEqual({
      errorRatePercent: 2.35,
      errorRateWarnPercent: 1,
      errorRateCritPercent: 5,
      problemsCount: 2,
      hasCriticalProblem: true,
    });
    expect(summary.alerts).toEqual({ total: 5, critical: 1, warning: 3, info: 1 });
    expect(summary.incidents).toEqual({ openTotal: 4, openP1P2: 2, slaBreachedCount: 1 });
    expect(summary.backups).toEqual({
      healthStatus: 'warning',
      failedRecords24h: 2,
      latestDatabaseFailed: true,
      latestStorageFailed: false,
      stalePoliciesCount: 1,
    });
    expect(summary.dr).toEqual({
      effectiveEnabled: true,
      activeSwitchMode: 'DRY_RUN',
      activeSite: 'PRIMARY',
      healthStatus: 'warning',
      rpoBreached: true,
      rtoBreached: false,
      drillOverdue: false,
    });
    expect(summary.messaging).toEqual({
      healthStatus: 'degraded',
      deadLetter: 7,
      balanceState: 'growing',
      requiredFailures: 2,
    });
    expect(summary.resilience).toEqual({
      status: 'warning',
      serviceCount: 6,
      openCircuits: 1,
      halfOpenCircuits: 2,
      activeRetryStorms: 1,
      hasCriticalStorm: true,
      errorRatePercent: 6.4,
    });
    expect(summary.workers).toEqual({
      healthStatus: 'degraded',
      noConsumerCount: 1,
      stalled: 3,
      failed: 5,
      ratesState: 'growing',
    });
    expect(summary.scheduler).toEqual({
      healthStatus: 'degraded',
      missedCount: 2,
      failedToday: 2,
      concentrationCount: 1,
    });
    expect(summary.jobs).toEqual({
      status: 'critical',
      stalled: 2,
      failedNow: 9,
      problemsCount: 1,
    });
    expect(summary.logs).toEqual({
      status: 'degraded',
      fatal: 1,
      errors: 12,
      hasDebugOverride: true,
    });
  });

  it('isolates failing and missing sources without failing the whole summary', async () => {
    const mocks = buildFullMocks();
    mocks.jobsOps.getOverview.mockRejectedValueOnce(new Error('redis down'));
    mocks.logsOps.getOverview.mockRejectedValueOnce(new Error('sink unavailable'));

    const service = createService({
      ...mocks,
      drOrchestrator: undefined,
      messagingOps: undefined,
    });

    const summary = await service.getSummary();

    expect(summary.jobs).toBeNull();
    expect(summary.logs).toBeNull();
    expect(summary.dr).toBeNull();
    expect(summary.messaging).toBeNull();
    expect(summary.secrets).toEqual({ total: 3, missing: 2 });
    expect(summary.incidents).toEqual({ openTotal: 4, openP1P2: 2, slaBreachedCount: 1 });
  });

  it('returns null for sources that exceed timeout without blocking other sections', async () => {
    const mocks = buildFullMocks();
    mocks.workerOps.getOverview.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          const timer = setTimeout(() => {
            resolve({
              health: { status: 'healthy' },
              queues: { available: false, data: [] },
              failures: { stalled: 0 },
              kpis: { failed: 0 },
              rates: { state: 'balanced' },
            });
          }, 500);
          timer.unref?.();
        }),
    );

    const service = createService(mocks);
    const summary = await service.getSummary({ timeoutMs: 20, bypassCache: true });

    expect(summary.workers).toBeNull();
    expect(summary.alerts).toEqual({ total: 5, critical: 1, warning: 3, info: 1 });
  });

  it('deduplicates inflight calls, serves short TTL cache, and refreshes after clearCache()', async () => {
    const mocks = buildFullMocks();
    const service = createService(mocks);

    const [first, second] = await Promise.all([service.getSummary(), service.getSummary()]);
    expect(first).toEqual(second);
    expect(mocks.secretRegistry.listSecrets).toHaveBeenCalledTimes(1);

    await service.getSummary();
    expect(mocks.secretRegistry.listSecrets).toHaveBeenCalledTimes(1);

    service.clearCache();
    await service.getSummary();
    expect(mocks.secretRegistry.listSecrets).toHaveBeenCalledTimes(2);
  });

  it('serves stale summary immediately during SWR window and refreshes in background', async () => {
    const mocks = buildFullMocks();
    const service = createService(mocks);

    const first = await service.getSummary();
    expect(first.secrets).toEqual({ total: 3, missing: 2 });
    expect(mocks.secretRegistry.listSecrets).toHaveBeenCalledTimes(1);

    const cacheInternal = (
      service as unknown as {
        summaryCache: {
          entries: Map<string, { value: unknown; freshUntil: number; staleUntil: number }>;
        };
      }
    ).summaryCache;
    const entry = cacheInternal.entries.get('summary')!;
    cacheInternal.entries.set('summary', {
      ...entry,
      freshUntil: Date.now() - 10,
      staleUntil: Date.now() + 30_000,
    });

    mocks.secretRegistry.listSecrets.mockResolvedValueOnce([{ key: 'JWT_SECRET', present: true }]);

    const stale = await service.getSummary();
    expect(stale.secrets).toEqual({ total: 3, missing: 2 });

    await new Promise((r) => setTimeout(r, 20));
    expect(mocks.secretRegistry.listSecrets).toHaveBeenCalledTimes(2);

    const refreshed = await service.getSummary();
    expect(refreshed.secrets).toEqual({ total: 1, missing: 0 });
  });

  it('nguồn của module đang tắt thì không được hỏi và trả null', async () => {
    const mocks = buildFullMocks();
    defaultModuleStateRegistry.setModuleRuntimeEnabled('traffic', false);
    try {
      const summary = await createService(mocks).getSummary();

      expect(summary.traffic).toBeNull();
      expect(mocks.trafficService.getSummary).not.toHaveBeenCalled();
      expect(summary.alerts).not.toBeNull();
    } finally {
      defaultModuleStateRegistry.resetForTest();
    }
  });
});

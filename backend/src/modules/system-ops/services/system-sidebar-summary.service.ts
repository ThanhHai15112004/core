import { Injectable, Optional } from '@nestjs/common';
import { PackageStatus } from '@packages/kernel/index.js';
import { SecretRegistryService } from '@packages/security/index.js';
import { BackupOrchestratorService } from '@modules/backup-ops/index.js';
import { DrOrchestratorService } from '@modules/dr-ops/index.js';
import { HttpClientOpsService } from '@modules/http-client-ops/index.js';
import { IncidentLifecycleService } from '@modules/incidents-ops/index.js';
import { JobsOpsService } from '@modules/jobs-ops/index.js';
import { LogsOpsService } from '@modules/logs-ops/index.js';
import { MessagingOpsService } from '@modules/messaging-ops/index.js';
import { MetricsOpsService } from '@modules/metrics-ops/index.js';
import { SchedulerOpsService } from '@modules/scheduler-ops/index.js';
import { TrafficService } from '@modules/traffic/index.js';
import { WorkerOpsService } from '@modules/worker-ops/index.js';
import type { SidebarSummaryResponseDto } from '../responses/sidebar-summary.response.js';
import { PackageRegistryService } from './package-registry.service.js';
import { UpgradeOrchestratorService } from './upgrade-orchestrator.service.js';

const SIDEBAR_SUMMARY_CACHE_TTL_MS = 15_000;
const SOURCE_CALL_TIMEOUT_MS = 3_000;
const TRAFFIC_DEFAULT_QUERY = { range: '15m', includeInternal: false } as const;

export interface SidebarSummaryOptions {
  timeoutMs?: number;
  bypassCache?: boolean;
}

/**
 * Tổng hợp tín hiệu cảnh báo cho toàn bộ nhóm Sidebar Monitoring trong 1 endpoint duy nhất.
 * Cô lập lỗi + timeout trên từng nguồn và giữ cache ngắn 15 giây kèm in-flight deduplication.
 */
@Injectable()
export class SystemSidebarSummaryService {
  private cached: { value: SidebarSummaryResponseDto; expiresAt: number } | null = null;
  private inflight: Promise<SidebarSummaryResponseDto> | null = null;

  constructor(
    @Optional() private readonly packageRegistry?: PackageRegistryService,
    @Optional() private readonly secretRegistry?: SecretRegistryService,
    @Optional() private readonly upgradeOrchestrator?: UpgradeOrchestratorService,
    @Optional() private readonly trafficService?: TrafficService,
    @Optional() private readonly metricsOps?: MetricsOpsService,
    @Optional() private readonly incidentLifecycle?: IncidentLifecycleService,
    @Optional() private readonly backupOrchestrator?: BackupOrchestratorService,
    @Optional() private readonly drOrchestrator?: DrOrchestratorService,
    @Optional() private readonly messagingOps?: MessagingOpsService,
    @Optional() private readonly httpClientOps?: HttpClientOpsService,
    @Optional() private readonly workerOps?: WorkerOpsService,
    @Optional() private readonly schedulerOps?: SchedulerOpsService,
    @Optional() private readonly jobsOps?: JobsOpsService,
    @Optional() private readonly logsOps?: LogsOpsService,
  ) {}

  public clearCache(): void {
    this.cached = null;
  }

  public async getSummary(options: SidebarSummaryOptions = {}): Promise<SidebarSummaryResponseDto> {
    const now = Date.now();
    if (!options.bypassCache && this.cached && this.cached.expiresAt > now) {
      return this.cached.value;
    }

    if (!options.bypassCache && this.inflight) {
      return this.inflight;
    }

    const timeoutMs = options.timeoutMs ?? SOURCE_CALL_TIMEOUT_MS;
    const task = this.collectSummary(timeoutMs).then((summary) => {
      this.cached = {
        value: summary,
        expiresAt: Date.now() + SIDEBAR_SUMMARY_CACHE_TTL_MS,
      };
      return summary;
    });

    if (!options.bypassCache) {
      this.inflight = task;
    }

    try {
      return await task;
    } finally {
      if (this.inflight === task) {
        this.inflight = null;
      }
    }
  }

  private async safeCall<T>(
    fn: (() => Promise<T> | T) | undefined,
    timeoutMs: number,
  ): Promise<T | null> {
    if (!fn) return null;

    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
      const resultPromise = Promise.resolve().then(fn);
      const timeoutPromise = new Promise<null>((resolve) => {
        timer = setTimeout(() => resolve(null), timeoutMs);
        timer.unref?.();
      });
      return await Promise.race([resultPromise, timeoutPromise]);
    } catch {
      return null;
    } finally {
      if (timer !== undefined) {
        clearTimeout(timer);
      }
    }
  }

  private async collectSummary(timeoutMs: number): Promise<SidebarSummaryResponseDto> {
    const [
      secretsList,
      updatesReport,
      packagesList,
      trafficSummary,
      trafficInsights,
      metricsOverview,
      incidentsOverview,
      backupOverview,
      drOverview,
      messagingOverview,
      domainEvents,
      httpClientOverview,
      workerOverview,
      schedulerOverview,
      schedulerMissed,
      jobsOverview,
      logsOverview,
    ] = await Promise.all([
      this.safeCall(
        this.secretRegistry ? () => this.secretRegistry!.listSecrets() : undefined,
        timeoutMs,
      ),
      this.safeCall(
        this.upgradeOrchestrator ? () => this.upgradeOrchestrator!.checkUpdates() : undefined,
        timeoutMs,
      ),
      this.safeCall(
        this.packageRegistry ? () => this.packageRegistry!.getAllSummaries() : undefined,
        timeoutMs,
      ),
      this.safeCall(
        this.trafficService ? () => this.trafficService!.getSummary(TRAFFIC_DEFAULT_QUERY) : undefined,
        timeoutMs,
      ),
      this.safeCall(
        this.trafficService
          ? () => this.trafficService!.getInsights(TRAFFIC_DEFAULT_QUERY)
          : undefined,
        timeoutMs,
      ),
      this.safeCall(
        this.metricsOps ? () => this.metricsOps!.getOverview(15) : undefined,
        timeoutMs,
      ),
      this.safeCall(
        this.incidentLifecycle ? () => this.incidentLifecycle!.getOverview() : undefined,
        timeoutMs,
      ),
      this.safeCall(
        this.backupOrchestrator ? () => this.backupOrchestrator!.getOverview() : undefined,
        timeoutMs,
      ),
      this.safeCall(
        this.drOrchestrator ? () => this.drOrchestrator!.getOverview() : undefined,
        timeoutMs,
      ),
      this.safeCall(
        this.messagingOps ? () => this.messagingOps!.getOverview('15m') : undefined,
        timeoutMs,
      ),
      this.safeCall(
        this.messagingOps ? () => this.messagingOps!.getDomainEvents() : undefined,
        timeoutMs,
      ),
      this.safeCall(
        this.httpClientOps ? () => this.httpClientOps!.getOverview() : undefined,
        timeoutMs,
      ),
      this.safeCall(
        this.workerOps
          ? async (): Promise<NonNullable<SidebarSummaryResponseDto['workers']>> => {
              if (typeof this.workerOps!.getSidebarSignal === 'function') {
                return this.workerOps!.getSidebarSignal('15m');
              }
              const overview = await this.workerOps!.getOverview('15m');
              return {
                healthStatus: overview.health.status,
                noConsumerCount: overview.queues.available
                  ? overview.queues.data.filter((q) => q.status === 'no_consumer').length
                  : 0,
                stalled: overview.failures.stalled ?? 0,
                failed: overview.kpis.failed ?? 0,
                ratesState: overview.rates.state,
              };
            }
          : undefined,
        timeoutMs,
      ),
      this.safeCall(
        this.schedulerOps ? () => this.schedulerOps!.getOverview('24h') : undefined,
        timeoutMs,
      ),
      this.safeCall(
        this.schedulerOps ? () => this.schedulerOps!.getMissedExecutions() : undefined,
        timeoutMs,
      ),
      this.safeCall(
        this.jobsOps ? () => this.jobsOps!.getOverview('15m') : undefined,
        timeoutMs,
      ),
      this.safeCall(
        this.logsOps
          ? async (): Promise<NonNullable<SidebarSummaryResponseDto['logs']>> => {
              if (typeof this.logsOps!.getSidebarSignal === 'function') {
                return this.logsOps!.getSidebarSignal('15m');
              }
              const overview = await this.logsOps!.getOverview('15m');
              return {
                status: overview.status,
                fatal: overview.kpis.fatal ?? 0,
                errors: overview.kpis.errors ?? 0,
                hasDebugOverride: overview.levelsActive.some(
                  (l) => l.level === 'DEBUG' || l.level === 'VERBOSE',
                ),
              };
            }
          : undefined,
        timeoutMs,
      ),
    ]);

    return {
      generatedAt: new Date().toISOString(),
      secrets: secretsList
        ? {
            total: secretsList.length,
            missing: secretsList.filter((s) => !s.present).length,
          }
        : null,
      updates: updatesReport
        ? {
            upgradableCount: updatesReport.upgradableCount,
            securityUpdateCount: updatesReport.securityUpdateCount,
          }
        : null,
      packages: packagesList
        ? {
            errorCount: packagesList.filter((p) => p.statusReport.status === PackageStatus.ERROR)
              .length,
            warnCount: packagesList.filter((p) => p.statusReport.status === PackageStatus.WARNING)
              .length,
          }
        : null,
      traffic:
        trafficSummary || trafficInsights
          ? {
              errorRatePercent: trafficSummary?.stats.errorRatePercent ?? null,
              errorRateWarnPercent: trafficSummary?.settings.errorRateWarnPercent ?? 0,
              errorRateCritPercent: trafficSummary?.settings.errorRateCritPercent ?? 0,
              problemsCount: trafficInsights?.problems.length ?? 0,
              hasCriticalProblem:
                trafficInsights?.problems.some((p) => p.severity === 'critical') ?? false,
            }
          : null,
      alerts: metricsOverview ? { ...metricsOverview.activeAlerts } : null,
      incidents: incidentsOverview
        ? {
            openTotal: incidentsOverview.openTotal,
            openP1P2:
              incidentsOverview.openBySeverity.P1 + incidentsOverview.openBySeverity.P2,
            slaBreachedCount: incidentsOverview.slaBreachedCount,
          }
        : null,
      backups: backupOverview
        ? {
            healthStatus: backupOverview.healthStatus,
            failedRecords24h: backupOverview.failedRecords24h,
            latestDatabaseFailed: backupOverview.latestDatabaseBackup?.status === 'FAILED',
            latestStorageFailed: backupOverview.latestStorageBackup?.status === 'FAILED',
            stalePoliciesCount: backupOverview.stalePoliciesCount,
          }
        : null,
      dr: drOverview
        ? {
            effectiveEnabled: drOverview.effectiveEnabled,
            activeSwitchMode: drOverview.activeSwitch?.mode ?? null,
            activeSite: drOverview.profile.activeSite,
            healthStatus: drOverview.healthStatus,
            rpoBreached: drOverview.rpoStatus === 'BREACHED',
            rtoBreached: drOverview.rtoStatus === 'BREACHED',
            drillOverdue: drOverview.drillOverdue,
          }
        : null,
      messaging:
        messagingOverview || domainEvents
          ? {
              healthStatus: messagingOverview?.health.status ?? 'unknown',
              deadLetter: messagingOverview?.kpis.deadLetter ?? 0,
              balanceState: messagingOverview?.balance.state ?? 'unknown',
              requiredFailures: domainEvents?.stats.totalRequiredFailures ?? 0,
            }
          : null,
      resilience: httpClientOverview
        ? {
            status: httpClientOverview.status,
            serviceCount: httpClientOverview.totals.serviceCount,
            openCircuits: httpClientOverview.totals.openCircuits,
            halfOpenCircuits: httpClientOverview.totals.halfOpenCircuits,
            activeRetryStorms: httpClientOverview.totals.activeRetryStorms,
            hasCriticalStorm: httpClientOverview.retryStorm.alerts.some(
              (a) => a.active && a.severity === 'critical',
            ),
            errorRatePercent: httpClientOverview.totals.errorRatePercent,
          }
        : null,
      workers: workerOverview ?? null,
      scheduler:
        schedulerOverview || schedulerMissed
          ? {
              healthStatus: schedulerOverview?.health.status ?? 'unknown',
              missedCount: schedulerMissed?.length ?? 0,
              failedToday: schedulerOverview?.kpis.failedToday ?? 0,
              concentrationCount: schedulerOverview?.concentration.length ?? 0,
            }
          : null,
      jobs: jobsOverview
        ? {
            status: jobsOverview.status,
            stalled: jobsOverview.kpis.stalled ?? 0,
            failedNow: jobsOverview.kpis.failedNow ?? 0,
            problemsCount: jobsOverview.problems.length,
          }
        : null,
      logs: logsOverview ?? null,
    };
  }
}

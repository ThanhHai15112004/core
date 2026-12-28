import { Injectable, Optional } from '@nestjs/common';
import {
  InMemoryTtlCache,
  PackageStatus,
  defaultModuleStateRegistry,
} from '@packages/kernel/index.js';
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
const SIDEBAR_SUMMARY_STALE_TTL_MS = 60_000;
const SOURCE_CALL_TIMEOUT_MS = 3_000;
const TRAFFIC_DEFAULT_QUERY = { range: '15m', includeInternal: false } as const;

export interface SidebarSummaryOptions {
  timeoutMs?: number;
  bypassCache?: boolean;
}

/**
 * Tổng hợp tín hiệu cảnh báo cho toàn bộ nhóm Sidebar Monitoring trong 1 endpoint duy nhất.
 * Cô lập lỗi + timeout trên từng nguồn và giữ cache ngắn 15 giây kèm SWR 60s + in-flight deduplication.
 */
@Injectable()
export class SystemSidebarSummaryService {
  private readonly summaryCache = new InMemoryTtlCache<SidebarSummaryResponseDto>({
    defaultTtlMs: SIDEBAR_SUMMARY_CACHE_TTL_MS,
    defaultStaleTtlMs: SIDEBAR_SUMMARY_STALE_TTL_MS,
  });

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

  /** Xóa cache số liệu trên thanh menu bên của trang quản trị */
  public clearCache(): void {
    this.summaryCache.clear();
  }

  /** Lấy số liệu cảnh báo cho thanh menu bên, có cache ngắn; có thể yêu cầu bỏ qua cache */
  public async getSummary(options: SidebarSummaryOptions = {}): Promise<SidebarSummaryResponseDto> {
    const timeoutMs = options.timeoutMs ?? SOURCE_CALL_TIMEOUT_MS;
    return this.summaryCache.getOrLoad('summary', () => this.collectSummary(timeoutMs), {
      bypassCache: options.bypassCache,
    });
  }

  /** Chạy một hàm lấy số liệu với giới hạn thời gian; quá giờ hoặc lỗi thì trả null, không ném lỗi */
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

  /** Như safeCall, nhưng module sở hữu nguồn đang tắt thì coi như không có nguồn (null) */
  private async callModule<T>(
    moduleName: string,
    fn: (() => Promise<T> | T) | undefined,
    timeoutMs: number,
  ): Promise<T | null> {
    if (!defaultModuleStateRegistry.isModuleEnabled(moduleName)) return null;
    return this.safeCall(fn, timeoutMs);
  }

  /** Hỏi cùng lúc mọi mục trên thanh menu bên; nguồn nào chậm hoặc lỗi thì để null */
  private async collectSummary(timeoutMs: number): Promise<SidebarSummaryResponseDto> {
    const [
      secrets,
      updates,
      packages,
      traffic,
      alerts,
      incidents,
      backups,
      dr,
      messaging,
      resilience,
      workers,
      scheduler,
      jobs,
      logs,
    ] = await Promise.all([
      this.secretsSection(timeoutMs),
      this.updatesSection(timeoutMs),
      this.packagesSection(timeoutMs),
      this.trafficSection(timeoutMs),
      this.alertsSection(timeoutMs),
      this.incidentsSection(timeoutMs),
      this.backupsSection(timeoutMs),
      this.drSection(timeoutMs),
      this.messagingSection(timeoutMs),
      this.resilienceSection(timeoutMs),
      this.workersSection(timeoutMs),
      this.schedulerSection(timeoutMs),
      this.jobsSection(timeoutMs),
      this.logsSection(timeoutMs),
    ]);

    return {
      generatedAt: new Date().toISOString(),
      secrets,
      updates,
      packages,
      traffic,
      alerts,
      incidents,
      backups,
      dr,
      messaging,
      resilience,
      workers,
      scheduler,
      jobs,
      logs,
    };
  }

  /** Mục Secrets: tổng số và số còn thiếu */
  private async secretsSection(timeoutMs: number): Promise<SidebarSummaryResponseDto['secrets']> {
    const registry = this.secretRegistry;
    const secrets = await this.safeCall(
      registry ? () => registry.listSecrets() : undefined,
      timeoutMs,
    );
    return secrets
      ? { total: secrets.length, missing: secrets.filter((s) => !s.present).length }
      : null;
  }

  /** Mục Cập nhật: số gói nâng cấp được và số bản vá bảo mật */
  private async updatesSection(timeoutMs: number): Promise<SidebarSummaryResponseDto['updates']> {
    const orchestrator = this.upgradeOrchestrator;
    const report = await this.safeCall(
      orchestrator ? () => orchestrator.checkUpdates() : undefined,
      timeoutMs,
    );
    return report
      ? {
          upgradableCount: report.upgradableCount,
          securityUpdateCount: report.securityUpdateCount,
        }
      : null;
  }

  /** Mục Packages: số gói đang lỗi và đang cảnh báo */
  private async packagesSection(timeoutMs: number): Promise<SidebarSummaryResponseDto['packages']> {
    const registry = this.packageRegistry;
    const packages = await this.safeCall(
      registry ? () => registry.getAllSummaries() : undefined,
      timeoutMs,
    );
    return packages
      ? {
          errorCount: packages.filter((p) => p.statusReport.status === PackageStatus.ERROR).length,
          warnCount: packages.filter((p) => p.statusReport.status === PackageStatus.WARNING).length,
        }
      : null;
  }

  /** Mục Traffic: tỷ lệ lỗi, ngưỡng và số vấn đề */
  private async trafficSection(timeoutMs: number): Promise<SidebarSummaryResponseDto['traffic']> {
    const traffic = this.trafficService;
    const [summary, insights] = await Promise.all([
      this.callModule(
        'traffic',
        traffic ? () => traffic.getSummary(TRAFFIC_DEFAULT_QUERY) : undefined,
        timeoutMs,
      ),
      this.callModule(
        'traffic',
        traffic ? () => traffic.getInsights(TRAFFIC_DEFAULT_QUERY) : undefined,
        timeoutMs,
      ),
    ]);
    return summary || insights
      ? {
          errorRatePercent: summary?.stats.errorRatePercent ?? null,
          errorRateWarnPercent: summary?.settings.errorRateWarnPercent ?? 0,
          errorRateCritPercent: summary?.settings.errorRateCritPercent ?? 0,
          problemsCount: insights?.problems.length ?? 0,
          hasCriticalProblem: insights?.problems.some((p) => p.severity === 'critical') ?? false,
        }
      : null;
  }

  /** Mục Cảnh báo: số cảnh báo đang mở theo mức */
  private async alertsSection(timeoutMs: number): Promise<SidebarSummaryResponseDto['alerts']> {
    const metrics = this.metricsOps;
    const overview = await this.callModule(
      'metrics-ops',
      metrics ? () => metrics.getOverview(15) : undefined,
      timeoutMs,
    );
    return overview ? { ...overview.activeAlerts } : null;
  }

  /** Mục Sự cố: số sự cố đang mở, P1/P2 và quá hạn SLA */
  private async incidentsSection(
    timeoutMs: number,
  ): Promise<SidebarSummaryResponseDto['incidents']> {
    const incidents = this.incidentLifecycle;
    const overview = await this.callModule(
      'incidents-ops',
      incidents ? () => incidents.getOverview() : undefined,
      timeoutMs,
    );
    return overview
      ? {
          openTotal: overview.openTotal,
          openP1P2: overview.openBySeverity.P1 + overview.openBySeverity.P2,
          slaBreachedCount: overview.slaBreachedCount,
        }
      : null;
  }

  /** Mục Sao lưu: tình trạng, bản lỗi và lịch quá hạn */
  private async backupsSection(timeoutMs: number): Promise<SidebarSummaryResponseDto['backups']> {
    const backups = this.backupOrchestrator;
    const overview = await this.callModule(
      'backup-ops',
      backups ? () => backups.getOverview() : undefined,
      timeoutMs,
    );
    return overview
      ? {
          healthStatus: overview.healthStatus,
          failedRecords24h: overview.failedRecords24h,
          latestDatabaseFailed: overview.latestDatabaseBackup?.status === 'FAILED',
          latestStorageFailed: overview.latestStorageBackup?.status === 'FAILED',
          stalePoliciesCount: overview.stalePoliciesCount,
        }
      : null;
  }

  /** Mục Khôi phục thảm họa: site đang chạy, RPO/RTO, diễn tập */
  private async drSection(timeoutMs: number): Promise<SidebarSummaryResponseDto['dr']> {
    const dr = this.drOrchestrator;
    const overview = await this.callModule(
      'dr-ops',
      dr ? () => dr.getOverview() : undefined,
      timeoutMs,
    );
    return overview
      ? {
          effectiveEnabled: overview.effectiveEnabled,
          activeSwitchMode: overview.activeSwitch?.mode ?? null,
          activeSite: overview.profile.activeSite,
          healthStatus: overview.healthStatus,
          rpoBreached: overview.rpoStatus === 'BREACHED',
          rtoBreached: overview.rtoStatus === 'BREACHED',
          drillOverdue: overview.drillOverdue,
        }
      : null;
  }

  /** Mục Messaging: tình trạng, thư chết và sự kiện bắt buộc bị lỗi */
  private async messagingSection(
    timeoutMs: number,
  ): Promise<SidebarSummaryResponseDto['messaging']> {
    const messaging = this.messagingOps;
    const [overview, domainEvents] = await Promise.all([
      this.callModule(
        'messaging-ops',
        messaging ? () => messaging.getOverview('15m') : undefined,
        timeoutMs,
      ),
      this.callModule(
        'messaging-ops',
        messaging ? () => messaging.getDomainEvents() : undefined,
        timeoutMs,
      ),
    ]);
    return overview || domainEvents
      ? {
          healthStatus: overview?.health.status ?? 'unknown',
          deadLetter: overview?.kpis.deadLetter ?? 0,
          balanceState: overview?.balance.state ?? 'unknown',
          requiredFailures: domainEvents?.stats.totalRequiredFailures ?? 0,
        }
      : null;
  }

  /** Mục Gọi dịch vụ ngoài: mạch ngắt và bão gọi lại */
  private async resilienceSection(
    timeoutMs: number,
  ): Promise<SidebarSummaryResponseDto['resilience']> {
    const httpClient = this.httpClientOps;
    const overview = await this.callModule(
      'http-client-ops',
      httpClient ? () => httpClient.getOverview() : undefined,
      timeoutMs,
    );
    return overview
      ? {
          status: overview.status,
          serviceCount: overview.totals.serviceCount,
          openCircuits: overview.totals.openCircuits,
          halfOpenCircuits: overview.totals.halfOpenCircuits,
          activeRetryStorms: overview.totals.activeRetryStorms,
          hasCriticalStorm: overview.retryStorm.alerts.some(
            (a) => a.active && a.severity === 'critical',
          ),
          errorRatePercent: overview.totals.errorRatePercent,
        }
      : null;
  }

  /** Mục Worker: hàng đợi không ai xử lý, việc bị kẹt / lỗi */
  private async workersSection(timeoutMs: number): Promise<SidebarSummaryResponseDto['workers']> {
    const workers = this.workerOps;
    return this.callModule(
      'worker-ops',
      workers
        ? async (): Promise<NonNullable<SidebarSummaryResponseDto['workers']>> => {
            if (typeof workers.getSidebarSignal === 'function') {
              return workers.getSidebarSignal('15m');
            }
            const overview = await workers.getOverview('15m');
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
    );
  }

  /** Mục Lịch chạy: lần bị lỡ, lỗi hôm nay, giờ dồn việc */
  private async schedulerSection(
    timeoutMs: number,
  ): Promise<SidebarSummaryResponseDto['scheduler']> {
    const scheduler = this.schedulerOps;
    const [overview, missed] = await Promise.all([
      this.callModule(
        'scheduler-ops',
        scheduler ? () => scheduler.getOverview('24h') : undefined,
        timeoutMs,
      ),
      this.callModule(
        'scheduler-ops',
        scheduler ? () => scheduler.getMissedExecutions() : undefined,
        timeoutMs,
      ),
    ]);
    return overview || missed
      ? {
          healthStatus: overview?.health.status ?? 'unknown',
          missedCount: missed?.length ?? 0,
          failedToday: overview?.kpis.failedToday ?? 0,
          concentrationCount: overview?.concentration.length ?? 0,
        }
      : null;
  }

  /** Mục Jobs: việc bị kẹt, lỗi hiện tại và số vấn đề */
  private async jobsSection(timeoutMs: number): Promise<SidebarSummaryResponseDto['jobs']> {
    const jobs = this.jobsOps;
    const overview = await this.callModule(
      'jobs-ops',
      jobs ? () => jobs.getOverview('15m') : undefined,
      timeoutMs,
    );
    return overview
      ? {
          status: overview.status,
          stalled: overview.kpis.stalled ?? 0,
          failedNow: overview.kpis.failedNow ?? 0,
          problemsCount: overview.problems.length,
        }
      : null;
  }

  /** Mục Logs: số lỗi nghiêm trọng và có đang bật log chi tiết không */
  private async logsSection(timeoutMs: number): Promise<SidebarSummaryResponseDto['logs']> {
    const logs = this.logsOps;
    return this.callModule(
      'logs-ops',
      logs
        ? async (): Promise<NonNullable<SidebarSummaryResponseDto['logs']>> => {
            if (typeof logs.getSidebarSignal === 'function') {
              return logs.getSidebarSignal('15m');
            }
            const overview = await logs.getOverview('15m');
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
    );
  }
}

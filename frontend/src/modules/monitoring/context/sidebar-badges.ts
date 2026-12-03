import { toneOf, worstTone, type Tone } from '@core/theme';
import { resolveMonitoringPage, type MonitoringPageId } from '../constants/navigation';
import type {
  RuntimesOverviewDto,
  SidebarSummaryDto,
  SystemOverviewDto,
} from '../types/monitoring.types';
import type { PlatformSignals, SidebarBadge } from './monitoring-context';

export type MonitoringTranslateFn = (
  key: string,
  vars?: Record<string, string | number>,
) => string;

export interface BuildSidebarBadgesInput {
  overview: SystemOverviewDto | undefined;
  runtimes: RuntimesOverviewDto | undefined;
  summary: SidebarSummaryDto | undefined;
  signals: PlatformSignals;
  t: MonitoringTranslateFn;
}

export function buildPlatformSignals(summary: SidebarSummaryDto | undefined): PlatformSignals {
  return {
    totalSecrets: summary?.secrets ? summary.secrets.total : null,
    missingSecrets: summary?.secrets ? summary.secrets.missing : null,
    upgradableCount: summary?.updates ? summary.updates.upgradableCount : null,
    securityUpdateCount: summary?.updates ? summary.updates.securityUpdateCount : null,
    errorPackages: summary?.packages ? summary.packages.errorCount : null,
    warnPackages: summary?.packages ? summary.packages.warnCount : null,
  };
}

export function buildSidebarBadges({
  overview,
  runtimes,
  summary,
  signals,
  t,
}: BuildSidebarBadgesInput): Partial<Record<MonitoringPageId, SidebarBadge>> {
  const out: Partial<Record<MonitoringPageId, SidebarBadge>> = {};

  const mergeTone = (pageId: MonitoringPageId, tone: Tone, text?: string, tooltip?: string) => {
    const existing = out[pageId];
    const nextTone = existing ? (worstTone([existing.tone, tone]) ?? tone) : tone;
    out[pageId] = {
      tone: nextTone,
      text: text ?? existing?.text,
      tooltip: tooltip ?? existing?.tooltip,
    };
  };

  for (const item of overview?.healthMap ?? []) {
    const pageId = resolveMonitoringPage(item.targetSection);
    const tone = toneOf(item.status);
    if (tone === 'warn' || tone === 'crit') {
      mergeTone(pageId, tone, undefined, item.subtext);
    }
  }

  const activeIncidents = overview?.incidents ?? [];
  const incSummary = summary?.incidents;
  if (incSummary) {
    if (incSummary.slaBreachedCount > 0) {
      mergeTone('incidents', 'crit', t('mon.badge.slaBreach', { count: incSummary.slaBreachedCount }));
    } else if (incSummary.openP1P2 > 0) {
      mergeTone('incidents', 'crit', t('mon.badge.p1p2', { count: incSummary.openP1P2 }));
    } else if (incSummary.openTotal > 0) {
      mergeTone('incidents', 'warn', String(incSummary.openTotal));
    }
  } else if (activeIncidents.length > 0) {
    const hasCrit = activeIncidents.some((i) => i.severity === 'critical');
    mergeTone('incidents', hasCrit ? 'crit' : 'warn', String(activeIncidents.length));
  }

  const activeAlerts = summary?.alerts;
  if (activeAlerts && activeAlerts.total > 0) {
    if (activeAlerts.critical > 0) {
      mergeTone('alerts', 'crit', String(activeAlerts.critical));
    } else if (activeAlerts.warning > 0) {
      mergeTone('alerts', 'warn', String(activeAlerts.warning));
    } else if (activeAlerts.info > 0) {
      mergeTone('alerts', 'info', String(activeAlerts.info));
    }
  }

  const mig = overview?.migrationStatus;
  if (mig && (mig.tampered > 0 || mig.pending > 0)) {
    const migTone: Tone = mig.tampered > 0 ? 'crit' : 'warn';
    const label =
      mig.tampered > 0
        ? t('mon.badge.err', { count: mig.tampered })
        : t('mon.badge.mig', { count: mig.pending });
    mergeTone('database', migTone, label);
  }

  const bkp = overview?.backupStatus;
  const bkpSummary = summary?.backups;
  if (
    bkpSummary &&
    (bkpSummary.healthStatus === 'critical' ||
      bkpSummary.failedRecords24h > 0 ||
      bkpSummary.latestDatabaseFailed ||
      bkpSummary.latestStorageFailed)
  ) {
    mergeTone('backups', 'crit', t('mon.badge.bkpErr'));
  } else if (bkpSummary && bkpSummary.stalePoliciesCount > 0) {
    mergeTone('backups', 'crit', t('mon.badge.stale'));
  } else if (bkp && (bkp.status === 'critical' || bkp.stale)) {
    mergeTone('backups', 'crit', bkp.stale ? t('mon.badge.stale') : t('mon.badge.bkpErr'));
  }

  const drSummary = summary?.dr;
  if (drSummary?.effectiveEnabled) {
    if (drSummary.activeSwitchMode) {
      mergeTone(
        'dr',
        drSummary.activeSwitchMode === 'LIVE' ? 'crit' : 'warn',
        t('mon.badge.drSwitching'),
      );
    } else if (drSummary.activeSite === 'DR') {
      mergeTone('dr', 'warn', t('mon.badge.drOnDr'));
    } else if (drSummary.healthStatus === 'critical') {
      mergeTone('dr', 'crit', t('mon.badge.drCrit'));
    } else if (drSummary.rpoBreached || drSummary.rtoBreached) {
      mergeTone('dr', 'warn', t('mon.badge.drSla'));
    } else if (drSummary.drillOverdue) {
      mergeTone('dr', 'warn', t('mon.badge.stale'));
    }
  }

  const msgSummary = summary?.messaging;
  if (msgSummary) {
    if (msgSummary.requiredFailures > 0) {
      mergeTone('messaging', 'crit', t('mon.badge.err', { count: msgSummary.requiredFailures }));
    } else if (msgSummary.healthStatus === 'unavailable') {
      mergeTone('messaging', 'crit', t('mon.badge.down', { count: 1 }));
    } else if (msgSummary.deadLetter > 0) {
      mergeTone('messaging', 'crit', t('mon.badge.dlq', { count: msgSummary.deadLetter }));
    } else if (msgSummary.balanceState === 'growing') {
      mergeTone('messaging', 'warn', t('mon.badge.growing'));
    }
  }

  if (runtimes?.summary) {
    const { down, warnings } = runtimes.summary;
    if (down > 0) mergeTone('runtimes', 'crit', t('mon.badge.down', { count: down }));
    else if (warnings > 0) mergeTone('runtimes', 'warn', t('mon.badge.warn', { count: warnings }));
  }

  const trafficSummary = summary?.traffic;
  if (trafficSummary) {
    if (trafficSummary.errorRatePercent !== null) {
      if (trafficSummary.errorRatePercent >= trafficSummary.errorRateCritPercent) {
        mergeTone('traffic', 'crit', `${trafficSummary.errorRatePercent.toFixed(1)}%`);
      } else if (trafficSummary.errorRatePercent >= trafficSummary.errorRateWarnPercent) {
        mergeTone('traffic', 'warn', `${trafficSummary.errorRatePercent.toFixed(1)}%`);
      }
    }
    if (trafficSummary.problemsCount > 0) {
      mergeTone(
        'traffic',
        trafficSummary.hasCriticalProblem ? 'crit' : 'warn',
        trafficSummary.hasCriticalProblem
          ? t('mon.badge.err', { count: trafficSummary.problemsCount })
          : t('mon.badge.warn', { count: trafficSummary.problemsCount }),
      );
    }
  }

  if (signals.missingSecrets && signals.missingSecrets > 0) {
    mergeTone('security', 'warn', t('mon.badge.miss', { count: signals.missingSecrets }));
  }

  if (signals.errorPackages && signals.errorPackages > 0) {
    mergeTone('releases', 'crit', t('mon.badge.err', { count: signals.errorPackages }));
  } else if (signals.securityUpdateCount && signals.securityUpdateCount > 0) {
    mergeTone('releases', 'crit', t('mon.badge.sec', { count: signals.securityUpdateCount }));
  } else if (signals.warnPackages && signals.warnPackages > 0) {
    mergeTone('releases', 'warn', t('mon.badge.warn', { count: signals.warnPackages }));
  } else if (signals.upgradableCount && signals.upgradableCount > 0) {
    mergeTone('releases', 'info', t('mon.badge.upd', { count: signals.upgradableCount }));
  }

  const resSummary = summary?.resilience;
  if (resSummary) {
    if (resSummary.openCircuits > 0) {
      mergeTone('resilience', 'crit', t('mon.badge.cbOpen', { count: resSummary.openCircuits }));
    } else if (resSummary.activeRetryStorms > 0) {
      mergeTone(
        'resilience',
        resSummary.hasCriticalStorm ? 'crit' : 'warn',
        t('mon.badge.storm', { count: resSummary.activeRetryStorms }),
      );
    } else if (resSummary.halfOpenCircuits > 0) {
      mergeTone(
        'resilience',
        'warn',
        t('mon.badge.cbHalfOpen', { count: resSummary.halfOpenCircuits }),
      );
    } else if (resSummary.status === 'warning') {
      mergeTone(
        'resilience',
        'warn',
        resSummary.errorRatePercent >= 5
          ? `${resSummary.errorRatePercent.toFixed(1)}%`
          : t('mon.badge.warn', { count: 1 }),
      );
    } else if (resSummary.status === 'healthy' && resSummary.serviceCount > 0 && !out.resilience) {
      mergeTone('resilience', 'ok', t('mon.badge.cbClosed'));
    }
  }

  const workerSummary = summary?.workers;
  if (workerSummary) {
    if (workerSummary.healthStatus === 'down') {
      mergeTone('workers', 'crit', t('mon.badge.down', { count: 1 }));
    } else if (workerSummary.noConsumerCount > 0) {
      mergeTone('workers', 'crit', t('mon.badge.noWorker', { count: workerSummary.noConsumerCount }));
    } else if (workerSummary.stalled > 0) {
      mergeTone('workers', 'crit', t('mon.badge.stalled', { count: workerSummary.stalled }));
    } else if (workerSummary.failed > 0) {
      mergeTone('workers', 'crit', t('mon.badge.failed', { count: workerSummary.failed }));
    } else if (workerSummary.healthStatus === 'paused') {
      mergeTone('workers', 'warn', t('mon.badge.paused'));
    } else if (workerSummary.ratesState === 'growing') {
      mergeTone('workers', 'warn', t('mon.badge.growing'));
    } else if (workerSummary.healthStatus === 'degraded') {
      mergeTone('workers', 'warn', t('mon.badge.warn', { count: 1 }));
    }
  }

  const schedulerSummary = summary?.scheduler;
  if (schedulerSummary) {
    if (schedulerSummary.healthStatus === 'down') {
      mergeTone('scheduler', 'crit', t('mon.badge.down', { count: 1 }));
    } else if (schedulerSummary.missedCount > 0) {
      mergeTone('scheduler', 'crit', t('mon.badge.missed', { count: schedulerSummary.missedCount }));
    } else if (schedulerSummary.failedToday > 0) {
      mergeTone('scheduler', 'crit', t('mon.badge.failed', { count: schedulerSummary.failedToday }));
    } else if (schedulerSummary.healthStatus === 'paused') {
      mergeTone('scheduler', 'warn', t('mon.badge.paused'));
    } else if (schedulerSummary.concentrationCount > 0 || schedulerSummary.healthStatus === 'degraded') {
      mergeTone(
        'scheduler',
        'warn',
        t('mon.badge.warn', { count: Math.max(1, schedulerSummary.concentrationCount) }),
      );
    }
  }

  const jobsSummary = summary?.jobs;
  if (jobsSummary) {
    if (jobsSummary.status === 'unavailable') {
      mergeTone('jobs', 'crit', t('mon.badge.down', { count: 1 }));
    } else if (jobsSummary.stalled > 0) {
      mergeTone('jobs', 'crit', t('mon.badge.stalled', { count: jobsSummary.stalled }));
    } else if (jobsSummary.failedNow > 0) {
      mergeTone('jobs', 'crit', t('mon.badge.failed', { count: jobsSummary.failedNow }));
    } else if (jobsSummary.status === 'critical') {
      mergeTone('jobs', 'crit', t('mon.badge.err', { count: Math.max(1, jobsSummary.problemsCount) }));
    } else if (jobsSummary.status === 'degraded') {
      mergeTone('jobs', 'warn', t('mon.badge.warn', { count: Math.max(1, jobsSummary.problemsCount) }));
    }
  }

  const logsSummary = summary?.logs;
  if (logsSummary) {
    if (logsSummary.status === 'unavailable') {
      mergeTone('logs', 'crit', t('mon.badge.down', { count: 1 }));
    } else if (logsSummary.fatal > 0) {
      mergeTone('logs', 'crit', t('mon.badge.err', { count: logsSummary.fatal }));
    } else if (logsSummary.status === 'degraded' && logsSummary.errors > 0) {
      mergeTone('logs', 'crit', t('mon.badge.err', { count: logsSummary.errors }));
    } else if (logsSummary.hasDebugOverride) {
      mergeTone('logs', 'warn', t('mon.badge.debugLevel'));
    } else if (logsSummary.errors > 0) {
      mergeTone('logs', 'warn', t('mon.badge.err', { count: logsSummary.errors }));
    }
  }

  return out;
}

import React, { useCallback, useMemo, useState } from 'react';
import { useLiveQuery } from '@core/data';
import { useLocale } from '@core/i18n/index';
import { navigateTo, useLocation } from '@core/router';
import { toneOf, worstTone, type Tone } from '@core/theme';
import { MONITORING_BASE_PATH } from '../constants/monitoring.constants';
import { resolveMonitoringPage, type MonitoringPageId } from '../constants/navigation';
import { monitoringApi } from '../services/monitoring.api';
import { BACKUP_OPS_KEYS, backupOpsApi } from '../services/backup-ops.api';
import { DR_OPS_KEYS, drOpsApi } from '../services/dr-ops.api';
import { MESSAGING_OPS_KEYS, messagingOpsApi } from '../services/messaging-ops.api';
import { METRICS_OPS_KEYS, metricsOpsApi } from '../services/metrics-ops.api';
import { SYSTEM_OPS_KEYS, systemOpsApi } from '../services/system-ops.api';
import { TRAFFIC_KEYS, trafficApi } from '../services/traffic.api';
import { DeclareIncidentDialog } from '../components/DeclareIncidentDialog';
import {
  MONITORING_KEYS,
  MonitoringContext,
  type MonitoringContextValue,
  type PlatformSignals,
  type SidebarBadge,
} from './monitoring-context';

function pageFromPathname(pathname: string): MonitoringPageId {
  const base = MONITORING_BASE_PATH;
  if (pathname === base || pathname === `${base}/`) return 'overview';
  if (pathname.startsWith(`${base}/`)) {
    return resolveMonitoringPage(pathname.slice(base.length + 1));
  }
  return 'overview';
}

export const MonitoringProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { t } = useLocale();
  const { pathname } = useLocation();
  const [declareOpen, setDeclareOpen] = useState(false);
  const [includeInternal, setIncludeInternal] = useState(false);

  const activePage = useMemo(() => pageFromPathname(pathname), [pathname]);

  const navigate = useCallback(
    (target: MonitoringPageId | string, query?: Record<string, string | null | undefined>) => {
      const qIndex = target.indexOf('?');
      const rawPage = qIndex >= 0 ? target.slice(0, qIndex) : target;
      const inlineQs = qIndex >= 0 ? target.slice(qIndex + 1) : '';
      const pageId = resolveMonitoringPage(rawPage);
      const basePath =
        pageId === 'overview' ? MONITORING_BASE_PATH : `${MONITORING_BASE_PATH}/${pageId}`;

      const params = new URLSearchParams(inlineQs);
      if (query) {
        for (const [k, v] of Object.entries(query)) {
          if (v === undefined || v === null || v === '') params.delete(k);
          else params.set(k, v);
        }
      }
      const qs = params.toString();
      navigateTo(qs ? `${basePath}?${qs}` : basePath);
    },
    [],
  );

  const overviewQuery = useLiveQuery(MONITORING_KEYS.overview, monitoringApi.getOverview);
  const runtimesQuery = useLiveQuery(MONITORING_KEYS.runtimes, monitoringApi.getRuntimes, { tier: 'slow' });
  const pingQuery = useLiveQuery(MONITORING_KEYS.healthPing, monitoringApi.pingHealth);
  const secretsQuery = useLiveQuery(SYSTEM_OPS_KEYS.secrets, systemOpsApi.getSecrets, { tier: 'slow' });
  const updatesQuery = useLiveQuery(SYSTEM_OPS_KEYS.updates, systemOpsApi.getUpdates, { tier: 'slow' });
  const packagesQuery = useLiveQuery(SYSTEM_OPS_KEYS.packages, systemOpsApi.getPackages, { tier: 'slow' });
  const trafficSummaryQuery = useLiveQuery(
    TRAFFIC_KEYS.summary('15m', false),
    () => trafficApi.getSummary({ range: '15m', includeInternal: false }),
    { tier: 'slow' },
  );
  const trafficInsightsQuery = useLiveQuery(
    TRAFFIC_KEYS.insights('15m', false),
    () => trafficApi.getInsights({ range: '15m', includeInternal: false }),
    { tier: 'slow' },
  );
  const metricsOverviewQuery = useLiveQuery(
    METRICS_OPS_KEYS.overview('15m'),
    () => metricsOpsApi.getOverview('15m'),
    { tier: 'slow' },
  );
  const backupOverviewQuery = useLiveQuery(
    BACKUP_OPS_KEYS.overview,
    backupOpsApi.getOverview,
    { tier: 'slow' },
  );
  const drOverviewQuery = useLiveQuery(
    DR_OPS_KEYS.overview,
    drOpsApi.getOverview,
    { tier: 'slow' },
  );
  const messagingOverviewQuery = useLiveQuery(
    MESSAGING_OPS_KEYS.overview('15m'),
    () => messagingOpsApi.getOverview('15m'),
    { tier: 'slow' },
  );
  const domainEventsQuery = useLiveQuery(
    MESSAGING_OPS_KEYS.domainEvents,
    messagingOpsApi.getDomainEvents,
    { tier: 'slow' },
  );

  const {
    data: overview,
    isPending: overviewLoading,
    error: overviewError,
    isError: overviewIsError,
    refetch: refetchOverviewQuery,
  } = overviewQuery;
  const runtimes = runtimesQuery.data;
  const isOffline = Boolean(overviewIsError && !overview);
  const latencyMs = pingQuery.data?.latencyMs ?? null;

  const refetchOverview = useCallback(() => {
    void refetchOverviewQuery();
  }, [refetchOverviewQuery]);

  const openDeclareIncident = useCallback(() => {
    setDeclareOpen(true);
  }, []);

  const secretsData = secretsQuery.data;
  const updatesData = updatesQuery.data;
  const packagesData = packagesQuery.data;
  const trafficSummaryData = trafficSummaryQuery.data;
  const trafficInsightsData = trafficInsightsQuery.data;
  const metricsOverviewData = metricsOverviewQuery.data;
  const backupOverviewData = backupOverviewQuery.data;
  const drOverviewData = drOverviewQuery.data;
  const messagingOverviewData = messagingOverviewQuery.data;
  const domainEventsData = domainEventsQuery.data;

  const signals = useMemo<PlatformSignals>(() => {
    const totalSecrets = secretsData ? secretsData.length : null;
    const missingSecrets = secretsData ? secretsData.filter((s) => !s.present).length : null;
    const errorPackages = packagesData ? packagesData.filter((p) => p.statusReport.status === 'error').length : null;
    const warnPackages = packagesData ? packagesData.filter((p) => p.statusReport.status === 'warning').length : null;
    return {
      totalSecrets,
      missingSecrets,
      upgradableCount: updatesData ? updatesData.upgradableCount : null,
      securityUpdateCount: updatesData ? updatesData.securityUpdateCount : null,
      errorPackages,
      warnPackages,
    };
  }, [secretsData, updatesData, packagesData]);

  /* Tổng hợp Live Counter Badges cho Sidebar từ overview + runtimes + secrets + updates. */
  const badges = useMemo<Partial<Record<MonitoringPageId, SidebarBadge>>>(() => {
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
    if (activeIncidents.length > 0) {
      const hasCrit = activeIncidents.some((i) => i.severity === 'critical');
      mergeTone('incidents', hasCrit ? 'crit' : 'warn', String(activeIncidents.length));
    }

    const activeAlerts = metricsOverviewData?.activeAlerts;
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
    if (
      backupOverviewData &&
      (backupOverviewData.healthStatus === 'critical' ||
        backupOverviewData.failedRecords24h > 0 ||
        backupOverviewData.latestDatabaseBackup?.status === 'FAILED' ||
        backupOverviewData.latestStorageBackup?.status === 'FAILED')
    ) {
      mergeTone('backups', 'crit', t('mon.badge.bkpErr'));
    } else if (backupOverviewData && backupOverviewData.stalePoliciesCount > 0) {
      mergeTone('backups', 'crit', t('mon.badge.stale'));
    } else if (bkp && (bkp.status === 'critical' || bkp.stale)) {
      mergeTone('backups', 'crit', bkp.stale ? t('mon.badge.stale') : t('mon.badge.bkpErr'));
    }

    if (drOverviewData?.effectiveEnabled) {
      if (drOverviewData.activeSwitch) {
        mergeTone(
          'dr',
          drOverviewData.activeSwitch.mode === 'LIVE' ? 'crit' : 'warn',
          t('mon.badge.drSwitching'),
        );
      } else if (drOverviewData.profile.activeSite === 'DR') {
        mergeTone('dr', 'warn', t('mon.badge.drOnDr'));
      } else if (drOverviewData.healthStatus === 'critical') {
        mergeTone('dr', 'crit', t('mon.badge.drCrit'));
      } else if (
        drOverviewData.rpoStatus === 'BREACHED' ||
        drOverviewData.rtoStatus === 'BREACHED'
      ) {
        mergeTone('dr', 'warn', t('mon.badge.drSla'));
      } else if (drOverviewData.drillOverdue) {
        mergeTone('dr', 'warn', t('mon.badge.stale'));
      }
    }

    const reqFailures = domainEventsData?.stats.totalRequiredFailures ?? 0;
    const msgDlq = messagingOverviewData?.kpis.deadLetter ?? 0;
    if (reqFailures > 0) {
      mergeTone('messaging', 'crit', t('mon.badge.err', { count: reqFailures }));
    } else if (messagingOverviewData?.health.status === 'unavailable') {
      mergeTone('messaging', 'crit', t('mon.badge.down', { count: 1 }));
    } else if (msgDlq > 0) {
      mergeTone('messaging', 'crit', t('mon.badge.dlq', { count: msgDlq }));
    } else if (messagingOverviewData?.balance.state === 'growing') {
      mergeTone('messaging', 'warn', t('mon.badge.growing'));
    }

    if (runtimes?.summary) {
      const { down, warnings } = runtimes.summary;
      if (down > 0) mergeTone('runtimes', 'crit', t('mon.badge.down', { count: down }));
      else if (warnings > 0) mergeTone('runtimes', 'warn', t('mon.badge.warn', { count: warnings }));
    }

    if (trafficSummaryData) {
      const { errorRatePercent } = trafficSummaryData.stats;
      const { errorRateWarnPercent, errorRateCritPercent } = trafficSummaryData.settings;
      if (errorRatePercent >= errorRateCritPercent) {
        mergeTone('traffic', 'crit', `${errorRatePercent.toFixed(1)}%`);
      } else if (errorRatePercent >= errorRateWarnPercent) {
        mergeTone('traffic', 'warn', `${errorRatePercent.toFixed(1)}%`);
      }
    }

    if (trafficInsightsData && trafficInsightsData.problems.length > 0) {
      const hasCrit = trafficInsightsData.problems.some((p) => p.severity === 'critical');
      mergeTone(
        'traffic',
        hasCrit ? 'crit' : 'warn',
        hasCrit
          ? t('mon.badge.err', { count: trafficInsightsData.problems.length })
          : t('mon.badge.warn', { count: trafficInsightsData.problems.length }),
      );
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

    return out;
  }, [overview, runtimes, signals, trafficSummaryData, trafficInsightsData, metricsOverviewData, backupOverviewData, drOverviewData, messagingOverviewData, domainEventsData, t]);

  const value = useMemo<MonitoringContextValue>(
    () => ({
      activePage,
      navigate,
      includeInternal,
      setIncludeInternal,
      overview,
      overviewLoading,
      overviewError,
      refetchOverview,
      runtimes,
      latencyMs,
      isOffline,
      badges,
      signals,
      openDeclareIncident,
    }),
    [
      activePage,
      navigate,
      includeInternal,
      overview,
      overviewLoading,
      overviewError,
      refetchOverview,
      runtimes,
      latencyMs,
      isOffline,
      badges,
      signals,
      openDeclareIncident,
    ],
  );

  return (
    <MonitoringContext.Provider value={value}>
      {children}
      <DeclareIncidentDialog open={declareOpen} onOpenChange={setDeclareOpen} />
    </MonitoringContext.Provider>
  );
};

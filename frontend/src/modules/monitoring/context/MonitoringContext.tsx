import React, { useCallback, useMemo, useState } from 'react';
import { useLiveQuery } from '@core/data';
import { useLocale } from '@core/i18n/index';
import { navigateTo, useLocation } from '@core/router';
import { toneOf, worstTone, type Tone } from '@core/theme';
import { MONITORING_BASE_PATH } from '../constants/monitoring.constants';
import { resolveMonitoringPage, type MonitoringPageId } from '../constants/navigation';
import { monitoringApi } from '../services/monitoring.api';
import { SYSTEM_OPS_KEYS, systemOpsApi } from '../services/system-ops.api';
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

  const navigate = useCallback((target: MonitoringPageId | string) => {
    const pageId = resolveMonitoringPage(target);
    const nextPath =
      pageId === 'overview' ? MONITORING_BASE_PATH : `${MONITORING_BASE_PATH}/${pageId}`;
    navigateTo(nextPath);
  }, []);

  const overviewQuery = useLiveQuery(MONITORING_KEYS.overview, monitoringApi.getOverview);
  const runtimesQuery = useLiveQuery(MONITORING_KEYS.runtimes, monitoringApi.getRuntimes, { tier: 'slow' });
  const pingQuery = useLiveQuery(MONITORING_KEYS.healthPing, monitoringApi.pingHealth);
  const secretsQuery = useLiveQuery(SYSTEM_OPS_KEYS.secrets, systemOpsApi.getSecrets, { tier: 'slow' });
  const updatesQuery = useLiveQuery(SYSTEM_OPS_KEYS.updates, systemOpsApi.getUpdates, { tier: 'slow' });
  const packagesQuery = useLiveQuery(SYSTEM_OPS_KEYS.packages, systemOpsApi.getPackages, { tier: 'slow' });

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
      mergeTone('alerts', hasCrit ? 'crit' : 'warn', String(activeIncidents.length));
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
    if (bkp && (bkp.status === 'critical' || bkp.stale)) {
      mergeTone('backups', bkp.status === 'critical' ? 'crit' : 'warn', bkp.stale ? t('mon.badge.stale') : t('mon.badge.bkpErr'));
    }

    if (runtimes?.summary) {
      const { down, warnings } = runtimes.summary;
      if (down > 0) mergeTone('runtimes', 'crit', t('mon.badge.down', { count: down }));
      else if (warnings > 0) mergeTone('runtimes', 'warn', t('mon.badge.warn', { count: warnings }));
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
  }, [overview, runtimes, signals, t]);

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

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useLiveQuery } from '@core/data';
import { useActiveModules } from '@core/hooks/useActiveModules';
import { useLocale } from '@core/i18n/index';
import { useLocation, useNavigate } from '@core/router';
import { isConnectionError, isModuleDisabled } from '@core/services/api';
import { MONITORING_BASE_PATH } from '../constants/monitoring.constants';
import {
  getMonitoringPagePath,
  resolveMonitoringPage,
  type MonitoringPageId,
} from '../constants/navigation';
import { monitoringApi } from '../services/monitoring.api';
import { monitoringFetchApi } from '../services/monitoring-http';
import { DeclareIncidentDialog } from '../components/DeclareIncidentDialog';
import { buildPlatformSignals, buildSidebarBadges } from './sidebar-badges';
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
  const routerNavigate = useNavigate();
  const navigateRef = useRef(routerNavigate);
  useEffect(() => {
    navigateRef.current = routerNavigate;
  }, [routerNavigate]);
  const [declareOpen, setDeclareOpen] = useState(false);
  const [includeInternal, setIncludeInternal] = useState(false);

  const activePage = useMemo(() => pageFromPathname(pathname), [pathname]);

  const navigate = useCallback(
    (target: MonitoringPageId | string, query?: Record<string, string | null | undefined>) => {
      const qIndex = target.indexOf('?');
      const rawPage = qIndex >= 0 ? target.slice(0, qIndex) : target;
      const inlineQs = qIndex >= 0 ? target.slice(qIndex + 1) : '';
      const pageId = resolveMonitoringPage(rawPage);
      const basePath = getMonitoringPagePath(pageId);

      const params = new URLSearchParams(inlineQs);
      if (query) {
        for (const [k, v] of Object.entries(query)) {
          if (v === undefined || v === null || v === '') params.delete(k);
          else params.set(k, v);
        }
      }
      const qs = params.toString();
      navigateRef.current(qs ? `${basePath}?${qs}` : basePath);
    },
    [],
  );

  // Chỉ giữ 3 query nền (overview, runtimes, sidebar-summary); pingHealth được cô lập tại SidebarVitals để tránh re-render toàn shell.
  const { isActive, isAnyActive } = useActiveModules(monitoringFetchApi);
  const hasSystemOps = isActive('system-ops');
  const overviewQuery = useLiveQuery(MONITORING_KEYS.overview, monitoringApi.getOverview, {
    enabled: hasSystemOps,
  });
  const runtimesQuery = useLiveQuery(MONITORING_KEYS.runtimes, monitoringApi.getRuntimes, {
    tier: 'slow',
    enabled: isActive('runtimes'),
  });
  const sidebarSummaryQuery = useLiveQuery(
    MONITORING_KEYS.sidebarSummary,
    monitoringApi.getSidebarSummary,
    { tier: 'slow', enabled: hasSystemOps },
  );

  const {
    data: overview,
    isPending: overviewLoading,
    error: overviewError,
    refetch: refetchOverviewQuery,
  } = overviewQuery;
  const runtimes = runtimesQuery.data;
  const sidebarSummary = sidebarSummaryQuery.data;
  const isOffline = !overview && isConnectionError(overviewError);
  const isOverviewOff = !hasSystemOps || isModuleDisabled(overviewError);

  const refetchOverview = useCallback(() => {
    void refetchOverviewQuery();
  }, [refetchOverviewQuery]);

  const openDeclareIncident = useCallback(() => {
    setDeclareOpen(true);
  }, []);

  const signals = useMemo<PlatformSignals>(
    () => buildPlatformSignals(sidebarSummary),
    [sidebarSummary],
  );

  const badges = useMemo<Partial<Record<MonitoringPageId, SidebarBadge>>>(
    () =>
      buildSidebarBadges({
        overview,
        runtimes,
        summary: sidebarSummary,
        signals,
        t,
      }),
    [overview, runtimes, sidebarSummary, signals, t],
  );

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
      isOffline,
      isOverviewOff,
      isAnyActive,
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
      isOffline,
      isOverviewOff,
      isAnyActive,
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

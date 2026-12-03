import React, { Suspense } from 'react';
import { Loader2 } from 'lucide-react';
import { lazyNamed, Navigate, Route, Routes, useLocation } from '@core/router';
import { MONITORING_BASE_PATH } from './constants/monitoring.constants';
import {
  LEGACY_SECTION_ALIAS,
  getMonitoringPagePath,
  type MonitoringPageId,
} from './constants/navigation';
import { MonitoringShell } from './shell/MonitoringShell';

const OverviewPage = lazyNamed(() => import('./pages/overview/OverviewPage'), 'OverviewPage');
const HealthPage = lazyNamed(() => import('./pages/health/HealthPage'), 'HealthPage');
const AlertsPage = lazyNamed(() => import('./pages/alerts/AlertsPage'), 'AlertsPage');
const IncidentsPage = lazyNamed(() => import('./pages/incidents/IncidentsPage'), 'IncidentsPage');
const LogsPage = lazyNamed(() => import('./pages/logs/LogsPage'), 'LogsPage');
const TracesPage = lazyNamed(() => import('./pages/traces/TracesPage'), 'TracesPage');
const AuditPage = lazyNamed(() => import('./pages/audit/AuditPage'), 'AuditPage');
const RuntimesPage = lazyNamed(() => import('./pages/runtimes/RuntimesPage'), 'RuntimesPage');
const DatabasePage = lazyNamed(() => import('./pages/database/DatabasePage'), 'DatabasePage');
const CachePage = lazyNamed(() => import('./pages/cache/CachePage'), 'CachePage');
const StoragePage = lazyNamed(() => import('./pages/storage/StoragePage'), 'StoragePage');
const WorkersPage = lazyNamed(() => import('./pages/workers/WorkersPage'), 'WorkersPage');
const JobsPage = lazyNamed(() => import('./pages/jobs/JobsPage'), 'JobsPage');
const SchedulerPage = lazyNamed(() => import('./pages/scheduler/SchedulerPage'), 'SchedulerPage');
const BackupsPage = lazyNamed(() => import('./pages/backups/BackupsPage'), 'BackupsPage');
const DrPage = lazyNamed(() => import('./pages/dr/DrPage'), 'DrPage');
const MessagingPage = lazyNamed(() => import('./pages/messaging/MessagingPage'), 'MessagingPage');
const TrafficPage = lazyNamed(() => import('./pages/traffic/TrafficPage'), 'TrafficPage');
const PerformancePage = lazyNamed(
  () => import('./pages/performance/PerformancePage'),
  'PerformancePage',
);
const ResiliencePage = lazyNamed(
  () => import('./pages/resilience/ResiliencePage'),
  'ResiliencePage',
);
const ReleasesPage = lazyNamed(() => import('./pages/releases/ReleasesPage'), 'ReleasesPage');
const SecurityConfigPage = lazyNamed(
  () => import('./pages/security/SecurityConfigPage'),
  'SecurityConfigPage',
);

const MonitoringRouteFallback: React.FC = () => (
  <div className="flex min-h-[260px] items-center justify-center">
    <Loader2 className="size-6 animate-spin text-primary-hover" />
  </div>
);

const LegacyAliasRedirect: React.FC<{ to: MonitoringPageId }> = ({ to }) => {
  const { search } = useLocation();
  return <Navigate to={`${getMonitoringPagePath(to)}${search}`} replace />;
};

export const MonitoringRouter: React.FC = () => (
  <MonitoringShell>
    <Suspense fallback={<MonitoringRouteFallback />}>
      <Routes>
        <Route index element={<OverviewPage />} />
        <Route path="overview" element={<LegacyAliasRedirect to="overview" />} />
        <Route path="health" element={<HealthPage />} />
        <Route path="alerts" element={<AlertsPage />} />
        <Route path="incidents" element={<IncidentsPage />} />
        <Route path="logs" element={<LogsPage />} />
        <Route path="traces" element={<TracesPage />} />
        <Route path="audit" element={<AuditPage />} />
        <Route path="traffic" element={<TrafficPage />} />
        <Route path="performance" element={<PerformancePage />} />
        <Route path="resilience" element={<ResiliencePage />} />
        <Route path="runtimes/*" element={<RuntimesPage />} />
        <Route path="database" element={<DatabasePage />} />
        <Route path="cache" element={<CachePage />} />
        <Route path="storage" element={<StoragePage />} />
        <Route path="workers" element={<WorkersPage />} />
        <Route path="jobs" element={<JobsPage />} />
        <Route path="scheduler" element={<SchedulerPage />} />
        <Route path="messaging" element={<MessagingPage />} />
        <Route path="backups" element={<BackupsPage />} />
        <Route path="dr" element={<DrPage />} />
        <Route path="releases" element={<ReleasesPage />} />
        <Route path="security" element={<SecurityConfigPage />} />
        {Object.entries(LEGACY_SECTION_ALIAS).map(([alias, target]) => (
          <Route key={alias} path={alias} element={<LegacyAliasRedirect to={target} />} />
        ))}
        <Route path="*" element={<Navigate to={MONITORING_BASE_PATH} replace />} />
      </Routes>
    </Suspense>
  </MonitoringShell>
);

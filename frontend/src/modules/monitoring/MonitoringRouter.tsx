import React, { Suspense } from 'react';
import { Loader2 } from 'lucide-react';
import { Navigate, Route, Routes, useLocation } from '@core/router';
import { MONITORING_BASE_PATH } from './constants/monitoring.constants';
import {
  LEGACY_SECTION_ALIAS,
  getMonitoringPagePath,
  type MonitoringPageId,
} from './constants/navigation';
import { MONITORING_PAGE_COMPONENTS } from './constants/page-loaders';
import { MonitoringShell } from './shell/MonitoringShell';

const {
  overview: OverviewPage,
  health: HealthPage,
  alerts: AlertsPage,
  incidents: IncidentsPage,
  logs: LogsPage,
  traces: TracesPage,
  audit: AuditPage,
  runtimes: RuntimesPage,
  database: DatabasePage,
  cache: CachePage,
  storage: StoragePage,
  workers: WorkersPage,
  jobs: JobsPage,
  scheduler: SchedulerPage,
  backups: BackupsPage,
  dr: DrPage,
  messaging: MessagingPage,
  traffic: TrafficPage,
  performance: PerformancePage,
  resilience: ResiliencePage,
  releases: ReleasesPage,
  security: SecurityConfigPage,
} = MONITORING_PAGE_COMPONENTS;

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

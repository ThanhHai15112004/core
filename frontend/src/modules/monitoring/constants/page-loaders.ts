import { lazyNamed } from '@core/router';
import type { MonitoringPageId } from './navigation';

const loadOverviewPage = () => import('../pages/overview/OverviewPage');
const loadHealthPage = () => import('../pages/health/HealthPage');
const loadAlertsPage = () => import('../pages/alerts/AlertsPage');
const loadIncidentsPage = () => import('../pages/incidents/IncidentsPage');
const loadLogsPage = () => import('../pages/logs/LogsPage');
const loadTracesPage = () => import('../pages/traces/TracesPage');
const loadAuditPage = () => import('../pages/audit/AuditPage');
const loadRuntimesPage = () => import('../pages/runtimes/RuntimesPage');
const loadDatabasePage = () => import('../pages/database/DatabasePage');
const loadCachePage = () => import('../pages/cache/CachePage');
const loadStoragePage = () => import('../pages/storage/StoragePage');
const loadWorkersPage = () => import('../pages/workers/WorkersPage');
const loadJobsPage = () => import('../pages/jobs/JobsPage');
const loadSchedulerPage = () => import('../pages/scheduler/SchedulerPage');
const loadBackupsPage = () => import('../pages/backups/BackupsPage');
const loadDrPage = () => import('../pages/dr/DrPage');
const loadMessagingPage = () => import('../pages/messaging/MessagingPage');
const loadTrafficPage = () => import('../pages/traffic/TrafficPage');
const loadPerformancePage = () => import('../pages/performance/PerformancePage');
const loadResiliencePage = () => import('../pages/resilience/ResiliencePage');
const loadReleasesPage = () => import('../pages/releases/ReleasesPage');
const loadSecurityConfigPage = () => import('../pages/security/SecurityConfigPage');

export const MONITORING_PAGE_LOADERS: Record<MonitoringPageId, () => Promise<unknown>> = {
  overview: loadOverviewPage,
  health: loadHealthPage,
  alerts: loadAlertsPage,
  incidents: loadIncidentsPage,
  logs: loadLogsPage,
  traces: loadTracesPage,
  audit: loadAuditPage,
  traffic: loadTrafficPage,
  performance: loadPerformancePage,
  resilience: loadResiliencePage,
  runtimes: loadRuntimesPage,
  database: loadDatabasePage,
  cache: loadCachePage,
  storage: loadStoragePage,
  workers: loadWorkersPage,
  jobs: loadJobsPage,
  scheduler: loadSchedulerPage,
  messaging: loadMessagingPage,
  backups: loadBackupsPage,
  dr: loadDrPage,
  releases: loadReleasesPage,
  security: loadSecurityConfigPage,
};

export const MONITORING_PAGE_COMPONENTS = {
  overview: lazyNamed(loadOverviewPage, 'OverviewPage'),
  health: lazyNamed(loadHealthPage, 'HealthPage'),
  alerts: lazyNamed(loadAlertsPage, 'AlertsPage'),
  incidents: lazyNamed(loadIncidentsPage, 'IncidentsPage'),
  logs: lazyNamed(loadLogsPage, 'LogsPage'),
  traces: lazyNamed(loadTracesPage, 'TracesPage'),
  audit: lazyNamed(loadAuditPage, 'AuditPage'),
  traffic: lazyNamed(loadTrafficPage, 'TrafficPage'),
  performance: lazyNamed(loadPerformancePage, 'PerformancePage'),
  resilience: lazyNamed(loadResiliencePage, 'ResiliencePage'),
  runtimes: lazyNamed(loadRuntimesPage, 'RuntimesPage'),
  database: lazyNamed(loadDatabasePage, 'DatabasePage'),
  cache: lazyNamed(loadCachePage, 'CachePage'),
  storage: lazyNamed(loadStoragePage, 'StoragePage'),
  workers: lazyNamed(loadWorkersPage, 'WorkersPage'),
  jobs: lazyNamed(loadJobsPage, 'JobsPage'),
  scheduler: lazyNamed(loadSchedulerPage, 'SchedulerPage'),
  messaging: lazyNamed(loadMessagingPage, 'MessagingPage'),
  backups: lazyNamed(loadBackupsPage, 'BackupsPage'),
  dr: lazyNamed(loadDrPage, 'DrPage'),
  releases: lazyNamed(loadReleasesPage, 'ReleasesPage'),
  security: lazyNamed(loadSecurityConfigPage, 'SecurityConfigPage'),
} as const;

const prefetchedPages = new Set<MonitoringPageId>();

/** Làm nóng chunk JS của trang khi người dùng rê chuột/focus trên Sidebar. */
export function preloadMonitoringPage(id: MonitoringPageId): void {
  if (prefetchedPages.has(id)) return;
  prefetchedPages.add(id);
  void MONITORING_PAGE_LOADERS[id]().catch(() => {
    prefetchedPages.delete(id);
  });
}

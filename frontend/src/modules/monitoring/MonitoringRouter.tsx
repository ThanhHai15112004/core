import React from 'react';
import { getMonitoringPageDef } from './constants/navigation';
import { useMonitoring } from './context/monitoring-context';
import { MonitoringShell } from './shell/MonitoringShell';
import { OverviewPage } from './pages/overview/OverviewPage';
import { HealthPage } from './pages/health/HealthPage';
import { AlertsPage } from './pages/alerts/AlertsPage';
import { RuntimesPage } from './pages/runtimes/RuntimesPage';
import { DatabasePage } from './pages/database/DatabasePage';
import { CachePage } from './pages/cache/CachePage';
import { StoragePage } from './pages/storage/StoragePage';
import { WorkersPage } from './pages/workers/WorkersPage';
import { SchedulerPage } from './pages/scheduler/SchedulerPage';
import { BackupsPage } from './pages/backups/BackupsPage';
import { DrPage } from './pages/dr/DrPage';
import { MessagingPage } from './pages/messaging/MessagingPage';
import { TrafficPage } from './pages/traffic/TrafficPage';
import { PerformancePage } from './pages/performance/PerformancePage';
import { ResiliencePage } from './pages/resilience/ResiliencePage';
import { ReleasesPage } from './pages/releases/ReleasesPage';
import { SecurityConfigPage } from './pages/security/SecurityConfigPage';
import { ModulePlaceholderPage } from './components/ModulePlaceholderPage';

export const MonitoringRouter: React.FC = () => {
  const { activePage } = useMonitoring();
  const pageDef = getMonitoringPageDef(activePage);

  const renderPage = () => {
    switch (activePage) {
      case 'overview':
        return <OverviewPage />;
      case 'health':
        return <HealthPage />;
      case 'alerts':
        return <AlertsPage />;
      case 'traffic':
        return <TrafficPage />;
      case 'performance':
        return <PerformancePage />;
      case 'resilience':
        return <ResiliencePage />;
      case 'runtimes':
        return <RuntimesPage />;
      case 'database':
        return <DatabasePage />;
      case 'cache':
        return <CachePage />;
      case 'storage':
        return <StoragePage />;
      case 'workers':
        return <WorkersPage />;
      case 'scheduler':
        return <SchedulerPage />;
      case 'messaging':
        return <MessagingPage />;
      case 'backups':
        return <BackupsPage />;
      case 'dr':
        return <DrPage />;
      case 'releases':
        return <ReleasesPage />;
      case 'security':
        return <SecurityConfigPage />;
      default:
        return <ModulePlaceholderPage page={pageDef} />;
    }
  };

  return <MonitoringShell>{renderPage()}</MonitoringShell>;
};

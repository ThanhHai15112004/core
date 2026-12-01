import React from 'react';
import { getMonitoringPageDef } from './constants/navigation';
import { useMonitoring } from './context/monitoring-context';
import { MonitoringShell } from './shell/MonitoringShell';
import { OverviewPage } from './pages/overview/OverviewPage';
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

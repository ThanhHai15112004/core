import '@core/theme/theme.css';
import React from 'react';
import { Toaster } from 'sonner';
import { ThemeProvider, useTheme } from '@core/theme';
import { DataProvider } from '@core/data';
import { TooltipProvider } from '@core/ui/primitives';
import { MonitoringProvider } from './context/MonitoringContext';
import { MonitoringRouter } from './MonitoringRouter';

const MonitoringToaster: React.FC = () => {
  const { theme } = useTheme();
  return <Toaster theme={theme} position="bottom-right" richColors closeButton />;
};

/** Entry của Monitoring v2 — nạp tách biệt CSS/Tailwind/ECharts khi vào `/monitoring`. */
export const MonitoringApp: React.FC = () => (
  <ThemeProvider storageKey="core_monitoring_theme" defaultTheme="dark">
    <DataProvider>
      <TooltipProvider delayDuration={300}>
        <MonitoringProvider>
          <MonitoringRouter />
          <MonitoringToaster />
        </MonitoringProvider>
      </TooltipProvider>
    </DataProvider>
  </ThemeProvider>
);

export default MonitoringApp;

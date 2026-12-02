import '@core/theme/theme.css';
import React, { useEffect, useRef } from 'react';
import { Loader2 } from 'lucide-react';
import { Toaster } from 'sonner';
import { DataProvider } from '@core/data';
import { useLocale } from '@core/i18n/index';
import { navigateTo, useLocation } from '@core/router';
import { ThemeProvider, useTheme } from '@core/theme';
import { TooltipProvider } from '@core/ui/primitives';
import {
  MONITORING_BASE_PATH,
  MONITORING_LOGIN_PATH,
  MONITORING_STORAGE_KEYS,
} from './constants/monitoring.constants';
import { MonitoringAuthProvider } from './context/MonitoringAuthContext';
import { useMonitoringAuth } from './context/monitoring-auth-context';
import { MonitoringProvider } from './context/MonitoringContext';
import { MonitoringLoginPage } from './pages/auth/MonitoringLoginPage';
import { MonitoringRouter } from './MonitoringRouter';

const MonitoringToaster: React.FC = () => {
  const { theme } = useTheme();
  return <Toaster theme={theme} position="bottom-right" richColors closeButton />;
};

function sanitizeMonitoringTarget(candidate: string | null | undefined): string {
  if (!candidate) return MONITORING_BASE_PATH;
  const trimmed = candidate.trim();
  if (
    trimmed === MONITORING_BASE_PATH ||
    (trimmed.startsWith(`${MONITORING_BASE_PATH}/`) && trimmed !== MONITORING_LOGIN_PATH)
  ) {
    return trimmed;
  }
  return MONITORING_BASE_PATH;
}

const MonitoringAuthGate: React.FC = () => {
  const { t } = useLocale();
  const { pathname, search } = useLocation();
  const { status } = useMonitoringAuth();
  const pendingPathRef = useRef<string>(MONITORING_BASE_PATH);

  const isLoginRoute = pathname === MONITORING_LOGIN_PATH || pathname.startsWith(`${MONITORING_LOGIN_PATH}/`);
  const redirectParam = search.get('redirect');

  useEffect(() => {
    if (!isLoginRoute && pathname.startsWith(MONITORING_BASE_PATH)) {
      pendingPathRef.current = sanitizeMonitoringTarget(pathname);
    } else if (isLoginRoute && redirectParam) {
      pendingPathRef.current = sanitizeMonitoringTarget(redirectParam);
    }
  }, [isLoginRoute, pathname, redirectParam]);

  useEffect(() => {
    if (status === 'unauthenticated' && !isLoginRoute) {
      const target = sanitizeMonitoringTarget(pathname);
      pendingPathRef.current = target;
      const loginUrl =
        target !== MONITORING_BASE_PATH
          ? `${MONITORING_LOGIN_PATH}?redirect=${encodeURIComponent(target)}`
          : MONITORING_LOGIN_PATH;
      navigateTo(loginUrl, 'replace');
    } else if (status === 'authenticated' && isLoginRoute) {
      const destination = sanitizeMonitoringTarget(redirectParam ?? pendingPathRef.current);
      navigateTo(destination, 'replace');
    }
  }, [status, isLoginRoute, pathname, redirectParam]);

  if (status === 'checking') {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-3 bg-bg text-fg">
        <Loader2 className="size-6 animate-spin text-primary-hover" />
        <p className="text-sm text-muted">{t('mon.auth.checkingSession')}</p>
      </div>
    );
  }

  if (status === 'unauthenticated') {
    return <MonitoringLoginPage />;
  }

  if (isLoginRoute) {
    return null;
  }

  return (
    <MonitoringProvider>
      <MonitoringRouter />
    </MonitoringProvider>
  );
};

/** Entry của Monitoring v2 — cô lập hoàn toàn CSS/Tailwind/ECharts và Auth session khi vào `/monitoring`. */
export const MonitoringApp: React.FC = () => (
  <ThemeProvider storageKey={MONITORING_STORAGE_KEYS.theme} defaultTheme="dark">
    <DataProvider>
      <TooltipProvider delayDuration={300}>
        <MonitoringAuthProvider>
          <MonitoringAuthGate />
          <MonitoringToaster />
        </MonitoringAuthProvider>
      </TooltipProvider>
    </DataProvider>
  </ThemeProvider>
);

export default MonitoringApp;

import '@core/theme/theme.css';
import React from 'react';
import { Loader2 } from 'lucide-react';
import { Toaster } from 'sonner';
import { DataProvider } from '@core/data';
import { loadAppDictionary, useLocale } from '@core/i18n/index';
import { Navigate, Route, Routes, useLocation, useSearchParams } from '@core/router';
import { ThemeProvider, useTheme } from '@core/theme';
import { TooltipProvider } from '@core/ui/primitives';
import {
  MONITORING_BASE_PATH,
  MONITORING_LOGIN_PATH,
  MONITORING_STORAGE_KEYS,
} from './constants/monitoring.constants';
import { MonitoringAuthProvider } from './context/MonitoringAuthContext';
import { useMonitoringAuth } from './context/monitoring-auth-context';
import type { MonitoringAuthStatus } from './context/monitoring-auth-context';
import { MonitoringProvider } from './context/MonitoringContext';
import { MonitoringLoginPage } from './pages/auth/MonitoringLoginPage';
import { MonitoringRouter } from './MonitoringRouter';

// Chữ của trang giám sát phải nạp xong thì app mới hiện
await loadAppDictionary('mon');

const MonitoringToaster: React.FC = () => {
  const { theme } = useTheme();
  return <Toaster theme={theme} position="bottom-right" richColors closeButton />;
};

function sanitizeMonitoringTarget(candidate: string | null | undefined): string {
  if (!candidate) return MONITORING_BASE_PATH;
  const trimmed = candidate.trim();
  const pathOnly = trimmed.split('?')[0] ?? '';
  if (
    pathOnly === MONITORING_BASE_PATH ||
    (pathOnly.startsWith(`${MONITORING_BASE_PATH}/`) &&
      pathOnly !== MONITORING_LOGIN_PATH &&
      !pathOnly.startsWith(`${MONITORING_LOGIN_PATH}/`))
  ) {
    return trimmed;
  }
  return MONITORING_BASE_PATH;
}

const MonitoringCheckingScreen: React.FC = () => {
  const { t } = useLocale();
  return (
    <div className="flex min-h-screen flex-col items-center justify-center gap-3 bg-bg text-fg">
      <Loader2 className="size-6 animate-spin text-primary-hover" />
      <p className="text-sm text-muted">{t('mon.auth.checkingSession')}</p>
    </div>
  );
};

const MonitoringLoginRoute: React.FC<{ status: MonitoringAuthStatus }> = ({ status }) => {
  const [searchParams] = useSearchParams();
  if (status === 'authenticated') {
    const destination = sanitizeMonitoringTarget(searchParams.get('redirect'));
    return <Navigate to={destination} replace />;
  }
  return <MonitoringLoginPage />;
};

const UnauthenticatedRedirect: React.FC = () => {
  const { pathname, search } = useLocation();
  const protectedTarget = sanitizeMonitoringTarget(`${pathname}${search}`);
  const loginRedirectUrl =
    protectedTarget !== MONITORING_BASE_PATH
      ? `${MONITORING_LOGIN_PATH}?redirect=${encodeURIComponent(protectedTarget)}`
      : MONITORING_LOGIN_PATH;
  return <Navigate to={loginRedirectUrl} replace />;
};

const MonitoringAuthGate: React.FC = () => {
  const { status } = useMonitoringAuth();

  if (status === 'checking') {
    return <MonitoringCheckingScreen />;
  }

  return (
    <Routes>
      <Route path="login/*" element={<MonitoringLoginRoute status={status} />} />
      <Route
        path="*"
        element={
          status === 'unauthenticated' ? (
            <UnauthenticatedRedirect />
          ) : (
            <MonitoringProvider>
              <MonitoringRouter />
            </MonitoringProvider>
          )
        }
      />
    </Routes>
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

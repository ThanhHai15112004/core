import '@core/theme/theme.css';
import React from 'react';
import { Loader2 } from 'lucide-react';
import { Toaster } from 'sonner';
import { DataProvider } from '@core/data';
import { loadAppDictionary, useLocale } from '@core/i18n/index';
import { Navigate, Route, Routes, useLocation, useSearchParams } from '@core/router';
import {
  DEFAULT_ADMIN_ACCENT,
  DEFAULT_ADMIN_THEME,
  ThemeProvider,
  useTheme,
} from '@core/theme';
import { TooltipProvider } from '@core/ui/primitives';
import {
  ADMIN_BASE_PATH,
  ADMIN_LOGIN_PATH,
  ADMIN_STORAGE_KEYS,
} from './constants/admin.constants';
import { AdminAuthProvider } from './context/AdminAuthContext';
import { useAdminAuth, type AdminAuthStatus } from './context/admin-auth-context';
import { AdminLoginPage } from './pages/auth/AdminLoginPage';
import { AdminRouter } from './AdminRouter';

// Chữ của trang admin phải nạp xong thì app mới hiện
await loadAppDictionary('admin');

const AdminToaster: React.FC = () => {
  const { theme } = useTheme();
  return <Toaster theme={theme} position="bottom-right" richColors closeButton />;
};

function sanitizeAdminTarget(candidate: string | null | undefined): string {
  if (!candidate) return ADMIN_BASE_PATH;
  const trimmed = candidate.trim();
  const pathOnly = trimmed.split('?')[0] ?? '';
  if (
    pathOnly === ADMIN_BASE_PATH ||
    (pathOnly.startsWith(`${ADMIN_BASE_PATH}/`) &&
      pathOnly !== ADMIN_LOGIN_PATH &&
      !pathOnly.startsWith(`${ADMIN_LOGIN_PATH}/`))
  ) {
    return trimmed;
  }
  return ADMIN_BASE_PATH;
}

const AdminCheckingScreen: React.FC = () => {
  const { t } = useLocale();
  return (
    <div className="flex min-h-screen flex-col items-center justify-center gap-3 bg-bg text-fg">
      <Loader2 className="size-6 animate-spin text-primary" />
      <p className="text-sm text-muted">{t('admin.shell.checkingSession')}</p>
    </div>
  );
};

const AdminLoginRoute: React.FC<{ status: AdminAuthStatus }> = ({ status }) => {
  const [searchParams] = useSearchParams();
  const destination = sanitizeAdminTarget(searchParams.get('redirect'));
  if (status === 'authenticated') {
    return <Navigate to={destination} replace />;
  }
  return <AdminLoginPage redirectTo={destination} />;
};

const UnauthenticatedRedirect: React.FC = () => {
  const { pathname, search } = useLocation();
  const protectedTarget = sanitizeAdminTarget(`${pathname}${search}`);
  const loginRedirectUrl =
    protectedTarget !== ADMIN_BASE_PATH
      ? `${ADMIN_LOGIN_PATH}?redirect=${encodeURIComponent(protectedTarget)}`
      : ADMIN_LOGIN_PATH;
  return <Navigate to={loginRedirectUrl} replace />;
};

const AdminAuthGate: React.FC = () => {
  const { status } = useAdminAuth();

  if (status === 'checking') {
    return <AdminCheckingScreen />;
  }

  return (
    <Routes>
      <Route path="login/*" element={<AdminLoginRoute status={status} />} />
      <Route
        path="*"
        element={status === 'unauthenticated' ? <UnauthenticatedRedirect /> : <AdminRouter />}
      />
    </Routes>
  );
};

/** Entry của Core Admin (`/admin/*`) — Minimalist SaaS & Bento Grid với Light/Dark + 4 Accent Presets. */
export const AdminApp: React.FC = () => (
  <ThemeProvider
    surface="admin"
    storageKey={ADMIN_STORAGE_KEYS.theme}
    defaultTheme={DEFAULT_ADMIN_THEME}
    accentStorageKey={ADMIN_STORAGE_KEYS.accent}
    defaultAccent={DEFAULT_ADMIN_ACCENT}
  >
    <DataProvider>
      <TooltipProvider delayDuration={300}>
        <AdminAuthProvider>
          <AdminAuthGate />
          <AdminToaster />
        </AdminAuthProvider>
      </TooltipProvider>
    </DataProvider>
  </ThemeProvider>
);

export default AdminApp;

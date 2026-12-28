import { lazy, Suspense, useEffect } from 'react';
import { ROUTES } from './routes/index';
import { frontendConfig } from './config/index';
import { LocaleProvider } from './core/i18n/index';
import { Navigate, Route, Routes, lazyNamed, useLocation } from './core/router/index';

const AdminApp = lazy(() => import('./modules/admin/AdminApp'));
const MonitoringApp = lazy(() => import('./modules/monitoring/MonitoringApp'));
const NoSitePage = lazyNamed(() => import('./core/ui/layout/NoSitePage'), 'NoSitePage');
const KitRoute = import.meta.env.DEV ? lazy(() => import('./core/ui/kit/KitRoute')) : null;

// Trang quản trị chỉ bỏ được bằng cấu hình triển khai này, không tắt được từ giao diện:
// màn bật/tắt module nằm trong đó, tắt đi thì không còn đường bật lại.
const { enableAdmin, enableMonitoring } = frontendConfig;
const HOME_ROUTE = enableAdmin ? ROUTES.ADMIN : ROUTES.MONITORING;

function ScrollToTop() {
  const { pathname } = useLocation();
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [pathname]);
  return null;
}

const routeSubpath = (route: string) => `${route.replace(/^\//, '')}/*`;

function App() {
  if (!enableAdmin && !enableMonitoring) {
    return (
      <LocaleProvider>
        <Suspense fallback={null}>
          <NoSitePage />
        </Suspense>
      </LocaleProvider>
    );
  }

  return (
    <LocaleProvider>
      <ScrollToTop />
      <Routes>
        <Route index element={<Navigate to={HOME_ROUTE} replace />} />
        {enableAdmin && (
          <Route
            path={routeSubpath(ROUTES.ADMIN)}
            element={
              <Suspense fallback={null}>
                <AdminApp />
              </Suspense>
            }
          />
        )}
        {enableMonitoring && (
          <Route
            path={routeSubpath(ROUTES.MONITORING)}
            element={
              <Suspense fallback={null}>
                <MonitoringApp />
              </Suspense>
            }
          />
        )}
        {KitRoute && (
          <>
            <Route
              path="ui-kit/*"
              element={
                <Suspense fallback={null}>
                  <KitRoute />
                </Suspense>
              }
            />
            <Route
              path="_kit/*"
              element={
                <Suspense fallback={null}>
                  <KitRoute />
                </Suspense>
              }
            />
          </>
        )}
        <Route path="*" element={<Navigate to={HOME_ROUTE} replace />} />
      </Routes>
    </LocaleProvider>
  );
}

export default App;

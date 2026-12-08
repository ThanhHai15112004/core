import { lazy, Suspense, useEffect } from 'react';
import { ROUTES } from './routes/index';
import { LocaleProvider } from './core/i18n/index';
import { Navigate, Route, Routes, useLocation } from './core/router/index';

const AdminApp = lazy(() => import('./modules/admin/AdminApp'));
const MonitoringApp = lazy(() => import('./modules/monitoring/MonitoringApp'));

function ScrollToTop() {
  const { pathname } = useLocation();
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [pathname]);
  return null;
}

const routeSubpath = (route: string) => `${route.replace(/^\//, '')}/*`;

function App() {
  return (
    <LocaleProvider>
      <ScrollToTop />
      <Routes>
        <Route index element={<Navigate to={ROUTES.ADMIN} replace />} />
        <Route
          path={routeSubpath(ROUTES.ADMIN)}
          element={
            <Suspense fallback={null}>
              <AdminApp />
            </Suspense>
          }
        />
        <Route
          path={routeSubpath(ROUTES.MONITORING)}
          element={
            <Suspense fallback={null}>
              <MonitoringApp />
            </Suspense>
          }
        />
        <Route path="*" element={<Navigate to={ROUTES.ADMIN} replace />} />
      </Routes>
    </LocaleProvider>
  );
}

export default App;

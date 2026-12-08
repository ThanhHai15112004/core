import { lazy, Suspense, useEffect } from 'react';
import { Header } from './core/layouts/Header';
import { Footer } from './core/layouts/Footer';
import { AppProviders } from './providers/index';
import { ROUTES } from './routes/index';
import { LocaleProvider } from './core/i18n/index';
import { lazyNamed, Navigate, Outlet, Route, Routes, useLocation } from './core/router/index';

const HomePage = lazyNamed(() => import('./web/home/HomePage'), 'HomePage');
const AuthManagementPage = lazyNamed(
  () => import('./modules/auth/AuthManagementPage'),
  'AuthManagementPage',
);
const OrganizationsManagementPage = lazyNamed(
  () => import('./modules/organizations/OrganizationsManagementPage'),
  'OrganizationsManagementPage',
);
const RolesManagementPage = lazyNamed(
  () => import('./modules/roles/RolesManagementPage'),
  'RolesManagementPage',
);
const UsersManagementPage = lazyNamed(
  () => import('./modules/users/UsersManagementPage'),
  'UsersManagementPage',
);
const CodesManagementPage = lazyNamed(
  () => import('./modules/codes/CodesManagementPage'),
  'CodesManagementPage',
);
const SettingsManagementPage = lazyNamed(
  () => import('./modules/settings/SettingsManagementPage'),
  'SettingsManagementPage',
);
const FileManagerPage = lazyNamed(
  () => import('./modules/files/FileManagerPage'),
  'FileManagerPage',
);
const NotificationsManagementPage = lazyNamed(
  () => import('./modules/notifications/NotificationsManagementPage'),
  'NotificationsManagementPage',
);
const WorkflowsManagementPage = lazyNamed(
  () => import('./modules/workflows/WorkflowsManagementPage'),
  'WorkflowsManagementPage',
);
const CalendarManagementPage = lazyNamed(
  () => import('./modules/calendar/CalendarManagementPage'),
  'CalendarManagementPage',
);
const CustomFieldsManagementPage = lazyNamed(
  () => import('./modules/custom-fields/CustomFieldsManagementPage'),
  'CustomFieldsManagementPage',
);
const WebhooksManagementPage = lazyNamed(
  () => import('./modules/webhooks/WebhooksManagementPage'),
  'WebhooksManagementPage',
);
const PaymentsManagementPage = lazyNamed(
  () => import('./modules/payments/PaymentsManagementPage'),
  'PaymentsManagementPage',
);
const ProviderRegistryPage = lazyNamed(
  () => import('./modules/provider-registry/ProviderRegistryPage'),
  'ProviderRegistryPage',
);
const OutboxManagementPage = lazyNamed(
  () => import('./modules/outbox/OutboxManagementPage'),
  'OutboxManagementPage',
);
const IdempotencyManagementPage = lazyNamed(
  () => import('./modules/idempotency/IdempotencyManagementPage'),
  'IdempotencyManagementPage',
);
const ReconciliationManagementPage = lazyNamed(
  () => import('./modules/reconciliation/ReconciliationManagementPage'),
  'ReconciliationManagementPage',
);
const InternalRequestsPage = lazyNamed(
  () => import('./project-modules/internal-requests/InternalRequestsPage'),
  'InternalRequestsPage',
);

const AdminApp = lazy(() => import('./modules/admin/AdminApp'));
const MonitoringApp = lazy(() => import('./modules/monitoring/MonitoringApp'));

function PageSkeletonFallback() {
  return (
    <main
      style={{
        minHeight: 'calc(100vh - 140px)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        color: 'var(--text-muted)',
        fontSize: '14px',
        fontWeight: 600,
      }}
    >
      Đang tải mô-đun...
    </main>
  );
}

function ScrollToTop() {
  const { pathname } = useLocation();
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [pathname]);
  return null;
}

function MainAppLayout() {
  return (
    <AppProviders>
      <Header />
      <Suspense fallback={<PageSkeletonFallback />}>
        <Outlet />
      </Suspense>
      <Footer />
    </AppProviders>
  );
}

const routeSubpath = (route: string) => `${route.replace(/^\//, '')}/*`;

function App() {
  return (
    <LocaleProvider>
      <ScrollToTop />
      <Routes>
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
        <Route element={<MainAppLayout />}>
          <Route index element={<HomePage />} />
          <Route path={routeSubpath(ROUTES.AUTH)} element={<AuthManagementPage />} />
          <Route path={routeSubpath(ROUTES.ORGANIZATIONS)} element={<OrganizationsManagementPage />} />
          <Route path={routeSubpath(ROUTES.ROLES)} element={<RolesManagementPage />} />
          <Route path={routeSubpath(ROUTES.USERS)} element={<UsersManagementPage />} />
          <Route path={routeSubpath(ROUTES.CODES)} element={<CodesManagementPage />} />
          <Route path={routeSubpath(ROUTES.SETTINGS)} element={<SettingsManagementPage />} />
          <Route path={routeSubpath(ROUTES.FILES)} element={<FileManagerPage />} />
          <Route path={routeSubpath(ROUTES.NOTIFICATIONS)} element={<NotificationsManagementPage />} />
          <Route path={routeSubpath(ROUTES.WORKFLOWS)} element={<WorkflowsManagementPage />} />
          <Route path={routeSubpath(ROUTES.CALENDAR)} element={<CalendarManagementPage />} />
          <Route path={routeSubpath(ROUTES.CUSTOM_FIELDS)} element={<CustomFieldsManagementPage />} />
          <Route path={routeSubpath(ROUTES.WEBHOOKS)} element={<WebhooksManagementPage />} />
          <Route path={routeSubpath(ROUTES.PAYMENTS)} element={<PaymentsManagementPage />} />
          <Route path={routeSubpath(ROUTES.PROVIDER_REGISTRY)} element={<ProviderRegistryPage />} />
          <Route path={routeSubpath(ROUTES.OUTBOX)} element={<OutboxManagementPage />} />
          <Route path={routeSubpath(ROUTES.IDEMPOTENCY)} element={<IdempotencyManagementPage />} />
          <Route path={routeSubpath(ROUTES.RECONCILIATION)} element={<ReconciliationManagementPage />} />
          <Route path={routeSubpath(ROUTES.INTERNAL_REQUESTS)} element={<InternalRequestsPage />} />
          <Route path="*" element={<Navigate to={ROUTES.HOME} replace />} />
        </Route>
      </Routes>
    </LocaleProvider>
  );
}

export default App;

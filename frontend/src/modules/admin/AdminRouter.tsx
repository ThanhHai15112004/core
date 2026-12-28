import React, { Suspense } from 'react';
import { Loader2 } from 'lucide-react';
import { Navigate, Route, Routes, lazyNamed, useParams } from '@core/router';
import { ADMIN_BASE_PATH } from './constants/admin.constants';
import {
  canAccessAdminPage,
  getAdminPageDef,
  resolveAdminPage,
} from './constants/navigation';
import { useAdminAuth } from './context/admin-auth-context';
import { AdminForbiddenPage } from './pages/AdminForbiddenPage';
import { AdminShell } from './shell/AdminShell';

const AdminOverviewPage = lazyNamed(
  () => import('./pages/overview/AdminOverviewPage'),
  'AdminOverviewPage',
);

const AdminUsersHubPage = lazyNamed(
  () => import('./pages/users/AdminUsersHubPage'),
  'AdminUsersHubPage',
);

const AdminRolesHubPage = lazyNamed(
  () => import('./pages/roles/AdminRolesHubPage'),
  'AdminRolesHubPage',
);

const AdminOrganizationsHubPage = lazyNamed(
  () => import('./pages/organizations/AdminOrganizationsHubPage'),
  'AdminOrganizationsHubPage',
);

const AdminAccessHubPage = lazyNamed(
  () => import('./pages/access/AdminAccessHubPage'),
  'AdminAccessHubPage',
);

const AdminCodesHubPage = lazyNamed(
  () => import('./pages/codes/AdminCodesHubPage'),
  'AdminCodesHubPage',
);

const AdminSettingsHubPage = lazyNamed(
  () => import('./pages/settings/AdminSettingsHubPage'),
  'AdminSettingsHubPage',
);

const AdminFeatureFlagsHubPage = lazyNamed(
  () => import('./pages/feature-flags/AdminFeatureFlagsHubPage'),
  'AdminFeatureFlagsHubPage',
);

const AdminLocalizationSequencesHubPage = lazyNamed(
  () => import('./pages/localization-sequences/AdminLocalizationSequencesHubPage'),
  'AdminLocalizationSequencesHubPage',
);

const AdminNavigationFieldsHubPage = lazyNamed(
  () => import('./pages/navigation-fields/AdminNavigationFieldsHubPage'),
  'AdminNavigationFieldsHubPage',
);

const AdminWorkflowsHubPage = lazyNamed(
  () => import('./pages/workflows/AdminWorkflowsHubPage'),
  'AdminWorkflowsHubPage',
);

const AdminCalendarTemplatesHubPage = lazyNamed(
  () => import('./pages/calendar-templates/AdminCalendarTemplatesHubPage'),
  'AdminCalendarTemplatesHubPage',
);

const AdminFilesHubPage = lazyNamed(
  () => import('./pages/files/AdminFilesHubPage'),
  'AdminFilesHubPage',
);

const AdminDataHubPage = lazyNamed(
  () => import('./pages/data-hub/AdminDataHubPage'),
  'AdminDataHubPage',
);

const AdminNotificationsHubPage = lazyNamed(
  () => import('./pages/notifications/AdminNotificationsHubPage'),
  'AdminNotificationsHubPage',
);

const AdminProvidersPaymentsHubPage = lazyNamed(
  () => import('./pages/providers-payments/AdminProvidersPaymentsHubPage'),
  'AdminProvidersPaymentsHubPage',
);

const AdminWebhooksHubPage = lazyNamed(
  () => import('./pages/webhooks/AdminWebhooksHubPage'),
  'AdminWebhooksHubPage',
);

const AdminReliabilityHubPage = lazyNamed(
  () => import('./pages/reliability/AdminReliabilityHubPage'),
  'AdminReliabilityHubPage',
);

const AdminGovernanceHubPage = lazyNamed(
  () => import('./pages/governance/AdminGovernanceHubPage'),
  'AdminGovernanceHubPage',
);

const AdminRouteFallback: React.FC = () => (
  <div className="flex min-h-[240px] items-center justify-center">
    <Loader2 className="size-6 animate-spin text-primary" />
  </div>
);

const AdminSectionView: React.FC = () => {
  const { section } = useParams<{ section: string }>();
  const { isSuperAdmin, hasPermission } = useAdminAuth();
  const pageId = resolveAdminPage(section);
  const pageDef = getAdminPageDef(pageId);

  const renderContent = () => {
    if (!canAccessAdminPage(pageDef, isSuperAdmin, hasPermission)) {
      return <AdminForbiddenPage page={pageDef} />;
    }
    if (pageId === 'overview') return <AdminOverviewPage />;
    if (pageId === 'users') return <AdminUsersHubPage />;
    if (pageId === 'roles') return <AdminRolesHubPage />;
    if (pageId === 'organizations') return <AdminOrganizationsHubPage />;
    if (pageId === 'access') return <AdminAccessHubPage />;
    if (pageId === 'codes') return <AdminCodesHubPage />;
    if (pageId === 'settings') return <AdminSettingsHubPage />;
    if (pageId === 'feature-flags') return <AdminFeatureFlagsHubPage />;
    if (pageId === 'localization-sequences') return <AdminLocalizationSequencesHubPage />;
    if (pageId === 'navigation-fields') return <AdminNavigationFieldsHubPage />;
    if (pageId === 'workflows') return <AdminWorkflowsHubPage />;
    if (pageId === 'calendar-templates') return <AdminCalendarTemplatesHubPage />;
    if (pageId === 'files') return <AdminFilesHubPage />;
    if (pageId === 'data-hub') return <AdminDataHubPage />;
    if (pageId === 'notifications') return <AdminNotificationsHubPage />;
    if (pageId === 'providers-payments') return <AdminProvidersPaymentsHubPage />;
    if (pageId === 'webhooks') return <AdminWebhooksHubPage />;
    if (pageId === 'reliability') return <AdminReliabilityHubPage />;
    if (pageId === 'governance') return <AdminGovernanceHubPage />;
    return <AdminOverviewPage />;
  };

  return (
    <AdminShell activePage={pageId}>
      <Suspense fallback={<AdminRouteFallback />}>{renderContent()}</Suspense>
    </AdminShell>
  );
};

export const AdminRouter: React.FC = () => (
  <Routes>
    <Route
      index
      element={
        <AdminShell activePage="overview">
          <Suspense fallback={<AdminRouteFallback />}>
            <AdminOverviewPage />
          </Suspense>
        </AdminShell>
      }
    />
    <Route path="overview" element={<Navigate to={ADMIN_BASE_PATH} replace />} />
    <Route path=":section/*" element={<AdminSectionView />} />
    <Route path="*" element={<Navigate to={ADMIN_BASE_PATH} replace />} />
  </Routes>
);

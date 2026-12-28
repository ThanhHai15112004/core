import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from '@core/router';
import { AdminRouter } from './AdminRouter';

const authState = {
  isSuperAdmin: true,
  permissions: new Set<string>(),
};

vi.mock('./context/admin-auth-context', () => ({
  useAdminAuth: () => ({
    status: 'authenticated',
    user: null,
    isSuperAdmin: authState.isSuperAdmin,
    hasPermission: (perm: string) => authState.isSuperAdmin || authState.permissions.has(perm),
    hasAnyPermission: (perms: readonly string[]) =>
      authState.isSuperAdmin ||
      perms.length === 0 ||
      perms.some((perm) => authState.permissions.has(perm)),
    login: vi.fn(),
    verifyMfa: vi.fn(),
    logout: vi.fn(),
    refreshUser: vi.fn(),
  }),
}));

vi.mock('./shell/AdminShell', () => ({
  AdminShell: ({ activePage, children }: { activePage: string; children: React.ReactNode }) => (
    <div data-testid="admin-shell" data-active-page={activePage}>
      {children}
    </div>
  ),
}));

vi.mock('./pages/overview/AdminOverviewPage', () => ({
  AdminOverviewPage: () => <div data-testid="admin-overview-page">overview</div>,
}));

vi.mock('./pages/users/AdminUsersHubPage', () => ({
  AdminUsersHubPage: () => <div data-testid="admin-users-hub-page">users-hub</div>,
}));

vi.mock('./pages/roles/AdminRolesHubPage', () => ({
  AdminRolesHubPage: () => <div data-testid="admin-roles-hub-page">roles-hub</div>,
}));

vi.mock('./pages/organizations/AdminOrganizationsHubPage', () => ({
  AdminOrganizationsHubPage: () => <div data-testid="admin-organizations-hub-page">orgs-hub</div>,
}));

vi.mock('./pages/access/AdminAccessHubPage', () => ({
  AdminAccessHubPage: () => <div data-testid="admin-access-hub-page">access-hub</div>,
}));

vi.mock('./pages/codes/AdminCodesHubPage', () => ({
  AdminCodesHubPage: () => <div data-testid="admin-codes-hub-page">codes-hub</div>,
}));

vi.mock('./pages/settings/AdminSettingsHubPage', () => ({
  AdminSettingsHubPage: () => <div data-testid="admin-settings-hub-page">settings-hub</div>,
}));

vi.mock('./pages/feature-flags/AdminFeatureFlagsHubPage', () => ({
  AdminFeatureFlagsHubPage: () => <div data-testid="admin-feature-flags-hub-page">flags-hub</div>,
}));

vi.mock('./pages/localization-sequences/AdminLocalizationSequencesHubPage', () => ({
  AdminLocalizationSequencesHubPage: () => (
    <div data-testid="admin-localization-sequences-hub-page">loc-seq-hub</div>
  ),
}));

vi.mock('./pages/navigation-fields/AdminNavigationFieldsHubPage', () => ({
  AdminNavigationFieldsHubPage: () => (
    <div data-testid="admin-navigation-fields-hub-page">nav-fields-hub</div>
  ),
}));

vi.mock('./pages/workflows/AdminWorkflowsHubPage', () => ({
  AdminWorkflowsHubPage: () => <div data-testid="admin-workflows-hub-page">workflows-hub</div>,
}));

vi.mock('./pages/calendar-templates/AdminCalendarTemplatesHubPage', () => ({
  AdminCalendarTemplatesHubPage: () => (
    <div data-testid="admin-calendar-templates-hub-page">calendar-templates-hub</div>
  ),
}));

vi.mock('./pages/files/AdminFilesHubPage', () => ({
  AdminFilesHubPage: () => <div data-testid="admin-files-hub-page">files-hub</div>,
}));

vi.mock('./pages/data-hub/AdminDataHubPage', () => ({
  AdminDataHubPage: () => <div data-testid="admin-data-hub-page">data-hub</div>,
}));

vi.mock('./pages/notifications/AdminNotificationsHubPage', () => ({
  AdminNotificationsHubPage: () => (
    <div data-testid="admin-notifications-hub-page">notifications-hub</div>
  ),
}));

vi.mock('./pages/providers-payments/AdminProvidersPaymentsHubPage', () => ({
  AdminProvidersPaymentsHubPage: () => (
    <div data-testid="admin-providers-payments-hub-page">providers-payments-hub</div>
  ),
}));

vi.mock('./pages/webhooks/AdminWebhooksHubPage', () => ({
  AdminWebhooksHubPage: () => (
    <div data-testid="admin-webhooks-hub-page">webhooks-hub</div>
  ),
}));

vi.mock('./pages/reliability/AdminReliabilityHubPage', () => ({
  AdminReliabilityHubPage: () => (
    <div data-testid="admin-reliability-hub-page">reliability-hub</div>
  ),
}));

vi.mock('./pages/governance/AdminGovernanceHubPage', () => ({
  AdminGovernanceHubPage: () => (
    <div data-testid="admin-governance-hub-page">governance-hub</div>
  ),
}));

vi.mock('@core/i18n/index', () => ({
  useLocale: () => ({
    locale: 'vi',
    setLocale: vi.fn(),
    toggleLocale: vi.fn(),
    t: (key: string, vars?: Record<string, unknown>) =>
      vars ? `${key}:${JSON.stringify(vars)}` : key,
  }),
}));

function renderAdminAt(initialEntry: string) {
  return render(
    <MemoryRouter initialEntries={[initialEntry]}>
      <Routes>
        <Route path="/admin/*" element={<AdminRouter />} />
      </Routes>
    </MemoryRouter>,
  );
}

beforeEach(() => {
  authState.isSuperAdmin = true;
  authState.permissions = new Set<string>();
});

afterEach(cleanup);

describe('AdminRouter', () => {
  it('renders AdminOverviewPage at /admin', async () => {
    renderAdminAt('/admin');
    expect(screen.getByTestId('admin-shell').getAttribute('data-active-page')).toBe('overview');
    expect(await screen.findByTestId('admin-overview-page')).toBeTruthy();
  });

  it('renders AdminUsersHubPage lazily for /admin/users and sub-routes', async () => {
    renderAdminAt('/admin/users/mfa');
    expect(screen.getByTestId('admin-shell').getAttribute('data-active-page')).toBe('users');
    expect(await screen.findByTestId('admin-users-hub-page')).toBeTruthy();
  });

  it('renders AdminRolesHubPage lazily for /admin/roles and sub-routes', async () => {
    renderAdminAt('/admin/roles/matrix');
    expect(screen.getByTestId('admin-shell').getAttribute('data-active-page')).toBe('roles');
    expect(await screen.findByTestId('admin-roles-hub-page')).toBeTruthy();
  });

  it('renders AdminOrganizationsHubPage lazily for /admin/organizations and sub-routes', async () => {
    renderAdminAt('/admin/organizations/members');
    expect(screen.getByTestId('admin-shell').getAttribute('data-active-page')).toBe('organizations');
    expect(await screen.findByTestId('admin-organizations-hub-page')).toBeTruthy();
  });

  it('renders AdminAccessHubPage lazily for /admin/access and sub-routes', async () => {
    renderAdminAt('/admin/access/machine');
    expect(screen.getByTestId('admin-shell').getAttribute('data-active-page')).toBe('access');
    expect(await screen.findByTestId('admin-access-hub-page')).toBeTruthy();
  });

  it('renders AdminCodesHubPage and AdminSettingsHubPage lazily', async () => {
    renderAdminAt('/admin/codes');
    expect(screen.getByTestId('admin-shell').getAttribute('data-active-page')).toBe('codes');
    expect(await screen.findByTestId('admin-codes-hub-page')).toBeTruthy();
    cleanup();

    renderAdminAt('/admin/settings/history');
    expect(screen.getByTestId('admin-shell').getAttribute('data-active-page')).toBe('settings');
    expect(await screen.findByTestId('admin-settings-hub-page')).toBeTruthy();
    cleanup();

    renderAdminAt('/admin/feature-flags/simulator');
    expect(screen.getByTestId('admin-shell').getAttribute('data-active-page')).toBe('feature-flags');
    expect(await screen.findByTestId('admin-feature-flags-hub-page')).toBeTruthy();
    cleanup();

    renderAdminAt('/admin/localization-sequences/sequences');
    expect(screen.getByTestId('admin-shell').getAttribute('data-active-page')).toBe(
      'localization-sequences',
    );
    expect(await screen.findByTestId('admin-localization-sequences-hub-page')).toBeTruthy();
    cleanup();

    renderAdminAt('/admin/navigation-fields/fields');
    expect(screen.getByTestId('admin-shell').getAttribute('data-active-page')).toBe(
      'navigation-fields',
    );
    expect(await screen.findByTestId('admin-navigation-fields-hub-page')).toBeTruthy();
    cleanup();

    renderAdminAt('/admin/workflows/definitions');
    expect(screen.getByTestId('admin-shell').getAttribute('data-active-page')).toBe('workflows');
    expect(await screen.findByTestId('admin-workflows-hub-page')).toBeTruthy();
    cleanup();

    renderAdminAt('/admin/calendar-templates/templates');
    expect(screen.getByTestId('admin-shell').getAttribute('data-active-page')).toBe(
      'calendar-templates',
    );
    expect(await screen.findByTestId('admin-calendar-templates-hub-page')).toBeTruthy();
    cleanup();

    renderAdminAt('/admin/files/trash');
    expect(screen.getByTestId('admin-shell').getAttribute('data-active-page')).toBe('files');
    expect(await screen.findByTestId('admin-files-hub-page')).toBeTruthy();
    cleanup();

    renderAdminAt('/admin/data-hub/reports');
    expect(screen.getByTestId('admin-shell').getAttribute('data-active-page')).toBe('data-hub');
    expect(await screen.findByTestId('admin-data-hub-page')).toBeTruthy();
    cleanup();

    renderAdminAt('/admin/notifications/deliveries');
    expect(screen.getByTestId('admin-shell').getAttribute('data-active-page')).toBe('notifications');
    expect(await screen.findByTestId('admin-notifications-hub-page')).toBeTruthy();
    cleanup();

    renderAdminAt('/admin/providers-payments/payments');
    expect(screen.getByTestId('admin-shell').getAttribute('data-active-page')).toBe(
      'providers-payments',
    );
    expect(await screen.findByTestId('admin-providers-payments-hub-page')).toBeTruthy();
    cleanup();

    renderAdminAt('/admin/webhooks/deliveries');
    expect(screen.getByTestId('admin-shell').getAttribute('data-active-page')).toBe('webhooks');
    expect(await screen.findByTestId('admin-webhooks-hub-page')).toBeTruthy();
    cleanup();

    renderAdminAt('/admin/reliability/idempotency');
    expect(screen.getByTestId('admin-shell').getAttribute('data-active-page')).toBe('reliability');
    expect(await screen.findByTestId('admin-reliability-hub-page')).toBeTruthy();
    cleanup();

    renderAdminAt('/admin/governance/compliance');
    expect(screen.getByTestId('admin-shell').getAttribute('data-active-page')).toBe('governance');
    expect(await screen.findByTestId('admin-governance-hub-page')).toBeTruthy();
  });

  it('redirects unknown section slugs safely to overview', () => {
    renderAdminAt('/admin/unknown-hub-xyz');
    expect(screen.getByTestId('admin-shell').getAttribute('data-active-page')).toBe('overview');
    expect(screen.getByTestId('admin-overview-page')).toBeTruthy();
  });

  it('enforces RBAC route guard: allows permitted pages and renders 403 Forbidden otherwise', async () => {
    authState.isSuperAdmin = false;
    authState.permissions = new Set(['files.read']);

    renderAdminAt('/admin/files');
    expect(await screen.findByTestId('admin-files-hub-page')).toBeTruthy();
    cleanup();

    renderAdminAt('/admin/roles');
    expect(screen.getByTestId('admin-forbidden-page')).toBeTruthy();
    expect(screen.queryByTestId('admin-roles-hub-page')).toBeNull();
    cleanup();

    renderAdminAt('/admin/governance/compliance');
    expect(screen.getByTestId('admin-forbidden-page')).toBeTruthy();
    expect(screen.queryByTestId('admin-governance-hub-page')).toBeNull();
  });
});

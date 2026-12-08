import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { DataProvider } from '@core/data';
import { MemoryRouter, Route, Routes } from '@core/router';
import { ThemeProvider } from '@core/theme';
import { TooltipProvider } from '@core/ui/primitives';
import { AdminRolesHubPage } from './AdminRolesHubPage';

const listRolesMock = vi.fn();
const getRoleByIdMock = vi.fn();
const listGroupedPermsMock = vi.fn();
const listAssignedUsersMock = vi.fn();
const getMatrixMock = vi.fn();
const listOrphansMock = vi.fn();
const getEffectiveScopeMock = vi.fn();
const listCustomRulesMock = vi.fn();
const getOverviewMock = vi.fn();
const listTargetsMock = vi.fn();
const listGrantsMock = vi.fn();

vi.mock('../../services/admin-roles.api', () => ({
  adminRolesApi: {
    listRoles: () => listRolesMock(),
    getRoleById: (id: number) => getRoleByIdMock(id),
    listPermissionsGrouped: () => listGroupedPermsMock(),
    listAssignedUsers: (id: number) => listAssignedUsersMock(id),
    getPermissionMatrix: () => getMatrixMock(),
    listOrphanedPermissions: () => listOrphansMock(),
    getMyEffectiveDataScope: () => getEffectiveScopeMock(),
    listCustomScopeRules: () => listCustomRulesMock(),
    getOverview: () => getOverviewMock(),
    listTargets: () => listTargetsMock(),
    listGrants: () => listGrantsMock(),
    listBreakGlass: () => Promise.resolve([]),
    listAlerts: () => Promise.resolve([]),
    listReviews: () => Promise.resolve([]),
  },
}));

vi.mock('../../context/admin-auth-context', () => ({
  useAdminAuth: () => ({
    user: { id: 1, fullName: 'Super Admin', username: 'superadmin' },
    isSuperAdmin: true,
    hasPermission: () => true,
  }),
}));

vi.mock('@core/i18n/index', () => ({
  useLocale: () => ({
    locale: 'vi',
    setLocale: vi.fn(),
    toggleLocale: vi.fn(),
    t: (key: string, vars?: Record<string, unknown>) =>
      vars ? `${key}:${JSON.stringify(vars)}` : key,
    formatTime: () => '15:00',
    formatRelative: () => '1m',
  }),
}));

const SAMPLE_ROLE = {
  id: 1,
  code: 'super_admin',
  name: 'Super Admin',
  description: 'Full access',
  isSystem: true,
  dataScope: 1,
  dataScopeName: 'ALL',
  status: 1,
  statusName: 'ACTIVE',
  permissionIds: [1],
  permissions: ['users.read'],
  userCount: 2,
  createdAt: '2026-12-01T00:00:00Z',
  updatedAt: '2026-12-07T00:00:00Z',
};

function renderRolesHub(initialPath = '/admin/roles') {
  return render(
    <MemoryRouter initialEntries={[initialPath]}>
      <ThemeProvider surface="admin" defaultTheme="light">
        <DataProvider>
          <TooltipProvider>
            <Routes>
              <Route path="/admin/roles/*" element={<AdminRolesHubPage />} />
            </Routes>
          </TooltipProvider>
        </DataProvider>
      </ThemeProvider>
    </MemoryRouter>,
  );
}

beforeEach(() => {
  if (typeof globalThis.ResizeObserver === 'undefined') {
    globalThis.ResizeObserver = class {
      observe() {}
      unobserve() {}
      disconnect() {}
    };
  }
  listRolesMock.mockResolvedValue([SAMPLE_ROLE]);
  getRoleByIdMock.mockResolvedValue(SAMPLE_ROLE);
  listGroupedPermsMock.mockResolvedValue([
    {
      module: 'users',
      moduleDisplayName: 'Users',
      featureGroup: 'core',
      totalPermissions: 1,
      permissions: [
        {
          id: 1,
          code: 'users.read',
          name: 'Read users',
          module: 'users',
          featureGroup: 'core',
          description: null,
          status: 1,
          statusName: 'ACTIVE',
          isOrphaned: false,
        },
      ],
    },
  ]);
  listAssignedUsersMock.mockResolvedValue([]);
  getMatrixMock.mockResolvedValue({
    roles: [
      {
        id: 1,
        code: 'super_admin',
        name: 'Super Admin',
        isSystem: true,
        dataScope: 1,
        dataScopeName: 'ALL',
        status: 1,
        statusName: 'ACTIVE',
        totalGrantedPermissions: 1,
      },
    ],
    modules: ['users'],
    rows: [
      {
        permissionId: 1,
        code: 'users.read',
        name: 'Read users',
        module: 'users',
        featureGroup: 'core',
        isOrphaned: false,
        grantedRoleIds: [1],
        grantedRoleCodes: ['super_admin'],
        roleGrants: { '1': true },
      },
    ],
    summary: {
      totalRoles: 1,
      totalPermissions: 1,
      totalOrphanedPermissions: 0,
    },
  });
  listOrphansMock.mockResolvedValue([]);
  getEffectiveScopeMock.mockResolvedValue({
    filter: {
      isUnrestricted: true,
      effectiveScope: 1,
      effectiveScopeName: 'ALL',
      grantedScopes: [1],
      allowedUserIds: [],
      allowedOrganizationUnitIds: [],
      customAttributes: {},
      appliedRuleCodes: [],
    },
    registeredCustomRules: [],
  });
  listCustomRulesMock.mockResolvedValue([]);
  getOverviewMock.mockResolvedValue({
    targetsTotal: 3,
    targetsEnabled: 3,
    pendingGrantsCount: 1,
    activeGrantsCount: 0,
    breakGlassTotal: 1,
    breakGlassActiveCount: 0,
    unacknowledgedAlertsCount: 2,
    openReviewsCount: 1,
    standingPrivilegedUsersCount: 2,
  });
  listTargetsMock.mockResolvedValue([
    {
      id: 10,
      targetType: 'PERMISSION',
      targetCode: 'roles.manage',
      displayName: 'Manage Roles',
      description: null,
      sensitivityLevel: 'CRITICAL',
      requireMfaStepUp: true,
      requireApproval: true,
      autoApproveAllowed: false,
      maxGrantMinutes: 60,
      alertOnUse: true,
      reviewIntervalDays: 30,
      isEnabled: true,
      createdAt: '2026-12-01T00:00:00Z',
      updatedAt: '2026-12-01T00:00:00Z',
    },
  ]);
  listGrantsMock.mockResolvedValue([]);
});

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe('AdminRolesHubPage', () => {
  it('renders roles directory and opens 3-tab RoleDetailDrawer on row click', async () => {
    renderRolesHub('/admin/roles');
    expect(await screen.findByText('Super Admin')).toBeTruthy();

    fireEvent.click(screen.getByText('Super Admin'));
    expect(await screen.findByText('admin.roles.drawer.tabPermissions')).toBeTruthy();
    expect(screen.getByText('admin.roles.drawer.tabUsers')).toBeTruthy();
  });

  it('renders permission matrix sub-route and sync trigger', async () => {
    renderRolesHub('/admin/roles/matrix');
    expect(await screen.findByText('users.read')).toBeTruthy();
    expect(screen.getByText('admin.roles.matrix.syncBtn')).toBeTruthy();
  });

  it('renders data scopes sub-route and custom scope rules section', async () => {
    renderRolesHub('/admin/roles/scopes');
    expect(await screen.findByText('admin.roles.scopes.effectiveTitle')).toBeTruthy();
    expect(screen.getByText('admin.roles.scopes.rulesTitle')).toBeTruthy();
  });

  it('renders privileged access sub-route and switches to JIT grants panel', async () => {
    renderRolesHub('/admin/roles/privileged');
    expect(await screen.findByText('Manage Roles')).toBeTruthy();

    fireEvent.click(screen.getByText('admin.roles.pam.subTabs.grants'));
    expect(await screen.findByText('admin.roles.pam.grants.requestBtn')).toBeTruthy();
  });
});

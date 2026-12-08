import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { DataProvider } from '@core/data';
import { MemoryRouter, Route, Routes } from '@core/router';
import { ThemeProvider } from '@core/theme';
import { TooltipProvider } from '@core/ui/primitives';
import { AdminOrganizationsHubPage } from './AdminOrganizationsHubPage';

const getStatsMock = vi.fn();
const getTreeMock = vi.fn();
const listMock = vi.fn();
const listUsersForOrgMock = vi.fn();
const listMembersMock = vi.fn();
const assessMoveImpactMock = vi.fn();

vi.mock('../../services/admin-organizations.api', () => ({
  adminOrganizationsApi: {
    getStats: () => getStatsMock(),
    getTree: (q: unknown) => getTreeMock(q),
    list: () => listMock(),
    listUsersForOrg: (q: unknown) => listUsersForOrgMock(q),
    listMembers: (q: unknown) => listMembersMock(q),
    assessMoveImpact: (id: number, parentId: number | null) => assessMoveImpactMock(id, parentId),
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

const SAMPLE_TREE = [
  {
    id: 1,
    code: 'HQ_HCM',
    name: 'Tru so Chinh HCM',
    type: 1,
    typeName: 'HEADQUARTERS',
    parentId: null,
    managerId: 1,
    managerName: 'Nguyen Thai Son',
    status: 1 as const,
    statusName: 'ACTIVE' as const,
    description: 'Head office',
    createdAt: '2026-12-01T00:00:00Z',
    updatedAt: '2026-12-07T00:00:00Z',
    depth: 0,
    path: '/1/',
    childrenCount: 1,
    descendantCount: 1,
    children: [
      {
        id: 2,
        code: 'DEPT_IT',
        name: 'Phong Cong nghe',
        type: 3,
        typeName: 'DEPARTMENT',
        parentId: 1,
        managerId: null,
        managerName: null,
        status: 1 as const,
        statusName: 'ACTIVE' as const,
        description: null,
        createdAt: '2026-12-01T00:00:00Z',
        updatedAt: '2026-12-07T00:00:00Z',
        depth: 1,
        path: '/1/2/',
        childrenCount: 0,
        descendantCount: 0,
        children: [],
      },
    ],
  },
];

function renderOrgsHub(initialPath = '/admin/organizations') {
  return render(
    <MemoryRouter initialEntries={[initialPath]}>
      <ThemeProvider surface="admin" defaultTheme="light">
        <DataProvider>
          <TooltipProvider>
            <Routes>
              <Route path="/admin/organizations/*" element={<AdminOrganizationsHubPage />} />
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
  getStatsMock.mockResolvedValue({
    totalUnits: 2,
    activeUnits: 2,
    inactiveUnits: 0,
    archivedUnits: 0,
    rootUnits: 1,
    maxDepthObserved: 2,
    maxDepthAllowed: 6,
    byType: { headquarters: 1, branch: 0, department: 1, team: 0, custom: 0 },
  });
  getTreeMock.mockResolvedValue(SAMPLE_TREE);
  listMock.mockResolvedValue(SAMPLE_TREE);
  listUsersForOrgMock.mockResolvedValue({ data: [], meta: { totalItems: 0 } });
  listMembersMock.mockResolvedValue([
    {
      id: 1,
      username: 'superadmin',
      email: 'superadmin@gmail.com',
      fullName: 'Nguyen Thai Son',
      statusName: 'ACTIVE',
      primaryOrganizationUnitId: 1,
      effectiveManagerId: null,
      organizationUnits: [{ organizationUnitId: 1, name: 'Tru so Chinh HCM', isPrimary: true, positionTitle: 'CTO' }],
    },
  ]);
  assessMoveImpactMock.mockResolvedValue({
    unitId: 1,
    unitCode: 'HQ_HCM',
    unitName: 'Tru so Chinh HCM',
    oldParentId: null,
    newParentId: null,
    oldPath: '/1/',
    newPath: '/1/',
    oldDepth: 0,
    newDepth: 0,
    maxDepthInMovedSubtree: 1,
    maxDepthAllowed: 6,
    affectedUnitIds: [1, 2],
    affectedUnitCount: 2,
    directChildrenCount: 1,
    affectedUserCount: 3,
    requiresPermissionScopeRefresh: false,
  });
});

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe('AdminOrganizationsHubPage', () => {
  it('renders 2-column split with org tree and detail pane, plus unit members tab', async () => {
    renderOrgsHub('/admin/organizations');
    expect((await screen.findAllByText('HQ_HCM')).length).toBeGreaterThanOrEqual(2);
    expect(screen.getByText('DEPT_IT')).toBeTruthy();

    fireEvent.click(screen.getByText('admin.organizations.detail.tabMembers'));
    expect(await screen.findByText('Nguyen Thai Son')).toBeTruthy();
  });

  it('opens OrgMoveDialog and displays move impact assessment', async () => {
    renderOrgsHub('/admin/organizations');
    expect((await screen.findAllByText('HQ_HCM')).length).toBeGreaterThanOrEqual(1);

    fireEvent.click(screen.getByText('admin.organizations.actions.move'));
    expect(await screen.findByText('admin.organizations.move.impactTitle')).toBeTruthy();
  });

  it('renders members & transfers sub-route directory cleanly', async () => {
    renderOrgsHub('/admin/organizations/members');
    expect(await screen.findByText('Nguyen Thai Son')).toBeTruthy();
    expect(screen.getByText('CTO')).toBeTruthy();
  });
});

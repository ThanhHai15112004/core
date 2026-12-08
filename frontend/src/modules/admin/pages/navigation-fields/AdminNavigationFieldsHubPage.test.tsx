import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { DataProvider } from '@core/data';
import { MemoryRouter, Route, Routes } from '@core/router';
import { ThemeProvider } from '@core/theme';
import { TooltipProvider } from '@core/ui/primitives';
import { AdminNavigationFieldsHubPage } from './AdminNavigationFieldsHubPage';

const listMenusMock = vi.fn();
const getMenuTreeMock = vi.fn();
const toggleMenuMock = vi.fn();
const listExtensibleEntitiesMock = vi.fn();
const listDefinitionsMock = vi.fn();
const listAllHistoriesMock = vi.fn();

vi.mock('../../services/admin-navigation-fields.api', () => ({
  adminNavigationFieldsApi: {
    listMenus: () => listMenusMock(),
    getMenuTree: (params: Record<string, unknown>) => getMenuTreeMock(params),
    toggleMenu: (code: string, payload: Record<string, unknown>) => toggleMenuMock(code, payload),
    syncMenus: vi.fn(),
    invalidateMenuCache: vi.fn(),
    createMenu: vi.fn(),
    updateMenu: vi.fn(),
    reorderMenus: vi.fn(),
    deleteMenu: vi.fn(),
    listExtensibleEntities: () => listExtensibleEntitiesMock(),
    listDefinitions: () => listDefinitionsMock(),
    createDefinition: vi.fn(),
    updateDefinition: vi.fn(),
    upsertOptions: vi.fn(),
    listAllHistories: () => listAllHistoriesMock(),
    listDefinitionHistories: () => Promise.resolve([]),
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
    formatTime: () => '17:00',
    formatRelative: () => '1m',
  }),
}));

function renderNavFieldsHub(initialPath = '/admin/navigation-fields') {
  return render(
    <MemoryRouter initialEntries={[initialPath]}>
      <ThemeProvider surface="admin" defaultTheme="light">
        <DataProvider>
          <TooltipProvider>
            <Routes>
              <Route
                path="/admin/navigation-fields/*"
                element={<AdminNavigationFieldsHubPage />}
              />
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
  listMenusMock.mockResolvedValue([
    {
      id: 1,
      code: 'admin.users',
      module: 'users',
      name: 'Quản lý người dùng',
      status: 1,
      statusName: 'ACTIVE',
      link: '/admin/users',
      linkApi: '/api/v1/users',
      type: 2,
      typeName: 'ITEM',
      parent: null,
      parentCode: null,
      level: 1,
      key: 'users.read',
      numOrder: 10,
      icon: 'Users',
      position: 'SIDEBAR',
      updatedAt: '2026-12-07T08:00:00Z',
    },
  ]);
  getMenuTreeMock.mockResolvedValue({
    position: 'SIDEBAR',
    cacheVersion: 3,
    fromCache: true,
    totalNodes: 1,
    items: [
      {
        id: 1,
        code: 'admin.users',
        module: 'users',
        name: 'Quản lý người dùng',
        status: 1,
        statusName: 'ACTIVE',
        link: '/admin/users',
        linkApi: '/api/v1/users',
        type: 2,
        typeName: 'ITEM',
        parent: null,
        parentCode: null,
        level: 1,
        key: 'users.read',
        numOrder: 10,
        icon: 'Users',
        position: 'SIDEBAR',
        updatedAt: '2026-12-07T08:00:00Z',
        children: [],
      },
    ],
  });
  toggleMenuMock.mockResolvedValue({ code: 'admin.users', status: 0 });
  listExtensibleEntitiesMock.mockResolvedValue([
    {
      code: 'users',
      module: 'users',
      name: 'Hồ sơ người dùng',
      description: null,
      totalFieldsCount: 1,
      activeFieldsCount: 1,
      indexedFieldsCount: 1,
    },
  ]);
  listDefinitionsMock.mockResolvedValue([
    {
      id: 11,
      entityCode: 'users',
      module: 'users',
      fieldKey: 'employee_grade',
      name: 'Cấp bậc nhân sự',
      description: 'Phân loại cấp bậc',
      dataType: 'SELECT',
      isRequired: false,
      defaultValue: null,
      validationRules: null,
      codeTypeCode: null,
      viewPermission: null,
      editPermission: null,
      allowedViewRoles: [],
      allowedEditRoles: [],
      isSensitive: false,
      showInApi: true,
      showInList: true,
      showInDetail: true,
      isIndexed: true,
      sortOrder: 1,
      status: 1,
      statusName: 'ACTIVE',
      isSystem: true,
      version: 1,
      options: [
        {
          optionCode: 'SENIOR',
          label: 'Senior',
          color: null,
          sortOrder: 1,
          isDefault: false,
          status: 1,
        },
      ],
      createdAt: '2026-12-07T08:00:00Z',
      updatedAt: '2026-12-07T08:00:00Z',
    },
  ]);
  listAllHistoriesMock.mockResolvedValue([
    {
      id: 21,
      fieldId: 11,
      entityCode: 'users',
      fieldKey: 'employee_grade',
      actionType: 'UPDATE',
      changedFields: ['sortOrder', 'options'],
      beforeSnapshot: null,
      afterSnapshot: null,
      actorUserId: 1,
      reason: 'Updated grade options',
      createdAt: '2026-12-07T09:00:00Z',
    },
  ]);
});

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe('AdminNavigationFieldsHubPage', () => {
  it('renders menus table, calls toggleMenu, and switches to tree view', async () => {
    renderNavFieldsHub('/admin/navigation-fields');

    expect(await screen.findByText('Quản lý người dùng')).toBeTruthy();
    expect(screen.getByText('admin.users')).toBeTruthy();

    fireEvent.click(screen.getByRole('switch'));
    await waitFor(() => {
      expect(toggleMenuMock).toHaveBeenCalledWith('admin.users', { status: 0 });
    });

    fireEvent.click(screen.getByRole('button', { name: 'admin.navigationFields.actions.viewTree' }));
    await waitFor(() => {
      expect(getMenuTreeMock).toHaveBeenCalledWith({
        position: 'SIDEBAR',
        includeInactive: true,
      });
    });
  });

  it('renders extensible entities, custom fields table, and opens SELECT options dialog', async () => {
    renderNavFieldsHub('/admin/navigation-fields/fields');

    expect(await screen.findByText('Hồ sơ người dùng')).toBeTruthy();
    expect(screen.getByText('Cấp bậc nhân sự')).toBeTruthy();

    fireEvent.click(
      screen.getByRole('button', { name: 'admin.navigationFields.actions.manageOptions' }),
    );
    expect(await screen.findByDisplayValue('SENIOR')).toBeTruthy();
  });

  it('renders global custom field history logs', async () => {
    renderNavFieldsHub('/admin/navigation-fields/history');

    expect(await screen.findByText('users.employee_grade')).toBeTruthy();
    expect(screen.getByText('sortOrder, options · Updated grade options')).toBeTruthy();
  });
});

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { DataProvider } from '@core/data';
import { MemoryRouter, Route, Routes } from '@core/router';
import { ThemeProvider } from '@core/theme';
import { TooltipProvider } from '@core/ui/primitives';
import { AdminSettingsHubPage } from './AdminSettingsHubPage';

const listGroupsMock = vi.fn();
const listSettingsMock = vi.fn();
const listHistoryMock = vi.fn();
const listOrgsMock = vi.fn();

vi.mock('../../services/admin-settings.api', () => ({
  adminSettingsApi: {
    listGroups: () => listGroupsMock(),
    listSettings: () => listSettingsMock(),
    listSettingHistory: () => listHistoryMock(),
    listOrganizationUnits: () => listOrgsMock(),
  },
}));

vi.mock('./ModuleSwitchesTab', () => ({
  ModuleSwitchesTab: () => <div data-testid="module-switches" />,
}));

const auth = { isSuperAdmin: true, permissions: ['settings.read'] };
vi.mock('../../context/admin-auth-context', () => ({
  useAdminAuth: () => ({
    user: { id: 1, fullName: 'Super Admin', username: 'superadmin' },
    isSuperAdmin: auth.isSuperAdmin,
    hasPermission: (permission: string) => auth.isSuperAdmin || auth.permissions.includes(permission),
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

function renderSettingsHub(initialPath = '/admin/settings') {
  return render(
    <MemoryRouter initialEntries={[initialPath]}>
      <ThemeProvider surface="admin" defaultTheme="light">
        <DataProvider>
          <TooltipProvider>
            <Routes>
              <Route path="/admin/settings/*" element={<AdminSettingsHubPage />} />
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
  listGroupsMock.mockResolvedValue([
    {
      id: 1,
      code: 'general',
      module: 'core',
      name: 'Cau hinh chung',
      description: null,
      icon: null,
      sortOrder: 1,
      isSystem: true,
      status: 1,
      statusName: 'ACTIVE',
      settingCount: 1,
    },
  ]);
  listSettingsMock.mockResolvedValue([
    {
      id: 10,
      groupId: 1,
      key: 'app.site_name',
      groupCode: 'general',
      module: 'core',
      namespace: 'app',
      name: 'Ten he thong',
      description: 'Ten hien thi',
      valueType: 1,
      valueTypeName: 'TEXT',
      value: 'Core ERP',
      globalValue: 'Core ERP',
      defaultValue: 'Core',
      validationRules: null,
      isSensitive: false,
      isEncrypted: false,
      hasValue: true,
      allowUnitOverride: true,
      isSystem: true,
      sortOrder: 1,
      status: 1,
      statusName: 'ACTIVE',
      resolvedSource: 'GLOBAL',
      resolvedEnvironment: 'GLOBAL',
      resolvedOrganizationUnitId: null,
      scopeOverrides: [],
      updatedBy: 1,
      updatedAt: '2026-12-07T07:00:00Z',
    },
  ]);
  listHistoryMock.mockResolvedValue([
    {
      id: 1,
      settingId: 10,
      settingKey: 'app.site_name',
      environmentCode: 0,
      environment: 'GLOBAL',
      organizationUnitId: null,
      valueType: 1,
      valueTypeName: 'TEXT',
      oldValue: 'Core',
      newValue: 'Core ERP',
      actorUserId: 1,
      actorIdentifier: 'superadmin',
      reason: 'Initial update',
      ipAddress: '127.0.0.1',
      createdAt: '2026-12-07T07:00:00Z',
    },
  ]);
  listOrgsMock.mockResolvedValue([]);
});

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe('AdminSettingsHubPage', () => {
  it('renders groups and settings, and shows Batch Save bar on edit', async () => {
    renderSettingsHub('/admin/settings');
    expect(await screen.findByText('Ten he thong')).toBeTruthy();

    const input = screen.getByDisplayValue('Core ERP');
    fireEvent.change(input, { target: { value: 'Core Platform' } });
    expect(await screen.findByText('admin.settings.editor.batchTitle:{"count":1}')).toBeTruthy();
  });

  it('renders global settings change history tab', async () => {
    renderSettingsHub('/admin/settings/history');
    expect(await screen.findByText('app.site_name')).toBeTruthy();
    expect(screen.getByText('superadmin')).toBeTruthy();
  });

  it('opens the module switches only for people who can manage settings', async () => {
    renderSettingsHub('/admin/settings/modules');
    expect(screen.getByTestId('module-switches')).toBeTruthy();
    cleanup();

    auth.isSuperAdmin = false;
    renderSettingsHub('/admin/settings/modules');
    expect(await screen.findByText('Ten he thong')).toBeTruthy();
    expect(screen.queryByTestId('module-switches')).toBeNull();
    expect(screen.queryByText('admin.settings.tabs.modules')).toBeNull();
    auth.isSuperAdmin = true;
  });
});

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { DataProvider } from '@core/data';
import { MemoryRouter, Route, Routes } from '@core/router';
import { ThemeProvider } from '@core/theme';
import { TooltipProvider } from '@core/ui/primitives';
import { AdminCodesHubPage } from './AdminCodesHubPage';

const listCodeTypesMock = vi.fn();
const listCodeValuesMock = vi.fn();

vi.mock('../../services/admin-codes.api', () => ({
  adminCodesApi: {
    listCodeTypes: () => listCodeTypesMock(),
    listCodeValues: (typeCode: string) => listCodeValuesMock(typeCode),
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
  }),
}));

beforeEach(() => {
  if (typeof globalThis.ResizeObserver === 'undefined') {
    globalThis.ResizeObserver = class {
      observe() {}
      unobserve() {}
      disconnect() {}
    };
  }
  listCodeTypesMock.mockResolvedValue([
    {
      id: 1,
      code: 'USER_STATUS',
      module: 'users',
      name: 'Trang thai nguoi dung',
      description: null,
      isSystem: true,
      allowCustomValues: true,
      status: 1,
      totalValues: 1,
    },
  ]);
  listCodeValuesMock.mockResolvedValue([
    {
      typeCode: 'USER_STATUS',
      numericCode: 1,
      code: 'ACTIVE',
      behaviorCode: 'ACTIVE',
      name: 'Active',
      label: 'Hoat dong',
      description: null,
      labels: { vi: 'Hoat dong', en: 'Active' },
      aliases: [],
      color: null,
      icon: null,
      sortOrder: 1,
      isDefault: true,
      isSystem: true,
      metadata: null,
      status: 1,
    },
  ]);
});

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe('AdminCodesHubPage', () => {
  it('renders Master-Detail code types and auto-selected code values', async () => {
    render(
      <MemoryRouter initialEntries={['/admin/codes']}>
        <ThemeProvider surface="admin" defaultTheme="light">
          <DataProvider>
            <TooltipProvider>
              <Routes>
                <Route path="/admin/codes/*" element={<AdminCodesHubPage />} />
              </Routes>
            </TooltipProvider>
          </DataProvider>
        </ThemeProvider>
      </MemoryRouter>,
    );

    expect((await screen.findAllByText('Trang thai nguoi dung')).length).toBeGreaterThanOrEqual(2);
    expect(await screen.findByText('Hoat dong')).toBeTruthy();
  });
});

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { DataProvider } from '@core/data';
import { MemoryRouter, Route, Routes } from '@core/router';
import { ThemeProvider } from '@core/theme';
import { TooltipProvider } from '@core/ui/primitives';
import { AdminAccessHubPage } from './AdminAccessHubPage';

const getSecuritySettingsMock = vi.fn();
const listLoginHistoryMock = vi.fn();
const listServiceAccountsMock = vi.fn();
const listApiClientsMock = vi.fn();
const getUsageLogsMock = vi.fn();
const listPublicProvidersMock = vi.fn();
const listMyAccountsMock = vi.fn();
const listProvidersMock = vi.fn();
const getSummaryMock = vi.fn();
const listEventsMock = vi.fn();
const listScimClientsMock = vi.fn();

vi.mock('../../services/admin-access.api', () => ({
  adminAccessApi: {
    getSecuritySettings: () => getSecuritySettingsMock(),
    listLoginHistory: () => listLoginHistoryMock(),
    listServiceAccounts: () => listServiceAccountsMock(),
    listApiClients: () => listApiClientsMock(),
    getApiClientUsageLogs: () => getUsageLogsMock(),
    listPublicProviders: () => listPublicProvidersMock(),
    listMyAccounts: () => listMyAccountsMock(),
    listDrivers: () => Promise.resolve([]),
    listProviders: () => listProvidersMock(),
    getSsoMonitoringSummary: () => getSummaryMock(),
    listSsoMonitoringEvents: () => listEventsMock(),
    listScimClients: () => listScimClientsMock(),
    listScimUserLinks: () => Promise.resolve([]),
    listScimGroups: () => Promise.resolve([]),
    listScimSyncLogs: () => Promise.resolve([]),
    listScimReconciliations: () => Promise.resolve([]),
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

function renderAccessHub(initialPath = '/admin/access') {
  return render(
    <MemoryRouter initialEntries={[initialPath]}>
      <ThemeProvider surface="admin" defaultTheme="light">
        <DataProvider>
          <TooltipProvider>
            <Routes>
              <Route path="/admin/access/*" element={<AdminAccessHubPage />} />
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
  getSecuritySettingsMock.mockResolvedValue({
    allowEmailRegistration: true,
    allowPhoneRegistration: false,
    requireEmailVerification: false,
    enableLoginAuditLog: true,
    sessionIdleTimeoutMinutes: 30,
    sessionMaxLifetimeMinutes: 1440,
    mfaPolicy: 'OPTIONAL',
    allowedMfaMethods: ['TOTP', 'EMAIL_OTP'],
    otpCooldownSeconds: 60,
    otpMaxAttempts: 5,
  });
  listLoginHistoryMock.mockResolvedValue([
    {
      id: 1,
      userId: 1,
      identifier: 'superadmin@gmail.com',
      eventTypeName: 'LOGIN_SUCCESS',
      statusName: 'SUCCESS',
      deviceName: 'Chrome',
      ipAddress: '127.0.0.1',
      createdAt: '2026-12-07T07:00:00Z',
    },
  ]);
  listServiceAccountsMock.mockResolvedValue([
    {
      id: 1,
      code: 'erp_sync',
      name: 'ERP Integration',
      status: 1,
      statusName: 'ACTIVE',
      isServiceAccount: true,
      userId: null,
      scopes: ['users.read'],
      lastUsedAt: null,
    },
  ]);
  listApiClientsMock.mockResolvedValue([
    {
      id: 10,
      serviceAccountId: 1,
      serviceAccountName: 'ERP Integration',
      name: 'ERP Backend Client',
      clientId: 'cli_abc123',
      secretPrefix: 'sec_12',
      scopes: ['users.read'],
      allowedIps: ['127.0.0.1/32'],
      status: 1,
      statusName: 'ACTIVE',
      tokenVersion: 1,
      lastUsedAt: null,
    },
  ]);
  getUsageLogsMock.mockResolvedValue({ logs: [] });
  listPublicProvidersMock.mockResolvedValue([]);
  listMyAccountsMock.mockResolvedValue([]);
  listProvidersMock.mockResolvedValue([
    {
      id: 1,
      providerCode: 'google',
      driverCode: 'google',
      displayName: 'Google Workspace',
      status: 1,
      statusName: 'ACTIVE',
      isEnabled: true,
      clientId: 'g-client-1',
    },
  ]);
  getSummaryMock.mockResolvedValue({ totalAttempts: 4, successCount: 3, failureCount: 1 });
  listEventsMock.mockResolvedValue({ data: [] });
  listScimClientsMock.mockResolvedValue([
    {
      id: 1,
      code: 'okta_scim',
      name: 'Okta Directory',
      status: 1,
      statusName: 'ACTIVE',
      tokenPrefix: 'scim_px',
      lastUsedAt: null,
    },
  ]);
});

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe('AdminAccessHubPage', () => {
  it('renders auth security settings and login history on /admin/access', async () => {
    renderAccessHub('/admin/access');
    expect(await screen.findByText('superadmin@gmail.com')).toBeTruthy();
    expect(screen.getByText('admin.access.policy.regAndSessionTitle')).toBeTruthy();
  });

  it('renders M2M service accounts & API clients and opens detail drawer', async () => {
    renderAccessHub('/admin/access/machine');
    expect(await screen.findByText('ERP Backend Client')).toBeTruthy();

    fireEvent.click(screen.getByText('ERP Backend Client'));
    expect(await screen.findByText('admin.access.machine.usageLogsTitle')).toBeTruthy();
  });

  it('renders SSO providers on /admin/access/sso', async () => {
    renderAccessHub('/admin/access/sso');
    expect(await screen.findByText('Google Workspace')).toBeTruthy();
  });

  it('renders SCIM clients on /admin/access/scim', async () => {
    renderAccessHub('/admin/access/scim');
    expect(await screen.findByText('Okta Directory')).toBeTruthy();
  });
});

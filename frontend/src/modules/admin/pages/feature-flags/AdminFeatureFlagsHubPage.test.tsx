import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { DataProvider } from '@core/data';
import { MemoryRouter, Route, Routes } from '@core/router';
import { ThemeProvider } from '@core/theme';
import { TooltipProvider } from '@core/ui/primitives';
import { AdminFeatureFlagsHubPage } from './AdminFeatureFlagsHubPage';

const listFeatureFlagsMock = vi.fn();
const toggleFeatureFlagMock = vi.fn();
const evaluateFeatureFlagsMock = vi.fn();
const listHistoryMock = vi.fn();
const listOrgsMock = vi.fn();

vi.mock('../../services/admin-feature-flags.api', () => ({
  adminFeatureFlagsApi: {
    listFeatureFlags: () => listFeatureFlagsMock(),
    toggleFeatureFlag: (key: string, payload: { isEnabled: boolean; reason?: string | null }) =>
      toggleFeatureFlagMock(key, payload),
    evaluateFeatureFlags: (params: Record<string, unknown>) => evaluateFeatureFlagsMock(params),
    listHistory: () => listHistoryMock(),
    listKeyHistory: () => Promise.resolve([]),
    listOrganizationUnits: () => listOrgsMock(),
    syncFeatureFlags: vi.fn(),
    createFeatureFlag: vi.fn(),
    updateFeatureFlag: vi.fn(),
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
    formatTime: () => '16:00',
    formatRelative: () => '1m',
  }),
}));

function renderFeatureFlagsHub(initialPath = '/admin/feature-flags') {
  return render(
    <MemoryRouter initialEntries={[initialPath]}>
      <ThemeProvider surface="admin" defaultTheme="light">
        <DataProvider>
          <TooltipProvider>
            <Routes>
              <Route path="/admin/feature-flags/*" element={<AdminFeatureFlagsHubPage />} />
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
  listFeatureFlagsMock.mockResolvedValue([
    {
      id: 1,
      key: 'auth.passkey_login',
      module: 'auth',
      isModuleInstalled: true,
      name: 'Passkey Login',
      description: 'Allow passwordless login with WebAuthn',
      isEnabled: true,
      rolloutPercentage: 50,
      targetUserIds: ['1'],
      targetRoles: ['super_admin'],
      targetOrganizationUnitIds: [],
      startsAt: null,
      endsAt: null,
      isCurrentlyInWindow: true,
      isExpired: false,
      metadata: null,
      isSystem: true,
      status: 1,
      statusName: 'ACTIVE',
      updatedBy: 1,
      updatedAt: '2026-12-07T08:00:00Z',
    },
  ]);
  toggleFeatureFlagMock.mockResolvedValue({
    id: 1,
    key: 'auth.passkey_login',
    isEnabled: false,
  });
  evaluateFeatureFlagsMock.mockResolvedValue([
    {
      key: 'auth.passkey_login',
      module: 'auth',
      enabled: true,
      reason: 'MATCHED_ROLE',
      rolloutPercentage: 50,
      userBucket: 12,
      startsAt: null,
      endsAt: null,
      evaluatedAt: '2026-12-07T09:00:00Z',
      fromCache: false,
    },
  ]);
  listHistoryMock.mockResolvedValue([
    {
      id: 10,
      flagId: 1,
      flagKey: 'auth.passkey_login',
      action: 'TOGGLE',
      oldState: { isEnabled: false, rolloutPercentage: 50 },
      newState: { isEnabled: true, rolloutPercentage: 50 },
      actorUserId: 1,
      actorIdentifier: 'superadmin',
      reason: 'Enable beta rollout',
      createdAt: '2026-12-07T08:30:00Z',
    },
  ]);
  listOrgsMock.mockResolvedValue([{ id: 1, name: 'Headquarters' }]);
});

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe('AdminFeatureFlagsHubPage', () => {
  it('renders KPI counts, flags table, instant toggle and targeting edit sheet', async () => {
    renderFeatureFlagsHub('/admin/feature-flags');

    expect(await screen.findByText('Passkey Login')).toBeTruthy();
    expect(screen.getByText('auth.passkey_login')).toBeTruthy();
    expect(screen.getByText('50%')).toBeTruthy();

    const toggleSwitch = screen.getByRole('switch');
    fireEvent.click(toggleSwitch);
    await waitFor(() => {
      expect(toggleFeatureFlagMock).toHaveBeenCalledWith('auth.passkey_login', {
        isEnabled: false,
      });
    });

    const editButton = screen.getByRole('button', { name: 'admin.featureFlags.actions.edit' });
    fireEvent.click(editButton);
    expect(await screen.findByText('admin.featureFlags.dialogs.rolloutLabel')).toBeTruthy();
  });

  it('evaluates feature flags in the simulator sub-tab', async () => {
    renderFeatureFlagsHub('/admin/feature-flags/simulator');

    expect(await screen.findByText('MATCHED_ROLE')).toBeTruthy();
    expect(screen.getByText('admin.featureFlags.simulator.on')).toBeTruthy();
    expect(
      screen.getByText('50% · admin.featureFlags.simulator.bucketLabel:{"bucket":12}'),
    ).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'admin.featureFlags.actions.evaluate' }));
    await waitFor(() => {
      expect(evaluateFeatureFlagsMock).toHaveBeenCalledTimes(2);
    });
  });

  it('renders global history logs in the history sub-tab', async () => {
    renderFeatureFlagsHub('/admin/feature-flags/history');

    expect(await screen.findByText('auth.passkey_login')).toBeTruthy();
    expect(screen.getByText('superadmin')).toBeTruthy();
    expect(screen.getByText('admin.featureFlags.history.actionToggle')).toBeTruthy();
  });
});

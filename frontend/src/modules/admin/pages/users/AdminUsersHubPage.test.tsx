import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { DataProvider } from '@core/data';
import { MemoryRouter, Route, Routes } from '@core/router';
import { ThemeProvider } from '@core/theme';
import { TooltipProvider } from '@core/ui/primitives';
import { AdminUsersHubPage } from './AdminUsersHubPage';

const listUsersMock = vi.fn();
const getUserByIdMock = vi.fn();
const listRolesMock = vi.fn();
const listOrgsMock = vi.fn();
const getSecuritySettingsMock = vi.fn();
const getMfaStatusMock = vi.fn();
const listTrustedDevicesMock = vi.fn();
const listMySessionsMock = vi.fn();
const getMyLoginHistoryMock = vi.fn();

vi.mock('../../services/admin-users.api', () => ({
  adminUsersApi: {
    listUsers: (f: unknown) => listUsersMock(f),
    getUserById: (id: number) => getUserByIdMock(id),
    listRoleOptions: () => listRolesMock(),
    listOrganizationOptions: () => listOrgsMock(),
    getSecuritySettings: () => getSecuritySettingsMock(),
    getMyMfaStatus: () => getMfaStatusMock(),
    listMyTrustedDevices: () => listTrustedDevicesMock(),
    listMySessions: () => listMySessionsMock(),
    getMyLoginHistory: () => getMyLoginHistoryMock(),
    getSubordinates: () => Promise.resolve({ directCount: 2, totalSubordinates: 5, subordinates: [], approverChain: [] }),
    getOrganizationHistory: () => Promise.resolve([]),
    getUserLoginHistory: () => Promise.resolve([]),
    getStatusHistory: () => Promise.resolve([]),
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

const SAMPLE_USER = {
  id: 1,
  username: 'superadmin',
  email: 'superadmin@gmail.com',
  phone: '0901112233',
  firstName: 'Son',
  lastName: 'Nguyen',
  fullName: 'Nguyen Thai Son',
  avatarUrl: null,
  status: 1,
  statusName: 'ACTIVE',
  mfaEnabled: true,
  primaryOrganizationUnitId: 1,
  roles: [{ roleId: 1, code: 'super_admin', name: 'Super Admin' }],
  organizationUnits: [{ organizationUnitId: 1, name: 'HQ HCM', isPrimary: true, positionTitle: 'CTO' }],
  lastLoginAt: '2026-12-07T07:00:00Z',
  createdAt: '2026-12-01T00:00:00Z',
  updatedAt: '2026-12-07T07:00:00Z',
  isArchived: false,
  version: 1,
  profile: { firstName: 'Son', lastName: 'Nguyen', fullName: 'Nguyen Thai Son', avatarUrl: null, dateOfBirth: null, gender: null, identityNumber: null, address: null, city: null, country: null, bio: null },
};

function renderHub(initialPath = '/admin/users') {
  return render(
    <MemoryRouter initialEntries={[initialPath]}>
      <ThemeProvider surface="admin" defaultTheme="light">
        <DataProvider>
          <TooltipProvider>
            <Routes>
              <Route path="/admin/users/*" element={<AdminUsersHubPage />} />
            </Routes>
          </TooltipProvider>
        </DataProvider>
      </ThemeProvider>
    </MemoryRouter>,
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  listUsersMock.mockResolvedValue({ data: [SAMPLE_USER], meta: { total: 1, page: 1, limit: 15, totalPages: 1 } });
  getUserByIdMock.mockResolvedValue(SAMPLE_USER);
  listRolesMock.mockResolvedValue([{ id: 1, code: 'super_admin', name: 'Super Admin' }]);
  listOrgsMock.mockResolvedValue([{ id: 1, code: 'HQ_HCM', name: 'HQ HCM' }]);
  getSecuritySettingsMock.mockResolvedValue({
    passwordHashAlgorithm: 'SCRYPT',
    dbEncryptionAlgorithm: 'AES_256_GCM',
    encryptFieldsAtRest: true,
    mfaPolicy: 'REQUIRED_FOR_ADMINS',
    allowedMfaMethods: ['TOTP'],
    maxFailedLoginAttempts: 5,
    lockoutDurationMinutes: 15,
    passwordMinLength: 8,
    requireUppercase: true,
    requireNumbers: true,
    requireSpecialChars: true,
    requireCurrentPasswordOnChange: true,
    disallowedPasswords: [],
    disallowUserInfoInPassword: true,
    preventPasswordReuse: true,
    passwordHistoryLimit: 5,
    revokeSessionsOnPasswordChange: true,
    availablePasswordHashAlgorithms: ['SCRYPT'],
    availableDbEncryptionAlgorithms: ['AES_256_GCM'],
    updatedAt: '2026-12-07T00:00:00Z',
  });
  getMfaStatusMock.mockResolvedValue({
    mfaEnabled: true,
    totpEnabled: true,
    emailOtpEnabled: false,
    smsOtpEnabled: false,
    preferredMethod: 'TOTP',
    remainingRecoveryCodesCount: 6,
    remainingRecoveryCodes: 6,
    verifiedAt: '2026-12-07T00:00:00Z',
  });
  listTrustedDevicesMock.mockResolvedValue([]);
  listMySessionsMock.mockResolvedValue([
    {
      id: 10,
      userId: 1,
      ipAddress: '127.0.0.1',
      userAgent: 'Chrome',
      deviceName: 'Desktop Chrome',
      isCurrent: true,
      lastActiveAt: '2026-12-07T07:00:00Z',
      expiresAt: '2026-12-08T07:00:00Z',
      createdAt: '2026-12-07T07:00:00Z',
    },
  ]);
  getMyLoginHistoryMock.mockResolvedValue([]);
});

afterEach(cleanup);

describe('AdminUsersHubPage', () => {
  it('renders users directory and opens UserDetailDrawer with 5 tabs on row click', async () => {
    renderHub('/admin/users');

    expect(await screen.findByText('Nguyen Thai Son')).toBeTruthy();
    fireEvent.click(screen.getByText('Nguyen Thai Son'));

    expect(await screen.findByText('admin.users.drawer.tabs.access')).toBeTruthy();
    fireEvent.click(screen.getByText('admin.users.drawer.tabs.access'));
    expect(await screen.findByText('admin.users.drawer.rolesTitle')).toBeTruthy();
  });

  it('switches cleanly to credentials, mfa, and sessions sub-tabs', async () => {
    renderHub('/admin/users/credentials');
    expect(await screen.findByText('admin.users.credentials.passwordPolicyTitle')).toBeTruthy();

    fireEvent.click(screen.getByText('admin.users.tabs.mfa'));
    expect(await screen.findByText('admin.users.mfa.setupTitle')).toBeTruthy();

    fireEvent.click(screen.getByText('admin.users.tabs.sessions'));
    expect(await screen.findByText('Desktop Chrome')).toBeTruthy();
  });
});

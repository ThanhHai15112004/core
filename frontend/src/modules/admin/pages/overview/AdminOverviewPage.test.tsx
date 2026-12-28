import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { DataProvider } from '@core/data';
import { MemoryRouter } from '@core/router';
import { ThemeProvider } from '@core/theme';
import { TooltipProvider } from '@core/ui/primitives';
import type { AdminDashboardSummary } from '../../services/admin-dashboard.api';
import { AdminOverviewPage } from './AdminOverviewPage';

const getSummaryMock = vi.fn();
const { getActiveMock } = vi.hoisted(() => ({ getActiveMock: vi.fn() }));

vi.mock('@core/services/module-switch.api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@core/services/module-switch.api')>()),
  moduleSwitchApi: { getActive: getActiveMock },
}));

vi.mock('../../services/admin-dashboard.api', () => ({
  adminDashboardApi: {
    getSummary: (days: 7 | 30) => getSummaryMock(days),
  },
}));

vi.mock('../../context/admin-auth-context', () => ({
  useAdminAuth: () => ({
    user: { id: 1, fullName: 'Thanh Hai', username: 'thanhhai' },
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
    formatTime: () => '14:30',
    formatRelative: () => '1m',
  }),
}));

vi.mock('@core/ui/charts', async () => {
  const actual = await vi.importActual<typeof import('@core/ui/charts')>('@core/ui/charts');
  return {
    ...actual,
    EChart: ({ ariaLabel }: { ariaLabel: string }) => (
      <div data-testid="echart-stub" aria-label={ariaLabel} />
    ),
  };
});

function makeSummary(days: 7 | 30): AdminDashboardSummary {
  return {
    days,
    usersTotal: 1284,
    usersActive: 1192,
    mfaEnabledRatio: 84,
    rolesTotal: 14,
    orgsTotal: 18,
    orgsActive: 17,
    workflowsTotal: 42,
    workflowsPending: 6,
    filesTotal: 320,
    filesBytes: 1_048_576,
    storageQuotaBytes: 10_485_760,
    loginSuccessRate: 96,
    auditTotal: 890,
    dailyActivity: [
      { dateKey: '2026-12-01', label: '01/12', loginsOk: 18, loginsFail: 1, auditCount: 9 },
      { dateKey: '2026-12-02', label: '02/12', loginsOk: 25, loginsFail: 0, auditCount: 12 },
    ],
    recentUsers: [
      {
        id: 10,
        fullName: 'Nguyen Minh Anh',
        email: 'minhanh@core.vn',
        primaryRole: 'Admin',
        status: 'active',
        mfaEnabled: true,
        createdAt: '2026-12-07T07:00:00Z',
      },
    ],
    pendingWorkflows: [
      {
        id: 1,
        code: 'REQ-104',
        title: 'Approve Finance Role',
        stateName: 'PENDING',
        status: 'IN_PROGRESS',
        updatedAt: '2026-12-07T07:00:00Z',
      },
    ],
    recentAudits: [
      {
        id: 99,
        actor: 'admin@core.vn',
        action: 'UPDATE_ROLE',
        module: 'roles',
        createdAt: '2026-12-07T07:10:00Z',
      },
    ],
  };
}

function renderOverview() {
  return render(
    <MemoryRouter>
      <ThemeProvider surface="admin" defaultTheme="light">
        <DataProvider>
          <TooltipProvider>
            <AdminOverviewPage />
          </TooltipProvider>
        </DataProvider>
      </ThemeProvider>
    </MemoryRouter>,
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  // Mặc định: không đọc được trạng thái module thì coi như bật hết
  getActiveMock.mockRejectedValue(new Error('offline'));
});

afterEach(cleanup);

describe('AdminOverviewPage', () => {
  it('renders KPI bento cards, charts, and operational lists from summary API', async () => {
    getSummaryMock.mockResolvedValue(makeSummary(7));
    renderOverview();

    expect(await screen.findByText('Nguyen Minh Anh')).toBeTruthy();
    expect(screen.getByText('Approve Finance Role')).toBeTruthy();
    expect(screen.getByText('UPDATE_ROLE')).toBeTruthy();
    expect(screen.getAllByTestId('echart-stub')).toHaveLength(2);
    expect(getSummaryMock).toHaveBeenCalledWith(7);
  });

  it('shows a dash instead of zero and hides quick links of switched-off modules', async () => {
    getActiveMock.mockResolvedValue({ enabledModules: ['users', 'settings', 'audit', 'organizations'] });
    getSummaryMock.mockResolvedValue({
      ...makeSummary(7),
      filesTotal: 0,
      filesBytes: 0,
      workflowsTotal: 0,
      pendingWorkflows: [],
    });
    renderOverview();

    expect(await screen.findByText('ui.moduleOff.title')).toBeTruthy();
    expect(screen.getByText('admin.overview.filesCount:{"count":"—"}')).toBeTruthy();
    expect(screen.getByText('18')).toBeTruthy();
    expect(screen.queryByText('admin.nav.page.files')).toBeNull();
    expect(screen.queryByText('admin.nav.page.workflows')).toBeNull();
    expect(screen.getByText('admin.nav.page.governance')).toBeTruthy();
  });

  it('chưa đặt hạn mức dung lượng thì hiện gạch ngang, không tự nghĩ ra phần trăm', async () => {
    getSummaryMock.mockResolvedValue({ ...makeSummary(7), storageQuotaBytes: null });
    renderOverview();

    await screen.findByText('Nguyen Minh Anh');
    expect(screen.queryByText('20%')).toBeNull();
    expect(screen.getByText('—')).toBeTruthy();
  });

  it('switches period between 7D and 30D cleanly', async () => {
    getSummaryMock.mockImplementation((days: 7 | 30) => Promise.resolve(makeSummary(days)));
    renderOverview();

    await screen.findByText('Nguyen Minh Anh');
    fireEvent.click(screen.getByText('admin.overview.d30'));

    await waitFor(() => {
      expect(getSummaryMock).toHaveBeenCalledWith(30);
    });
  });

  it('renders empty fallback states when backend returns zero rows', async () => {
    getSummaryMock.mockResolvedValue({
      ...makeSummary(7),
      usersTotal: 0,
      recentUsers: [],
      pendingWorkflows: [],
      recentAudits: [],
    });
    renderOverview();

    expect(await screen.findByText('admin.overview.noApprovals')).toBeTruthy();
    expect(screen.getByText('admin.overview.noUsers')).toBeTruthy();
    expect(screen.getByText('admin.overview.noAudit')).toBeTruthy();
  });
});

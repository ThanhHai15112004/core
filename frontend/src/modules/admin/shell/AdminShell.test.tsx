import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { useQuery } from '@tanstack/react-query';
import { DataProvider } from '@core/data';
import { MemoryRouter } from '@core/router';
import { ApiError } from '@core/services/api';
import { ThemeProvider } from '@core/theme';
import { TooltipProvider } from '@core/ui/primitives';
import type { AdminPageId } from '../constants/navigation';
import { AdminShell } from './AdminShell';

const { getActiveMock, getNotificationsMock, config } = vi.hoisted(() => ({
  getActiveMock: vi.fn(),
  getNotificationsMock: vi.fn(),
  config: { enableAdmin: true, enableMonitoring: true },
}));

vi.mock('@core/services/module-switch.api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@core/services/module-switch.api')>()),
  moduleSwitchApi: { getActive: getActiveMock },
}));

vi.mock('../services/admin-dashboard.api', () => ({
  adminDashboardApi: { getNotifications: getNotificationsMock, markAllNotificationsRead: vi.fn() },
}));

vi.mock('../../../config/index', () => ({ frontendConfig: config }));

vi.mock('../context/admin-auth-context', () => ({
  useAdminAuth: () => ({
    user: { fullName: 'Super Admin', username: 'root', roles: [] },
    isSuperAdmin: true,
    hasPermission: () => true,
    logout: vi.fn(),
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

const LOCKED = ['users', 'roles', 'permissions', 'settings', 'auth', 'sessions', 'mfa', 'credentials'];

function renderShell(path: string, page: AdminPageId, children = <div>page-content</div>) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <ThemeProvider surface="admin" defaultTheme="light">
        <DataProvider>
          <TooltipProvider>
            <AdminShell activePage={page}>{children}</AdminShell>
          </TooltipProvider>
        </DataProvider>
      </ThemeProvider>
    </MemoryRouter>,
  );
}

/** Đợi đến khi trạng thái module đã áp dụng vào menu. */
const waitForMenuWithout = (page: string) =>
  waitFor(() => expect(screen.queryByText(`admin.nav.page.${page}`)).toBeNull());

beforeEach(() => {
  globalThis.ResizeObserver ??= class {
    observe() {}
    unobserve() {}
    disconnect() {}
  };
  localStorage.clear();
  config.enableMonitoring = true;
  getNotificationsMock.mockResolvedValue({ unreadCount: 0, items: [] });
});

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe('AdminShell theo trạng thái module', () => {
  it('ẩn trang, chuông và đường dẫn giám sát khi module của chúng tắt hết', async () => {
    getActiveMock.mockResolvedValue({ enabledModules: [...LOCKED, 'organizations'] });
    renderShell('/admin/users', 'users');

    await waitFor(() => expect(screen.queryByLabelText('admin.shell.notifications')).toBeNull());
    expect(screen.queryByText('admin.shell.monitoring')).toBeNull();
    expect(screen.getByText('admin.nav.page.organizations')).toBeTruthy();
    expect(screen.getByText('page-content')).toBeTruthy();
  });

  it('hiện đủ mọi thứ khi không đọc được trạng thái module', async () => {
    getActiveMock.mockRejectedValue(new ApiError('Forbidden', 403));
    renderShell('/admin/organizations', 'organizations');

    await waitFor(() => expect(getActiveMock).toHaveBeenCalled());
    expect(screen.getByText('page-content')).toBeTruthy();
    expect(screen.getByLabelText('admin.shell.notifications')).toBeTruthy();
    expect(screen.getByText('admin.shell.monitoring')).toBeTruthy();
  });

  it('bỏ đường dẫn sang giám sát khi bản triển khai không có trang đó', () => {
    config.enableMonitoring = false;
    getActiveMock.mockResolvedValue({ enabledModules: [...LOCKED, 'system-ops'] });
    renderShell('/admin/users', 'users');
    expect(screen.queryByText('admin.shell.monitoring')).toBeNull();
  });

  it('báo đang tắt thay cho nội dung khi mở thẳng trang có module đã tắt', async () => {
    getActiveMock.mockResolvedValue({ enabledModules: LOCKED });
    renderShell('/admin/files', 'files');

    expect(await screen.findByTestId('module-off')).toBeTruthy();
    expect(screen.queryByText('page-content')).toBeNull();
  });

  it('chỉ chặn tab có module tắt, và tab mặc định thì chuyển sang tab còn dùng được', async () => {
    getActiveMock.mockResolvedValue({ enabledModules: [...LOCKED, 'exports'] });
    renderShell('/admin/data-hub/reports', 'data-hub');
    expect(await screen.findByTestId('module-off')).toBeTruthy();
    expect(screen.queryByText('page-content')).toBeNull();
    cleanup();

    renderShell('/admin/data-hub', 'data-hub');
    await waitFor(() => expect(getActiveMock).toHaveBeenCalledTimes(2));
    expect(await screen.findByText('page-content')).toBeTruthy();
    expect(screen.queryByTestId('module-off')).toBeNull();
  });

  it('báo rõ module đang tắt khi API trên trang trả MODULE_DISABLED', async () => {
    getActiveMock.mockResolvedValue({ enabledModules: [...LOCKED, 'files'] });
    const PageCallingDisabledModule = () => {
      const { data = [] } = useQuery<string[]>({
        queryKey: ['test', 'organizations'],
        retry: false,
        queryFn: () =>
          Promise.reject(
            new ApiError('off', 503, 'MODULE_DISABLED', [{ module: 'organizations' }]),
          ),
      });
      return <div>rows:{data.length}</div>;
    };
    renderShell('/admin/files', 'files', <PageCallingDisabledModule />);

    expect(
      await screen.findByText('ui.moduleOff.partial:{"modules":"organizations"}'),
    ).toBeTruthy();
    expect(screen.getByText(/rows:/)).toBeTruthy();
    await waitForMenuWithout('organizations');
  });

  it('báo lỗi tải kèm nút thử lại, và thử lại thì gọi lại đúng phần lỗi', async () => {
    getActiveMock.mockResolvedValue({ enabledModules: [...LOCKED, 'files'] });
    const load = vi.fn().mockRejectedValue(new ApiError('boom', 500));
    const FailingPage = () => {
      useQuery({ queryKey: ['test', 'broken'], retry: false, queryFn: load });
      return <div>page-content</div>;
    };
    renderShell('/admin/files', 'files', <FailingPage />);

    expect(await screen.findByText('ui.state.error')).toBeTruthy();
    fireEvent.click(screen.getByText('ui.state.retry'));
    await waitFor(() => expect(load).toHaveBeenCalledTimes(2));
  });

  it('lỗi 403 thì báo không có quyền và không có nút thử lại', async () => {
    getActiveMock.mockResolvedValue({ enabledModules: [...LOCKED, 'files'] });
    const ForbiddenPage = () => {
      useQuery({
        queryKey: ['test', 'forbidden'],
        retry: false,
        queryFn: () => Promise.reject(new ApiError('no', 403)),
      });
      return <div>page-content</div>;
    };
    renderShell('/admin/files', 'files', <ForbiddenPage />);

    expect(await screen.findByText('ui.state.forbidden')).toBeTruthy();
    expect(screen.queryByText('ui.state.retry')).toBeNull();
  });
});

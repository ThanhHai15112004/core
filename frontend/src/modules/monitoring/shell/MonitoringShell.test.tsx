import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import { DataProvider } from '@core/data';
import { MONITORING_MODULES } from '@core/hooks/useActiveModules';
import { MemoryRouter } from '@core/router';
import { ApiError } from '@core/services/api';
import { ThemeProvider } from '@core/theme';
import { TooltipProvider } from '@core/ui/primitives';
import { MonitoringProvider } from '../context/MonitoringContext';
import { MonitoringShell } from './MonitoringShell';

const { getActiveMock, api } = vi.hoisted(() => ({
  getActiveMock: vi.fn(),
  api: {
    getOverview: vi.fn(),
    getRuntimes: vi.fn(),
    getSidebarSummary: vi.fn(),
    pingLiveness: vi.fn(),
    pingHealth: vi.fn(),
  },
}));

vi.mock('@core/services/module-switch.api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@core/services/module-switch.api')>()),
  moduleSwitchApi: { getActive: getActiveMock },
}));
vi.mock('../services/monitoring.api', () => ({ monitoringApi: api }));
vi.mock('../components/DeclareIncidentDialog', () => ({ DeclareIncidentDialog: () => null }));
vi.mock('../context/monitoring-auth-context', () => ({
  useMonitoringAuth: () => ({ user: { username: 'root' }, logout: vi.fn() }),
}));
vi.mock('@core/i18n/index', () => ({
  useLocale: () => ({ locale: 'vi', toggleLocale: vi.fn(), t: (key: string) => key }),
}));

function renderMonitoring(path: string) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <ThemeProvider>
        <DataProvider>
          <TooltipProvider>
            <MonitoringProvider>
              <MonitoringShell>
                <div>page-content</div>
              </MonitoringShell>
            </MonitoringProvider>
          </TooltipProvider>
        </DataProvider>
      </ThemeProvider>
    </MemoryRouter>,
  );
}

const allExcept = (...names: string[]) => MONITORING_MODULES.filter((name) => !names.includes(name));

beforeEach(() => {
  globalThis.ResizeObserver ??= class {
    observe() {}
    unobserve() {}
    disconnect() {}
  };
  localStorage.clear();
  api.getOverview.mockRejectedValue(new ApiError('off', 503, 'MODULE_DISABLED'));
  api.getRuntimes.mockRejectedValue(new ApiError('off', 503, 'MODULE_DISABLED'));
  api.getSidebarSummary.mockRejectedValue(new ApiError('off', 503, 'MODULE_DISABLED'));
  api.pingLiveness.mockResolvedValue({ latencyMs: 12 });
});

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe('MonitoringShell theo trạng thái module', () => {
  it('ẩn trang của module đang tắt và báo đang tắt khi mở thẳng', async () => {
    getActiveMock.mockResolvedValue({ enabledModules: allExcept('cache-ops', 'incidents-ops') });
    renderMonitoring('/monitoring/cache');

    expect(await screen.findByTestId('module-off')).toBeTruthy();
    expect(screen.queryByText('page-content')).toBeNull();
    expect(screen.queryByLabelText('mon.topbar.alertsAria')).toBeNull();
  });

  it('tắt system-ops không bị báo mất kết nối, tổng quan chuyển sang trang còn dùng được', async () => {
    getActiveMock.mockResolvedValue({ enabledModules: allExcept('system-ops') });
    renderMonitoring('/monitoring');

    expect(await screen.findByText('mon.vitals.moduleOff')).toBeTruthy();
    expect(screen.queryByText('mon.vitals.offline')).toBeNull();
    await waitFor(() => expect(document.title).toContain('mon.nav.page.health'));
    expect(screen.getByText('page-content')).toBeTruthy();
  });

  it('chỉ báo mất kết nối khi máy chủ không trả lời', async () => {
    getActiveMock.mockResolvedValue({ enabledModules: MONITORING_MODULES });
    api.getOverview.mockRejectedValue(new ApiError('timeout', 408, 'REQUEST_TIMEOUT'));
    renderMonitoring('/monitoring');
    expect(await screen.findByText('mon.vitals.offline')).toBeTruthy();
  });

  it('ẩn cả trang giám sát khi tắt hết nhóm, kèm đường dẫn tới màn bật lại', async () => {
    getActiveMock.mockResolvedValue({ enabledModules: ['settings', 'users'] });
    renderMonitoring('/monitoring/health');

    expect(await screen.findByTestId('site-off')).toBeTruthy();
    expect(screen.getByRole('link').getAttribute('href')).toBe('/admin/settings/modules');
  });
});

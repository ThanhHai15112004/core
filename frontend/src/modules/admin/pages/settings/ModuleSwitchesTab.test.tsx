import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { DataProvider } from '@core/data';
import { ApiError } from '@core/services/api';
import type { InfraSwitch, ModuleSwitch, ModuleSwitchList } from '@core/services/module-switch.api';
import { TooltipProvider } from '@core/ui/primitives';
import { ModuleSwitchesTab } from './ModuleSwitchesTab';

const { api, toastMock } = vi.hoisted(() => ({
  api: {
    getList: vi.fn(),
    toggleModule: vi.fn(),
    toggleGroup: vi.fn(),
    toggleInfra: vi.fn(),
  },
  toastMock: { success: vi.fn(), warning: vi.fn(), error: vi.fn() },
}));

vi.mock('@core/services/module-switch.api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@core/services/module-switch.api')>()),
  moduleSwitchApi: api,
}));
vi.mock('sonner', () => ({ toast: toastMock }));
vi.mock('@core/i18n/index', () => ({
  useLocale: () => ({
    locale: 'vi',
    t: (key: string, vars?: Record<string, unknown>) =>
      vars ? `${key}:${JSON.stringify(vars)}` : key,
  }),
}));

function makeModule(name: string, change: Partial<ModuleSwitch> = {}): ModuleSwitch {
  return {
    name,
    displayName: `Module ${name}`,
    description: null,
    effectiveEnabled: true,
    isLocked: false,
    notInstalled: false,
    disabledReason: null,
    dependents: [],
    missingInfra: [],
    ...change,
  };
}

function makeInfra(key: InfraSwitch['key'], change: Partial<InfraSwitch> = {}): InfraSwitch {
  return {
    key,
    bootEnabled: true,
    runtimeEnabled: true,
    effectiveEnabled: true,
    requiresRestart: false,
    disabledReason: null,
    dependents: [],
    ...change,
  };
}

const LIST: ModuleSwitchList = {
  modules: [
    makeModule('users', { isLocked: true }),
    makeModule('codes', { dependents: ['organizations', 'users'] }),
    makeModule('organizations', { dependents: ['webhooks', 'reports'] }),
    makeModule('webhooks'),
    makeModule('payments'),
    makeModule('reports', { effectiveEnabled: false }),
    makeModule('search', { effectiveEnabled: false, notInstalled: true }),
    makeModule('backup-ops', { effectiveEnabled: false, missingInfra: ['queue'] }),
  ],
  groups: [
    { key: 'integrations', modules: ['payments', 'webhooks'], enabledCount: 2, isEnabled: true },
  ],
  capabilities: [makeInfra('redis', { dependents: ['infra:queue', 'webhooks', 'reports'] }), makeInfra('queue')],
};

async function renderTab() {
  render(
    <DataProvider>
      <TooltipProvider>
        <ModuleSwitchesTab />
      </TooltipProvider>
    </DataProvider>,
  );
  await screen.findByLabelText('Module codes');
}

const pressSwitch = (name: string) => fireEvent.click(screen.getByLabelText(name));
const pressConfirm = (label: 'on' | 'off') =>
  fireEvent.click(within(screen.getByRole('dialog')).getByText(`admin.settings.switches.${label}`));

beforeEach(() => {
  globalThis.ResizeObserver ??= class {
    observe() {}
    unobserve() {}
    disconnect() {}
  };
  api.getList.mockResolvedValue(LIST);
});

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe('ModuleSwitchesTab', () => {
  it('khóa công tắc của module bắt buộc, chưa cài hoặc thiếu hạ tầng, và nói rõ lý do', async () => {
    await renderTab();
    expect(screen.getByLabelText<HTMLButtonElement>('Module users').disabled).toBe(true);
    expect(screen.getByLabelText<HTMLButtonElement>('Module search').disabled).toBe(true);
    expect(screen.getByLabelText<HTMLButtonElement>('Module backup-ops').disabled).toBe(true);
    expect(screen.getByText('admin.settings.switches.notInstalledHint')).toBeTruthy();
    expect(screen.getByText(/switches\.missingInfra:.*infra\.queue/)).toBeTruthy();
  });

  it('hỏi lại trước khi tắt, liệt kê mọi module tắt theo và cảnh báo module bắt buộc', async () => {
    api.toggleModule.mockResolvedValue({ affectedModules: ['codes', 'organizations', 'webhooks'] });
    await renderTab();
    pressSwitch('Module codes');

    expect(api.toggleModule).not.toHaveBeenCalled();
    const dialog = within(screen.getByRole('dialog'));
    expect(dialog.getAllByRole('listitem').map((item) => item.textContent)).toEqual([
      'Module organizations',
      'Module webhooks',
    ]);
    expect(dialog.getByText(/lockedWarning:.*Module users/)).toBeTruthy();

    fireEvent.change(dialog.getByRole('textbox'), { target: { value: ' không dùng ' } });
    pressConfirm('off');
    await waitFor(() =>
      expect(api.toggleModule).toHaveBeenCalledWith(
        'codes',
        expect.objectContaining({ enabled: false, cascade: true, reason: 'không dùng' }),
      ),
    );
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(toastMock.success).toHaveBeenCalled();
    await waitFor(() => expect(api.getList).toHaveBeenCalledTimes(2));
  });

  it('backend báo còn module khác đang cần thì hiện danh sách đó và chỉ gửi lại sau khi đồng ý', async () => {
    api.toggleModule
      .mockRejectedValueOnce(
        new ApiError('conflict', 409, 'MODULE_HAS_ACTIVE_DEPENDENTS', [
          { module: 'payments', dependents: ['webhooks'], lockedDependents: [] },
        ]),
      )
      .mockResolvedValueOnce({ affectedModules: ['payments', 'webhooks'] });
    await renderTab();
    pressSwitch('Module payments');
    pressConfirm('off');

    expect(await within(screen.getByRole('dialog')).findByText('Module webhooks')).toBeTruthy();
    expect(api.toggleModule).toHaveBeenCalledTimes(1);
    expect(api.toggleModule.mock.calls[0]?.[1]).toMatchObject({ cascade: false });
    expect(toastMock.error).not.toHaveBeenCalled();

    pressConfirm('off');
    await waitFor(() => expect(api.toggleModule).toHaveBeenCalledTimes(2));
    expect(api.toggleModule.mock.calls[1]?.[1]).toMatchObject({ enabled: false, cascade: true });
  });

  it('bật module thiếu phụ thuộc thì hỏi rồi mới bật kèm', async () => {
    api.toggleModule
      .mockRejectedValueOnce(
        new ApiError('conflict', 409, 'MODULE_MISSING_DEPENDENCIES', [
          { module: 'reports', dependencies: ['organizations'] },
        ]),
      )
      .mockResolvedValueOnce({ affectedModules: ['reports', 'organizations'] });
    await renderTab();
    pressSwitch('Module reports');

    expect(await screen.findByRole('dialog')).toBeTruthy();
    pressConfirm('on');
    await waitFor(() => expect(api.toggleModule).toHaveBeenCalledTimes(2));
    expect(api.toggleModule.mock.calls[1]?.[1]).toMatchObject({ enabled: true, withDependencies: true });
  });

  it('tắt cả nhóm bằng một công tắc', async () => {
    api.toggleGroup.mockResolvedValue({ affectedModules: ['payments', 'webhooks'] });
    await renderTab();
    pressSwitch('admin.settings.switches.groups.integrations.name');
    expect(within(screen.getByRole('dialog')).getAllByRole('listitem')).toHaveLength(2);
    pressConfirm('off');
    await waitFor(() =>
      expect(api.toggleGroup).toHaveBeenCalledWith('integrations', expect.objectContaining({ enabled: false })),
    );
  });

  it('tắt Redis phải gõ lại tên', async () => {
    api.toggleInfra.mockResolvedValue({ requiresRestart: true });
    await renderTab();
    pressSwitch('admin.settings.switches.infra.redis');

    const dialog = within(screen.getByRole('dialog'));
    expect(dialog.getAllByRole('listitem').map((item) => item.textContent)).toEqual([
      'admin.settings.switches.infra.queue',
      'Module webhooks',
    ]);
    pressConfirm('off');
    expect(api.toggleInfra).not.toHaveBeenCalled();

    fireEvent.change(dialog.getByLabelText(/typeToConfirm/), { target: { value: 'redis' } });
    pressConfirm('off');
    await waitFor(() =>
      expect(api.toggleInfra).toHaveBeenCalledWith('redis', { enabled: false, reason: undefined }),
    );
  });
});

import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError, fetchApi, fetchApiWithMeta } from '@core/services/api';
import { moduleSwitchApi } from '@core/services/module-switch.api';
import { adminDashboardApi } from './admin-dashboard.api';

vi.mock('@core/services/api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@core/services/api')>()),
  fetchApi: vi.fn(),
  fetchApiWithMeta: vi.fn(),
}));

vi.mock('@core/services/module-switch.api', () => ({ moduleSwitchApi: { getActive: vi.fn() } }));

const calledPaths = () =>
  [...vi.mocked(fetchApi).mock.calls, ...vi.mocked(fetchApiWithMeta).mock.calls].map(([path]) => path);

beforeEach(() => {
  vi.clearAllMocks();
});

describe('adminDashboardApi', () => {
  it('không gọi module đang tắt, và phần tải lỗi là null chứ không phải 0', async () => {
    vi.mocked(moduleSwitchApi.getActive).mockResolvedValue({
      enabledModules: ['users', 'roles', 'auth'],
    } as Awaited<ReturnType<typeof moduleSwitchApi.getActive>>);
    vi.mocked(fetchApi).mockResolvedValue([]);
    vi.mocked(fetchApiWithMeta).mockRejectedValue(new ApiError('boom', 500));

    const summary = await adminDashboardApi.getSummary(7);

    expect(calledPaths().filter((path) => /files|audit|workflow|organization/.test(path))).toEqual([]);
    expect(summary.usersTotal).toBeNull();
    expect(summary.recentUsers).toBeNull();
    expect(summary.filesTotal).toBeNull();
    expect(summary.usersActive).toBeNull();
    expect(summary.workflowsPending).toBeNull();
    expect(summary.pendingWorkflows).toBeNull();
    // 3 lượt gọi người dùng và 1 lượt gọi vai trò
    expect(summary.errors).toHaveLength(4);
  });

  it('số liệu lấy từ tổng thật của backend, không đếm trên vài dòng đầu', async () => {
    vi.mocked(moduleSwitchApi.getActive).mockRejectedValue(new Error('offline'));
    const now = new Date().toISOString();
    const listResponses: [RegExp, unknown[], Record<string, number>][] = [
      [/^\/users.*status=ACTIVE/, [{ id: 1 }], { total: 150 }],
      [/^\/users.*mfaEnabled=true/, [{ id: 1 }], { total: 50 }],
      [/^\/users/, [{ id: 1, fullName: 'An' }], { total: 200 }],
      [/instances.*status=RUNNING/, [{ id: 9, title: 'Đơn nghỉ', workflowCode: 'LEAVE' }], { total: 12 }],
      [/instances/, [{ id: 3 }], { total: 80 }],
      [/audit/, [{ id: 5, actorIdentifier: 'an@shop.example', createdAt: now }], { totalItems: 900 }],
      [/./, [], { total: 4 }],
    ];
    vi.mocked(fetchApiWithMeta).mockImplementation((path) => {
      const [, data, meta] = listResponses.find(([pattern]) => pattern.test(path))!;
      return Promise.resolve({ data, meta } as never);
    });
    vi.mocked(fetchApi).mockImplementation((path) =>
      Promise.resolve(
        (/files/.test(path)
          ? { totalActiveFiles: 7, totalActiveBytes: 2048 }
          : /login-history/.test(path)
            ? [
                { eventTypeName: 'LOGIN_SUCCESS', createdAt: now },
                { eventTypeName: 'LOGIN_FAILED', createdAt: now },
                { eventTypeName: 'LOGOUT', createdAt: now },
              ]
            : {}) as never,
      ),
    );

    const summary = await adminDashboardApi.getSummary(7);

    expect(summary).toMatchObject({
      usersTotal: 200,
      usersActive: 150,
      mfaEnabledRatio: 25,
      workflowsTotal: 80,
      workflowsPending: 12,
      filesTotal: 7,
      filesBytes: 2048,
      auditTotal: 900,
      loginSuccessRate: 50,
    });
    expect(summary.pendingWorkflows?.[0]).toMatchObject({ code: 'LEAVE', title: 'Đơn nghỉ' });
    expect(summary.recentAudits?.[0]?.actor).toBe('an@shop.example');
    expect(summary.dailyActivity.at(-1)).toMatchObject({ loginsOk: 1, loginsFail: 1, auditCount: 1 });
  });

  it('thông báo tải lỗi thì ném lỗi, không trả về 0 chưa đọc', async () => {
    vi.mocked(fetchApi).mockRejectedValue(new ApiError('boom', 500));
    await expect(adminDashboardApi.getNotifications()).rejects.toThrow('boom');
  });
});

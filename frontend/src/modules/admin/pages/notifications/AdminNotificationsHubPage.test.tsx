import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { DataProvider } from '@core/data';
import { MemoryRouter, Route, Routes } from '@core/router';
import { ThemeProvider } from '@core/theme';
import { TooltipProvider } from '@core/ui/primitives';
import { AdminNotificationsHubPage } from './AdminNotificationsHubPage';

const getConfigMock = vi.fn();
const updateConfigMock = vi.fn();
const listDispatchesMock = vi.fn();
const getDispatchDetailMock = vi.fn();
const sendNotificationMock = vi.fn();
const listDeliveriesMock = vi.fn();
const retryDeliveryMock = vi.fn();
const listSuppressionsMock = vi.fn();
const addSuppressionMock = vi.fn();
const getQuotaSummaryMock = vi.fn();

vi.mock('../../services/admin-notifications.api', () => ({
  adminNotificationsApi: {
    getConfig: () => getConfigMock(),
    updateConfig: (payload: unknown) => updateConfigMock(payload),
    listDispatches: () => listDispatchesMock(),
    getDispatchDetail: (id: number) => getDispatchDetailMock(id),
    sendNotification: (payload: unknown) => sendNotificationMock(payload),
    listDeliveries: () => listDeliveriesMock(),
    retryDelivery: (id: number) => retryDeliveryMock(id),
    retryDueDeliveries: vi.fn(),
    listSuppressions: () => listSuppressionsMock(),
    addSuppression: (payload: unknown) => addSuppressionMock(payload),
    removeSuppression: vi.fn(),
    getQuotaSummary: () => getQuotaSummaryMock(),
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

function renderNotificationsHub(initialPath = '/admin/notifications') {
  return render(
    <MemoryRouter initialEntries={[initialPath]}>
      <ThemeProvider surface="admin" defaultTheme="light">
        <DataProvider>
          <TooltipProvider>
            <Routes>
              <Route path="/admin/notifications/*" element={<AdminNotificationsHubPage />} />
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

  const dispatchItem = {
    id: 501,
    code: 'NTF-2026-001',
    title: 'Thông báo cập nhật bảo mật',
    content: 'Vui lòng kích hoạt xác thực MFA trước cuối tuần.',
    category: 3,
    categoryName: 'SECURITY',
    categoryLabel: 'Bảo mật',
    priority: 3,
    priorityName: 'HIGH' as const,
    priorityLabel: 'Cao',
    targetType: 1,
    targetTypeName: 'SINGLE_USER' as const,
    targetTypeLabel: 'Cá nhân',
    targetPayload: { userIds: [1] },
    channels: ['IN_APP' as const, 'EMAIL' as const],
    actionUrl: null,
    referenceModule: null,
    referenceType: null,
    referenceId: null,
    metadata: null,
    senderUserId: 1,
    organizationUnitId: null,
    totalTargeted: 1,
    totalDelivered: 1,
    totalSkippedByPref: 0,
    readCount: 0,
    archivedCount: 0,
    deletedFromInboxCount: 0,
    dispatchedAt: '2026-12-08T01:00:00.000Z',
    createdAt: '2026-12-08T01:00:00.000Z',
  };

  listDispatchesMock.mockResolvedValue([dispatchItem]);
  getDispatchDetailMock.mockResolvedValue({
    ...dispatchItem,
    recipients: [
      {
        recipientEntryId: 901,
        recipientUserId: 1,
        channel: 1,
        channelName: 'IN_APP',
        isRead: false,
        readAt: null,
        inboxStatus: 1,
        inboxStatusName: 'ACTIVE',
        archivedAt: null,
        recipientDeletedAt: null,
        deliveredAt: '2026-12-08T01:00:00.000Z',
      },
    ],
  });
  sendNotificationMock.mockResolvedValue({ ...dispatchItem, id: 502 });

  listDeliveriesMock.mockResolvedValue([
    {
      id: 601,
      notificationId: 501,
      recipientUserId: 1,
      channel: 2,
      channelName: 'EMAIL',
      providerCode: 'smtp_primary',
      destination: 'ops@core.local',
      templateCode: null,
      renderedSubject: 'Cảnh báo MFA',
      renderedBody: 'Kích hoạt MFA',
      idempotencyKey: 'k-1',
      batchKey: null,
      status: 4,
      statusName: 'FAILED',
      statusLabel: 'Thất bại',
      errorTypeName: 'TRANSIENT',
      errorCode: 'ETIMEDOUT',
      errorMessage: 'SMTP timeout',
      attemptCount: 1,
      maxAttempts: 3,
      nextRetryAt: null,
      providerMessageId: null,
      segmentsCount: 1,
      estimatedCost: 0,
      currency: 'VND',
      queuedAt: '2026-12-08T01:00:00.000Z',
      sentAt: null,
      deliveredAt: null,
      failedAt: '2026-12-08T01:00:05.000Z',
    },
  ]);
  retryDeliveryMock.mockResolvedValue({ id: 601, statusName: 'SENT' });

  getQuotaSummaryMock.mockResolvedValue({
    currency: 'VND',
    hardStopOnExceed: true,
    totalDailyCost: 1200,
    totalMonthlyCost: 45000,
    totalDailySmsSegments: 10,
    totalMonthlySmsSegments: 250,
    channels: [
      {
        channel: 2,
        channelName: 'EMAIL',
        providerCode: 'smtp_primary',
        dailySent: 15,
        dailyDelivered: 14,
        dailyFailed: 1,
        dailySuppressed: 0,
        dailySegments: 15,
        dailyCost: 0,
        dailyQuotaLimit: 1000,
        dailyUsagePercent: 1.5,
        monthlySent: 200,
        monthlySegments: 200,
        monthlyCost: 0,
        monthlyBudgetLimit: 0,
        monthlyBudgetPercent: 0,
        isQuotaExceeded: false,
        currency: 'VND',
      },
    ],
  });

  listSuppressionsMock.mockResolvedValue([
    {
      id: 701,
      channel: 2,
      channelName: 'EMAIL',
      destination: 'dead@core.local',
      reason: 1,
      reasonName: 'HARD_BOUNCE',
      reasonLabel: 'Email không tồn tại',
      providerCode: 'smtp_primary',
      errorMessage: '550 5.1.1 User unknown',
      isActive: true,
      suppressedAt: '2026-12-07T10:00:00.000Z',
    },
  ]);
  addSuppressionMock.mockResolvedValue({ id: 702 });

  const runtimeCfg = {
    enabled: true,
    inAppFeatureEnabled: true,
    orgUnitModuleInstalled: true,
    orgUnitTargetingEnabled: true,
    orgUnitBroadcastFlagEnabled: true,
    orgUnitIncludeSubUnitsDefault: false,
    roleTargetingEnabled: true,
    roleBroadcastFlagEnabled: true,
    allowUserCustomization: true,
    userPreferencesFlagEnabled: true,
    lockSecurityInApp: true,
    autoReadOnOpen: true,
    retentionDays: 90,
    pollingIntervalSec: 15,
    maxRecipientsPerBatch: 1000,
    maxTitleLength: 255,
    maxBodyLength: 5000,
    paginationDefaultPageSize: 20,
    paginationMaxPageSize: 100,
    enabledChannels: ['IN_APP', 'EMAIL', 'SMS', 'PUSH'],
    defaultChannels: ['IN_APP'],
    defaultPreferenceMatrix: {},
    emailFeatureEnabled: true,
    smsFeatureEnabled: true,
    pushFeatureEnabled: true,
    emailProvider: 'smtp_primary',
    smsProvider: 'mock_sms',
    pushProvider: 'fcm',
    retryEnabled: true,
    retryMaxAttempts: 3,
    retryBaseDelaySec: 30,
    autoSuppressOnPermanentFailure: true,
    quotaHardStopOnExceed: true,
    emailDailyQuota: 1000,
    smsDailyQuota: 500,
    smsMonthlyBudget: 1000000,
    pushDailyQuota: 2000,
  };
  getConfigMock.mockResolvedValue(runtimeCfg);
  updateConfigMock.mockResolvedValue(runtimeCfg);
});

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe('AdminNotificationsHubPage', () => {
  it('renders Dispatches tab, opens detail drawer, and sends new notification', async () => {
    renderNotificationsHub('/admin/notifications');

    expect(await screen.findByText('Thông báo cập nhật bảo mật')).toBeTruthy();

    fireEvent.click(screen.getByText('Thông báo cập nhật bảo mật'));
    await waitFor(() => {
      expect(getDispatchDetailMock).toHaveBeenCalledWith(501);
    });
    expect(
      await screen.findByText('Vui lòng kích hoạt xác thực MFA trước cuối tuần.'),
    ).toBeTruthy();

    fireEvent.click(screen.getByText('admin.notifications.dispatches.sendNew'));
    fireEvent.change(
      screen.getByPlaceholderText('admin.notifications.dispatches.sendDialog.titlePlaceholder'),
      { target: { value: 'Bảo trì hệ thống' } },
    );
    fireEvent.change(
      screen.getByPlaceholderText('admin.notifications.dispatches.sendDialog.contentPlaceholder'),
      { target: { value: 'Nội dung kiểm thử thông báo' } },
    );
    fireEvent.click(screen.getByText('admin.notifications.dispatches.sendDialog.submit'));

    await waitFor(() => {
      expect(sendNotificationMock).toHaveBeenCalledTimes(1);
    });
  });

  it('renders Deliveries tab with quota card and triggers retry on failed item', async () => {
    renderNotificationsHub('/admin/notifications/deliveries');

    expect(await screen.findByText('ops@core.local')).toBeTruthy();
    expect(await screen.findByText('admin.notifications.deliveries.quotaTitle')).toBeTruthy();

    fireEvent.click(screen.getByTitle('admin.notifications.deliveries.retryOne'));
    await waitFor(() => {
      expect(retryDeliveryMock).toHaveBeenCalledWith(601);
    });
  });

  it('renders Suppressions tab and adds destination to blocklist', async () => {
    renderNotificationsHub('/admin/notifications/suppressions');

    expect(await screen.findByText('dead@core.local')).toBeTruthy();

    fireEvent.click(screen.getByText('admin.notifications.suppressions.addButton'));
    fireEvent.change(
      screen.getByPlaceholderText(
        'admin.notifications.suppressions.addDialog.destinationPlaceholder',
      ),
      { target: { value: 'blocked@core.local' } },
    );
    fireEvent.click(screen.getByText('admin.notifications.suppressions.addDialog.submit'));

    await waitFor(() => {
      expect(addSuppressionMock).toHaveBeenCalledTimes(1);
    });
  });

  it('renders Channel Config tab and saves runtime config', async () => {
    renderNotificationsHub('/admin/notifications/config');

    expect(await screen.findByText('admin.notifications.config.featuresCard')).toBeTruthy();
    fireEvent.click(screen.getByText('admin.notifications.config.save'));

    await waitFor(() => {
      expect(updateConfigMock).toHaveBeenCalledTimes(1);
    });
  });
});

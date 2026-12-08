import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { DataProvider } from '@core/data';
import { MemoryRouter, Route, Routes } from '@core/router';
import { ThemeProvider } from '@core/theme';
import { TooltipProvider } from '@core/ui/primitives';
import { AdminProvidersPaymentsHubPage } from './AdminProvidersPaymentsHubPage';

const getCatalogMock = vi.fn();
const getDashboardMock = vi.fn();
const listProvidersMock = vi.fn();
const checkAllProvidersHealthMock = vi.fn();
const resolvePreviewMock = vi.fn();
const listUnitAssignmentsMock = vi.fn();
const listHistoriesMock = vi.fn();
const listOrganizationUnitsMock = vi.fn();
const listPaymentDriversMock = vi.fn();
const listPaymentProvidersMock = vi.fn();
const listTransactionsMock = vi.fn();
const listRefundsMock = vi.fn();
const listCallbacksMock = vi.fn();
const listReconciliationsMock = vi.fn();

vi.mock('../../services/admin-providers-payments.api', () => ({
  formatMinorMoney: (amount: number | null | undefined, currency?: string | null) =>
    amount === null || amount === undefined ? '—' : `${amount} ${currency ?? 'VND'}`,
  adminProvidersPaymentsApi: {
    getCatalog: () => getCatalogMock(),
    getDashboard: () => getDashboardMock(),
    listProviders: () => listProvidersMock(),
    createProvider: vi.fn(),
    updateProvider: vi.fn(),
    deleteProvider: vi.fn(),
    setPrimaryProvider: vi.fn(),
    pauseProvider: vi.fn(),
    resumeProvider: vi.fn(),
    checkProviderHealth: vi.fn(),
    checkAllProvidersHealth: (t?: string) => checkAllProvidersHealthMock(t),
    listHealthChecks: vi.fn().mockResolvedValue([]),
    resolvePreview: (payload: unknown) => resolvePreviewMock(payload),
    listUnitAssignments: () => listUnitAssignmentsMock(),
    upsertUnitAssignment: vi.fn(),
    deleteUnitAssignment: vi.fn(),
    listHistories: () => listHistoriesMock(),
    listOrganizationUnits: () => listOrganizationUnitsMock(),
    listPaymentDrivers: () => listPaymentDriversMock(),
    listPaymentProviders: () => listPaymentProvidersMock(),
    createPaymentProvider: vi.fn(),
    updatePaymentProvider: vi.fn(),
    deletePaymentProvider: vi.fn(),
    listTransactions: () => listTransactionsMock(),
    getTransactionById: vi.fn(),
    createPayment: vi.fn(),
    refundPayment: vi.fn(),
    simulateSandboxCallback: vi.fn(),
    listRefunds: () => listRefundsMock(),
    listCallbacks: () => listCallbacksMock(),
    getCallbackById: vi.fn(),
    listReconciliations: () => listReconciliationsMock(),
    getReconciliationById: vi.fn(),
    runReconciliation: vi.fn(),
    resolveReconciliationItem: vi.fn(),
  },
}));

vi.mock('../../../payments/types/payments.types', async (importOriginal) => {
  const mod = await importOriginal<typeof import('../../../payments/types/payments.types')>();
  return mod;
});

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

function renderHub(initialPath = '/admin/providers-payments') {
  return render(
    <MemoryRouter initialEntries={[initialPath]}>
      <ThemeProvider surface="admin" defaultTheme="light">
        <DataProvider>
          <TooltipProvider>
            <Routes>
              <Route path="/admin/providers-payments/*" element={<AdminProvidersPaymentsHubPage />} />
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

  getCatalogMock.mockResolvedValue({
    types: ['EMAIL', 'SMS', 'PAYMENT', 'STORAGE', 'IDENTITY'],
    driversByType: {
      EMAIL: [
        {
          driverCode: 'smtp',
          displayName: 'SMTP Relay',
          description: 'Standard SMTP',
          defaultDomainRefCode: 'SMTP',
          suggestedSecretKeys: ['password'],
          suggestedConfigKeys: ['host'],
        },
      ],
      SMS: [],
      PAYMENT: [],
      STORAGE: [],
      IDENTITY: [],
    },
  });

  getDashboardMock.mockResolvedValue({
    windowMinutes: 60,
    generatedAt: '2026-12-08T03:00:00.000Z',
    policy: {
      fallbackEnabled: true,
      fallbackAllowedTypes: ['EMAIL'],
      fallbackOnPaused: true,
      fallbackOnDown: true,
      fallbackOnDegraded: false,
      unitRoutingEnabled: true,
    },
    thresholds: {
      healthCheckTimeoutMs: 5000,
      degradedLatencyMs: 1500,
      degradedErrorRatePct: 5,
      downErrorRatePct: 50,
      consecutiveFailuresForDown: 3,
    },
    totals: {
      totalProviders: 1,
      activeCount: 1,
      pausedCount: 0,
      disabledCount: 0,
      healthyCount: 1,
      degradedCount: 0,
      downCount: 0,
      unknownCount: 0,
      unitAssignmentCount: 1,
      totalObservations: 10,
      totalErrors: 0,
      overallErrorRatePercent: 0,
      overallAvgLatencyMs: 42,
    },
    byType: [],
    providers: [],
  });

  listProvidersMock.mockResolvedValue([
    {
      id: 1,
      providerCode: 'smtp-primary',
      providerType: 'EMAIL',
      driverCode: 'smtp',
      displayName: 'Primary SMTP Relay',
      description: 'Main email sender',
      domainRefCode: 'SMTP',
      httpServiceName: null,
      role: 'PRIMARY',
      priority: 10,
      isPrimary: true,
      fallbackAllowed: true,
      status: 1,
      statusName: 'ACTIVE',
      pausedAt: null,
      pausedBy: null,
      pausedReason: null,
      secretRef: null,
      hasEncryptedSecrets: true,
      secretHint: '***word',
      configuredSecretKeys: ['password'],
      config: { host: 'smtp.local' },
      healthStatus: 1,
      healthStatusName: 'HEALTHY',
      lastHealthCheckAt: '2026-12-08T03:00:00.000Z',
      lastHealthLatencyMs: 42,
      lastHealthErrorCode: null,
      lastHealthErrorMessage: null,
      consecutiveFailures: 0,
      version: 1,
      createdAt: '2026-12-08T01:00:00.000Z',
      updatedAt: '2026-12-08T03:00:00.000Z',
    },
  ]);

  checkAllProvidersHealthMock.mockResolvedValue([
    {
      id: 11,
      providerId: 1,
      providerType: 'EMAIL',
      providerCode: 'smtp-primary',
      healthStatus: 1,
      healthStatusName: 'HEALTHY',
      latencyMs: 39,
      httpStatus: 200,
      errorCode: null,
      errorMessage: null,
      checkSource: 'MANUAL',
      details: null,
      checkedAt: '2026-12-08T03:05:00.000Z',
    },
  ]);

  listOrganizationUnitsMock.mockResolvedValue([
    {
      id: 1,
      code: 'HQ_HCM',
      name: 'Trụ sở Chính TP.HCM',
      type: 1,
      status: 1,
      parentId: null,
    },
  ]);

  listUnitAssignmentsMock.mockResolvedValue([
    {
      id: 10,
      providerType: 'EMAIL',
      organizationUnitId: 1,
      primaryProviderId: 1,
      primaryProviderCode: 'smtp-primary',
      primaryProviderName: 'Primary SMTP Relay',
      fallbackProviderId: null,
      fallbackProviderCode: null,
      fallbackProviderName: null,
      allowFallbackOverride: null,
      isEnabled: true,
      notes: 'HQ routing',
      updatedAt: '2026-12-08T02:00:00.000Z',
    },
  ]);

  listHistoriesMock.mockResolvedValue([
    {
      id: 21,
      providerId: 1,
      providerType: 'EMAIL',
      providerCode: 'smtp-primary',
      action: 'CREATE',
      beforeState: null,
      afterState: {},
      changedFields: ['displayName'],
      reason: 'Initial setup',
      actorUserId: 1,
      actorIdentifier: 'superadmin',
      ipAddress: '127.0.0.1',
      requestId: null,
      createdAt: '2026-12-08T01:00:00.000Z',
    },
  ]);

  resolvePreviewMock.mockResolvedValue({
    resolved: true,
    providerType: 'EMAIL',
    organizationUnitId: null,
    usedFallback: false,
    blockedByPolicy: false,
    resolutionSource: 'GLOBAL_PRIMARY',
    reason: 'Matched primary provider',
    primaryProviderCode: 'smtp-primary',
    provider: {
      id: 1,
      providerCode: 'smtp-primary',
    },
  });

  listPaymentDriversMock.mockResolvedValue([
    {
      driverCode: 'sandbox',
      displayName: 'Sandbox Gateway',
      description: 'Test HMAC gateway',
      supportsPartialRefund: true,
      supportedCurrencies: ['VND', 'USD'],
      requiredConfigFields: [],
      requiredSecretFields: [],
    },
  ]);

  listPaymentProvidersMock.mockResolvedValue([
    {
      id: 5,
      providerCode: 'sandbox-default',
      driverCode: 'sandbox',
      displayName: 'Cổng Sandbox Mặc định',
      description: null,
      status: 1,
      statusName: 'ACTIVE',
      isEnabled: true,
      isDefault: true,
      environment: 'SANDBOX',
      supportsPartialRefund: true,
      allowedCurrencies: ['VND', 'USD'],
      config: {},
      secretHint: null,
      configuredSecretKeys: [],
      lastSuccessAt: null,
      lastErrorAt: null,
      lastErrorCode: null,
      createdAt: '2026-12-08T01:00:00.000Z',
      updatedAt: '2026-12-08T01:00:00.000Z',
    },
  ]);

  listTransactionsMock.mockResolvedValue([
    {
      id: 101,
      paymentCode: 'PAY-202612-000001',
      idempotencyKey: 'idem-001',
      providerId: 5,
      providerCode: 'sandbox-default',
      driverCode: 'sandbox',
      providerTransactionId: 'SBX-9001',
      merchantOrderRef: 'ORD-2026-001',
      amount: 250000,
      refundedAmount: 0,
      refundableAmount: 250000,
      currency: 'VND',
      status: 3,
      statusName: 'SUCCEEDED',
      description: 'Test order',
      checkoutUrl: 'https://sandbox.payments.local/checkout/PAY-1',
      qrPayload: null,
      paidAt: '2026-12-08T02:00:00.000Z',
      expiredAt: null,
      lastCallbackAt: null,
      failureCode: null,
      failureMessage: null,
      createdAt: '2026-12-08T01:55:00.000Z',
      updatedAt: '2026-12-08T02:00:00.000Z',
    },
  ]);

  listReconciliationsMock.mockResolvedValue([
    {
      id: 301,
      reconciliationCode: 'REC-202612-000001',
      providerCode: 'sandbox-default',
      sourceMode: 'LIVE_QUERY',
      periodStart: '2026-12-01T00:00:00.000Z',
      periodEnd: '2026-12-08T23:59:59.000Z',
      status: 2,
      statusName: 'COMPLETED',
      totalInternalCount: 4,
      totalProviderCount: 4,
      matchedCount: 4,
      mismatchCount: 0,
      missingAtProviderCount: 0,
      missingInternallyCount: 0,
      internalTotalAmount: 1000000,
      providerTotalAmount: 1000000,
      amountDifference: 0,
      currency: 'VND',
      summary: {},
      startedAt: '2026-12-08T03:00:00.000Z',
      completedAt: '2026-12-08T03:00:05.000Z',
      createdAt: '2026-12-08T03:00:00.000Z',
    },
  ]);

  listRefundsMock.mockResolvedValue([
    {
      id: 401,
      refundCode: 'RFD-202612-000001',
      paymentTransactionId: 101,
      paymentCode: 'PAY-202612-000001',
      providerCode: 'sandbox-default',
      idempotencyKey: 'rfd-idem-1',
      refundType: 'PARTIAL',
      amount: 50000,
      currency: 'VND',
      status: 3,
      statusName: 'SUCCEEDED',
      providerRefundId: 'PRFD-1',
      reason: 'Khách hủy một phần',
      refundedAt: '2026-12-08T03:10:00.000Z',
      failureCode: null,
      failureMessage: null,
      createdAt: '2026-12-08T03:10:00.000Z',
    },
  ]);

  listCallbacksMock.mockResolvedValue([
    {
      id: 501,
      callbackUid: 'cb-uid-001',
      providerId: 5,
      providerCode: 'sandbox-default',
      paymentTransactionId: 101,
      paymentCode: 'PAY-202612-000001',
      providerEventId: 'evt-1',
      providerTransactionId: 'SBX-9001',
      httpMethod: 'POST',
      verificationStatus: 1,
      verificationStatusName: 'VERIFIED',
      signatureValid: true,
      reportedStatus: 3,
      reportedStatusName: 'SUCCEEDED',
      reportedAmount: 250000,
      reportedCurrency: 'VND',
      payloadSha256: 'abc123',
      headers: {},
      payload: {},
      rejectionReason: null,
      sourceIpMasked: '127.0.0.*',
      processedAt: '2026-12-08T02:00:00.000Z',
      createdAt: '2026-12-08T02:00:00.000Z',
    },
  ]);
});

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe('AdminProvidersPaymentsHubPage', () => {
  it('renders provider registry tab and triggers health check all', async () => {
    renderHub('/admin/providers-payments');

    expect(await screen.findByText('Primary SMTP Relay')).toBeTruthy();
    expect(screen.getByText('smtp-primary')).toBeTruthy();

    fireEvent.click(
      screen.getByRole('button', { name: 'admin.providersPayments.registry.actions.checkAllHealth' }),
    );
    await waitFor(() => expect(checkAllProvidersHealthMock).toHaveBeenCalled());
  });

  it('renders routing & history tab and previews resolution', async () => {
    renderHub('/admin/providers-payments/routing');

    expect(await screen.findByText(/Trụ sở Chính TP.HCM/)).toBeTruthy();
    expect(screen.getByText('superadmin')).toBeTruthy();

    fireEvent.click(
      screen.getByRole('button', { name: 'admin.providersPayments.routing.preview.runTest' }),
    );
    await waitFor(() => expect(resolvePreviewMock).toHaveBeenCalled());
    expect(
      await screen.findByText(/admin\.providersPayments\.routing\.preview\.resolvedResult/),
    ).toBeTruthy();
  });

  it('renders payment gateways and transactions tab', async () => {
    renderHub('/admin/providers-payments/payments');

    expect(await screen.findByText('Cổng Sandbox Mặc định')).toBeTruthy();
    expect(screen.getByText('PAY-202612-000001')).toBeTruthy();
    expect(screen.getByText('ORD-2026-001')).toBeTruthy();
  });

  it('renders reconciliation, refunds and callbacks sub-views', async () => {
    renderHub('/admin/providers-payments/reconciliation');

    expect(await screen.findByText('REC-202612-000001')).toBeTruthy();

    fireEvent.click(
      screen.getByRole('button', { name: 'admin.providersPayments.reconciliation.subTabs.refunds' }),
    );
    expect(await screen.findByText('RFD-202612-000001')).toBeTruthy();

    fireEvent.click(
      screen.getByRole('button', {
        name: 'admin.providersPayments.reconciliation.subTabs.callbacks',
      }),
    );
    expect(await screen.findByText('cb-uid-001')).toBeTruthy();
  });
});

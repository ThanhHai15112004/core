import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { DataProvider } from '@core/data';
import { MemoryRouter, Route, Routes } from '@core/router';
import { ThemeProvider } from '@core/theme';
import { TooltipProvider } from '@core/ui/primitives';
import {
  adminReliabilityApi,
  type DataRepairHandlerMetadata,
} from '../../services/admin-reliability.api';
import { AdminReliabilityHubPage } from './AdminReliabilityHubPage';
import { ProposeRepairDialog } from './ReliabilityRepairDialogs';

const { getActiveMock } = vi.hoisted(() => ({ getActiveMock: vi.fn() }));
vi.mock('@core/services/module-switch.api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@core/services/module-switch.api')>()),
  moduleSwitchApi: { getActive: getActiveMock },
}));

const getOutboxMetricsMock = vi.fn();
const listOutboxEventsMock = vi.fn();
const processOutboxNowMock = vi.fn();
const getIdempotencyMetricsMock = vi.fn();
const listIdempotencyRecordsMock = vi.fn();
const purgeExpiredIdempotencyMock = vi.fn();
const getReconciliationCatalogMock = vi.fn();
const listReconciliationJobsMock = vi.fn();
const listReconciliationRunsMock = vi.fn();
const getDiscrepancyReportMock = vi.fn();
const listDiscrepanciesMock = vi.fn();
const listRepairsMock = vi.fn();

vi.mock('../../services/admin-reliability.api', () => ({
  adminReliabilityApi: {
    getOutboxMetrics: () => getOutboxMetricsMock(),
    listOutboxEvents: () => listOutboxEventsMock(),
    getOutboxEventById: vi.fn(),
    replayOutboxEvent: vi.fn(),
    processOutboxNow: () => processOutboxNowMock(),
    cleanupOutbox: vi.fn(),
    getIdempotencyMetrics: () => getIdempotencyMetricsMock(),
    listIdempotencyRecords: () => listIdempotencyRecordsMock(),
    getIdempotencyRecordById: vi.fn(),
    revokeIdempotencyRecord: vi.fn(),
    purgeExpiredIdempotency: () => purgeExpiredIdempotencyMock(),
    getReconciliationCatalog: () => getReconciliationCatalogMock(),
    listReconciliationJobs: () => listReconciliationJobsMock(),
    createReconciliationJob: vi.fn(),
    triggerReconciliationRun: vi.fn(),
    listReconciliationRuns: () => listReconciliationRunsMock(),
    getDiscrepancyReport: () => getDiscrepancyReportMock(),
    listDiscrepancies: () => listDiscrepanciesMock(),
    updateDiscrepancyStatus: vi.fn(),
    exportDiscrepanciesCsv: vi.fn(),
    listRepairs: () => listRepairsMock(),
    getRepairById: vi.fn(),
    previewRepair: vi.fn(),
    proposeRepair: vi.fn(),
    approveRepair: vi.fn(),
    rejectRepair: vi.fn(),
    applyRepair: vi.fn(),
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

function renderReliabilityHub(initialPath = '/admin/reliability') {
  return render(
    <MemoryRouter initialEntries={[initialPath]}>
      <ThemeProvider surface="admin" defaultTheme="light">
        <DataProvider>
          <TooltipProvider>
            <Routes>
              <Route path="/admin/reliability/*" element={<AdminReliabilityHubPage />} />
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

  // Mặc định: không đọc được trạng thái module thì coi như bật hết
  getActiveMock.mockRejectedValue(new Error('offline'));

  getOutboxMetricsMock.mockResolvedValue({
    pendingCount: 2,
    processingCount: 0,
    failedCount: 1,
    deadLetterCount: 0,
    publishedLast24hCount: 25,
    totalBacklogCount: 3,
    oldestPendingAgeSec: 12,
    avgPublishLagMs: 45,
    lagStatus: 'HEALTHY',
    alertReasons: [],
    thresholds: {
      lagWarnCount: 100,
      lagCritCount: 1000,
      lagWarnAgeSec: 60,
      lagCritAgeSec: 300,
      deadLetterWarnCount: 1,
    },
    observedAt: '2026-12-08T03:00:00.000Z',
  });

  listOutboxEventsMock.mockResolvedValue([
    {
      id: 1,
      eventId: 'obx-001',
      eventType: 'payments.transaction.succeeded',
      dotName: 'payments.transaction.succeeded',
      eventVersion: 1,
      sourceModule: 'payments',
      aggregateType: 'PaymentTransaction',
      aggregateId: '101',
      partitionKey: '101',
      destinationQueue: 'domain-events',
      destinationTopic: 'payments.transaction.succeeded',
      requestId: 'req-1',
      correlationId: 'corr-1',
      causationId: null,
      actorId: '1',
      occurredAt: '2026-12-08T03:00:00.000Z',
      status: 3,
      statusName: 'PUBLISHED',
      attemptCount: 1,
      maxRetries: 5,
      nextAttemptAt: null,
      lockedBy: null,
      lockedUntil: null,
      lastAttemptedAt: '2026-12-08T03:00:01.000Z',
      publishedAt: '2026-12-08T03:00:01.000Z',
      lastErrorCode: null,
      lastErrorMessage: null,
      deadLetteredAt: null,
      deadLetterReason: null,
      replayCount: 0,
      lastReplayedAt: null,
      lastReplayedBy: null,
      publishLagMs: 40,
      createdAt: '2026-12-08T03:00:00.000Z',
      updatedAt: '2026-12-08T03:00:01.000Z',
    },
  ]);

  processOutboxNowMock.mockResolvedValue({
    workerId: 'manual-trigger',
    claimedCount: 2,
    publishedCount: 2,
    failedCount: 0,
    deadLetteredCount: 0,
    durationMs: 18,
  });

  getIdempotencyMetricsMock.mockResolvedValue({
    windowHours: 24,
    totalUniqueKeys: 10,
    activeKeysCount: 8,
    expiredPendingPurgeCount: 2,
    totalDuplicateHits: 3,
    totalConflictHits: 0,
    totalRequests: 13,
    duplicateRatePercent: 23,
    conflictRatePercent: 0,
    alertStatus: 'HEALTHY',
    alertReasons: [],
    byScope: [
      {
        scope: 'API',
        uniqueKeys: 10,
        inProgressCount: 0,
        completedCount: 10,
        failedCount: 0,
        duplicateHits: 3,
        conflictHits: 0,
        totalRequests: 13,
        duplicateRatePercent: 23,
        conflictRatePercent: 0,
      },
    ],
    topRepeatedClients: [],
    thresholds: {
      duplicateRateWarnPercent: 20,
      duplicateRateCritPercent: 50,
      clientRepeatWarnHits: 10,
      clientRepeatCritHits: 50,
    },
    observedAt: '2026-12-08T03:00:00.000Z',
  });

  listIdempotencyRecordsMock.mockResolvedValue([
    {
      id: 21,
      scope: 'API',
      scopeTarget: 'POST:/api/v1/payments/transactions',
      idempotencyKey: 'idem-pay-9001',
      requestFingerprint: 'sha256-abc',
      status: 2,
      statusName: 'COMPLETED',
      responseStatusCode: 200,
      lockOwner: null,
      lockedUntil: null,
      clientIdentifier: 'user:1',
      correlationId: 'corr-2',
      duplicateHits: 2,
      conflictHits: 0,
      lastDuplicateAt: '2026-12-08T03:05:00.000Z',
      lastConflictAt: null,
      lastErrorCode: null,
      lastErrorMessage: null,
      completedAt: '2026-12-08T03:00:00.000Z',
      expiresAt: '2026-12-09T03:00:00.000Z',
      expired: false,
      createdAt: '2026-12-08T03:00:00.000Z',
      updatedAt: '2026-12-08T03:05:00.000Z',
    },
  ]);

  purgeExpiredIdempotencyMock.mockResolvedValue({
    purgedCount: 2,
    batchesExecuted: 1,
    cutoffAt: '2026-12-08T03:00:00.000Z',
    executedAt: '2026-12-08T03:10:00.000Z',
  });

  getReconciliationCatalogMock.mockResolvedValue({
    adapters: [
      {
        code: 'payments-bridge',
        name: 'Payments Bridge',
        description: 'Cross-check payment ledger',
        targetModule: 'payments',
        supportsExternalUpload: true,
      },
    ],
    repairHandlers: [
      {
        code: 'payment-status-sync',
        name: 'Payment Status Sync',
        description: 'Sync txn status',
        targetModule: 'payments',
        supportedModes: ['DIRECT_REPAIR'],
        alwaysSensitive: true,
        supportsRollback: true,
      },
    ],
  });

  listReconciliationJobsMock.mockResolvedValue([
    {
      id: 5,
      jobCode: 'JOB-PAY-DAILY',
      name: 'Đối soát giao dịch hàng ngày',
      description: null,
      adapterCode: 'payments-bridge',
      targetModule: 'payments',
      scheduleCron: '0 2 * * *',
      isEnabled: true,
      defaultAssigneeUserId: 1,
      lastRunId: 50,
      lastRunAt: '2026-12-08T02:00:00.000Z',
      nextRunAt: null,
      createdAt: '2026-12-01T00:00:00.000Z',
    },
  ]);

  listReconciliationRunsMock.mockResolvedValue([
    {
      id: 50,
      runCode: 'RUN-202612-001',
      jobId: 5,
      jobCode: 'JOB-PAY-DAILY',
      adapterCode: 'payments-bridge',
      targetModule: 'payments',
      triggerMode: 'MANUAL',
      status: 3,
      statusName: 'COMPLETED',
      periodStart: '2026-12-07T00:00:00.000Z',
      periodEnd: '2026-12-07T23:59:59.000Z',
      totalInternalCount: 10,
      totalExternalCount: 10,
      matchedCount: 9,
      discrepancyCount: 1,
      missingInternalCount: 0,
      missingExternalCount: 1,
      duplicateCount: 0,
      statusMismatchCount: 0,
      amountMismatchCount: 0,
      dataMismatchCount: 0,
      internalTotalAmount: 1000000,
      externalTotalAmount: 900000,
      amountDiffTotal: 100000,
      currency: 'VND',
      triggeredBy: 1,
      startedAt: '2026-12-08T02:00:00.000Z',
      completedAt: '2026-12-08T02:00:05.000Z',
      errorMessage: null,
    },
  ]);

  getDiscrepancyReportMock.mockResolvedValue({
    totalDiscrepancies: 1,
    openCount: 1,
    assignedCount: 0,
    inRepairCount: 0,
    resolvedCount: 0,
    compensatedCount: 0,
    ignoredCount: 0,
    totalAbsAmountDiff: 100000,
    byType: { MISSING_EXTERNAL: 1 },
    bySeverity: { HIGH: 1 },
    byAssignee: [],
    generatedAt: '2026-12-08T03:00:00.000Z',
  });

  listDiscrepanciesMock.mockResolvedValue([
    {
      id: 71,
      discrepancyCode: 'DISC-202612-001',
      runId: 50,
      jobId: 5,
      targetModule: 'payments',
      entityType: 'PaymentTransaction',
      entityId: '101',
      recordKey: 'PAY-202612-000001',
      discrepancyType: 2,
      discrepancyTypeName: 'MISSING_EXTERNAL',
      severity: 3,
      severityName: 'HIGH',
      status: 1,
      statusName: 'OPEN',
      assigneeUserId: null,
      internalStatus: 'SUCCEEDED',
      externalStatus: null,
      internalAmount: 100000,
      externalAmount: 0,
      amountDiff: 100000,
      currency: 'VND',
      internalSnapshot: {},
      externalSnapshot: null,
      diffFields: {},
      resolutionNote: null,
      createdAt: '2026-12-08T02:00:05.000Z',
    },
  ]);

  listRepairsMock.mockResolvedValue([
    {
      id: 81,
      repairCode: 'REP-202612-001',
      discrepancyId: 71,
      parentRepairId: null,
      actionMode: 'DIRECT_REPAIR',
      handlerCode: 'payment-status-sync',
      targetModule: 'payments',
      targetEntityType: 'PaymentTransaction',
      targetEntityId: '101',
      isSensitive: true,
      sensitivityReasons: ['Financial ledger adjustment'],
      canRollback: true,
      status: 2,
      statusName: 'PENDING_APPROVAL',
      reason: 'Fix ledger sync',
      payload: {},
      dryRunPreview: null,
      beforeSnapshot: null,
      afterSnapshot: null,
      fieldDiffs: [],
      compensationType: null,
      compensationDetails: null,
      requestedBy: 1,
      approvedBy: null,
      approvedAt: null,
      rejectedBy: null,
      rejectedAt: null,
      approvalNote: null,
      executedBy: null,
      executedAt: null,
      errorMessage: null,
      createdAt: '2026-12-08T02:30:00.000Z',
    },
  ]);
});

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe('AdminReliabilityHubPage', () => {
  it('renders outbox tab and triggers processNow', async () => {
    renderReliabilityHub('/admin/reliability');

    expect(await screen.findByText('payments.transaction.succeeded')).toBeTruthy();
    expect(screen.getByText('obx-001')).toBeTruthy();

    fireEvent.click(
      screen.getByRole('button', { name: 'admin.reliability.outbox.opsStrip.processNow' }),
    );
    await waitFor(() => expect(processOutboxNowMock).toHaveBeenCalled());
  });

  it('renders idempotency tab and opens purge confirm dialog', async () => {
    renderReliabilityHub('/admin/reliability/idempotency');

    expect(await screen.findByText('idem-pay-9001')).toBeTruthy();
    expect(screen.getByText('POST:/api/v1/payments/transactions')).toBeTruthy();

    fireEvent.click(
      screen.getByRole('button', { name: 'admin.reliability.idempotency.purgeButton' }),
    );
    expect(await screen.findByText('admin.reliability.idempotency.confirmPurgeTitle')).toBeTruthy();
  });

  it('renders reconciliation jobs and runs tab', async () => {
    renderReliabilityHub('/admin/reliability/reconciliation');

    expect(await screen.findByText('Đối soát giao dịch hàng ngày')).toBeTruthy();
    expect(screen.getByText('RUN-202612-001')).toBeTruthy();
  });

  it('renders discrepancies and data repairs sub-views', async () => {
    renderReliabilityHub('/admin/reliability/repairs');

    expect(await screen.findByText('DISC-202612-001')).toBeTruthy();

    fireEvent.click(
      screen.getByRole('button', { name: 'admin.reliability.repairs.subTabs.repairs' }),
    );
    expect(await screen.findByText('REP-202612-001')).toBeTruthy();
  });

  it('bỏ tab thuộc module đang tắt khỏi thanh tab', async () => {
    getActiveMock.mockResolvedValue({ enabledModules: ['outbox', 'idempotency'] });
    renderReliabilityHub();

    await waitFor(() =>
      expect(screen.queryByText('admin.reliability.tabs.reconciliation')).toBeNull(),
    );
    expect(screen.queryByText('admin.reliability.tabs.repairs')).toBeNull();
    expect(screen.getByText('admin.reliability.tabs.idempotency')).toBeTruthy();
  });

  it('chỉ cho chọn chế độ sửa mà handler hỗ trợ và chọn sẵn chế độ đầu tiên', () => {
    render(
      <DataProvider>
        <ProposeRepairDialog
          open
          onOpenChange={vi.fn()}
          onProposed={vi.fn()}
          handlers={[
            {
              code: 'payment-status-sync',
              name: 'Payment Status Sync',
              description: 'Sync txn status',
              targetModule: 'payments',
              supportedModes: ['COMPENSATING_ACTION'],
              alwaysSensitive: true,
              supportsRollback: true,
            },
          ]}
        />
      </DataProvider>,
    );

    expect(screen.getByText('admin.reliability.repairActionModes.COMPENSATING_ACTION')).toBeTruthy();
    expect(screen.queryByText('admin.reliability.repairActionModes.DIRECT_REPAIR')).toBeNull();
  });

  it('sửa dữ liệu đầu vào sau khi chạy thử thì bỏ kết quả chạy thử cũ', async () => {
    vi.mocked(adminReliabilityApi.previewRepair).mockResolvedValue({
      affectedCount: 3,
      summary: 'Cập nhật 3 dòng',
    } as Awaited<ReturnType<typeof adminReliabilityApi.previewRepair>>);
    const handlers: DataRepairHandlerMetadata[] = [
      {
        code: 'payment-status-sync',
        name: 'Payment Status Sync',
        description: 'Sync txn status',
        targetModule: 'payments',
        supportedModes: ['COMPENSATING_ACTION'],
        alwaysSensitive: true,
        supportsRollback: true,
      },
    ];
    render(
      <DataProvider>
        <ProposeRepairDialog open onOpenChange={vi.fn()} onProposed={vi.fn()} handlers={handlers} />
      </DataProvider>,
    );
    const [, , reasonInput] = screen.getAllByRole('textbox');
    fireEvent.change(reasonInput!, { target: { value: 'Đối soát lệch trạng thái' } });
    fireEvent.click(
      screen.getByText('admin.reliability.repairs.repairsPanel.proposeDialog.dryRunButton'),
    );
    expect(await screen.findByText(/proposeDialog\.dryRunResult/)).toBeTruthy();

    fireEvent.change(screen.getByPlaceholderText('{}'), { target: { value: '{"id":9}' } });
    expect(screen.queryByText(/proposeDialog\.dryRunResult/)).toBeNull();
  });
});

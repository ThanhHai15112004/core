import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { DataProvider } from '@core/data';
import { MemoryRouter, Route, Routes } from '@core/router';
import { ThemeProvider } from '@core/theme';
import { TooltipProvider } from '@core/ui/primitives';
import { AdminDataHubPage } from './AdminDataHubPage';

const listImportProfilesMock = vi.fn();
const listImportHistoriesMock = vi.fn();
const downloadImportTemplateMock = vi.fn();
const listExportHistoriesMock = vi.fn();
const executeExportMock = vi.fn();
const purgeExpiredExportsMock = vi.fn();
const listReportsMock = vi.fn();
const listReportSchedulesMock = vi.fn();
const listReportHistoriesMock = vi.fn();
const runReportMock = vi.fn();
const listSearchEntitiesMock = vi.fn();
const getSearchLagMock = vi.fn();
const listZeroResultsMock = vi.fn();
const listSearchHistoriesMock = vi.fn();
const searchGlobalMock = vi.fn();

vi.mock('../../services/admin-data-hub.api', () => ({
  adminDataHubApi: {
    listImportProfiles: () => listImportProfilesMock(),
    listImportHistories: () => listImportHistoriesMock(),
    deleteImportHistory: vi.fn(),
    downloadImportTemplate: (p: string, f: string) => downloadImportTemplateMock(p, f),
    listExportHistories: () => listExportHistoriesMock(),
    executeExport: (p: string, f: string) => executeExportMock(p, f),
    downloadExportByToken: vi.fn(),
    purgeExpiredExports: () => purgeExpiredExportsMock(),
    deleteExportHistory: vi.fn(),
    listReports: () => listReportsMock(),
    runReport: (payload: unknown) => runReportMock(payload),
    listReportSchedules: () => listReportSchedulesMock(),
    createReportSchedule: vi.fn(),
    toggleReportSchedule: vi.fn(),
    deleteReportSchedule: vi.fn(),
    triggerDueReportSchedules: vi.fn(),
    listReportHistories: () => listReportHistoriesMock(),
    deleteReportHistory: vi.fn(),
    downloadReportByToken: vi.fn(),
    listSearchEntities: () => listSearchEntitiesMock(),
    searchGlobal: (params: unknown) => searchGlobalMock(params),
    getSearchLag: () => getSearchLagMock(),
    listZeroResults: () => listZeroResultsMock(),
    deleteZeroResult: vi.fn(),
    listSearchHistories: () => listSearchHistoriesMock(),
    deleteSearchHistory: vi.fn(),
    syncSearchIndex: vi.fn(),
    rebuildSearchIndex: vi.fn(),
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

function renderDataHub(initialPath = '/admin/data-hub') {
  return render(
    <MemoryRouter initialEntries={[initialPath]}>
      <ThemeProvider surface="admin" defaultTheme="light">
        <DataProvider>
          <TooltipProvider>
            <Routes>
              <Route path="/admin/data-hub/*" element={<AdminDataHubPage />} />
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

  listImportProfilesMock.mockResolvedValue([{ profileCode: 'users', module: 'users' }]);
  listImportHistoriesMock.mockResolvedValue([
    {
      id: 1,
      jobId: null,
      profileCode: 'users',
      module: 'users',
      fileName: 'users-batch-1.xlsx',
      format: 'xlsx',
      duplicateStrategy: 'SKIP',
      actorId: 1,
      status: 'COMPLETED',
      totalRows: 20,
      processedRows: 20,
      createdCount: 18,
      updatedCount: 2,
      skippedCount: 0,
      failedCount: 0,
      remainingRows: 0,
      errors: [],
      startedAt: '2026-12-08T01:00:00.000Z',
      completedAt: '2026-12-08T01:01:00.000Z',
    },
  ]);
  downloadImportTemplateMock.mockResolvedValue(undefined);

  listExportHistoriesMock.mockResolvedValue([
    {
      id: 2,
      jobId: null,
      profileCode: 'users',
      module: 'users',
      fileName: 'users-export.xlsx',
      format: 'xlsx',
      actorId: 1,
      status: 'COMPLETED',
      totalExported: 55,
      processedRows: 55,
      maxRowsApplied: 10000,
      downloadToken: 'tok-exp-1',
      downloadUrl: '/api/v1/exports/downloads/tok-exp-1',
      expiresAt: '2026-12-09T01:00:00.000Z',
      isExpired: false,
      errorMessage: null,
      createdAt: '2026-12-08T01:00:00.000Z',
      completedAt: '2026-12-08T01:00:02.000Z',
    },
  ]);
  executeExportMock.mockResolvedValue({
    fileName: 'users.xlsx',
    contentType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    format: 'xlsx',
    totalExported: 55,
  });
  purgeExpiredExportsMock.mockResolvedValue({ purgedCount: 2 });

  listReportsMock.mockResolvedValue([
    {
      code: 'users.summary_dashboard',
      module: 'users',
      name: 'Báo cáo tổng hợp nhân sự',
      description: 'Thống kê người dùng hoạt động và trạng thái MFA',
      category: 'DASHBOARD',
      requiredPermission: 'users.report',
      isHeavy: false,
      heavyRecordThreshold: 10000,
      cacheTtlSeconds: 60,
      supportsReadReplica: true,
      supportedFormats: ['xlsx', 'csv', 'pdf'],
      isSystem: true,
      status: 1,
    },
  ]);
  listReportSchedulesMock.mockResolvedValue([
    {
      id: 10,
      reportCode: 'users.summary_dashboard',
      module: 'users',
      name: 'Báo cáo thứ Hai',
      frequency: 'WEEKLY',
      cronExpression: '0 8 * * 1',
      hour: 8,
      minute: 0,
      format: 'xlsx',
      channels: ['IN_APP'],
      recipientEmails: [],
      isActive: true,
      lastRunAt: null,
      nextRunAt: '2026-12-14T01:00:00.000Z',
      createdAt: '2026-12-08T01:00:00.000Z',
    },
  ]);
  listReportHistoriesMock.mockResolvedValue([]);
  runReportMock.mockResolvedValue({
    reportCode: 'users.summary_dashboard',
    reportName: 'Báo cáo tổng hợp nhân sự',
    module: 'users',
    category: 'DASHBOARD',
    historyId: 88,
    jobId: null,
    status: 'COMPLETED',
    executionMode: 'SYNC',
    dataSourceUsed: 'REPLICA',
    cacheHit: false,
    totalRecords: 120,
    summary: {},
    rows: [],
    durationMs: 42,
  });

  listSearchEntitiesMock.mockResolvedValue([
    {
      code: 'users',
      module: 'users',
      entityType: 'user',
      name: 'Người dùng hệ thống',
      description: null,
      searchableFields: ['username', 'email', 'fullName'],
      staleThresholdMs: 30000,
      status: 1,
    },
  ]);
  getSearchLagMock.mockResolvedValue({
    driverUsed: 'DATABASE',
    totalIndexedDocuments: 1012,
    staleDocumentCount: 0,
    maxLagMs: 120,
    averageLagMs: 45,
  });
  listZeroResultsMock.mockResolvedValue([
    {
      normalizedKeyword: 'unfound_term',
      sampleKeyword: 'unfound_term',
      searchCount: 4,
      lastSearchedAt: '2026-12-08T01:00:00.000Z',
      modules: ['users'],
      entityTypes: ['user'],
    },
  ]);
  listSearchHistoriesMock.mockResolvedValue([]);
  searchGlobalMock.mockResolvedValue({
    keyword: 'admin',
    driverUsed: 'DATABASE',
    total: 1,
    staleHitCount: 0,
    maxIndexLagMs: 12,
    hits: [
      {
        documentKey: 'users:1',
        id: 1,
        entityCode: 'users',
        module: 'users',
        entityType: 'user',
        title: 'Super Admin',
        subtitle: 'superadmin@core.local',
        score: 1,
        indexedAt: '2026-12-08T01:00:00.000Z',
        indexLagMs: 12,
        isStale: false,
      },
    ],
  });
});

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe('AdminDataHubPage', () => {
  it('renders Imports tab and triggers template download', async () => {
    renderDataHub('/admin/data-hub');

    expect(await screen.findByText('users-batch-1.xlsx')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /XLSX/ }));

    await waitFor(() => {
      expect(downloadImportTemplateMock).toHaveBeenCalledWith('users', 'xlsx');
    });
  });

  it('renders Exports tab and runs quick export & purge expired', async () => {
    renderDataHub('/admin/data-hub/exports');

    expect(await screen.findByText('users-export.xlsx')).toBeTruthy();
    fireEvent.click(screen.getByText('admin.dataHub.exports.runExport'));
    await waitFor(() => {
      expect(executeExportMock).toHaveBeenCalledWith('users', 'xlsx');
    });

    fireEvent.click(screen.getByText('admin.dataHub.exports.purgeExpired'));
    await waitFor(() => {
      expect(purgeExpiredExportsMock).toHaveBeenCalledTimes(1);
    });
  });

  it('renders Reports tab, executes a report, and opens Schedules view', async () => {
    renderDataHub('/admin/data-hub/reports');

    expect(await screen.findByText('Báo cáo tổng hợp nhân sự')).toBeTruthy();
    fireEvent.click(screen.getByText('admin.dataHub.reports.runNow'));
    fireEvent.click(await screen.findByText('admin.dataHub.reports.runDialog.submit'));

    await waitFor(() => {
      expect(runReportMock).toHaveBeenCalled();
    });
    expect(await screen.findByText('120')).toBeTruthy();
    fireEvent.click(screen.getByText('admin.dataHub.common.close'));

    fireEvent.click(
      await screen.findByText('admin.dataHub.reports.views.schedules:{"count":"1"}'),
    );
    expect(await screen.findByText('Báo cáo thứ Hai')).toBeTruthy();
  });

  it('renders Search Index tab and executes global index query', async () => {
    renderDataHub('/admin/data-hub/search');

    expect(await screen.findByText('unfound_term')).toBeTruthy();

    const input = screen.getByPlaceholderText('admin.dataHub.search.keywordPlaceholder');
    fireEvent.change(input, { target: { value: 'admin' } });
    fireEvent.click(screen.getByText('admin.dataHub.search.runSearch'));

    await waitFor(() => {
      expect(searchGlobalMock).toHaveBeenCalled();
    });
    expect(await screen.findByText('Super Admin')).toBeTruthy();
  });
});

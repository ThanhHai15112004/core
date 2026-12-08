import { fetchApi } from '@core/services/api';
import { API_ROUTES } from '../../../routes/index';

export interface ImportProfileItem {
  readonly profileCode: string;
  readonly module: string;
}

export interface ImportCellIssue {
  readonly row: number;
  readonly sheetRowNumber: number;
  readonly column: string | null;
  readonly columnLetter: string | null;
  readonly field: string | null;
  readonly code: string;
  readonly message: string;
}

export interface ImportHistoryItem {
  readonly id: number;
  readonly jobId: string | null;
  readonly profileCode: string;
  readonly module: string;
  readonly fileName: string;
  readonly format: 'xlsx' | 'csv' | 'json';
  readonly duplicateStrategy: 'SKIP' | 'UPDATE' | 'REJECT';
  readonly actorId: number | null;
  readonly status: 'QUEUED' | 'PROCESSING' | 'COMPLETED' | 'PARTIAL' | 'FAILED';
  readonly totalRows: number;
  readonly processedRows: number;
  readonly createdCount: number;
  readonly updatedCount: number;
  readonly skippedCount: number;
  readonly failedCount: number;
  readonly remainingRows: number;
  readonly errors: readonly ImportCellIssue[];
  readonly startedAt: string;
  readonly completedAt: string | null;
}

export interface DownloadableGeneratedFile {
  readonly fileName: string;
  readonly contentType: string;
  readonly format: 'csv' | 'xlsx' | 'pdf';
  readonly csvContent?: string;
  readonly xlsxBase64?: string;
  readonly pdfBase64?: string;
}

export interface ExportHistoryItem {
  readonly id: number;
  readonly jobId: string | null;
  readonly profileCode: string;
  readonly module: string;
  readonly fileName: string;
  readonly format: 'csv' | 'xlsx' | 'pdf';
  readonly actorId: number | null;
  readonly status: 'QUEUED' | 'PROCESSING' | 'COMPLETED' | 'FAILED' | 'EXPIRED' | 'CANCELLED';
  readonly totalExported: number;
  readonly processedRows: number;
  readonly maxRowsApplied: number;
  readonly downloadToken: string | null;
  readonly downloadUrl: string | null;
  readonly expiresAt: string | null;
  readonly isExpired: boolean;
  readonly errorMessage: string | null;
  readonly createdAt: string;
  readonly completedAt: string | null;
}

export interface ExecuteExportResult extends DownloadableGeneratedFile {
  readonly totalExported: number;
  readonly historyId?: number;
  readonly jobId?: string | null;
  readonly status?: string;
  readonly downloadToken?: string | null;
}

export interface ReportDefinitionItem {
  readonly code: string;
  readonly module: string;
  readonly name: string;
  readonly description: string | null;
  readonly category: 'REPORT' | 'DASHBOARD';
  readonly requiredPermission: string;
  readonly isHeavy: boolean;
  readonly heavyRecordThreshold: number;
  readonly cacheTtlSeconds: number;
  readonly supportsReadReplica: boolean;
  readonly supportedFormats: readonly ('xlsx' | 'csv' | 'pdf')[];
  readonly isSystem: boolean;
  readonly status: number;
}

export interface ReportExecutionResult {
  readonly reportCode: string;
  readonly reportName: string;
  readonly module: string;
  readonly category: 'REPORT' | 'DASHBOARD';
  readonly historyId: number;
  readonly jobId: string | null;
  readonly status: 'QUEUED' | 'PROCESSING' | 'COMPLETED' | 'FAILED' | 'EXPIRED' | 'CANCELLED';
  readonly executionMode: 'SYNC' | 'QUEUE' | 'SCHEDULED';
  readonly dataSourceUsed: 'REPLICA' | 'PRIMARY' | 'CACHE';
  readonly cacheHit: boolean;
  readonly totalRecords: number;
  readonly summary: Readonly<Record<string, unknown>>;
  readonly rows: ReadonlyArray<Readonly<Record<string, unknown>>>;
  readonly format?: 'csv' | 'xlsx' | 'pdf' | null;
  readonly fileName?: string | null;
  readonly downloadToken?: string | null;
  readonly durationMs: number | null;
}

export interface ReportScheduleItem {
  readonly id: number;
  readonly reportCode: string;
  readonly module: string;
  readonly name: string;
  readonly frequency: 'DAILY' | 'WEEKLY' | 'MONTHLY';
  readonly cronExpression: string;
  readonly hour: number;
  readonly minute: number;
  readonly format: 'xlsx' | 'csv' | 'pdf';
  readonly channels: readonly ('EMAIL' | 'IN_APP')[];
  readonly recipientEmails: readonly string[];
  readonly isActive: boolean;
  readonly lastRunAt: string | null;
  readonly nextRunAt: string;
  readonly createdAt: string;
}

export interface ReportHistoryItem {
  readonly id: number;
  readonly jobId: string | null;
  readonly scheduleId: number | null;
  readonly reportCode: string;
  readonly module: string;
  readonly reportName: string;
  readonly executionMode: 'SYNC' | 'QUEUE' | 'SCHEDULED';
  readonly dataSourceUsed: 'REPLICA' | 'PRIMARY' | 'CACHE';
  readonly cacheHit: boolean;
  readonly status: 'QUEUED' | 'PROCESSING' | 'COMPLETED' | 'FAILED' | 'EXPIRED' | 'CANCELLED';
  readonly format: 'xlsx' | 'csv' | 'pdf' | null;
  readonly fileName: string | null;
  readonly totalRecords: number;
  readonly downloadToken: string | null;
  readonly isExpired: boolean;
  readonly errorMessage: string | null;
  readonly startedAt: string;
  readonly completedAt: string | null;
  readonly durationMs: number | null;
}

export interface RunReportPayload {
  readonly reportCode: string;
  readonly format?: 'csv' | 'xlsx' | 'pdf';
  readonly forceRefresh?: boolean;
  readonly preferReplica?: boolean;
}

export interface CreateReportSchedulePayload {
  readonly reportCode: string;
  readonly name: string;
  readonly frequency: 'DAILY' | 'WEEKLY' | 'MONTHLY';
  readonly hour?: number;
  readonly minute?: number;
  readonly format: 'xlsx' | 'csv' | 'pdf';
  readonly channels: readonly ('EMAIL' | 'IN_APP')[];
  readonly recipientEmails?: string[];
  readonly isActive?: boolean;
}

export interface SearchableEntityItem {
  readonly code: string;
  readonly module: string;
  readonly entityType: string;
  readonly name: string;
  readonly description: string | null;
  readonly searchableFields: readonly string[];
  readonly staleThresholdMs: number;
  readonly status: number;
}

export interface SearchHitItem {
  readonly documentKey: string;
  readonly id: string | number;
  readonly entityCode: string;
  readonly module: string;
  readonly entityType: string;
  readonly title: string;
  readonly subtitle: string | null;
  readonly score: number;
  readonly indexedAt: string;
  readonly indexLagMs: number;
  readonly isStale: boolean;
}

export interface SearchQueryResult {
  readonly keyword: string;
  readonly driverUsed: 'DATABASE' | 'ELASTICSEARCH' | 'OPENSEARCH';
  readonly total: number;
  readonly staleHitCount: number;
  readonly maxIndexLagMs: number;
  readonly hits: readonly SearchHitItem[];
}

export interface SearchSyncHistoryItem {
  readonly id: number;
  readonly operation: 'SYNC' | 'REBUILD' | 'REMOVE';
  readonly module: string | null;
  readonly entityType: string | null;
  readonly entityCode: string | null;
  readonly driverUsed: 'DATABASE' | 'ELASTICSEARCH' | 'OPENSEARCH';
  readonly executionMode: 'SYNC' | 'QUEUE';
  readonly status: 'QUEUED' | 'PROCESSING' | 'COMPLETED' | 'FAILED';
  readonly indexedCount: number;
  readonly removedCount: number;
  readonly errorMessage: string | null;
  readonly startedAt: string;
  readonly completedAt: string | null;
}

export interface SearchIndexLagReport {
  readonly driverUsed: 'DATABASE' | 'ELASTICSEARCH' | 'OPENSEARCH';
  readonly totalIndexedDocuments: number;
  readonly staleDocumentCount: number;
  readonly maxLagMs: number;
  readonly averageLagMs: number;
}

export interface ZeroResultKeywordItem {
  readonly normalizedKeyword: string;
  readonly sampleKeyword: string;
  readonly searchCount: number;
  readonly lastSearchedAt: string;
  readonly modules: readonly string[];
  readonly entityTypes: readonly string[];
}

function toQueryString(params?: Record<string, string | number | boolean | undefined>): string {
  if (!params) return '';
  const sp = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) {
    if (v !== undefined && v !== '') {
      sp.set(k, String(v));
    }
  }
  return sp.toString();
}

export function triggerGeneratedFileDownload(file: DownloadableGeneratedFile): void {
  let blob: Blob;
  if (file.format === 'csv' && file.csvContent !== undefined) {
    blob = new Blob([`\ufeff${file.csvContent}`], { type: file.contentType || 'text/csv;charset=utf-8' });
  } else {
    const b64 = file.format === 'pdf' ? (file.pdfBase64 ?? '') : (file.xlsxBase64 ?? '');
    const binary = atob(b64);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i += 1) {
      bytes[i] = binary.charCodeAt(i);
    }
    blob = new Blob([bytes], { type: file.contentType || 'application/octet-stream' });
  }
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = file.fileName;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

/** Facade API thống nhất cho phân hệ Nhập / Xuất & Báo cáo (`/admin/data-hub/*`). */
export const adminDataHubApi = {
  // Imports
  listImportProfiles: (): Promise<ImportProfileItem[]> =>
    fetchApi<ImportProfileItem[]>(API_ROUTES.IMPORTS.PROFILES),

  listImportHistories: (params?: { limit?: number; status?: string }): Promise<ImportHistoryItem[]> =>
    fetchApi<ImportHistoryItem[]>(API_ROUTES.IMPORTS.HISTORIES(toQueryString({ limit: 100, ...params }))),

  deleteImportHistory: (id: number): Promise<unknown> =>
    fetchApi<unknown>(API_ROUTES.IMPORTS.HISTORY_BY_ID(id), { method: 'DELETE' }),

  downloadImportTemplate: async (profileCode: string, format: 'csv' | 'xlsx'): Promise<void> => {
    const res = await fetchApi<DownloadableGeneratedFile>(
      API_ROUTES.IMPORTS.TEMPLATE_BY_PROFILE(profileCode, format),
    );
    triggerGeneratedFileDownload(res);
  },

  // Exports
  listExportHistories: (params?: { limit?: number; status?: string }): Promise<ExportHistoryItem[]> =>
    fetchApi<ExportHistoryItem[]>(API_ROUTES.EXPORTS.HISTORIES(toQueryString({ limit: 100, ...params }))),

  executeExport: async (
    profileCode: string,
    format: 'csv' | 'xlsx' | 'pdf',
  ): Promise<ExecuteExportResult> => {
    const res = await fetchApi<ExecuteExportResult>(
      API_ROUTES.EXPORTS.EXECUTE_BY_PROFILE(profileCode, toQueryString({ format })),
    );
    triggerGeneratedFileDownload(res);
    return res;
  },

  downloadExportByToken: async (token: string): Promise<void> => {
    const res = await fetchApi<DownloadableGeneratedFile>(API_ROUTES.EXPORTS.DOWNLOAD_BY_TOKEN(token));
    triggerGeneratedFileDownload(res);
  },

  purgeExpiredExports: (): Promise<{ purgedCount?: number }> =>
    fetchApi<{ purgedCount?: number }>(API_ROUTES.EXPORTS.PURGE_EXPIRED, {
      method: 'POST',
      body: JSON.stringify({}),
    }),

  deleteExportHistory: (id: number): Promise<unknown> =>
    fetchApi<unknown>(API_ROUTES.EXPORTS.HISTORY_BY_ID(id), { method: 'DELETE' }),

  // Reports
  listReports: (): Promise<ReportDefinitionItem[]> =>
    fetchApi<ReportDefinitionItem[]>(API_ROUTES.REPORTS.LIST('includeAllModules=true')),

  runReport: (payload: RunReportPayload): Promise<ReportExecutionResult> =>
    fetchApi<ReportExecutionResult>(API_ROUTES.REPORTS.RUN, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  listReportSchedules: (): Promise<ReportScheduleItem[]> =>
    fetchApi<ReportScheduleItem[]>(API_ROUTES.REPORTS.SCHEDULES()),

  createReportSchedule: (payload: CreateReportSchedulePayload): Promise<ReportScheduleItem> =>
    fetchApi<ReportScheduleItem>(API_ROUTES.REPORTS.SCHEDULES(), {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  toggleReportSchedule: (id: number, isActive: boolean): Promise<ReportScheduleItem> =>
    fetchApi<ReportScheduleItem>(API_ROUTES.REPORTS.SCHEDULE_BY_ID(id), {
      method: 'PATCH',
      body: JSON.stringify({ isActive }),
    }),

  deleteReportSchedule: (id: number): Promise<unknown> =>
    fetchApi<unknown>(API_ROUTES.REPORTS.SCHEDULE_BY_ID(id), { method: 'DELETE' }),

  triggerDueReportSchedules: (): Promise<{ triggeredCount?: number }> =>
    fetchApi<{ triggeredCount?: number }>(API_ROUTES.REPORTS.SCHEDULES_TRIGGER_DUE, {
      method: 'POST',
      body: JSON.stringify({}),
    }),

  listReportHistories: (): Promise<ReportHistoryItem[]> =>
    fetchApi<ReportHistoryItem[]>(API_ROUTES.REPORTS.HISTORIES('limit=100')),

  deleteReportHistory: (id: number): Promise<unknown> =>
    fetchApi<unknown>(API_ROUTES.REPORTS.HISTORY_BY_ID(id), { method: 'DELETE' }),

  downloadReportByToken: async (token: string): Promise<void> => {
    const res = await fetchApi<DownloadableGeneratedFile>(
      API_ROUTES.REPORTS.DOWNLOAD_BY_TOKEN(token),
    );
    triggerGeneratedFileDownload(res);
  },

  // Search
  listSearchEntities: (): Promise<SearchableEntityItem[]> =>
    fetchApi<SearchableEntityItem[]>(API_ROUTES.SEARCH.ENTITIES('includeAllModules=true')),

  searchGlobal: (params: {
    keyword: string;
    entityCode?: string;
    limit?: number;
  }): Promise<SearchQueryResult> =>
    fetchApi<SearchQueryResult>(
      API_ROUTES.SEARCH.ROOT(toQueryString({ limit: 50, ...params })),
    ),

  getSearchLag: (): Promise<SearchIndexLagReport> =>
    fetchApi<SearchIndexLagReport>(API_ROUTES.SEARCH.LAG()),

  listZeroResults: (): Promise<ZeroResultKeywordItem[]> =>
    fetchApi<ZeroResultKeywordItem[]>(API_ROUTES.SEARCH.ZERO_RESULTS('limit=50')),

  deleteZeroResult: (keyword: string): Promise<unknown> =>
    fetchApi<unknown>(API_ROUTES.SEARCH.ZERO_RESULT_BY_KEYWORD(keyword), { method: 'DELETE' }),

  listSearchHistories: (): Promise<SearchSyncHistoryItem[]> =>
    fetchApi<SearchSyncHistoryItem[]>(API_ROUTES.SEARCH.HISTORIES('limit=50')),

  deleteSearchHistory: (id: number): Promise<unknown> =>
    fetchApi<unknown>(API_ROUTES.SEARCH.HISTORY_BY_ID(id), { method: 'DELETE' }),

  syncSearchIndex: (payload: { entityCode?: string } = {}): Promise<SearchSyncHistoryItem> =>
    fetchApi<SearchSyncHistoryItem>(API_ROUTES.SEARCH.SYNC, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  rebuildSearchIndex: (payload: { entityCode?: string } = {}): Promise<SearchSyncHistoryItem> =>
    fetchApi<SearchSyncHistoryItem>(API_ROUTES.SEARCH.REBUILD, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
};

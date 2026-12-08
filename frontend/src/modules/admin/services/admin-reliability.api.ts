import { idempotencyApi } from '../../idempotency/services/idempotency.api';
import type {
  IdempotencyAlertStatus,
  IdempotencyClientRepeatSummary,
  IdempotencyMetricsSnapshot,
  IdempotencyPurgeResult,
  IdempotencyRecordDetail,
  IdempotencyRecordItem,
  IdempotencyRevokeResult,
  IdempotencyScope,
  IdempotencyScopeMetrics,
  IdempotencyStatusName,
} from '../../idempotency/types/idempotency.types';
import { outboxApi } from '../../outbox/services/outbox.api';
import type {
  OutboxDispatchBatchResult,
  OutboxEventDetail,
  OutboxEventItem,
  OutboxEventStatusName,
  OutboxLagStatus,
  OutboxMetricsSnapshot,
  OutboxPurgeResult,
} from '../../outbox/types/outbox.types';
import { reconciliationApi } from '../../reconciliation/services/reconciliation.api';
import type {
  DataRepairActionMode,
  DataRepairExecutionItem,
  DataRepairFieldDiff,
  DataRepairHandlerMetadata,
  DataRepairPreviewOutcome,
  DataRepairRequestItem,
  ReconciliationAdapterMetadata,
  ReconciliationCatalog,
  ReconciliationDiscrepancyItem,
  ReconciliationDiscrepancyReport,
  ReconciliationJobItem,
  ReconciliationRunItem,
  ReconciliationTriggerMode,
} from '../../reconciliation/types/reconciliation.types';

export type {
  DataRepairActionMode,
  DataRepairExecutionItem,
  DataRepairFieldDiff,
  DataRepairHandlerMetadata,
  DataRepairPreviewOutcome,
  DataRepairRequestItem,
  IdempotencyAlertStatus,
  IdempotencyClientRepeatSummary,
  IdempotencyMetricsSnapshot,
  IdempotencyPurgeResult,
  IdempotencyRecordDetail,
  IdempotencyRecordItem,
  IdempotencyRevokeResult,
  IdempotencyScope,
  IdempotencyScopeMetrics,
  IdempotencyStatusName,
  OutboxDispatchBatchResult,
  OutboxEventDetail,
  OutboxEventItem,
  OutboxEventStatusName,
  OutboxLagStatus,
  OutboxMetricsSnapshot,
  OutboxPurgeResult,
  ReconciliationAdapterMetadata,
  ReconciliationCatalog,
  ReconciliationDiscrepancyItem,
  ReconciliationDiscrepancyReport,
  ReconciliationJobItem,
  ReconciliationRunItem,
  ReconciliationTriggerMode,
};

function buildQueryString(params?: Record<string, string | number | boolean | undefined | null>): string {
  if (!params) return '';
  const sp = new URLSearchParams();
  for (const [key, val] of Object.entries(params)) {
    if (val === undefined || val === null || val === '') continue;
    sp.set(key, String(val));
  }
  return sp.toString();
}

/** Facade API thống nhất cho phân hệ Độ tin cậy dữ liệu (`/admin/reliability/*`). */
export const adminReliabilityApi = {
  // ── Transactional Outbox ───────────────────────────────────────────
  getOutboxMetrics: (): Promise<OutboxMetricsSnapshot> => outboxApi.getMetrics(),

  listOutboxEvents: async (params?: {
    status?: string;
    sourceModule?: string;
    search?: string;
    limit?: number;
  }): Promise<OutboxEventItem[]> => {
    const res = await outboxApi.listEvents(buildQueryString({ limit: 100, ...params }));
    return res.data;
  },

  getOutboxEventById: (id: number): Promise<OutboxEventDetail> => outboxApi.getEventById(id),

  replayOutboxEvent: (
    id: number,
    payload: { reason: string; force?: boolean },
  ): Promise<OutboxEventDetail> => outboxApi.replayEvent(id, payload),

  processOutboxNow: (): Promise<OutboxDispatchBatchResult> => outboxApi.processNow(),

  cleanupOutbox: (reason?: string): Promise<OutboxPurgeResult> =>
    outboxApi.cleanup(reason ? { reason } : {}),

  // ── Idempotency & Deduplication ────────────────────────────────────
  getIdempotencyMetrics: (windowHours = 24): Promise<IdempotencyMetricsSnapshot> =>
    idempotencyApi.getMetrics(windowHours),

  listIdempotencyRecords: async (params?: {
    scope?: IdempotencyScope;
    status?: IdempotencyStatusName;
    onlyDuplicates?: boolean;
    onlyConflicts?: boolean;
    includeExpired?: boolean;
    search?: string;
    limit?: number;
  }): Promise<IdempotencyRecordItem[]> => {
    const res = await idempotencyApi.listRecords(buildQueryString({ limit: 100, ...params }));
    return res.data;
  },

  getIdempotencyRecordById: (id: number): Promise<IdempotencyRecordDetail> =>
    idempotencyApi.getRecordById(id),

  revokeIdempotencyRecord: (id: number, reason?: string): Promise<IdempotencyRevokeResult> =>
    idempotencyApi.revokeRecord(id, reason),

  purgeExpiredIdempotency: (reason?: string): Promise<IdempotencyPurgeResult> =>
    idempotencyApi.purgeExpired(reason ? { reason } : {}),

  // ── Reconciliation & Data Repair ───────────────────────────────────
  getReconciliationCatalog: (): Promise<ReconciliationCatalog> => reconciliationApi.getCatalog(),

  listReconciliationJobs: async (params?: {
    adapterCode?: string;
    isEnabled?: boolean;
    search?: string;
    limit?: number;
  }): Promise<ReconciliationJobItem[]> => {
    const res = await reconciliationApi.listJobs(buildQueryString({ limit: 100, ...params }));
    return res.data;
  },

  createReconciliationJob: (payload: Record<string, unknown>): Promise<ReconciliationJobItem> =>
    reconciliationApi.createJob(payload),

  triggerReconciliationRun: (
    jobId: number,
    payload: Record<string, unknown>,
  ): Promise<ReconciliationRunItem> => reconciliationApi.triggerRun(jobId, payload),

  listReconciliationRuns: async (params?: {
    jobId?: number;
    status?: string;
    search?: string;
    limit?: number;
  }): Promise<ReconciliationRunItem[]> => {
    const res = await reconciliationApi.listRuns(buildQueryString({ limit: 100, ...params }));
    return res.data;
  },

  getDiscrepancyReport: (params?: {
    runId?: number;
    jobId?: number;
  }): Promise<ReconciliationDiscrepancyReport> =>
    reconciliationApi.getDiscrepancyReport(buildQueryString(params)),

  listDiscrepancies: async (params?: {
    severity?: string;
    status?: string;
    search?: string;
    limit?: number;
  }): Promise<ReconciliationDiscrepancyItem[]> => {
    const res = await reconciliationApi.listDiscrepancies(
      buildQueryString({ limit: 100, ...params }),
    );
    return res.data;
  },

  updateDiscrepancyStatus: (
    id: number,
    status: string,
    note: string,
  ): Promise<ReconciliationDiscrepancyItem> =>
    reconciliationApi.updateDiscrepancyStatus(id, status, note),

  exportDiscrepanciesCsv: (params?: {
    severity?: string;
    status?: string;
    search?: string;
  }): Promise<void> => reconciliationApi.downloadDiscrepanciesCsv(buildQueryString(params)),

  listRepairs: async (params?: {
    status?: string;
    search?: string;
    limit?: number;
  }): Promise<DataRepairRequestItem[]> => {
    const res = await reconciliationApi.listRepairs(buildQueryString({ limit: 100, ...params }));
    return res.data;
  },

  getRepairById: (id: number): Promise<DataRepairRequestItem> => reconciliationApi.getRepairById(id),

  previewRepair: (payload: Record<string, unknown>): Promise<DataRepairPreviewOutcome> =>
    reconciliationApi.previewRepair(payload),

  proposeRepair: (payload: Record<string, unknown>): Promise<DataRepairRequestItem> =>
    reconciliationApi.proposeRepair(payload),

  approveRepair: (id: number, note?: string): Promise<DataRepairRequestItem> =>
    reconciliationApi.approveRepair(id, note),

  rejectRepair: (id: number, note?: string): Promise<DataRepairRequestItem> =>
    reconciliationApi.rejectRepair(id, note),

  applyRepair: (id: number): Promise<DataRepairRequestItem> => reconciliationApi.applyRepair(id),
};

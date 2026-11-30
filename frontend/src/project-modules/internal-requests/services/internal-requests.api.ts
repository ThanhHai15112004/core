import { fetchApi, fetchApiWithMeta } from '../../../core/services/api';
import { API_ROUTES } from '../../../routes/api.routes';
import type {
  BulkImportInternalRequestsResult,
  CreateInternalRequestPayload,
  ExportInternalRequestsResult,
  InternalRequestItem,
  InternalRequestStats,
} from '../types/internal-requests.types';

export const internalRequestsApi = {
  list: (qs = '') => fetchApiWithMeta<InternalRequestItem[]>(API_ROUTES.INTERNAL_REQUESTS.LIST(qs)),

  getStats: (): Promise<InternalRequestStats> =>
    fetchApi<InternalRequestStats>(API_ROUTES.INTERNAL_REQUESTS.STATS),

  create: (payload: CreateInternalRequestPayload): Promise<InternalRequestItem> =>
    fetchApi<InternalRequestItem>(API_ROUTES.INTERNAL_REQUESTS.ROOT, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  submit: (id: number): Promise<InternalRequestItem> =>
    fetchApi<InternalRequestItem>(API_ROUTES.INTERNAL_REQUESTS.SUBMIT(id), {
      method: 'POST',
    }),

  approve: (id: number, note?: string): Promise<InternalRequestItem> =>
    fetchApi<InternalRequestItem>(API_ROUTES.INTERNAL_REQUESTS.APPROVE(id), {
      method: 'POST',
      body: JSON.stringify({ note: note ?? null }),
    }),

  reject: (id: number, note: string): Promise<InternalRequestItem> =>
    fetchApi<InternalRequestItem>(API_ROUTES.INTERNAL_REQUESTS.REJECT(id), {
      method: 'POST',
      body: JSON.stringify({ note }),
    }),

  remove: (id: number): Promise<{ deleted: true; id: number }> =>
    fetchApi<{ deleted: true; id: number }>(API_ROUTES.INTERNAL_REQUESTS.BY_ID(id), {
      method: 'DELETE',
    }),

  downloadImportTemplate: (format: 'csv' | 'xlsx' = 'csv'): Promise<ExportInternalRequestsResult> =>
    fetchApi<ExportInternalRequestsResult>(API_ROUTES.INTERNAL_REQUESTS.IMPORT_TEMPLATE(format)),

  bulkImportCsv: (csvContent: string, asyncMode = false): Promise<BulkImportInternalRequestsResult> =>
    fetchApi<BulkImportInternalRequestsResult>(API_ROUTES.INTERNAL_REQUESTS.IMPORT_EXECUTE, {
      method: 'POST',
      body: JSON.stringify({ csvContent, duplicateStrategy: 'SKIP', async: asyncMode }),
    }),

  exportItems: (
    format: 'csv' | 'xlsx' = 'csv',
    asyncMode = false,
  ): Promise<ExportInternalRequestsResult> =>
    fetchApi<ExportInternalRequestsResult>(
      API_ROUTES.INTERNAL_REQUESTS.EXPORT(`format=${format}&async=${String(asyncMode)}`),
    ),
};

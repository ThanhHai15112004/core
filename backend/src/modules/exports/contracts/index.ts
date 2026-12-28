import type {
  ExportFormat,
  ExportHistoryRecord,
  ExportProgressSnapshot,
  IPdfExportAdapter,
} from '@packages/kernel/index.js';
import type { UserIdentity } from '@packages/security/index.js';
import type { ExecuteExportQuery } from '../requests/exports.requests.js';
import type { ExecuteExportResponse } from '../responses/exports.response.js';

export const EXPORTS_PUBLIC_SERVICE = Symbol('EXPORTS_PUBLIC_SERVICE');

export interface IExportsPublicService {
  registerPdfAdapter(adapter: IPdfExportAdapter): void;
  executeExport(
    profileCode: string,
    query: ExecuteExportQuery,
    actor?: UserIdentity,
  ): Promise<ExecuteExportResponse>;
  listHistories(
    filter?: {
      readonly profileCode?: string | undefined;
      readonly module?: string | undefined;
      readonly actorId?: number | undefined;
      readonly format?: ExportFormat | undefined;
      readonly status?: string | undefined;
      readonly includeExpired?: boolean | undefined;
      readonly limit?: number | undefined;
    },
    actor?: UserIdentity,
  ): Promise<ExportHistoryRecord[]>;
  getHistoryById(historyId: number, actor?: UserIdentity): Promise<ExportHistoryRecord>;
  updateHistory(
    historyId: number,
    patch: Readonly<Record<string, unknown>>,
    actor?: UserIdentity,
  ): Promise<ExportHistoryRecord>;
  deleteHistory(
    historyId: number,
    actor?: UserIdentity,
  ): Promise<{ readonly deleted: true; readonly id: number }>;
  eraseHistoriesOfActor(
    actorId: number,
  ): Promise<{ readonly erasedCount: number; readonly heldCount: number }>;
  getJobProgress(
    jobIdOrHistoryId: string | number,
    actor?: UserIdentity,
  ): Promise<ExportProgressSnapshot>;
  downloadTemporaryExport(
    token: string,
    now?: Date,
    actor?: UserIdentity,
  ): Promise<{
    readonly token: string;
    readonly downloadUrl: string;
    readonly fileName: string;
    readonly contentType: string;
    readonly format: ExportFormat;
    readonly totalExported: number;
    readonly sizeBytes: number;
    readonly createdAt: string;
    readonly expiresAt: string;
    readonly csvContent?: string;
    readonly xlsxBase64?: string;
    readonly pdfBase64?: string;
  }>;
  purgeExpiredExports(now?: Date): Promise<{
    readonly purgedCount: number;
    readonly purgedTokens: readonly string[];
    readonly purgedHistoryIds: readonly number[];
  }>;
  persistHistoryRecordToDb(
    record: ExportHistoryRecord,
    payload?: ExecuteExportResponse,
  ): Promise<number | null>;
}

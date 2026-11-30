import type { ImportCellIssue } from '@packages/kernel/index.js';
import type {
  InternalRequestCategoryCode,
  InternalRequestPriorityCode,
  InternalRequestStatusCode,
} from '../constants/internal-requests.constants.js';

export interface InternalRequestResponse {
  readonly id: number;
  readonly code: string;
  readonly title: string;
  readonly description: string | null;
  readonly categoryCode: InternalRequestCategoryCode;
  readonly priorityCode: InternalRequestPriorityCode;
  readonly statusCode: InternalRequestStatusCode;
  readonly estimatedAmount: number | null;
  readonly requesterId: number;
  readonly organizationUnitId: number | null;
  readonly assigneeId: number | null;
  readonly approverId: number | null;
  readonly attachmentFileIds: readonly number[];
  readonly decisionNote: string | null;
  readonly submittedAt: string | null;
  readonly decidedAt: string | null;
  readonly dueDate: string | null;
  readonly version: number;
  readonly createdAt: string;
  readonly updatedAt: string;
}

export interface InternalRequestStatsResponse {
  readonly total: number;
  readonly draftCount: number;
  readonly pendingApprovalCount: number;
  readonly approvedCount: number;
  readonly rejectedCount: number;
  readonly cancelledCount: number;
  readonly totalEstimatedAmount: number;
}

export interface ExportInternalRequestsResponse {
  readonly fileName: string;
  readonly contentType: string;
  readonly format: 'csv' | 'xlsx' | 'pdf';
  readonly totalExported: number;
  readonly csvContent?: string | undefined;
  readonly xlsxBase64?: string | undefined;
  readonly pdfBase64?: string | undefined;
  readonly queued?: boolean | undefined;
  readonly jobId?: string | undefined;
  readonly historyId?: number | undefined;
  readonly downloadToken?: string | undefined;
  readonly downloadUrl?: string | undefined;
  readonly expiresAt?: string | undefined;
}

export interface BulkImportInternalRequestsResultResponse {
  readonly totalSubmitted: number;
  readonly importedCount: number;
  readonly updatedCount: number;
  readonly skippedCount: number;
  readonly failedCount: number;
  readonly errors: readonly ImportCellIssue[];
  readonly queued?: boolean | undefined;
  readonly jobId?: string | undefined;
  readonly historyId?: number | undefined;
}

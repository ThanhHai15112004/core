export type InternalRequestCategory =
  | 'IT_SUPPORT'
  | 'PROCUREMENT'
  | 'HR_ADMIN'
  | 'ACCESS_REQUEST'
  | 'FACILITY';

export type InternalRequestPriority = 'LOW' | 'NORMAL' | 'HIGH' | 'URGENT';

export type InternalRequestStatus =
  | 'DRAFT'
  | 'PENDING_APPROVAL'
  | 'APPROVED'
  | 'REJECTED'
  | 'CANCELLED';

export interface InternalRequestItem {
  id: number;
  code: string;
  title: string;
  description: string | null;
  categoryCode: InternalRequestCategory;
  priorityCode: InternalRequestPriority;
  statusCode: InternalRequestStatus;
  estimatedAmount: number | null;
  requesterId: number;
  organizationUnitId: number | null;
  assigneeId: number | null;
  approverId: number | null;
  attachmentFileIds: number[];
  decisionNote: string | null;
  submittedAt: string | null;
  decidedAt: string | null;
  dueDate: string | null;
  version: number;
  createdAt: string;
  updatedAt: string;
}

export interface InternalRequestStats {
  total: number;
  draftCount: number;
  pendingApprovalCount: number;
  approvedCount: number;
  rejectedCount: number;
  cancelledCount: number;
  totalEstimatedAmount: number;
}

export interface CreateInternalRequestPayload {
  title: string;
  description?: string | null;
  categoryCode: InternalRequestCategory;
  priorityCode: InternalRequestPriority;
  estimatedAmount?: number | null;
  attachmentFileIds?: number[];
  submitImmediately?: boolean;
}

export interface ExportInternalRequestsResult {
  fileName: string;
  contentType: string;
  format: 'csv' | 'xlsx' | 'pdf';
  totalExported: number;
  csvContent?: string;
  xlsxBase64?: string;
  queued?: boolean;
  jobId?: string;
}

export interface BulkImportInternalRequestsResult {
  totalSubmitted: number;
  importedCount: number;
  updatedCount: number;
  skippedCount: number;
  failedCount: number;
  queued?: boolean;
  jobId?: string;
}

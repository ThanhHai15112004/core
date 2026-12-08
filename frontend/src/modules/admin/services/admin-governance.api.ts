import { fetchApi, fetchApiWithMeta } from '@core/services/api';
import { API_ROUTES } from '../../../routes/index';
import type {
  AssessmentApprovalStatus,
  ComplianceCheckHistoryItem,
  ComplianceControlItem,
  ComplianceDueItemSummary,
  ComplianceDueStatus,
  ComplianceEvidenceItem,
  ComplianceOverviewItem,
  ComplianceReportResultItem,
  ComplianceRiskLevel,
  ComplianceVendorItem,
  ControlCheckResult,
  ControlFrequency,
  ControlStatus,
  DataFlowDirection,
  EvidenceStatus,
  EvidenceType,
  VendorCategory,
  VendorDataAssessmentItem,
  VendorStatus,
} from '../../auth/types/compliance.types';
import type {
  ConsentDefinitionItem,
  DataClassificationItem,
  DataClassificationLevel,
  DataGovernanceOverviewItem,
  DsarDownloadPayload,
  DsarExportFormat,
  DsarRequestItem,
  DsarRequestType,
  DsarRetainedExceptionItem,
  LegalHoldItem,
  LegalHoldScopeType,
  RetentionAction,
  SensitiveFieldItem,
  SensitiveMaskStrategy,
  UserConsentItem,
} from '../../auth/types/data-governance.types';
import type {
  AuditLogItem,
  SecurityAlertItem,
  SecurityEventItem,
} from '../../roles/types/roles.types';

export type {
  AssessmentApprovalStatus,
  AuditLogItem,
  ComplianceCheckHistoryItem,
  ComplianceControlItem,
  ComplianceDueItemSummary,
  ComplianceDueStatus,
  ComplianceEvidenceItem,
  ComplianceOverviewItem,
  ComplianceReportResultItem,
  ComplianceRiskLevel,
  ComplianceVendorItem,
  ConsentDefinitionItem,
  ControlCheckResult,
  ControlFrequency,
  ControlStatus,
  DataClassificationItem,
  DataClassificationLevel,
  DataFlowDirection,
  DataGovernanceOverviewItem,
  DsarDownloadPayload,
  DsarExportFormat,
  DsarRequestItem,
  DsarRequestType,
  DsarRetainedExceptionItem,
  EvidenceStatus,
  EvidenceType,
  LegalHoldItem,
  LegalHoldScopeType,
  RetentionAction,
  SecurityAlertItem,
  SecurityEventItem,
  SensitiveFieldItem,
  SensitiveMaskStrategy,
  UserConsentItem,
  VendorCategory,
  VendorDataAssessmentItem,
  VendorStatus,
};

export interface AuditLogListResult {
  readonly items: AuditLogItem[];
  readonly total: number;
  readonly page: number;
  readonly limit: number;
  readonly totalPages: number;
}

export interface RetentionSweepResult {
  readonly executedAt: string;
  readonly dryRun: boolean;
  readonly evaluatedPolicies: number;
  readonly results: ReadonlyArray<{
    readonly dataTypeCode: string;
    readonly scannedCount: number;
    readonly affectedCount: number;
    readonly skippedLegalHoldCount: number;
    readonly actionApplied: string;
  }>;
}

export interface ComplianceReviewSweepResult {
  readonly executedAt: string;
  readonly dryRun: boolean;
  readonly controlsDueOrOverdue: number;
  readonly vendorReviewsDueOrOverdue: number;
  readonly contractsExpiringOrExpired: number;
  readonly evidencesExpiring: number;
  readonly evidencesMarkedExpired: number;
  readonly notificationsDispatched: number;
}

export interface ComplianceReportDownloadArtifact {
  readonly token: string;
  readonly fileName: string;
  readonly contentType: string;
  readonly format: 'json' | 'csv' | 'xlsx' | 'pdf';
  readonly csvContent?: string;
  readonly xlsxBase64?: string;
  readonly pdfBase64?: string;
  readonly content?: string;
}

function buildQueryString(
  params?: Record<string, string | number | boolean | undefined | null>,
): string {
  if (!params) return '';
  const sp = new URLSearchParams();
  for (const [key, val] of Object.entries(params)) {
    if (val === undefined || val === null || val === '') continue;
    sp.set(key, String(val));
  }
  return sp.toString();
}

function unwrapList<T>(payload: unknown): T[] {
  if (Array.isArray(payload)) return payload as T[];
  if (typeof payload === 'object' && payload !== null) {
    const rec = payload as Record<string, unknown>;
    if (Array.isArray(rec.data)) return rec.data as T[];
    if (Array.isArray(rec.items)) return rec.items as T[];
  }
  return [];
}

/** Kích hoạt tải tệp trình duyệt cho gói DSAR (JSON/CSV) hoặc báo cáo Compliance (JSON/CSV/XLSX/PDF). */
export function triggerGovernanceDownload(
  fileName: string,
  content: string,
  contentType: string,
  isBase64 = false,
): void {
  if (typeof document === 'undefined' || typeof URL.createObjectURL !== 'function') return;

  let blob: Blob;
  if (isBase64) {
    const binary = atob(content);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i += 1) {
      bytes[i] = binary.charCodeAt(i);
    }
    blob = new Blob([bytes], { type: contentType || 'application/octet-stream' });
  } else {
    const prefix = contentType.includes('csv') ? '\ufeff' : '';
    blob = new Blob([`${prefix}${content}`], {
      type: contentType || 'text/plain;charset=utf-8',
    });
  }

  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

/** Facade API thống nhất cho Hub Kiểm toán & Tuân thủ (`/admin/governance/*`). */
export const adminGovernanceApi = {
  // ── 1. Audit Logs & Security Monitoring ─────────────────────────────
  listAuditLogs: async (params?: {
    page?: number;
    limit?: number;
    q?: string;
    module?: string;
    action?: string;
    sortOrder?: 'ASC' | 'DESC';
  }): Promise<AuditLogListResult> => {
    const pageReq = params?.page ?? 1;
    const limitReq = params?.limit ?? 20;
    const qs = buildQueryString({
      page: pageReq,
      limit: limitReq,
      q: params?.q,
      module: params?.module,
      action: params?.action,
      sortOrder: params?.sortOrder ?? 'DESC',
    });

    const res = await fetchApiWithMeta<
      | AuditLogItem[]
      | {
          data?: AuditLogItem[];
          meta?: {
            totalItems?: number;
            total?: number;
            page?: number;
            limit?: number;
            totalPages?: number;
          };
        }
    >(API_ROUTES.AUDIT.LOGS(qs));

    const payload = res.data;
    const items = unwrapList<AuditLogItem>(payload);
    const envelopeMeta = res.meta as Record<string, unknown> | undefined;
    const nestedMeta =
      !Array.isArray(payload) && typeof payload === 'object' && payload !== null
        ? ((payload as { meta?: Record<string, unknown> }).meta ?? undefined)
        : undefined;
    const meta = nestedMeta ?? envelopeMeta;

    const total = Number(meta?.totalItems ?? meta?.total ?? items.length) || items.length;
    const page = Number(meta?.page ?? pageReq) || pageReq;
    const limit = Number(meta?.limit ?? limitReq) || limitReq;
    const totalPages = Math.max(1, Number(meta?.totalPages ?? Math.ceil(total / limit)) || 1);

    return { items, total, page, limit, totalPages };
  },

  getAuditLogById: (id: number): Promise<AuditLogItem> =>
    fetchApi<AuditLogItem>(API_ROUTES.AUDIT.LOG_DETAIL(id)),

  listSecurityEvents: async (params?: {
    eventType?: string;
    module?: string;
    limit?: number;
  }): Promise<SecurityEventItem[]> => {
    const qs = buildQueryString({ limit: 100, ...params });
    const data = await fetchApi<unknown>(API_ROUTES.AUDIT.SECURITY_EVENTS(qs));
    return unwrapList<SecurityEventItem>(data);
  },

  listSecurityAlerts: async (params?: {
    anomalyType?: string;
    severity?: 'INFO' | 'WARNING' | 'HIGH' | 'CRITICAL';
    limit?: number;
  }): Promise<SecurityAlertItem[]> => {
    const qs = buildQueryString({ limit: 100, ...params });
    const data = await fetchApi<unknown>(API_ROUTES.AUDIT.SECURITY_ALERTS(qs));
    return unwrapList<SecurityAlertItem>(data);
  },

  // ── 2. Data Governance: Classifications, Retention, Consents, Legal Hold
  getDataGovernanceOverview: (): Promise<DataGovernanceOverviewItem> =>
    fetchApi<DataGovernanceOverviewItem>(API_ROUTES.DATA_GOVERNANCE.OVERVIEW),

  listClassifications: async (params?: {
    classificationLevel?: string;
    moduleName?: string;
    q?: string;
    limit?: number;
  }): Promise<DataClassificationItem[]> => {
    const qs = buildQueryString({ limit: 100, ...params });
    const data = await fetchApi<unknown>(API_ROUTES.DATA_GOVERNANCE.CLASSIFICATIONS(qs));
    return unwrapList<DataClassificationItem>(data);
  },

  upsertClassification: (payload: {
    dataTypeCode: string;
    displayName: string;
    moduleName: string;
    classificationLevel: DataClassificationLevel;
    containsPii: boolean;
    retentionDays: number;
    retentionAction: RetentionAction;
    legalBasis?: string | null;
    description?: string | null;
  }): Promise<DataClassificationItem> =>
    fetchApi<DataClassificationItem>(API_ROUTES.DATA_GOVERNANCE.CLASSIFICATIONS(), {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  listSensitiveFields: async (params?: {
    resourceType?: string;
    classificationLevel?: string;
    q?: string;
    limit?: number;
  }): Promise<SensitiveFieldItem[]> => {
    const qs = buildQueryString({ limit: 100, ...params });
    const data = await fetchApi<unknown>(API_ROUTES.DATA_GOVERNANCE.SENSITIVE_FIELDS(qs));
    return unwrapList<SensitiveFieldItem>(data);
  },

  upsertSensitiveField: (payload: {
    resourceType: string;
    fieldPath: string;
    displayName: string;
    classificationLevel: DataClassificationLevel;
    maskStrategy: SensitiveMaskStrategy;
    redactInLog: boolean;
    maskInExport: boolean;
    requiredPermission?: string | null;
  }): Promise<SensitiveFieldItem> =>
    fetchApi<SensitiveFieldItem>(API_ROUTES.DATA_GOVERNANCE.SENSITIVE_FIELDS(), {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  runRetentionSweep: (dryRun: boolean): Promise<RetentionSweepResult> =>
    fetchApi<RetentionSweepResult>(API_ROUTES.DATA_GOVERNANCE.RETENTION_SWEEP, {
      method: 'POST',
      body: JSON.stringify({ dryRun }),
    }),

  listConsentDefinitions: async (params?: { limit?: number }): Promise<ConsentDefinitionItem[]> => {
    const qs = buildQueryString({ limit: 100, ...params });
    const data = await fetchApi<unknown>(API_ROUTES.DATA_GOVERNANCE.CONSENT_DEFINITIONS(qs));
    return unwrapList<ConsentDefinitionItem>(data);
  },

  upsertConsentDefinition: (payload: {
    purposeCode: string;
    policyVersion: string;
    title: string;
    description: string;
    classificationLevel: DataClassificationLevel;
    isMandatory: boolean;
    validityDays?: number | null;
  }): Promise<ConsentDefinitionItem> =>
    fetchApi<ConsentDefinitionItem>(API_ROUTES.DATA_GOVERNANCE.CONSENT_DEFINITIONS(), {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  listConsentRecords: async (params?: {
    purposeCode?: string;
    consentStatus?: string;
    limit?: number;
  }): Promise<UserConsentItem[]> => {
    const qs = buildQueryString({ limit: 100, ...params });
    const data = await fetchApi<unknown>(API_ROUTES.DATA_GOVERNANCE.CONSENT_RECORDS(qs));
    return unwrapList<UserConsentItem>(data);
  },

  grantConsent: (payload: {
    userId?: number;
    purposeCode: string;
    policyVersion?: string;
  }): Promise<UserConsentItem> =>
    fetchApi<UserConsentItem>(API_ROUTES.DATA_GOVERNANCE.CONSENT_GRANT, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  withdrawConsent: (payload: {
    userId?: number;
    purposeCode: string;
    reason?: string;
  }): Promise<UserConsentItem> =>
    fetchApi<UserConsentItem>(API_ROUTES.DATA_GOVERNANCE.CONSENT_WITHDRAW, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  listLegalHolds: async (params?: {
    scopeType?: string;
    q?: string;
    limit?: number;
  }): Promise<LegalHoldItem[]> => {
    const qs = buildQueryString({ limit: 100, ...params });
    const data = await fetchApi<unknown>(API_ROUTES.DATA_GOVERNANCE.LEGAL_HOLDS(qs));
    return unwrapList<LegalHoldItem>(data);
  },

  createLegalHold: (payload: {
    title: string;
    caseReference?: string | null;
    reason: string;
    scopeType: LegalHoldScopeType;
    targetUserId?: number | null;
    dataTypeCode?: string | null;
    resourceType?: string | null;
    resourceId?: string | null;
  }): Promise<LegalHoldItem> =>
    fetchApi<LegalHoldItem>(API_ROUTES.DATA_GOVERNANCE.LEGAL_HOLDS(), {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  releaseLegalHold: (id: number, reason: string): Promise<LegalHoldItem> =>
    fetchApi<LegalHoldItem>(API_ROUTES.DATA_GOVERNANCE.LEGAL_HOLD_RELEASE(id), {
      method: 'POST',
      body: JSON.stringify({ reason }),
    }),

  // ── 3. DSAR Requests ────────────────────────────────────────────────
  listDsarRequests: async (params?: {
    requestType?: string;
    limit?: number;
  }): Promise<DsarRequestItem[]> => {
    const qs = buildQueryString({ limit: 100, ...params });
    const data = await fetchApi<unknown>(API_ROUTES.DATA_GOVERNANCE.DSAR(qs));
    return unwrapList<DsarRequestItem>(data);
  },

  getDsarRequestById: (id: number): Promise<DsarRequestItem> =>
    fetchApi<DsarRequestItem>(API_ROUTES.DATA_GOVERNANCE.DSAR_BY_ID(id)),

  createDsarRequest: (payload: {
    requestType: DsarRequestType;
    subjectUserId?: number;
    exportFormat?: DsarExportFormat;
    reason?: string | null;
  }): Promise<DsarRequestItem> =>
    fetchApi<DsarRequestItem>(API_ROUTES.DATA_GOVERNANCE.DSAR(), {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  approveDsarRequest: (
    id: number,
    payload: { comment?: string; excludedDataTypeCodes?: string[] },
  ): Promise<DsarRequestItem> =>
    fetchApi<DsarRequestItem>(API_ROUTES.DATA_GOVERNANCE.DSAR_APPROVE(id), {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  rejectDsarRequest: (id: number, comment: string): Promise<DsarRequestItem> =>
    fetchApi<DsarRequestItem>(API_ROUTES.DATA_GOVERNANCE.DSAR_REJECT(id), {
      method: 'POST',
      body: JSON.stringify({ comment }),
    }),

  downloadDsarExport: (token: string): Promise<DsarDownloadPayload> =>
    fetchApi<DsarDownloadPayload>(API_ROUTES.DATA_GOVERNANCE.DSAR_DOWNLOAD(token)),

  // ── 4. Compliance, Controls, Evidences, Vendors & Reports ───────────
  getComplianceOverview: (): Promise<ComplianceOverviewItem> =>
    fetchApi<ComplianceOverviewItem>(API_ROUTES.COMPLIANCE.OVERVIEW),

  runComplianceReviewSweep: (dryRun: boolean): Promise<ComplianceReviewSweepResult> =>
    fetchApi<ComplianceReviewSweepResult>(API_ROUTES.COMPLIANCE.REVIEWS_SWEEP, {
      method: 'POST',
      body: JSON.stringify({ dryRun }),
    }),

  listControls: async (params?: {
    domain?: string;
    frameworkTag?: string;
    overdueOnly?: boolean;
    q?: string;
    limit?: number;
  }): Promise<ComplianceControlItem[]> => {
    const qs = buildQueryString({ limit: 100, ...params });
    const data = await fetchApi<unknown>(API_ROUTES.COMPLIANCE.CONTROLS(qs));
    return unwrapList<ComplianceControlItem>(data);
  },

  createControl: (payload: {
    controlCode?: string;
    title: string;
    description?: string | null;
    domain: string;
    frameworkTags: string[];
    frequency: ControlFrequency;
  }): Promise<ComplianceControlItem> =>
    fetchApi<ComplianceControlItem>(API_ROUTES.COMPLIANCE.CONTROLS(), {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  deleteControl: (id: number): Promise<{ readonly deleted: true; readonly id: number }> =>
    fetchApi<{ readonly deleted: true; readonly id: number }>(
      API_ROUTES.COMPLIANCE.CONTROL_BY_ID(id),
      { method: 'DELETE' },
    ),

  recordControlCheck: (
    controlId: number,
    payload: {
      result: ControlCheckResult;
      score?: number | null;
      findings?: string | null;
      remediationPlan?: string | null;
    },
  ): Promise<ComplianceCheckHistoryItem> =>
    fetchApi<ComplianceCheckHistoryItem>(API_ROUTES.COMPLIANCE.CONTROL_CHECKS(controlId), {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  listCheckHistories: async (params?: {
    controlId?: number;
    result?: string;
    limit?: number;
  }): Promise<ComplianceCheckHistoryItem[]> => {
    const qs = buildQueryString({ limit: 100, ...params });
    const data = await fetchApi<unknown>(API_ROUTES.COMPLIANCE.CHECKS(qs));
    return unwrapList<ComplianceCheckHistoryItem>(data);
  },

  listEvidences: async (params?: {
    controlId?: number;
    evidenceType?: string;
    q?: string;
    limit?: number;
  }): Promise<ComplianceEvidenceItem[]> => {
    const qs = buildQueryString({ limit: 100, ...params });
    const data = await fetchApi<unknown>(API_ROUTES.COMPLIANCE.EVIDENCES(qs));
    return unwrapList<ComplianceEvidenceItem>(data);
  },

  createEvidence: (payload: {
    controlId: number;
    vendorId?: number | null;
    evidenceType: EvidenceType;
    title: string;
    description?: string | null;
    logReference?: string | null;
    reportCode?: string | null;
    externalUrl?: string | null;
  }): Promise<ComplianceEvidenceItem> =>
    fetchApi<ComplianceEvidenceItem>(API_ROUTES.COMPLIANCE.EVIDENCES(), {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  deleteEvidence: (id: number): Promise<{ readonly deleted: true; readonly id: number }> =>
    fetchApi<{ readonly deleted: true; readonly id: number }>(
      API_ROUTES.COMPLIANCE.EVIDENCE_BY_ID(id),
      { method: 'DELETE' },
    ),

  listVendors: async (params?: {
    category?: string;
    criticality?: string;
    missingFallbackOnly?: boolean;
    q?: string;
    limit?: number;
  }): Promise<ComplianceVendorItem[]> => {
    const qs = buildQueryString({ limit: 100, ...params });
    const data = await fetchApi<unknown>(API_ROUTES.COMPLIANCE.VENDORS(qs));
    return unwrapList<ComplianceVendorItem>(data);
  },

  createVendor: (payload: {
    name: string;
    category: VendorCategory;
    criticality: ComplianceRiskLevel;
    reviewFrequency: ControlFrequency;
    dpaSigned: boolean;
    fallbackVendorName?: string | null;
    fallbackStrategy?: string | null;
    rtoHours?: number | null;
  }): Promise<ComplianceVendorItem> =>
    fetchApi<ComplianceVendorItem>(API_ROUTES.COMPLIANCE.VENDORS(), {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  deleteVendor: (id: number): Promise<{ readonly deleted: true; readonly id: number }> =>
    fetchApi<{ readonly deleted: true; readonly id: number }>(
      API_ROUTES.COMPLIANCE.VENDOR_BY_ID(id),
      { method: 'DELETE' },
    ),

  listVendorAssessments: async (vendorId: number): Promise<VendorDataAssessmentItem[]> => {
    const data = await fetchApi<unknown>(API_ROUTES.COMPLIANCE.VENDOR_DATA_ASSESSMENTS(vendorId));
    return unwrapList<VendorDataAssessmentItem>(data);
  },

  createVendorAssessment: (
    vendorId: number,
    payload: {
      dataCategory: string;
      classificationLevel: DataClassificationLevel;
      allowedDataFields: string[];
      prohibitedDataFields: string[];
      processingPurpose: string;
      dataFlowDirection: DataFlowDirection;
      storageRegions: string[];
      crossBorderTransfer: boolean;
      transferMechanism?: string | null;
      riskLevel: ComplianceRiskLevel;
      approvalStatus: AssessmentApprovalStatus;
    },
  ): Promise<VendorDataAssessmentItem> =>
    fetchApi<VendorDataAssessmentItem>(API_ROUTES.COMPLIANCE.VENDOR_DATA_ASSESSMENTS(vendorId), {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  deleteVendorAssessment: (id: number): Promise<{ readonly deleted: true; readonly id: number }> =>
    fetchApi<{ readonly deleted: true; readonly id: number }>(
      API_ROUTES.COMPLIANCE.DATA_ASSESSMENT_BY_ID(id),
      { method: 'DELETE' },
    ),

  generateComplianceReport: (payload: {
    frameworkTag?: string | null;
    domain?: string | null;
    vendorCategory?: VendorCategory | null;
    format: 'json' | 'csv' | 'xlsx' | 'pdf';
  }): Promise<ComplianceReportResultItem> =>
    fetchApi<ComplianceReportResultItem>(API_ROUTES.COMPLIANCE.REPORTS_GENERATE, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  downloadComplianceReport: (token: string): Promise<ComplianceReportDownloadArtifact> =>
    fetchApi<ComplianceReportDownloadArtifact>(API_ROUTES.COMPLIANCE.REPORTS_DOWNLOAD(token)),
};

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { DataProvider } from '@core/data';
import { MemoryRouter, Route, Routes } from '@core/router';
import { ThemeProvider } from '@core/theme';
import { TooltipProvider } from '@core/ui/primitives';
import { AdminGovernanceHubPage } from './AdminGovernanceHubPage';

const listAuditLogsMock = vi.fn();
const getAuditLogByIdMock = vi.fn();
const listSecurityEventsMock = vi.fn();
const listSecurityAlertsMock = vi.fn();
const getDataGovernanceOverviewMock = vi.fn();
const listClassificationsMock = vi.fn();
const listSensitiveFieldsMock = vi.fn();
const listConsentDefinitionsMock = vi.fn();
const listConsentRecordsMock = vi.fn();
const listLegalHoldsMock = vi.fn();
const runRetentionSweepMock = vi.fn();
const listDsarRequestsMock = vi.fn();
const createDsarRequestMock = vi.fn();
const getComplianceOverviewMock = vi.fn();
const listControlsMock = vi.fn();
const listCheckHistoriesMock = vi.fn();
const listEvidencesMock = vi.fn();
const listVendorsMock = vi.fn();
const listVendorAssessmentsMock = vi.fn();
const generateComplianceReportMock = vi.fn();
const runComplianceReviewSweepMock = vi.fn();

vi.mock('@core/i18n/index', () => ({
  useLocale: () => ({
    locale: 'vi',
    setLocale: vi.fn(),
    toggleLocale: vi.fn(),
    t: (key: string, vars?: Record<string, unknown>) =>
      vars ? `${key}:${JSON.stringify(vars)}` : key,
  }),
}));

vi.mock('../../context/admin-auth-context', () => ({
  useAdminAuth: () => ({
    isSuperAdmin: true,
    hasPermission: () => true,
  }),
}));

vi.mock('../../services/admin-governance.api', () => ({
  triggerGovernanceDownload: vi.fn(),
  adminGovernanceApi: {
    listAuditLogs: (...args: unknown[]) => listAuditLogsMock(...args),
    getAuditLogById: (...args: unknown[]) => getAuditLogByIdMock(...args),
    listSecurityEvents: (...args: unknown[]) => listSecurityEventsMock(...args),
    listSecurityAlerts: (...args: unknown[]) => listSecurityAlertsMock(...args),
    getDataGovernanceOverview: (...args: unknown[]) => getDataGovernanceOverviewMock(...args),
    listClassifications: (...args: unknown[]) => listClassificationsMock(...args),
    upsertClassification: vi.fn(),
    listSensitiveFields: (...args: unknown[]) => listSensitiveFieldsMock(...args),
    upsertSensitiveField: vi.fn(),
    runRetentionSweep: (...args: unknown[]) => runRetentionSweepMock(...args),
    listConsentDefinitions: (...args: unknown[]) => listConsentDefinitionsMock(...args),
    upsertConsentDefinition: vi.fn(),
    listConsentRecords: (...args: unknown[]) => listConsentRecordsMock(...args),
    grantConsent: vi.fn(),
    withdrawConsent: vi.fn(),
    listLegalHolds: (...args: unknown[]) => listLegalHoldsMock(...args),
    createLegalHold: vi.fn(),
    releaseLegalHold: vi.fn(),
    listDsarRequests: (...args: unknown[]) => listDsarRequestsMock(...args),
    getDsarRequestById: vi.fn(),
    createDsarRequest: (...args: unknown[]) => createDsarRequestMock(...args),
    approveDsarRequest: vi.fn(),
    rejectDsarRequest: vi.fn(),
    downloadDsarExport: vi.fn(),
    getComplianceOverview: (...args: unknown[]) => getComplianceOverviewMock(...args),
    runComplianceReviewSweep: (...args: unknown[]) => runComplianceReviewSweepMock(...args),
    listControls: (...args: unknown[]) => listControlsMock(...args),
    createControl: vi.fn(),
    deleteControl: vi.fn(),
    recordControlCheck: vi.fn(),
    listCheckHistories: (...args: unknown[]) => listCheckHistoriesMock(...args),
    listEvidences: (...args: unknown[]) => listEvidencesMock(...args),
    createEvidence: vi.fn(),
    deleteEvidence: vi.fn(),
    listVendors: (...args: unknown[]) => listVendorsMock(...args),
    createVendor: vi.fn(),
    deleteVendor: vi.fn(),
    listVendorAssessments: (...args: unknown[]) => listVendorAssessmentsMock(...args),
    createVendorAssessment: vi.fn(),
    deleteVendorAssessment: vi.fn(),
    generateComplianceReport: (...args: unknown[]) => generateComplianceReportMock(...args),
    downloadComplianceReport: vi.fn(),
  },
}));

function renderAt(path: string) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <ThemeProvider surface="admin" defaultTheme="light">
        <DataProvider>
          <TooltipProvider>
            <Routes>
              <Route path="/admin/governance/*" element={<AdminGovernanceHubPage />} />
            </Routes>
          </TooltipProvider>
        </DataProvider>
      </ThemeProvider>
    </MemoryRouter>,
  );
}

afterEach(cleanup);

describe('AdminGovernanceHubPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    if (typeof globalThis.ResizeObserver === 'undefined') {
      globalThis.ResizeObserver = class {
        observe() {}
        unobserve() {}
        disconnect() {}
      };
    }

    listAuditLogsMock.mockResolvedValue({
      items: [
        {
          id: 501,
          actorType: 1,
          actorTypeName: 'USER',
          actorUserId: 1,
          actorServiceAccountId: null,
          actorDisplayName: 'Super Admin',
          module: 'users',
          feature: 'role-assignment',
          action: 'UPDATE',
          resourceType: 'User',
          resourceId: '42',
          reason: 'Quarterly review',
          beforeData: { role: 'viewer' },
          afterData: { role: 'editor' },
          changedFields: ['role'],
          ipAddress: '127.0.0.1',
          userAgent: 'Mozilla',
          requestId: 'req-501',
          correlationId: 'corr-501',
          createdAt: '2026-12-08T09:00:00.000Z',
        },
      ],
      total: 1,
      page: 1,
      limit: 20,
      totalPages: 1,
    });
    getAuditLogByIdMock.mockResolvedValue({
      id: 501,
      actorType: 1,
      actorUserId: 1,
      actorServiceAccountId: null,
      actorDisplayName: 'Super Admin',
      module: 'users',
      feature: 'role-assignment',
      action: 'UPDATE',
      resourceType: 'User',
      resourceId: '42',
      reason: 'Quarterly review',
      beforeData: { role: 'viewer' },
      afterData: { role: 'editor' },
      changedFields: ['role'],
      ipAddress: '127.0.0.1',
      userAgent: 'Mozilla',
      requestId: 'req-501',
      correlationId: 'corr-501',
      createdAt: '2026-12-08T09:00:00.000Z',
    });
    listSecurityEventsMock.mockResolvedValue([
      {
        id: 'sec-1',
        eventType: 'MFA_VERIFIED',
        severity: 'INFO',
        actorId: 1,
        targetUserId: 1,
        module: 'auth',
        feature: 'mfa',
        action: 'VERIFY',
        reason: null,
        ipAddress: '10.0.0.5',
        occurredAt: '2026-12-08T09:05:00.000Z',
      },
    ]);
    listSecurityAlertsMock.mockResolvedValue([
      {
        id: 'al-1',
        anomalyType: 'BRUTE_FORCE_SPIKE',
        severity: 'HIGH',
        actorId: null,
        ipAddress: '203.0.113.10',
        message: 'Repeated failed logins from external IP',
        details: { attempts: 12 },
        detectedAt: '2026-12-08T09:10:00.000Z',
      },
    ]);

    getDataGovernanceOverviewMock.mockResolvedValue({
      moduleEnabled: true,
      dsarEnabled: true,
      consentEnabled: true,
      legalHoldEnabled: true,
      dsarSlaDays: 30,
      exportTtlMinutes: 60,
      erasureRequireApproval: true,
      counts: {
        classificationsTotal: 3,
        classificationsByLevel: { PUBLIC: 0, INTERNAL: 1, CONFIDENTIAL: 1, RESTRICTED: 1 },
        sensitiveFieldsTotal: 2,
        logRedactedFieldsCount: 2,
        exportMaskedFieldsCount: 2,
        pendingDsarCount: 1,
        pendingApprovalErasureCount: 1,
        activeConsentPurposesCount: 2,
        activeLegalHoldsCount: 1,
        registeredContributorsCount: 4,
      },
    });
    listClassificationsMock.mockResolvedValue([
      {
        id: 1,
        dataTypeCode: 'auth.credentials',
        displayName: 'Thông tin xác thực',
        moduleName: 'auth',
        classificationLevel: 'RESTRICTED',
        containsPii: true,
        retentionDays: 180,
        retentionAction: 'PURGE',
        legalBasis: 'Security',
        description: null,
        isEnabled: true,
        lastEnforcedAt: null,
      },
    ]);
    listSensitiveFieldsMock.mockResolvedValue([]);
    listConsentDefinitionsMock.mockResolvedValue([]);
    listConsentRecordsMock.mockResolvedValue([]);
    listLegalHoldsMock.mockResolvedValue([]);
    runRetentionSweepMock.mockResolvedValue({
      executedAt: '2026-12-08T09:15:00.000Z',
      dryRun: true,
      evaluatedPolicies: 1,
      results: [
        {
          dataTypeCode: 'auth.credentials',
          scannedCount: 12,
          affectedCount: 2,
          skippedLegalHoldCount: 1,
          actionApplied: 'PURGE',
        },
      ],
    });

    listDsarRequestsMock.mockResolvedValue([
      {
        id: 88,
        requestCode: 'DSAR-2026-0088',
        requestType: 'EXPORT',
        subjectUserId: 7,
        requestedBy: 1,
        status: 4,
        statusName: 'COMPLETED',
        exportFormat: 'json',
        reason: 'User export request',
        requiresApproval: false,
        approvedBy: null,
        approvedAt: null,
        decisionComment: null,
        retainedExceptions: [],
        summary: { exportedRecords: 5 },
        downloadUrl: '/api/v1/data-governance/dsar/downloads/dsar-tok-88',
        exportExpiresAt: '2026-12-09T09:00:00.000Z',
        dueAt: '2027-01-07T09:00:00.000Z',
        completedAt: '2026-12-08T09:02:00.000Z',
        createdAt: '2026-12-08T09:00:00.000Z',
      },
    ]);

    getComplianceOverviewMock.mockResolvedValue({
      moduleEnabled: true,
      controlsEnabled: true,
      vendorsEnabled: true,
      reportsEnabled: true,
      counts: {
        totalControls: 4,
        activeControls: 4,
        overdueControls: 1,
        dueSoonControls: 1,
        passRatePercent: 75,
        totalEvidences: 3,
        validEvidences: 3,
        totalChecks: 6,
        totalVendors: 2,
        vendorsByCategory: { EMAIL: 1, SMS: 0, CLOUD: 1, PAYMENT: 0, AI: 0, OTHER: 0 },
        vendorsMissingFallback: 0,
        expiringContractsCount: 0,
        overdueVendorReviewsCount: 0,
        highRiskDataAssessmentsCount: 0,
      },
      frameworkCoverage: [
        { frameworkTag: 'ISO27001', totalControls: 4, passingControls: 3, passRatePercent: 75 },
      ],
      upcomingAndOverdueItems: [],
    });
    listControlsMock.mockResolvedValue([
      {
        id: 11,
        controlCode: 'CTL-ACC-01',
        title: 'Kiểm soát quyền truy cập Admin',
        description: null,
        domain: 'ACCESS',
        frameworkTags: ['ISO27001', 'SOC2'],
        ownerUserId: 1,
        organizationUnitId: null,
        frequency: 'QUARTERLY',
        status: 'ACTIVE',
        lastCheckedAt: null,
        nextCheckDueAt: null,
        lastCheckResult: 'PASS',
        dueStatus: 'ON_TRACK',
        daysUntilDue: 40,
      },
    ]);
    listCheckHistoriesMock.mockResolvedValue([]);
    listEvidencesMock.mockResolvedValue([]);
    listVendorsMock.mockResolvedValue([]);
    listVendorAssessmentsMock.mockResolvedValue([]);
    runComplianceReviewSweepMock.mockResolvedValue({
      executedAt: '2026-12-08T09:20:00.000Z',
      dryRun: true,
      controlsDueOrOverdue: 1,
      vendorReviewsDueOrOverdue: 0,
      contractsExpiringOrExpired: 0,
      evidencesExpiring: 0,
      evidencesMarkedExpired: 0,
      notificationsDispatched: 0,
    });
    generateComplianceReportMock.mockResolvedValue({
      reportCode: 'CMP-RPT-1',
      generatedAt: '2026-12-08T09:25:00.000Z',
      format: 'json',
      fileName: 'report.json',
      downloadToken: 'cmp-tok-1',
      downloadUrl: '/api/v1/compliance/reports/downloads/cmp-tok-1',
      expiresAt: '2026-12-08T10:25:00.000Z',
      summary: {
        frameworkFilter: null,
        domainFilter: null,
        vendorCategoryFilter: null,
        totalControls: 4,
        activeControls: 4,
        passedControls: 3,
        partialControls: 0,
        failedControls: 0,
        uncheckedControls: 1,
        passRatePercent: 75,
        overdueControls: 1,
        controlsWithoutValidEvidence: 1,
        validEvidences: 3,
        expiredEvidences: 0,
        checksInPeriod: 6,
        totalVendors: 2,
        activeVendors: 2,
        vendorsMissingFallback: 0,
        vendorsWithoutDpa: 0,
        expiringOrExpiredContracts: 0,
        overdueVendorReviews: 0,
        totalDataAssessments: 1,
        crossBorderAssessments: 0,
        highOrCriticalAssessments: 0,
      },
      rows: [],
    });
  });

  it('renders Audit & Security tab and switches to security alerts', async () => {
    renderAt('/admin/governance');

    expect(await screen.findByText('Super Admin')).toBeTruthy();
    expect(screen.getByText('role-assignment')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'admin.governance.audit.views.alerts' }));
    expect(await screen.findByText('BRUTE_FORCE_SPIKE')).toBeTruthy();
  });

  it('renders Privacy tab and runs dry retention sweep', async () => {
    renderAt('/admin/governance/privacy');

    expect(await screen.findByText('auth.credentials')).toBeTruthy();

    fireEvent.click(
      screen.getByRole('button', { name: 'admin.governance.privacy.actions.dryRunSweep' }),
    );
    await waitFor(() => {
      expect(runRetentionSweepMock).toHaveBeenCalledWith(true);
    });
  });

  it('renders DSAR tab with export request row', async () => {
    renderAt('/admin/governance/dsar');

    expect(await screen.findByText('DSAR-2026-0088')).toBeTruthy();
  });

  it('renders Compliance tab, framework coverage and executes review sweep', async () => {
    renderAt('/admin/governance/compliance');

    expect(await screen.findByText('CTL-ACC-01')).toBeTruthy();
    expect(screen.getByText('ISO27001: 3/4 (75%)')).toBeTruthy();

    fireEvent.click(
      screen.getByRole('button', { name: 'admin.governance.compliance.actions.reviewSweep' }),
    );
    await waitFor(() => {
      expect(runComplianceReviewSweepMock).toHaveBeenCalledWith(true);
    });
  });
});

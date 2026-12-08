import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Building2,
  CheckCircle2,
  ClipboardCheck,
  Download,
  FileBarChart2,
  FileCheck2,
  FileText,
  Play,
  Plus,
  RefreshCw,
  Trash2,
} from 'lucide-react';
import { toast } from 'sonner';
import { useAppMutation, useLiveQuery } from '@core/data';
import { useLocale } from '@core/i18n/index';
import { formatDateTime, formatNumber } from '@core/lib/format';
import { ConfirmDialog } from '@core/ui/blocks';
import {
  Badge,
  Button,
  Dialog,
  DialogBody,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  Input,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Sheet,
  SheetContent,
  SheetDescription,
  SheetTitle,
  Switch,
  Textarea,
} from '@core/ui/primitives';
import { useAdminAuth } from '../../context/admin-auth-context';
import {
  adminGovernanceApi,
  type AssessmentApprovalStatus,
  type ComplianceControlItem,
  type ComplianceReportResultItem,
  type ComplianceReviewSweepResult,
  type ComplianceRiskLevel,
  type ComplianceVendorItem,
  type ControlCheckResult,
  type ControlFrequency,
  type DataClassificationLevel,
  type DataFlowDirection,
  type EvidenceType,
  triggerGovernanceDownload,
  type VendorCategory,
} from '../../services/admin-governance.api';
import {
  ALL_FILTER,
  approvalStatusTone,
  checkResultTone,
  classificationTone,
  dueStatusTone,
  evidenceStatusTone,
  parseCsvTokens,
  riskLevelTone,
  translateEnumLabel,
} from './governance-helpers';
import { GovernanceEmptyCard, GovernanceKpiCard } from './governance-ui';

type ComplianceSubView = 'controls' | 'checks' | 'evidences' | 'vendors';

const FREQUENCIES: readonly ControlFrequency[] = [
  'DAILY',
  'WEEKLY',
  'MONTHLY',
  'QUARTERLY',
  'SEMI_ANNUAL',
  'ANNUAL',
  'AD_HOC',
];
const CHECK_RESULTS: readonly ControlCheckResult[] = ['PASS', 'PARTIAL', 'FAIL', 'NOT_APPLICABLE'];
const EVIDENCE_TYPES: readonly EvidenceType[] = ['FILE', 'LOG', 'REPORT', 'LINK'];
const VENDOR_CATEGORIES: readonly VendorCategory[] = [
  'EMAIL',
  'SMS',
  'CLOUD',
  'PAYMENT',
  'AI',
  'OTHER',
];
const RISK_LEVELS: readonly ComplianceRiskLevel[] = ['LOW', 'MEDIUM', 'HIGH', 'CRITICAL'];
const DATA_LEVELS: readonly DataClassificationLevel[] = [
  'PUBLIC',
  'INTERNAL',
  'CONFIDENTIAL',
  'RESTRICTED',
];
const FLOW_DIRECTIONS: readonly DataFlowDirection[] = ['OUTBOUND', 'INBOUND', 'BIDIRECTIONAL'];
const APPROVAL_STATUSES: readonly AssessmentApprovalStatus[] = [
  'PENDING',
  'APPROVED',
  'CONDITIONAL',
  'REJECTED',
];

export const ComplianceTab: React.FC = () => {
  const { t, locale } = useLocale();
  const { isSuperAdmin, hasPermission } = useAdminAuth();
  const canManage = isSuperAdmin || hasPermission('compliance.manage');
  const canCheck = isSuperAdmin || hasPermission('compliance.check') || canManage;
  const canVendorManage = isSuperAdmin || hasPermission('compliance.vendor.manage') || canManage;
  const canReport = isSuperAdmin || hasPermission('compliance.report');

  const [subView, setSubView] = useState<ComplianceSubView>('controls');
  const [domainFilter, setDomainFilter] = useState('');
  const [overdueOnly, setOverdueOnly] = useState(false);
  const [vendorCategoryFilter, setVendorCategoryFilter] = useState(ALL_FILTER);
  const [missingFallbackOnly, setMissingFallbackOnly] = useState(false);
  const [lastSweep, setLastSweep] = useState<ComplianceReviewSweepResult | null>(null);

  // Dialogs & Drawers
  const [createControlOpen, setCreateControlOpen] = useState(false);
  const [checkControlTarget, setCheckControlTarget] = useState<ComplianceControlItem | null>(null);
  const [createEvidenceOpen, setCreateEvidenceOpen] = useState(false);
  const [createVendorOpen, setCreateVendorOpen] = useState(false);
  const [reportOpen, setReportOpen] = useState(false);
  const [generatedReport, setGeneratedReport] = useState<ComplianceReportResultItem | null>(null);
  const [assessmentsVendor, setAssessmentsVendor] = useState<ComplianceVendorItem | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<{
    kind: 'control' | 'evidence' | 'vendor' | 'assessment';
    id: number;
    label: string;
  } | null>(null);

  // Control form
  const [controlCode, setControlCode] = useState('');
  const [controlTitle, setControlTitle] = useState('');
  const [controlDomain, setControlDomain] = useState('SECURITY');
  const [controlTags, setControlTags] = useState('ISO27001, SOC2');
  const [controlFrequency, setControlFrequency] = useState<ControlFrequency>('QUARTERLY');
  const [controlDesc, setControlDesc] = useState('');

  // Control check form
  const [checkResult, setCheckResult] = useState<ControlCheckResult>('PASS');
  const [checkScore, setCheckScore] = useState('100');
  const [checkFindings, setCheckFindings] = useState('');
  const [checkRemediation, setCheckRemediation] = useState('');

  // Evidence form
  const [evControlId, setEvControlId] = useState('');
  const [evType, setEvType] = useState<EvidenceType>('LOG');
  const [evTitle, setEvTitle] = useState('');
  const [evUrl, setEvUrl] = useState('');
  const [evRef, setEvRef] = useState('');

  // Vendor form
  const [vendorName, setVendorName] = useState('');
  const [vendorCategory, setVendorCategory] = useState<VendorCategory>('CLOUD');
  const [vendorRisk, setVendorRisk] = useState<ComplianceRiskLevel>('MEDIUM');
  const [vendorFreq, setVendorFreq] = useState<ControlFrequency>('SEMI_ANNUAL');
  const [vendorDpa, setVendorDpa] = useState(true);
  const [vendorFallback, setVendorFallback] = useState('');
  const [vendorRto, setVendorRto] = useState('');

  // Assessment form
  const [assCategory, setAssCategory] = useState('');
  const [assPurpose, setAssPurpose] = useState('');
  const [assLevel, setAssLevel] = useState<DataClassificationLevel>('CONFIDENTIAL');
  const [assAllowed, setAssAllowed] = useState('email, displayName');
  const [assProhibited, setAssProhibited] = useState('passwordHash, nationalId');
  const [assRegions, setAssRegions] = useState('ap-southeast-1');
  const [assFlow, setAssFlow] = useState<DataFlowDirection>('OUTBOUND');
  const [assCrossBorder, setAssCrossBorder] = useState(false);
  const [assRisk, setAssRisk] = useState<ComplianceRiskLevel>('MEDIUM');
  const [assApproval, setAssApproval] = useState<AssessmentApprovalStatus>('APPROVED');

  // Report form
  const [reportFramework, setReportFramework] = useState('');
  const [reportFormat, setReportFormat] = useState<'json' | 'csv' | 'xlsx' | 'pdf'>('json');

  const { data: overview, refetch: refetchOverview } = useLiveQuery(
    ['admin', 'governance', 'compliance-overview'],
    () => adminGovernanceApi.getComplianceOverview(),
  );

  const {
    data: controlsData,
    isFetching: fetchingControls,
    refetch: refetchControls,
  } = useLiveQuery(['admin', 'governance', 'controls', domainFilter, overdueOnly], () =>
    adminGovernanceApi.listControls({
      domain: domainFilter.trim() || undefined,
      overdueOnly: overdueOnly ? true : undefined,
      limit: 100,
    }),
  );

  const {
    data: checksData,
    isFetching: fetchingChecks,
    refetch: refetchChecks,
  } = useLiveQuery(['admin', 'governance', 'checks'], () =>
    adminGovernanceApi.listCheckHistories({ limit: 100 }),
  );

  const {
    data: evidencesData,
    isFetching: fetchingEvidences,
    refetch: refetchEvidences,
  } = useLiveQuery(['admin', 'governance', 'evidences'], () =>
    adminGovernanceApi.listEvidences({ limit: 100 }),
  );

  const {
    data: vendorsData,
    isFetching: fetchingVendors,
    refetch: refetchVendors,
  } = useLiveQuery(
    ['admin', 'governance', 'vendors', vendorCategoryFilter, missingFallbackOnly],
    () =>
      adminGovernanceApi.listVendors({
        category: vendorCategoryFilter === ALL_FILTER ? undefined : vendorCategoryFilter,
        missingFallbackOnly: missingFallbackOnly ? true : undefined,
        limit: 100,
      }),
  );

  const vendorId = assessmentsVendor?.id ?? 0;
  const {
    data: assessmentsData,
    refetch: refetchAssessments,
  } = useLiveQuery(
    ['admin', 'governance', 'vendor-assessments', vendorId],
    () => adminGovernanceApi.listVendorAssessments(vendorId),
    { enabled: vendorId > 0 },
  );

  const controls = useMemo(() => controlsData ?? [], [controlsData]);
  const checks = useMemo(() => checksData ?? [], [checksData]);
  const evidences = useMemo(() => evidencesData ?? [], [evidencesData]);
  const vendors = useMemo(() => vendorsData ?? [], [vendorsData]);
  const assessments = useMemo(() => assessmentsData ?? [], [assessmentsData]);

  const refreshAll = () => {
    void refetchOverview();
    void refetchControls();
    void refetchChecks();
    void refetchEvidences();
    void refetchVendors();
    if (vendorId > 0) void refetchAssessments();
  };

  const { mutate: runSweep, isPending: sweeping } = useAppMutation({
    mutationFn: () => adminGovernanceApi.runComplianceReviewSweep(true),
    success: false,
    onSuccess: (res) => {
      setLastSweep(res);
      toast.success(t('admin.governance.compliance.toasts.sweepDone'));
      refreshAll();
    },
  });

  const { mutate: saveControl, isPending: savingControl } = useAppMutation({
    mutationFn: () =>
      adminGovernanceApi.createControl({
        controlCode: controlCode.trim() || undefined,
        title: controlTitle.trim(),
        domain: controlDomain.trim() || 'GENERAL',
        frameworkTags: parseCsvTokens(controlTags),
        frequency: controlFrequency,
        description: controlDesc.trim() || null,
      }),
    success: false,
    onSuccess: () => {
      toast.success(t('admin.governance.compliance.toasts.controlCreated'));
      setCreateControlOpen(false);
      setControlCode('');
      setControlTitle('');
      setControlDesc('');
      refreshAll();
    },
  });

  const { mutate: saveCheck, isPending: savingCheck } = useAppMutation({
    mutationFn: () =>
      adminGovernanceApi.recordControlCheck(checkControlTarget?.id ?? 0, {
        result: checkResult,
        score: checkScore.trim() ? Number(checkScore) : null,
        findings: checkFindings.trim() || null,
        remediationPlan: checkRemediation.trim() || null,
      }),
    success: false,
    onSuccess: () => {
      toast.success(t('admin.governance.compliance.toasts.checkRecorded'));
      setCheckControlTarget(null);
      setCheckFindings('');
      setCheckRemediation('');
      refreshAll();
    },
  });

  const { mutate: saveEvidence, isPending: savingEvidence } = useAppMutation({
    mutationFn: () =>
      adminGovernanceApi.createEvidence({
        controlId: Number(evControlId) || (controls[0]?.id ?? 1),
        evidenceType: evType,
        title: evTitle.trim(),
        externalUrl: evType === 'LINK' ? evUrl.trim() || null : null,
        logReference: evType === 'LOG' ? evRef.trim() || null : null,
        reportCode: evType === 'REPORT' ? evRef.trim() || null : null,
      }),
    success: false,
    onSuccess: () => {
      toast.success(t('admin.governance.compliance.toasts.evidenceCreated'));
      setCreateEvidenceOpen(false);
      setEvTitle('');
      setEvUrl('');
      setEvRef('');
      refreshAll();
    },
  });

  const { mutate: saveVendor, isPending: savingVendor } = useAppMutation({
    mutationFn: () =>
      adminGovernanceApi.createVendor({
        name: vendorName.trim(),
        category: vendorCategory,
        criticality: vendorRisk,
        reviewFrequency: vendorFreq,
        dpaSigned: vendorDpa,
        fallbackVendorName: vendorFallback.trim() || null,
        rtoHours: vendorRto.trim() ? Number(vendorRto) : null,
      }),
    success: false,
    onSuccess: () => {
      toast.success(t('admin.governance.compliance.toasts.vendorCreated'));
      setCreateVendorOpen(false);
      setVendorName('');
      setVendorFallback('');
      setVendorRto('');
      refreshAll();
    },
  });

  const { mutate: saveAssessment, isPending: savingAssessment } = useAppMutation({
    mutationFn: () =>
      adminGovernanceApi.createVendorAssessment(vendorId, {
        dataCategory: assCategory.trim(),
        classificationLevel: assLevel,
        allowedDataFields: parseCsvTokens(assAllowed),
        prohibitedDataFields: parseCsvTokens(assProhibited),
        processingPurpose: assPurpose.trim(),
        dataFlowDirection: assFlow,
        storageRegions: parseCsvTokens(assRegions),
        crossBorderTransfer: assCrossBorder,
        riskLevel: assRisk,
        approvalStatus: assApproval,
      }),
    success: false,
    onSuccess: () => {
      toast.success(t('admin.governance.compliance.toasts.assessmentCreated'));
      setAssCategory('');
      setAssPurpose('');
      refreshAll();
    },
  });

  const { mutate: runGenerateReport, isPending: generatingReport } = useAppMutation({
    mutationFn: () =>
      adminGovernanceApi.generateComplianceReport({
        frameworkTag: reportFramework.trim() || null,
        format: reportFormat,
      }),
    success: false,
    onSuccess: (res) => {
      setGeneratedReport(res);
      toast.success(t('admin.governance.compliance.toasts.reportGenerated'));
    },
  });

  const { mutate: downloadReport, isPending: downloadingReport } = useAppMutation({
    mutationFn: async (token: string) => {
      const artifact = await adminGovernanceApi.downloadComplianceReport(token);
      if (artifact.format === 'csv' && artifact.csvContent !== undefined) {
        triggerGovernanceDownload(artifact.fileName, artifact.csvContent, artifact.contentType);
      } else if (artifact.format === 'pdf' && artifact.pdfBase64) {
        triggerGovernanceDownload(artifact.fileName, artifact.pdfBase64, artifact.contentType, true);
      } else if (artifact.format === 'xlsx' && artifact.xlsxBase64) {
        triggerGovernanceDownload(artifact.fileName, artifact.xlsxBase64, artifact.contentType, true);
      } else {
        const jsonBody = artifact.content ?? JSON.stringify(generatedReport ?? {}, null, 2);
        triggerGovernanceDownload(
          artifact.fileName || 'compliance-report.json',
          jsonBody,
          artifact.contentType || 'application/json',
        );
      }
      toast.success(t('admin.governance.compliance.toasts.reportDownloaded'));
      return artifact;
    },
    success: false,
  });

  const { mutate: confirmDelete } = useAppMutation({
    mutationFn: async () => {
      if (!deleteTarget) return;
      if (deleteTarget.kind === 'control') {
        await adminGovernanceApi.deleteControl(deleteTarget.id);
      } else if (deleteTarget.kind === 'evidence') {
        await adminGovernanceApi.deleteEvidence(deleteTarget.id);
      } else if (deleteTarget.kind === 'vendor') {
        await adminGovernanceApi.deleteVendor(deleteTarget.id);
      } else {
        await adminGovernanceApi.deleteVendorAssessment(deleteTarget.id);
      }
    },
    success: false,
    onSuccess: () => {
      if (deleteTarget?.kind === 'control') toast.success(t('admin.governance.compliance.toasts.controlDeleted'));
      if (deleteTarget?.kind === 'evidence') toast.success(t('admin.governance.compliance.toasts.evidenceDeleted'));
      if (deleteTarget?.kind === 'vendor') toast.success(t('admin.governance.compliance.toasts.vendorDeleted'));
      if (deleteTarget?.kind === 'assessment') {
        toast.success(t('admin.governance.compliance.toasts.assessmentDeleted'));
      }
      setDeleteTarget(null);
      refreshAll();
    },
  });

  const isBusy = fetchingControls || fetchingChecks || fetchingEvidences || fetchingVendors;

  return (
    <div className="space-y-4">
      {/* Bento KPIs */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <GovernanceKpiCard
          label={t('admin.governance.compliance.kpi.activeControls')}
          value={formatNumber(overview?.counts.activeControls ?? controls.length, locale)}
          icon={<FileCheck2 className="size-4" />}
        />
        <GovernanceKpiCard
          label={t('admin.governance.compliance.kpi.passRate')}
          value={t('admin.governance.common.pct', {
            value: Math.round(overview?.counts.passRatePercent ?? 0),
          })}
          icon={<CheckCircle2 className="size-4" />}
          toneClass="bg-pastel-mint-bg text-pastel-mint-fg"
        />
        <GovernanceKpiCard
          label={t('admin.governance.compliance.kpi.overdueDueSoon')}
          value={`${overview?.counts.overdueControls ?? 0} / ${overview?.counts.dueSoonControls ?? 0}`}
          icon={<AlertTriangle className="size-4" />}
          toneClass="bg-pastel-amber-bg text-pastel-amber-fg"
        />
        <GovernanceKpiCard
          label={t('admin.governance.compliance.kpi.vendors')}
          value={formatNumber(overview?.counts.totalVendors ?? vendors.length, locale)}
          sub={t('admin.governance.compliance.kpi.vendorsMeta', {
            missing: overview?.counts.vendorsMissingFallback ?? 0,
            expiring: overview?.counts.expiringContractsCount ?? 0,
          })}
          icon={<Building2 className="size-4" />}
          toneClass="bg-pastel-sky-bg text-pastel-sky-fg"
        />
      </div>

      {/* Framework Coverage Strip */}
      {overview && overview.frameworkCoverage.length > 0 && (
        <div className="flex flex-wrap items-center gap-2 rounded-bento border border-border bg-panel p-3.5 text-xs shadow-sm">
          <span className="font-medium text-muted">
            {t('admin.governance.compliance.frameworkCoverageTitle')}
          </span>
          {overview.frameworkCoverage.map((fw) => (
            <Badge key={fw.frameworkTag} tone="info" variant="outline">
              {`${fw.frameworkTag}: ${fw.passingControls}/${fw.totalControls} (${Math.round(fw.passRatePercent)}%)`}
            </Badge>
          ))}
        </div>
      )}

      {/* Navigation & Actions Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-bento border border-border bg-panel p-3.5 shadow-sm">
        <div className="inline-flex flex-wrap rounded-lg border border-border bg-surface-subtle p-0.5 text-xs">
          {(['controls', 'checks', 'evidences', 'vendors'] as const).map((view) => (
            <button
              key={view}
              type="button"
              onClick={() => setSubView(view)}
              className={`rounded-md px-3 py-1.5 font-medium transition-colors ${
                subView === view ? 'bg-panel text-fg shadow-xs' : 'text-muted hover:text-fg'
              }`}
            >
              {t(`admin.governance.compliance.views.${view}`)}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {subView === 'controls' && (
            <>
              <Input
                value={domainFilter}
                onChange={(e) => setDomainFilter(e.target.value)}
                placeholder={t('admin.governance.compliance.filters.domainPlaceholder')}
                className="h-8 w-44 text-xs"
              />
              <label className="flex cursor-pointer items-center gap-1.5 text-xs text-muted">
                <Switch checked={overdueOnly} onCheckedChange={setOverdueOnly} />
                <span>{t('admin.governance.compliance.filters.overdueOnly')}</span>
              </label>
            </>
          )}

          {subView === 'vendors' && (
            <>
              <Select value={vendorCategoryFilter} onValueChange={setVendorCategoryFilter}>
                <SelectTrigger className="h-8 w-40 text-xs">
                  <SelectValue placeholder={t('admin.governance.compliance.filters.vendorCategory')} />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={ALL_FILTER}>{t('admin.governance.common.all')}</SelectItem>
                  {VENDOR_CATEGORIES.map((cat) => (
                    <SelectItem key={cat} value={cat}>
                      {translateEnumLabel(t, 'vendorCategories', cat)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <label className="flex cursor-pointer items-center gap-1.5 text-xs text-muted">
                <Switch checked={missingFallbackOnly} onCheckedChange={setMissingFallbackOnly} />
                <span>{t('admin.governance.compliance.filters.missingFallbackOnly')}</span>
              </label>
            </>
          )}

          {canManage && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={sweeping}
              onClick={() => runSweep()}
              className="h-8 gap-1.5 text-xs"
            >
              <Play className="size-3.5" />
              <span>{t('admin.governance.compliance.actions.reviewSweep')}</span>
            </Button>
          )}

          {canReport && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setReportOpen(true)}
              className="h-8 gap-1.5 text-xs"
            >
              <FileBarChart2 className="size-3.5" />
              <span>{t('admin.governance.compliance.actions.generateReport')}</span>
            </Button>
          )}

          {subView === 'controls' && canManage && (
            <Button
              type="button"
              size="sm"
              onClick={() => setCreateControlOpen(true)}
              className="h-8 gap-1.5 text-xs"
            >
              <Plus className="size-3.5" />
              <span>{t('admin.governance.compliance.actions.createControl')}</span>
            </Button>
          )}

          {subView === 'evidences' && canCheck && (
            <Button
              type="button"
              size="sm"
              onClick={() => {
                if (!evControlId && controls[0]) setEvControlId(String(controls[0].id));
                setCreateEvidenceOpen(true);
              }}
              className="h-8 gap-1.5 text-xs"
            >
              <Plus className="size-3.5" />
              <span>{t('admin.governance.compliance.actions.createEvidence')}</span>
            </Button>
          )}

          {subView === 'vendors' && canVendorManage && (
            <Button
              type="button"
              size="sm"
              onClick={() => setCreateVendorOpen(true)}
              className="h-8 gap-1.5 text-xs"
            >
              <Plus className="size-3.5" />
              <span>{t('admin.governance.compliance.actions.createVendor')}</span>
            </Button>
          )}

          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={refreshAll}
            disabled={isBusy}
            className="h-8 gap-1.5 text-xs"
          >
            <RefreshCw className={`size-3.5 ${isBusy ? 'animate-spin' : ''}`} />
            <span>{t('admin.governance.common.refresh')}</span>
          </Button>
        </div>
      </div>

      {lastSweep && (
        <div className="rounded-xl border border-border bg-surface-subtle p-3 text-xs text-fg">
          {t('admin.governance.compliance.reviewSweepResult', {
            controls: lastSweep.controlsDueOrOverdue,
            vendors: lastSweep.vendorReviewsDueOrOverdue,
            contracts: lastSweep.contractsExpiringOrExpired,
            evidences: lastSweep.evidencesExpiring,
          })}
        </div>
      )}

      {/* Sub-view 1: Controls */}
      {subView === 'controls' && (
        <div className="overflow-x-auto rounded-bento border border-border bg-panel shadow-sm">
          {controls.length === 0 ? (
            <GovernanceEmptyCard
              icon={<FileCheck2 className="size-5" />}
              title={t('admin.governance.compliance.emptyTitle')}
              description={t('admin.governance.compliance.emptyDesc')}
            />
          ) : (
            <table className="w-full table-fixed text-xs">
              <colgroup>
                <col className="w-[28%]" />
                <col className="w-[22%]" />
                <col className="w-[12%]" />
                <col className="w-[13%]" />
                <col className="w-[13%]" />
                <col className="w-[12%]" />
              </colgroup>
              <thead>
                <tr className="border-b border-border bg-surface-subtle text-left text-muted">
                  <th className="whitespace-nowrap px-3 py-2.5 font-medium">
                    {t('admin.governance.compliance.controlsTable.codeTitle')}
                  </th>
                  <th className="whitespace-nowrap px-3 py-2.5 font-medium">
                    {t('admin.governance.compliance.controlsTable.domainFramework')}
                  </th>
                  <th className="whitespace-nowrap px-3 py-2.5 font-medium">
                    {t('admin.governance.compliance.controlsTable.frequency')}
                  </th>
                  <th className="whitespace-nowrap px-3 py-2.5 font-medium">
                    {t('admin.governance.compliance.controlsTable.lastResult')}
                  </th>
                  <th className="whitespace-nowrap px-3 py-2.5 font-medium">
                    {t('admin.governance.compliance.controlsTable.dueStatus')}
                  </th>
                  <th className="whitespace-nowrap px-3 py-2.5 text-right font-medium">
                    {t('admin.governance.common.actions')}
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {controls.map((c) => (
                  <tr key={c.id} className="hover:bg-surface-subtle/60">
                    <td className="overflow-hidden px-3 py-2.5">
                      <span className="block truncate font-medium text-fg">{c.title}</span>
                      <span className="block truncate font-mono text-[11px] text-muted">
                        {c.controlCode}
                      </span>
                    </td>
                    <td className="overflow-hidden px-3 py-2.5">
                      <span className="block truncate font-mono text-fg">{c.domain}</span>
                      <span className="block truncate text-[11px] text-muted">
                        {c.frameworkTags.join(', ') || t('admin.governance.common.none')}
                      </span>
                    </td>
                    <td className="overflow-hidden px-3 py-2.5">
                      <span className="block truncate text-fg">
                        {translateEnumLabel(t, 'frequencies', c.frequency)}
                      </span>
                    </td>
                    <td className="overflow-hidden px-3 py-2.5">
                      <Badge tone={checkResultTone(c.lastCheckResult)} variant="soft">
                        {c.lastCheckResult
                          ? translateEnumLabel(t, 'checkResults', c.lastCheckResult)
                          : t('admin.governance.common.none')}
                      </Badge>
                    </td>
                    <td className="overflow-hidden px-3 py-2.5">
                      <Badge tone={dueStatusTone(c.dueStatus)} variant="soft">
                        {translateEnumLabel(t, 'dueStatuses', c.dueStatus)}
                      </Badge>
                    </td>
                    <td className="px-3 py-2.5 text-right">
                      <div className="inline-flex items-center gap-1">
                        {canCheck && (
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            title={t('admin.governance.compliance.actions.recordCheck')}
                            aria-label={t('admin.governance.compliance.actions.recordCheck')}
                            onClick={() => setCheckControlTarget(c)}
                            className="h-7 px-2 text-xs text-primary"
                          >
                            <ClipboardCheck className="size-3.5" />
                          </Button>
                        )}
                        {canManage && (
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            aria-label={t('admin.governance.common.delete')}
                            onClick={() =>
                              setDeleteTarget({ kind: 'control', id: c.id, label: c.controlCode })
                            }
                            className="h-7 px-2 text-xs text-rose-600"
                          >
                            <Trash2 className="size-3.5" />
                          </Button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      )}

      {/* Sub-view 2: Check Histories */}
      {subView === 'checks' && (
        <div className="overflow-x-auto rounded-bento border border-border bg-panel shadow-sm">
          {checks.length === 0 ? (
            <GovernanceEmptyCard
              icon={<ClipboardCheck className="size-5" />}
              title={t('admin.governance.compliance.emptyTitle')}
              description={t('admin.governance.compliance.emptyDesc')}
            />
          ) : (
            <table className="w-full table-fixed text-xs">
              <colgroup>
                <col className="w-[28%]" />
                <col className="w-[18%]" />
                <col className="w-[16%]" />
                <col className="w-[38%]" />
              </colgroup>
              <thead>
                <tr className="border-b border-border bg-surface-subtle text-left text-muted">
                  <th className="whitespace-nowrap px-3 py-2.5 font-medium">
                    {t('admin.governance.compliance.checksTable.control')}
                  </th>
                  <th className="whitespace-nowrap px-3 py-2.5 font-medium">
                    {t('admin.governance.compliance.checksTable.checkedAt')}
                  </th>
                  <th className="whitespace-nowrap px-3 py-2.5 font-medium">
                    {t('admin.governance.compliance.checksTable.result')}
                  </th>
                  <th className="whitespace-nowrap px-3 py-2.5 font-medium">
                    {t('admin.governance.compliance.checksTable.findings')}
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {checks.map((ch) => (
                  <tr key={ch.id} className="hover:bg-surface-subtle/60">
                    <td className="overflow-hidden px-3 py-2.5">
                      <span className="block truncate font-medium text-fg">
                        {ch.controlTitle ?? `Control #${ch.controlId}`}
                      </span>
                      <span className="block truncate font-mono text-[11px] text-muted">
                        {ch.controlCode ?? `#${ch.controlId}`}
                      </span>
                    </td>
                    <td className="overflow-hidden px-3 py-2.5 text-muted">
                      <span className="block truncate">{formatDateTime(ch.checkedAt, locale)}</span>
                    </td>
                    <td className="overflow-hidden px-3 py-2.5">
                      <div className="flex items-center gap-1.5">
                        <Badge tone={checkResultTone(ch.result)} variant="soft">
                          {translateEnumLabel(t, 'checkResults', ch.result)}
                        </Badge>
                        {ch.score !== null && (
                          <span className="font-mono text-muted">{`${ch.score}%`}</span>
                        )}
                      </div>
                    </td>
                    <td className="overflow-hidden px-3 py-2.5">
                      <span className="block truncate text-fg">
                        {ch.findings ?? ch.remediationPlan ?? t('admin.governance.common.none')}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      )}

      {/* Sub-view 3: Evidences */}
      {subView === 'evidences' && (
        <div className="overflow-x-auto rounded-bento border border-border bg-panel shadow-sm">
          {evidences.length === 0 ? (
            <GovernanceEmptyCard
              icon={<FileText className="size-5" />}
              title={t('admin.governance.compliance.emptyTitle')}
              description={t('admin.governance.compliance.emptyDesc')}
            />
          ) : (
            <table className="w-full table-fixed text-xs">
              <colgroup>
                <col className="w-[40%]" />
                <col className="w-[14%]" />
                <col className="w-[16%]" />
                <col className="w-[20%]" />
                <col className="w-[10%]" />
              </colgroup>
              <thead>
                <tr className="border-b border-border bg-surface-subtle text-left text-muted">
                  <th className="whitespace-nowrap px-3 py-2.5 font-medium">
                    {t('admin.governance.compliance.evidencesTable.titleType')}
                  </th>
                  <th className="whitespace-nowrap px-3 py-2.5 font-medium">
                    {t('admin.governance.compliance.evidencesTable.controlId')}
                  </th>
                  <th className="whitespace-nowrap px-3 py-2.5 font-medium">
                    {t('admin.governance.compliance.evidencesTable.status')}
                  </th>
                  <th className="whitespace-nowrap px-3 py-2.5 font-medium">
                    {t('admin.governance.compliance.evidencesTable.validUntil')}
                  </th>
                  <th className="whitespace-nowrap px-3 py-2.5 text-right font-medium">
                    {t('admin.governance.common.actions')}
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {evidences.map((ev) => (
                  <tr key={ev.id} className="hover:bg-surface-subtle/60">
                    <td className="overflow-hidden px-3 py-2.5">
                      <span className="block truncate font-medium text-fg">{ev.title}</span>
                      <span className="block truncate text-[11px] text-muted">
                        {translateEnumLabel(t, 'evidenceTypes', ev.evidenceType)}
                      </span>
                    </td>
                    <td className="overflow-hidden px-3 py-2.5 font-mono text-fg">
                      {`#${ev.controlId}`}
                    </td>
                    <td className="overflow-hidden px-3 py-2.5">
                      <Badge tone={evidenceStatusTone(ev.status)} variant="soft">
                        {translateEnumLabel(t, 'evidenceStatuses', ev.status)}
                      </Badge>
                    </td>
                    <td className="overflow-hidden px-3 py-2.5 text-muted">
                      <span className="block truncate">
                        {ev.validUntil
                          ? formatDateTime(ev.validUntil, locale)
                          : t('admin.governance.common.none')}
                      </span>
                    </td>
                    <td className="px-3 py-2.5 text-right">
                      {canManage && (
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          aria-label={t('admin.governance.common.delete')}
                          onClick={() =>
                            setDeleteTarget({ kind: 'evidence', id: ev.id, label: ev.title })
                          }
                          className="h-7 px-2 text-xs text-rose-600"
                        >
                          <Trash2 className="size-3.5" />
                        </Button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      )}

      {/* Sub-view 4: Vendors */}
      {subView === 'vendors' && (
        <div className="overflow-x-auto rounded-bento border border-border bg-panel shadow-sm">
          {vendors.length === 0 ? (
            <GovernanceEmptyCard
              icon={<Building2 className="size-5" />}
              title={t('admin.governance.compliance.emptyTitle')}
              description={t('admin.governance.compliance.emptyDesc')}
            />
          ) : (
            <table className="w-full table-fixed text-xs">
              <colgroup>
                <col className="w-[24%]" />
                <col className="w-[12%]" />
                <col className="w-[13%]" />
                <col className="w-[22%]" />
                <col className="w-[14%]" />
                <col className="w-[15%]" />
              </colgroup>
              <thead>
                <tr className="border-b border-border bg-surface-subtle text-left text-muted">
                  <th className="whitespace-nowrap px-3 py-2.5 font-medium">
                    {t('admin.governance.compliance.vendorsTable.codeName')}
                  </th>
                  <th className="whitespace-nowrap px-3 py-2.5 font-medium">
                    {t('admin.governance.compliance.vendorsTable.category')}
                  </th>
                  <th className="whitespace-nowrap px-3 py-2.5 font-medium">
                    {t('admin.governance.compliance.vendorsTable.criticality')}
                  </th>
                  <th className="whitespace-nowrap px-3 py-2.5 font-medium">
                    {t('admin.governance.compliance.vendorsTable.safeguards')}
                  </th>
                  <th className="whitespace-nowrap px-3 py-2.5 font-medium">
                    {t('admin.governance.compliance.vendorsTable.dueStatus')}
                  </th>
                  <th className="whitespace-nowrap px-3 py-2.5 text-right font-medium">
                    {t('admin.governance.common.actions')}
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {vendors.map((v) => (
                  <tr key={v.id} className="hover:bg-surface-subtle/60">
                    <td className="overflow-hidden px-3 py-2.5">
                      <span className="block truncate font-medium text-fg">{v.name}</span>
                      <span className="block truncate font-mono text-[11px] text-muted">
                        {v.vendorCode}
                      </span>
                    </td>
                    <td className="overflow-hidden px-3 py-2.5">
                      <Badge tone="info" variant="outline">
                        {translateEnumLabel(t, 'vendorCategories', v.category)}
                      </Badge>
                    </td>
                    <td className="overflow-hidden px-3 py-2.5">
                      <Badge tone={riskLevelTone(v.criticality)} variant="soft">
                        {translateEnumLabel(t, 'severities', v.criticality)}
                      </Badge>
                    </td>
                    <td className="overflow-hidden px-3 py-2.5">
                      <span className="block truncate text-fg">
                        {v.fallbackVendorName ?? t('admin.governance.common.none')}
                      </span>
                      <span className="block truncate text-[11px] text-muted">
                        {`${t('admin.governance.compliance.dialogs.dpaSigned')}: ${
                          v.dpaSigned ? t('admin.governance.common.yes') : t('admin.governance.common.no')
                        }`}
                      </span>
                    </td>
                    <td className="overflow-hidden px-3 py-2.5">
                      <Badge tone={dueStatusTone(v.reviewDueStatus)} variant="soft">
                        {translateEnumLabel(t, 'dueStatuses', v.reviewDueStatus)}
                      </Badge>
                    </td>
                    <td className="px-3 py-2.5 text-right">
                      <div className="inline-flex items-center gap-1">
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          onClick={() => setAssessmentsVendor(v)}
                          className="h-7 px-2 text-xs text-primary"
                        >
                          {t('admin.governance.compliance.actions.assessments')}
                        </Button>
                        {canVendorManage && (
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            aria-label={t('admin.governance.common.delete')}
                            onClick={() =>
                              setDeleteTarget({ kind: 'vendor', id: v.id, label: v.name })
                            }
                            className="h-7 px-2 text-xs text-rose-600"
                          >
                            <Trash2 className="size-3.5" />
                          </Button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      )}

      {/* Confirm Delete */}
      <ConfirmDialog
        open={deleteTarget !== null}
        onOpenChange={(open) => {
          if (!open) setDeleteTarget(null);
        }}
        title={t('admin.governance.compliance.confirmDeleteTitle')}
        description={t('admin.governance.compliance.confirmDeleteDesc', {
          label: deleteTarget?.label ?? '',
        })}
        confirmLabel={t('admin.governance.common.delete')}
        tone="danger"
        onConfirm={() => confirmDelete()}
      />

      {/* Create Control Dialog */}
      <Dialog open={createControlOpen} onOpenChange={setCreateControlOpen}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>{t('admin.governance.compliance.dialogs.controlTitle')}</DialogTitle>
          </DialogHeader>
          <DialogBody className="space-y-3 text-xs">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <Input
                value={controlCode}
                onChange={(e) => setControlCode(e.target.value)}
                placeholder={t('admin.governance.compliance.dialogs.controlCode')}
              />
              <Input
                value={controlDomain}
                onChange={(e) => setControlDomain(e.target.value)}
                placeholder={t('admin.governance.compliance.dialogs.domain')}
              />
            </div>
            <Input
              value={controlTitle}
              onChange={(e) => setControlTitle(e.target.value)}
              placeholder={t('admin.governance.compliance.dialogs.title')}
            />
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <Input
                value={controlTags}
                onChange={(e) => setControlTags(e.target.value)}
                placeholder={t('admin.governance.compliance.dialogs.frameworkTags')}
              />
              <Select
                value={controlFrequency}
                onValueChange={(v) => setControlFrequency(v as ControlFrequency)}
              >
                <SelectTrigger className="h-9 text-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {FREQUENCIES.map((f) => (
                    <SelectItem key={f} value={f}>
                      {translateEnumLabel(t, 'frequencies', f)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <Textarea
              rows={2}
              value={controlDesc}
              onChange={(e) => setControlDesc(e.target.value)}
              placeholder={t('admin.governance.compliance.dialogs.description')}
            />
          </DialogBody>
          <DialogFooter>
            <Button variant="outline" onClick={() => setCreateControlOpen(false)}>
              {t('admin.governance.common.cancel')}
            </Button>
            <Button disabled={savingControl || controlTitle.trim().length < 2} onClick={() => saveControl()}>
              {t('admin.governance.common.create')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Record Control Check Dialog */}
      <Dialog
        open={checkControlTarget !== null}
        onOpenChange={(open) => {
          if (!open) setCheckControlTarget(null);
        }}
      >
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>{t('admin.governance.compliance.dialogs.checkTitle')}</DialogTitle>
          </DialogHeader>
          <DialogBody className="space-y-3 text-xs">
            <div className="rounded-lg border border-border bg-surface-subtle p-2.5 text-fg">
              {checkControlTarget ? `${checkControlTarget.controlCode} · ${checkControlTarget.title}` : ''}
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <Select
                value={checkResult}
                onValueChange={(v) => setCheckResult(v as ControlCheckResult)}
              >
                <SelectTrigger className="h-9 text-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {CHECK_RESULTS.map((r) => (
                    <SelectItem key={r} value={r}>
                      {translateEnumLabel(t, 'checkResults', r)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Input
                type="number"
                value={checkScore}
                onChange={(e) => setCheckScore(e.target.value)}
                placeholder={t('admin.governance.compliance.dialogs.score')}
              />
            </div>
            <Textarea
              rows={2}
              value={checkFindings}
              onChange={(e) => setCheckFindings(e.target.value)}
              placeholder={t('admin.governance.compliance.dialogs.findings')}
            />
            <Textarea
              rows={2}
              value={checkRemediation}
              onChange={(e) => setCheckRemediation(e.target.value)}
              placeholder={t('admin.governance.compliance.dialogs.remediationPlan')}
            />
          </DialogBody>
          <DialogFooter>
            <Button variant="outline" onClick={() => setCheckControlTarget(null)}>
              {t('admin.governance.common.cancel')}
            </Button>
            <Button disabled={savingCheck} onClick={() => saveCheck()}>
              {t('admin.governance.common.save')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Create Evidence Dialog */}
      <Dialog open={createEvidenceOpen} onOpenChange={setCreateEvidenceOpen}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>{t('admin.governance.compliance.dialogs.evidenceTitle')}</DialogTitle>
          </DialogHeader>
          <DialogBody className="space-y-3 text-xs">
            <Select value={evControlId} onValueChange={setEvControlId}>
              <SelectTrigger className="h-9 text-xs">
                <SelectValue placeholder={t('admin.governance.compliance.dialogs.controlSelect')} />
              </SelectTrigger>
              <SelectContent>
                {controls.map((c) => (
                  <SelectItem key={c.id} value={String(c.id)}>
                    {`${c.controlCode} · ${c.title}`}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <Select value={evType} onValueChange={(v) => setEvType(v as EvidenceType)}>
                <SelectTrigger className="h-9 text-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {EVIDENCE_TYPES.map((tp) => (
                    <SelectItem key={tp} value={tp}>
                      {translateEnumLabel(t, 'evidenceTypes', tp)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Input
                value={evTitle}
                onChange={(e) => setEvTitle(e.target.value)}
                placeholder={t('admin.governance.compliance.dialogs.title')}
              />
            </div>
            {evType === 'LINK' ? (
              <Input
                value={evUrl}
                onChange={(e) => setEvUrl(e.target.value)}
                placeholder={t('admin.governance.compliance.dialogs.externalUrl')}
              />
            ) : (
              <Input
                value={evRef}
                onChange={(e) => setEvRef(e.target.value)}
                placeholder={t('admin.governance.compliance.dialogs.logReference')}
              />
            )}
          </DialogBody>
          <DialogFooter>
            <Button variant="outline" onClick={() => setCreateEvidenceOpen(false)}>
              {t('admin.governance.common.cancel')}
            </Button>
            <Button disabled={savingEvidence || evTitle.trim().length < 2} onClick={() => saveEvidence()}>
              {t('admin.governance.common.save')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Create Vendor Dialog */}
      <Dialog open={createVendorOpen} onOpenChange={setCreateVendorOpen}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>{t('admin.governance.compliance.dialogs.vendorTitle')}</DialogTitle>
          </DialogHeader>
          <DialogBody className="space-y-3 text-xs">
            <Input
              value={vendorName}
              onChange={(e) => setVendorName(e.target.value)}
              placeholder={t('admin.governance.compliance.dialogs.vendorName')}
            />
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <Select
                value={vendorCategory}
                onValueChange={(v) => setVendorCategory(v as VendorCategory)}
              >
                <SelectTrigger className="h-9 text-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {VENDOR_CATEGORIES.map((c) => (
                    <SelectItem key={c} value={c}>
                      {translateEnumLabel(t, 'vendorCategories', c)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Select value={vendorRisk} onValueChange={(v) => setVendorRisk(v as ComplianceRiskLevel)}>
                <SelectTrigger className="h-9 text-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {RISK_LEVELS.map((r) => (
                    <SelectItem key={r} value={r}>
                      {translateEnumLabel(t, 'severities', r)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Select
                value={vendorFreq}
                onValueChange={(v) => setVendorFreq(v as ControlFrequency)}
              >
                <SelectTrigger className="h-9 text-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {FREQUENCIES.map((f) => (
                    <SelectItem key={f} value={f}>
                      {translateEnumLabel(t, 'frequencies', f)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <Input
                value={vendorFallback}
                onChange={(e) => setVendorFallback(e.target.value)}
                placeholder={t('admin.governance.compliance.dialogs.fallbackVendor')}
              />
              <Input
                type="number"
                value={vendorRto}
                onChange={(e) => setVendorRto(e.target.value)}
                placeholder={t('admin.governance.compliance.dialogs.rtoHours')}
              />
            </div>
            <label className="flex cursor-pointer items-center gap-2 text-xs text-fg">
              <Switch checked={vendorDpa} onCheckedChange={setVendorDpa} />
              <span>{t('admin.governance.compliance.dialogs.dpaSigned')}</span>
            </label>
          </DialogBody>
          <DialogFooter>
            <Button variant="outline" onClick={() => setCreateVendorOpen(false)}>
              {t('admin.governance.common.cancel')}
            </Button>
            <Button disabled={savingVendor || vendorName.trim().length < 2} onClick={() => saveVendor()}>
              {t('admin.governance.common.create')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Generate Report Dialog */}
      <Dialog open={reportOpen} onOpenChange={setReportOpen}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>{t('admin.governance.compliance.dialogs.reportTitle')}</DialogTitle>
          </DialogHeader>
          <DialogBody className="space-y-3 text-xs">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <Input
                value={reportFramework}
                onChange={(e) => setReportFramework(e.target.value)}
                placeholder={t('admin.governance.compliance.dialogs.reportFramework')}
              />
              <Select
                value={reportFormat}
                onValueChange={(v) => setReportFormat(v as 'json' | 'csv' | 'xlsx' | 'pdf')}
              >
                <SelectTrigger className="h-9 text-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="json">{'JSON'}</SelectItem>
                  <SelectItem value="csv">{'CSV'}</SelectItem>
                  <SelectItem value="xlsx">{'XLSX'}</SelectItem>
                  <SelectItem value="pdf">{'PDF'}</SelectItem>
                </SelectContent>
              </Select>
            </div>

            {generatedReport && (
              <div className="space-y-2 rounded-lg border border-border bg-surface-subtle p-3">
                <div className="font-medium text-fg">
                  {t('admin.governance.compliance.dialogs.reportSummaryMeta', {
                    code: generatedReport.reportCode,
                    passed: generatedReport.summary.passedControls,
                    total: generatedReport.summary.totalControls,
                    pct: Math.round(generatedReport.summary.passRatePercent),
                    vendors: generatedReport.summary.totalVendors,
                  })}
                </div>
                {generatedReport.downloadToken && (
                  <Button
                    type="button"
                    size="sm"
                    disabled={downloadingReport}
                    onClick={() => downloadReport(generatedReport.downloadToken ?? '')}
                    className="h-7 gap-1.5 text-xs"
                  >
                    <Download className="size-3.5" />
                    <span>{t('admin.governance.compliance.dialogs.downloadReport')}</span>
                  </Button>
                )}
              </div>
            )}
          </DialogBody>
          <DialogFooter>
            <Button variant="outline" onClick={() => setReportOpen(false)}>
              {t('admin.governance.common.close')}
            </Button>
            <Button disabled={generatingReport} onClick={() => runGenerateReport()}>
              {t('admin.governance.compliance.actions.generateReport')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Vendor Data Assessments Drawer */}
      <Sheet
        open={assessmentsVendor !== null}
        onOpenChange={(open) => {
          if (!open) setAssessmentsVendor(null);
        }}
      >
        <SheetContent side="right" className="w-full overflow-y-auto sm:max-w-xl">
          <SheetTitle className="flex items-center gap-2 text-base font-semibold">
            <Building2 className="size-4 text-primary" />
            <span>
              {t('admin.governance.compliance.dialogs.assessmentsDrawerTitle', {
                name: assessmentsVendor?.name ?? '',
              })}
            </span>
          </SheetTitle>
          <SheetDescription className="mt-1 font-mono text-xs text-muted">
            {assessmentsVendor?.vendorCode}
          </SheetDescription>

          <div className="mt-4 space-y-4 text-xs">
            {assessments.length === 0 ? (
              <p className="rounded-lg border border-border bg-surface-subtle p-3 text-muted">
                {t('admin.governance.compliance.noAssessments')}
              </p>
            ) : (
              <div className="space-y-2">
                {assessments.map((a) => (
                  <div key={a.id} className="space-y-1.5 rounded-lg border border-border p-3">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="font-mono font-semibold text-fg">{a.dataCategory}</span>
                        <Badge tone={classificationTone(a.classificationLevel)} variant="soft">
                          {translateEnumLabel(t, 'classifications', a.classificationLevel)}
                        </Badge>
                        <Badge tone={approvalStatusTone(a.approvalStatus)} variant="outline">
                          {translateEnumLabel(t, 'approvalStatuses', a.approvalStatus)}
                        </Badge>
                      </div>
                      {canVendorManage && (
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          onClick={() =>
                            setDeleteTarget({
                              kind: 'assessment',
                              id: a.id,
                              label: a.dataCategory,
                            })
                          }
                          className="h-6 px-1.5 text-rose-600"
                        >
                          <Trash2 className="size-3.5" />
                        </Button>
                      )}
                    </div>
                    <div className="text-muted">{a.processingPurpose}</div>
                    <div className="flex flex-wrap gap-1 font-mono text-[11px] text-muted">
                      <span>{translateEnumLabel(t, 'flowDirections', a.dataFlowDirection)}</span>
                      <span>{'·'}</span>
                      <span>{a.storageRegions.join(', ') || t('admin.governance.common.none')}</span>
                    </div>
                  </div>
                ))}
              </div>
            )}

            {canVendorManage && (
              <div className="space-y-2.5 rounded-lg border border-border bg-surface-subtle p-3">
                <div className="font-semibold text-fg">
                  {t('admin.governance.compliance.actions.addAssessment')}
                </div>
                <Input
                  value={assCategory}
                  onChange={(e) => setAssCategory(e.target.value)}
                  placeholder={t('admin.governance.compliance.dialogs.dataCategory')}
                />
                <Input
                  value={assPurpose}
                  onChange={(e) => setAssPurpose(e.target.value)}
                  placeholder={t('admin.governance.compliance.dialogs.processingPurpose')}
                />
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                  <Select
                    value={assLevel}
                    onValueChange={(v) => setAssLevel(v as DataClassificationLevel)}
                  >
                    <SelectTrigger className="h-8 text-xs">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {DATA_LEVELS.map((l) => (
                        <SelectItem key={l} value={l}>
                          {translateEnumLabel(t, 'classifications', l)}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <Select
                    value={assFlow}
                    onValueChange={(v) => setAssFlow(v as DataFlowDirection)}
                  >
                    <SelectTrigger className="h-8 text-xs">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {FLOW_DIRECTIONS.map((d) => (
                        <SelectItem key={d} value={d}>
                          {translateEnumLabel(t, 'flowDirections', d)}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <Select
                    value={assApproval}
                    onValueChange={(v) => setAssApproval(v as AssessmentApprovalStatus)}
                  >
                    <SelectTrigger className="h-8 text-xs">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {APPROVAL_STATUSES.map((s) => (
                        <SelectItem key={s} value={s}>
                          {translateEnumLabel(t, 'approvalStatuses', s)}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  <Input
                    value={assAllowed}
                    onChange={(e) => setAssAllowed(e.target.value)}
                    placeholder={t('admin.governance.compliance.dialogs.allowedFields')}
                  />
                  <Input
                    value={assProhibited}
                    onChange={(e) => setAssProhibited(e.target.value)}
                    placeholder={t('admin.governance.compliance.dialogs.prohibitedFields')}
                  />
                </div>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  <Input
                    value={assRegions}
                    onChange={(e) => setAssRegions(e.target.value)}
                    placeholder={t('admin.governance.compliance.dialogs.storageRegions')}
                  />
                  <Select value={assRisk} onValueChange={(v) => setAssRisk(v as ComplianceRiskLevel)}>
                    <SelectTrigger className="h-8 text-xs">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {RISK_LEVELS.map((r) => (
                        <SelectItem key={r} value={r}>
                          {translateEnumLabel(t, 'severities', r)}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <label className="flex cursor-pointer items-center gap-2 text-xs text-fg">
                  <Switch checked={assCrossBorder} onCheckedChange={setAssCrossBorder} />
                  <span>{t('admin.governance.compliance.dialogs.crossBorder')}</span>
                </label>
                <Button
                  type="button"
                  size="sm"
                  disabled={savingAssessment || assCategory.trim().length < 2 || assPurpose.trim().length < 2}
                  onClick={() => saveAssessment()}
                  className="h-8 text-xs"
                >
                  {t('admin.governance.compliance.actions.addAssessment')}
                </Button>
              </div>
            )}
          </div>
        </SheetContent>
      </Sheet>
    </div>
  );
};

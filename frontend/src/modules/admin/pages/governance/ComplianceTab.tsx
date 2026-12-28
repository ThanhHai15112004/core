import React, { useMemo, useState } from 'react';
import { FileBarChart2, Play, Plus, RefreshCw } from 'lucide-react';
import { toast } from 'sonner';
import { useAppMutation, useLiveQuery } from '@core/data';
import { useLocale } from '@core/i18n/index';
import {
  Button,
  Input,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Switch,
} from '@core/ui/primitives';
import { useAdminAuth } from '../../context/admin-auth-context';
import {
  adminGovernanceApi,
  type ComplianceControlItem,
  type ComplianceReviewSweepResult,
  type ComplianceVendorItem,
} from '../../services/admin-governance.api';
import {
  ComplianceDeleteDialog,
  ComplianceReportDialog,
  ControlCheckDialog,
  CreateControlDialog,
  CreateEvidenceDialog,
  CreateVendorDialog,
  VendorAssessmentsDrawer,
} from './ComplianceDialogs';
import {
  ChecksView,
  ComplianceSummary,
  ControlsView,
  EvidencesView,
  VendorsView,
} from './ComplianceViews';
import {
  ALL_FILTER,
  type ComplianceDeleteTarget,
  translateEnumLabel,
  VENDOR_CATEGORIES,
} from './governance-helpers';

type ComplianceSubView = 'controls' | 'checks' | 'evidences' | 'vendors';

/** Tab tuân thủ: tải dữ liệu, thanh công cụ, rồi ghép các bảng và hộp thoại */
export const ComplianceTab: React.FC = () => {
  const { t } = useLocale();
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
  const [assessmentsVendor, setAssessmentsVendor] = useState<ComplianceVendorItem | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<ComplianceDeleteTarget | null>(null);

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
  const { data: assessmentsData, refetch: refetchAssessments } = useLiveQuery(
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

  const isBusy = fetchingControls || fetchingChecks || fetchingEvidences || fetchingVendors;

  return (
    <div className="space-y-4">
      <ComplianceSummary
        overview={overview}
        controlsCount={controls.length}
        vendorsCount={vendors.length}
      />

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
                  <SelectValue
                    placeholder={t('admin.governance.compliance.filters.vendorCategory')}
                  />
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
              onClick={() => setCreateEvidenceOpen(true)}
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

      {subView === 'controls' && (
        <ControlsView
          controls={controls}
          canCheck={canCheck}
          canManage={canManage}
          onRecordCheck={setCheckControlTarget}
          onDelete={setDeleteTarget}
        />
      )}
      {subView === 'checks' && <ChecksView checks={checks} />}
      {subView === 'evidences' && (
        <EvidencesView evidences={evidences} canManage={canManage} onDelete={setDeleteTarget} />
      )}
      {subView === 'vendors' && (
        <VendorsView
          vendors={vendors}
          canVendorManage={canVendorManage}
          onOpenAssessments={setAssessmentsVendor}
          onDelete={setDeleteTarget}
        />
      )}

      <ComplianceDeleteDialog
        target={deleteTarget}
        onClose={() => setDeleteTarget(null)}
        onDeleted={refreshAll}
      />
      <CreateControlDialog
        open={createControlOpen}
        onOpenChange={setCreateControlOpen}
        onSaved={refreshAll}
      />
      <ControlCheckDialog
        control={checkControlTarget}
        onClose={() => setCheckControlTarget(null)}
        onSaved={refreshAll}
      />
      <CreateEvidenceDialog
        open={createEvidenceOpen}
        onOpenChange={setCreateEvidenceOpen}
        controls={controls}
        onSaved={refreshAll}
      />
      <CreateVendorDialog
        open={createVendorOpen}
        onOpenChange={setCreateVendorOpen}
        onSaved={refreshAll}
      />
      <ComplianceReportDialog open={reportOpen} onOpenChange={setReportOpen} />
      <VendorAssessmentsDrawer
        vendor={assessmentsVendor}
        assessments={assessments}
        canVendorManage={canVendorManage}
        onClose={() => setAssessmentsVendor(null)}
        onSaved={refreshAll}
        onDelete={setDeleteTarget}
      />
    </div>
  );
};

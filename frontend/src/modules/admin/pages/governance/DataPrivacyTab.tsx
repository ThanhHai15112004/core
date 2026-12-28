import React, { useMemo, useState } from 'react';
import { Play, Plus, RefreshCw, ShieldAlert } from 'lucide-react';
import { toast } from 'sonner';
import { useAppMutation, useLiveQuery } from '@core/data';
import { useLocale } from '@core/i18n/index';
import { ConfirmDialog } from '@core/ui/blocks';
import { Button } from '@core/ui/primitives';
import { useAdminAuth } from '../../context/admin-auth-context';
import {
  adminGovernanceApi,
  type LegalHoldItem,
  type RetentionSweepResult,
} from '../../services/admin-governance.api';
import {
  ClassificationDialog,
  ConsentActionDialog,
  ConsentDefinitionDialog,
  LegalHoldDialog,
  ReleaseHoldDialog,
  SensitiveFieldDialog,
} from './DataPrivacyDialogs';
import {
  ClassificationsView,
  ConsentDefinitionsView,
  ConsentRecordsView,
  LegalHoldsView,
  PrivacySummary,
  RetentionSweepBanner,
  SensitiveFieldsView,
} from './DataPrivacyViews';

type PrivacySubView = 'classifications' | 'sensitiveFields' | 'consents' | 'legalHolds';

/** Tab quyền riêng tư: tải dữ liệu, thanh công cụ, rồi ghép các bảng và hộp thoại */
export const DataPrivacyTab: React.FC = () => {
  const { t } = useLocale();
  const { isSuperAdmin, hasPermission } = useAdminAuth();
  const canManage = isSuperAdmin || hasPermission('data-governance.manage');
  const canConsentManage =
    isSuperAdmin || hasPermission('data-governance.consent.manage') || canManage;
  const canHoldManage =
    isSuperAdmin || hasPermission('data-governance.legal_hold.manage') || canManage;

  const [subView, setSubView] = useState<PrivacySubView>('classifications');
  const [lastSweep, setLastSweep] = useState<RetentionSweepResult | null>(null);
  const [sweepConfirmOpen, setSweepConfirmOpen] = useState(false);

  // Dialog open states
  const [classDialogOpen, setClassDialogOpen] = useState(false);
  const [sensitiveDialogOpen, setSensitiveDialogOpen] = useState(false);
  const [consentDefDialogOpen, setConsentDefDialogOpen] = useState(false);
  const [consentActionMode, setConsentActionMode] = useState<'grant' | 'withdraw' | null>(null);
  const [holdDialogOpen, setHoldDialogOpen] = useState(false);
  const [releaseTarget, setReleaseTarget] = useState<LegalHoldItem | null>(null);

  const { data: overview, refetch: refetchOverview } = useLiveQuery(
    ['admin', 'governance', 'privacy-overview'],
    () => adminGovernanceApi.getDataGovernanceOverview(),
  );

  const {
    data: classificationsData,
    isFetching: fetchingClass,
    refetch: refetchClass,
  } = useLiveQuery(['admin', 'governance', 'classifications'], () =>
    adminGovernanceApi.listClassifications({ limit: 100 }),
  );

  const {
    data: sensitiveData,
    isFetching: fetchingSensitive,
    refetch: refetchSensitive,
  } = useLiveQuery(['admin', 'governance', 'sensitive-fields'], () =>
    adminGovernanceApi.listSensitiveFields({ limit: 100 }),
  );

  const {
    data: consentDefsData,
    isFetching: fetchingConsentDefs,
    refetch: refetchConsentDefs,
  } = useLiveQuery(['admin', 'governance', 'consent-definitions'], () =>
    adminGovernanceApi.listConsentDefinitions({ limit: 100 }),
  );

  const {
    data: consentRecordsData,
    isFetching: fetchingConsentRecords,
    refetch: refetchConsentRecords,
  } = useLiveQuery(['admin', 'governance', 'consent-records'], () =>
    adminGovernanceApi.listConsentRecords({ limit: 100 }),
  );

  const {
    data: holdsData,
    isFetching: fetchingHolds,
    refetch: refetchHolds,
  } = useLiveQuery(['admin', 'governance', 'legal-holds'], () =>
    adminGovernanceApi.listLegalHolds({ limit: 100 }),
  );

  const classifications = useMemo(() => classificationsData ?? [], [classificationsData]);
  const sensitiveFields = useMemo(() => sensitiveData ?? [], [sensitiveData]);
  const consentDefs = useMemo(() => consentDefsData ?? [], [consentDefsData]);
  const consentRecords = useMemo(() => consentRecordsData ?? [], [consentRecordsData]);
  const holds = useMemo(() => holdsData ?? [], [holdsData]);

  const refreshAll = () => {
    void refetchOverview();
    void refetchClass();
    void refetchSensitive();
    void refetchConsentDefs();
    void refetchConsentRecords();
    void refetchHolds();
  };

  const { mutate: runSweep, isPending: sweeping } = useAppMutation({
    mutationFn: (dryRun: boolean) => adminGovernanceApi.runRetentionSweep(dryRun),
    success: false,
    onSuccess: (res) => {
      setLastSweep(res);
      setSweepConfirmOpen(false);
      toast.success(t('admin.governance.privacy.toasts.sweepDone'));
      refreshAll();
    },
  });

  const isBusy =
    fetchingClass ||
    fetchingSensitive ||
    fetchingConsentDefs ||
    fetchingConsentRecords ||
    fetchingHolds;

  return (
    <div className="space-y-4">
      <PrivacySummary
        overview={overview}
        classificationsCount={classifications.length}
        sensitiveFieldsCount={sensitiveFields.length}
        consentDefsCount={consentDefs.length}
      />

      {/* Controls Strip */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-bento border border-border bg-panel p-3.5 shadow-sm">
        <div className="inline-flex flex-wrap rounded-lg border border-border bg-surface-subtle p-0.5 text-xs">
          {(['classifications', 'sensitiveFields', 'consents', 'legalHolds'] as const).map(
            (view) => (
              <button
                key={view}
                type="button"
                onClick={() => setSubView(view)}
                className={`rounded-md px-3 py-1.5 font-medium transition-colors ${
                  subView === view ? 'bg-panel text-fg shadow-xs' : 'text-muted hover:text-fg'
                }`}
              >
                {t(`admin.governance.privacy.views.${view}`)}
              </button>
            ),
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {canManage && (
            <>
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={sweeping}
                onClick={() => runSweep(true)}
                className="h-8 gap-1.5 text-xs"
              >
                <Play className="size-3.5" />
                <span>{t('admin.governance.privacy.actions.dryRunSweep')}</span>
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={sweeping}
                onClick={() => setSweepConfirmOpen(true)}
                className="h-8 gap-1.5 text-xs"
              >
                <ShieldAlert className="size-3.5" />
                <span>{t('admin.governance.privacy.actions.executeSweep')}</span>
              </Button>
            </>
          )}

          {subView === 'classifications' && canManage && (
            <Button
              type="button"
              size="sm"
              onClick={() => setClassDialogOpen(true)}
              className="h-8 gap-1.5 text-xs"
            >
              <Plus className="size-3.5" />
              <span>{t('admin.governance.privacy.actions.upsertClassification')}</span>
            </Button>
          )}
          {subView === 'sensitiveFields' && canManage && (
            <Button
              type="button"
              size="sm"
              onClick={() => setSensitiveDialogOpen(true)}
              className="h-8 gap-1.5 text-xs"
            >
              <Plus className="size-3.5" />
              <span>{t('admin.governance.privacy.actions.upsertSensitiveField')}</span>
            </Button>
          )}
          {subView === 'consents' && canConsentManage && (
            <>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setConsentActionMode('grant')}
                className="h-8 text-xs"
              >
                {t('admin.governance.privacy.actions.grantConsent')}
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setConsentActionMode('withdraw')}
                className="h-8 text-xs"
              >
                {t('admin.governance.privacy.actions.withdrawConsent')}
              </Button>
              <Button
                type="button"
                size="sm"
                onClick={() => setConsentDefDialogOpen(true)}
                className="h-8 gap-1.5 text-xs"
              >
                <Plus className="size-3.5" />
                <span>{t('admin.governance.privacy.actions.upsertConsentDef')}</span>
              </Button>
            </>
          )}
          {subView === 'legalHolds' && canHoldManage && (
            <Button
              type="button"
              size="sm"
              onClick={() => setHoldDialogOpen(true)}
              className="h-8 gap-1.5 text-xs"
            >
              <Plus className="size-3.5" />
              <span>{t('admin.governance.privacy.actions.createLegalHold')}</span>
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

      {lastSweep && <RetentionSweepBanner lastSweep={lastSweep} />}

      {subView === 'classifications' && <ClassificationsView classifications={classifications} />}
      {subView === 'sensitiveFields' && <SensitiveFieldsView sensitiveFields={sensitiveFields} />}
      {subView === 'consents' && (
        <div className="space-y-4">
          <ConsentDefinitionsView consentDefs={consentDefs} />
          {consentRecords.length > 0 && <ConsentRecordsView consentRecords={consentRecords} />}
        </div>
      )}
      {subView === 'legalHolds' && (
        <LegalHoldsView holds={holds} canHoldManage={canHoldManage} onRelease={setReleaseTarget} />
      )}

      <ConfirmDialog
        open={sweepConfirmOpen}
        onOpenChange={setSweepConfirmOpen}
        title={t('admin.governance.privacy.confirmSweepTitle')}
        description={t('admin.governance.privacy.confirmSweepDesc')}
        confirmLabel={t('admin.governance.common.confirm')}
        tone="danger"
        onConfirm={() => runSweep(false)}
      />

      <ClassificationDialog
        open={classDialogOpen}
        onOpenChange={setClassDialogOpen}
        onSaved={refreshAll}
      />
      <SensitiveFieldDialog
        open={sensitiveDialogOpen}
        onOpenChange={setSensitiveDialogOpen}
        onSaved={refreshAll}
      />
      <ConsentDefinitionDialog
        open={consentDefDialogOpen}
        onOpenChange={setConsentDefDialogOpen}
        onSaved={refreshAll}
      />
      <ConsentActionDialog
        mode={consentActionMode}
        onClose={() => setConsentActionMode(null)}
        onSaved={refreshAll}
      />
      <LegalHoldDialog
        open={holdDialogOpen}
        onOpenChange={setHoldDialogOpen}
        onSaved={refreshAll}
      />
      <ReleaseHoldDialog
        target={releaseTarget}
        onClose={() => setReleaseTarget(null)}
        onSaved={refreshAll}
      />
    </div>
  );
};

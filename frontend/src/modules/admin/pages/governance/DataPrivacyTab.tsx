import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Database,
  EyeOff,
  FileLock2,
  Play,
  Plus,
  RefreshCw,
  ShieldAlert,
  Unlock,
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
  Switch,
  Textarea,
} from '@core/ui/primitives';
import { useAdminAuth } from '../../context/admin-auth-context';
import {
  adminGovernanceApi,
  type DataClassificationLevel,
  type LegalHoldItem,
  type LegalHoldScopeType,
  type RetentionAction,
  type RetentionSweepResult,
  type SensitiveMaskStrategy,
} from '../../services/admin-governance.api';
import {
  classificationTone,
  legalHoldStatusTone,
  translateEnumLabel,
} from './governance-helpers';
import { GovernanceEmptyCard, GovernanceKpiCard } from './governance-ui';

type PrivacySubView = 'classifications' | 'sensitiveFields' | 'consents' | 'legalHolds';

const CLASSIFICATION_LEVELS: readonly DataClassificationLevel[] = [
  'PUBLIC',
  'INTERNAL',
  'CONFIDENTIAL',
  'RESTRICTED',
];

const RETENTION_ACTIONS: readonly RetentionAction[] = [
  'PURGE',
  'ANONYMIZE',
  'ARCHIVE',
  'RETAIN_LEGAL',
];

const MASK_STRATEGIES: readonly SensitiveMaskStrategy[] = [
  'FULL',
  'PARTIAL',
  'EMAIL',
  'PHONE',
  'HASH',
];

const HOLD_SCOPES: readonly LegalHoldScopeType[] = ['USER', 'DATA_TYPE', 'RESOURCE'];

export const DataPrivacyTab: React.FC = () => {
  const { t, locale } = useLocale();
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

  // Classification form state
  const [dataTypeCode, setDataTypeCode] = useState('');
  const [classDisplayName, setClassDisplayName] = useState('');
  const [classModule, setClassModule] = useState('');
  const [classLevel, setClassLevel] = useState<DataClassificationLevel>('CONFIDENTIAL');
  const [containsPii, setContainsPii] = useState(true);
  const [retentionDays, setRetentionDays] = useState('365');
  const [retentionAction, setRetentionAction] = useState<RetentionAction>('ANONYMIZE');
  const [legalBasis, setLegalBasis] = useState('');

  // Sensitive field form state
  const [resourceType, setResourceType] = useState('');
  const [fieldPath, setFieldPath] = useState('');
  const [fieldDisplayName, setFieldDisplayName] = useState('');
  const [fieldLevel, setFieldLevel] = useState<DataClassificationLevel>('CONFIDENTIAL');
  const [maskStrategy, setMaskStrategy] = useState<SensitiveMaskStrategy>('PARTIAL');
  const [redactInLog, setRedactInLog] = useState(true);
  const [maskInExport, setMaskInExport] = useState(true);
  const [requiredPerm, setRequiredPerm] = useState('');

  // Consent definition & record state
  const [purposeCode, setPurposeCode] = useState('');
  const [policyVersion, setPolicyVersion] = useState('v1.0');
  const [consentTitle, setConsentTitle] = useState('');
  const [consentDesc, setConsentDesc] = useState('');
  const [consentLevel, setConsentLevel] = useState<DataClassificationLevel>('INTERNAL');
  const [isMandatory, setIsMandatory] = useState(false);
  const [validityDays, setValidityDays] = useState('');
  const [consentActionUserId, setConsentActionUserId] = useState('');
  const [consentActionPurpose, setConsentActionPurpose] = useState('');
  const [consentWithdrawReason, setConsentWithdrawReason] = useState('');

  // Legal hold form state
  const [holdTitle, setHoldTitle] = useState('');
  const [caseRef, setCaseRef] = useState('');
  const [holdReason, setHoldReason] = useState('');
  const [holdScope, setHoldScope] = useState<LegalHoldScopeType>('USER');
  const [holdUserId, setHoldUserId] = useState('');
  const [holdDataType, setHoldDataType] = useState('');
  const [holdResourceType, setHoldResourceType] = useState('');
  const [holdResourceId, setHoldResourceId] = useState('');
  const [releaseReason, setReleaseReason] = useState('');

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

  const { mutate: saveClassification, isPending: savingClass } = useAppMutation({
    mutationFn: () =>
      adminGovernanceApi.upsertClassification({
        dataTypeCode: dataTypeCode.trim(),
        displayName: classDisplayName.trim(),
        moduleName: classModule.trim(),
        classificationLevel: classLevel,
        containsPii,
        retentionDays: Number(retentionDays) || 365,
        retentionAction,
        legalBasis: legalBasis.trim() || null,
      }),
    success: false,
    onSuccess: () => {
      toast.success(t('admin.governance.privacy.toasts.classificationSaved'));
      setClassDialogOpen(false);
      setDataTypeCode('');
      setClassDisplayName('');
      setClassModule('');
      setLegalBasis('');
      refreshAll();
    },
  });

  const { mutate: saveSensitiveField, isPending: savingSensitive } = useAppMutation({
    mutationFn: () =>
      adminGovernanceApi.upsertSensitiveField({
        resourceType: resourceType.trim(),
        fieldPath: fieldPath.trim(),
        displayName: fieldDisplayName.trim(),
        classificationLevel: fieldLevel,
        maskStrategy,
        redactInLog,
        maskInExport,
        requiredPermission: requiredPerm.trim() || null,
      }),
    success: false,
    onSuccess: () => {
      toast.success(t('admin.governance.privacy.toasts.sensitiveSaved'));
      setSensitiveDialogOpen(false);
      setResourceType('');
      setFieldPath('');
      setFieldDisplayName('');
      setRequiredPerm('');
      refreshAll();
    },
  });

  const { mutate: saveConsentDef, isPending: savingConsentDef } = useAppMutation({
    mutationFn: () =>
      adminGovernanceApi.upsertConsentDefinition({
        purposeCode: purposeCode.trim(),
        policyVersion: policyVersion.trim(),
        title: consentTitle.trim(),
        description: consentDesc.trim(),
        classificationLevel: consentLevel,
        isMandatory,
        validityDays: validityDays.trim() ? Number(validityDays) : null,
      }),
    success: false,
    onSuccess: () => {
      toast.success(t('admin.governance.privacy.toasts.consentDefSaved'));
      setConsentDefDialogOpen(false);
      setPurposeCode('');
      setConsentTitle('');
      setConsentDesc('');
      setValidityDays('');
      refreshAll();
    },
  });

  const { mutate: submitConsentAction, isPending: submittingConsent } = useAppMutation({
    mutationFn: () => {
      const uid = consentActionUserId.trim() ? Number(consentActionUserId) : undefined;
      if (consentActionMode === 'withdraw') {
        return adminGovernanceApi.withdrawConsent({
          userId: uid,
          purposeCode: consentActionPurpose.trim(),
          reason: consentWithdrawReason.trim() || undefined,
        });
      }
      return adminGovernanceApi.grantConsent({
        userId: uid,
        purposeCode: consentActionPurpose.trim(),
      });
    },
    success: false,
    onSuccess: () => {
      toast.success(
        consentActionMode === 'withdraw'
          ? t('admin.governance.privacy.toasts.consentWithdrawn')
          : t('admin.governance.privacy.toasts.consentGranted'),
      );
      setConsentActionMode(null);
      setConsentActionPurpose('');
      setConsentWithdrawReason('');
      refreshAll();
    },
  });

  const { mutate: saveLegalHold, isPending: savingHold } = useAppMutation({
    mutationFn: () =>
      adminGovernanceApi.createLegalHold({
        title: holdTitle.trim(),
        caseReference: caseRef.trim() || null,
        reason: holdReason.trim(),
        scopeType: holdScope,
        targetUserId: holdScope === 'USER' && holdUserId.trim() ? Number(holdUserId) : null,
        dataTypeCode: holdScope === 'DATA_TYPE' ? holdDataType.trim() || null : null,
        resourceType: holdScope === 'RESOURCE' ? holdResourceType.trim() || null : null,
        resourceId: holdScope === 'RESOURCE' ? holdResourceId.trim() || null : null,
      }),
    success: false,
    onSuccess: () => {
      toast.success(t('admin.governance.privacy.toasts.holdCreated'));
      setHoldDialogOpen(false);
      setHoldTitle('');
      setCaseRef('');
      setHoldReason('');
      setHoldUserId('');
      setHoldDataType('');
      setHoldResourceType('');
      setHoldResourceId('');
      refreshAll();
    },
  });

  const { mutate: confirmReleaseHold, isPending: releasingHold } = useAppMutation({
    mutationFn: () =>
      adminGovernanceApi.releaseLegalHold(releaseTarget?.id ?? 0, releaseReason.trim()),
    success: false,
    onSuccess: () => {
      toast.success(t('admin.governance.privacy.toasts.holdReleased'));
      setReleaseTarget(null);
      setReleaseReason('');
      refreshAll();
    },
  });

  const isBusy =
    fetchingClass || fetchingSensitive || fetchingConsentDefs || fetchingConsentRecords || fetchingHolds;

  return (
    <div className="space-y-4">
      {/* Bento KPI Strip */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <GovernanceKpiCard
          label={t('admin.governance.privacy.kpi.classifications')}
          value={formatNumber(overview?.counts.classificationsTotal ?? classifications.length, locale)}
          icon={<Database className="size-4" />}
        />
        <GovernanceKpiCard
          label={t('admin.governance.privacy.kpi.sensitiveFields')}
          value={formatNumber(overview?.counts.sensitiveFieldsTotal ?? sensitiveFields.length, locale)}
          sub={t('admin.governance.privacy.kpi.sensitiveMeta', {
            logCount: overview?.counts.logRedactedFieldsCount ?? 0,
            exportCount: overview?.counts.exportMaskedFieldsCount ?? 0,
          })}
          icon={<EyeOff className="size-4" />}
          toneClass="bg-pastel-sky-bg text-pastel-sky-fg"
        />
        <GovernanceKpiCard
          label={t('admin.governance.privacy.kpi.consentPurposes')}
          value={formatNumber(overview?.counts.activeConsentPurposesCount ?? consentDefs.length, locale)}
          icon={<CheckCircle2 className="size-4" />}
          toneClass="bg-pastel-mint-bg text-pastel-mint-fg"
        />
        <GovernanceKpiCard
          label={t('admin.governance.privacy.kpi.legalHolds')}
          value={formatNumber(overview?.counts.activeLegalHoldsCount ?? 0, locale)}
          icon={<FileLock2 className="size-4" />}
          toneClass="bg-pastel-amber-bg text-pastel-amber-fg"
        />
      </div>

      {/* Controls Strip */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-bento border border-border bg-panel p-3.5 shadow-sm">
        <div className="inline-flex flex-wrap rounded-lg border border-border bg-surface-subtle p-0.5 text-xs">
          {(['classifications', 'sensitiveFields', 'consents', 'legalHolds'] as const).map((view) => (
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
          ))}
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

      {/* Retention Sweep Banner */}
      {lastSweep && (
        <div className="space-y-2 rounded-xl border border-border bg-surface-subtle p-3 text-xs">
          <div className="font-medium text-fg">
            {t('admin.governance.privacy.sweepSummary', {
              mode: lastSweep.dryRun
                ? t('admin.governance.privacy.sweepModeDry')
                : t('admin.governance.privacy.sweepModeReal'),
              policies: lastSweep.evaluatedPolicies,
              time: formatDateTime(lastSweep.executedAt, locale),
            })}
          </div>
          {lastSweep.results.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {lastSweep.results.map((r) => (
                <Badge key={r.dataTypeCode} tone="info" variant="outline">
                  {t('admin.governance.privacy.sweepRowMeta', {
                    code: r.dataTypeCode,
                    scanned: r.scannedCount,
                    affected: r.affectedCount,
                    skipped: r.skippedLegalHoldCount,
                  })}
                </Badge>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Sub-view 1: Classifications & Retention */}
      {subView === 'classifications' && (
        <div className="overflow-x-auto rounded-bento border border-border bg-panel shadow-sm">
          {classifications.length === 0 ? (
            <GovernanceEmptyCard
              icon={<Database className="size-5" />}
              title={t('admin.governance.privacy.emptyTitle')}
              description={t('admin.governance.privacy.emptyDesc')}
            />
          ) : (
            <table className="w-full table-fixed text-xs">
              <colgroup>
                <col className="w-[20%]" />
                <col className="w-[23%]" />
                <col className="w-[14%]" />
                <col className="w-[9%]" />
                <col className="w-[18%]" />
                <col className="w-[16%]" />
              </colgroup>
              <thead>
                <tr className="border-b border-border bg-surface-subtle text-left text-muted">
                  <th className="whitespace-nowrap px-3 py-2.5 font-medium">
                    {t('admin.governance.privacy.classificationsTable.code')}
                  </th>
                  <th className="whitespace-nowrap px-3 py-2.5 font-medium">
                    {t('admin.governance.privacy.classificationsTable.nameModule')}
                  </th>
                  <th className="whitespace-nowrap px-3 py-2.5 font-medium">
                    {t('admin.governance.privacy.classificationsTable.level')}
                  </th>
                  <th className="whitespace-nowrap px-3 py-2.5 font-medium">
                    {t('admin.governance.privacy.classificationsTable.pii')}
                  </th>
                  <th className="whitespace-nowrap px-3 py-2.5 font-medium">
                    {t('admin.governance.privacy.classificationsTable.retention')}
                  </th>
                  <th className="whitespace-nowrap px-3 py-2.5 font-medium">
                    {t('admin.governance.privacy.classificationsTable.legalBasis')}
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {classifications.map((c) => (
                  <tr key={c.id} className="hover:bg-surface-subtle/60">
                    <td className="overflow-hidden px-3 py-2.5">
                      <span className="block truncate font-mono font-medium text-fg">
                        {c.dataTypeCode}
                      </span>
                    </td>
                    <td className="overflow-hidden px-3 py-2.5">
                      <span className="block truncate font-medium text-fg">{c.displayName}</span>
                      <span className="block truncate font-mono text-[11px] text-muted">
                        {c.moduleName}
                      </span>
                    </td>
                    <td className="overflow-hidden px-3 py-2.5">
                      <Badge tone={classificationTone(c.classificationLevel)} variant="soft">
                        {translateEnumLabel(t, 'classifications', c.classificationLevel)}
                      </Badge>
                    </td>
                    <td className="overflow-hidden px-3 py-2.5">
                      <Badge tone={c.containsPii ? 'warn' : 'unknown'} variant="outline">
                        {c.containsPii
                          ? t('admin.governance.common.yes')
                          : t('admin.governance.common.no')}
                      </Badge>
                    </td>
                    <td className="overflow-hidden px-3 py-2.5">
                      <span className="block truncate text-fg">
                        {t('admin.governance.common.daysCount', { count: c.retentionDays })}
                      </span>
                      <span className="block truncate text-[11px] text-muted">
                        {translateEnumLabel(t, 'retentionActions', c.retentionAction)}
                      </span>
                    </td>
                    <td className="overflow-hidden px-3 py-2.5">
                      <span className="block truncate text-muted">
                        {c.legalBasis ?? t('admin.governance.common.none')}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      )}

      {/* Sub-view 2: Sensitive Fields */}
      {subView === 'sensitiveFields' && (
        <div className="overflow-x-auto rounded-bento border border-border bg-panel shadow-sm">
          {sensitiveFields.length === 0 ? (
            <GovernanceEmptyCard
              icon={<EyeOff className="size-5" />}
              title={t('admin.governance.privacy.emptyTitle')}
              description={t('admin.governance.privacy.emptyDesc')}
            />
          ) : (
            <table className="w-full table-fixed text-xs">
              <colgroup>
                <col className="w-[24%]" />
                <col className="w-[18%]" />
                <col className="w-[14%]" />
                <col className="w-[14%]" />
                <col className="w-[14%]" />
                <col className="w-[16%]" />
              </colgroup>
              <thead>
                <tr className="border-b border-border bg-surface-subtle text-left text-muted">
                  <th className="whitespace-nowrap px-3 py-2.5 font-medium">
                    {t('admin.governance.privacy.sensitiveTable.resourceField')}
                  </th>
                  <th className="whitespace-nowrap px-3 py-2.5 font-medium">
                    {t('admin.governance.privacy.sensitiveTable.name')}
                  </th>
                  <th className="whitespace-nowrap px-3 py-2.5 font-medium">
                    {t('admin.governance.privacy.sensitiveTable.level')}
                  </th>
                  <th className="whitespace-nowrap px-3 py-2.5 font-medium">
                    {t('admin.governance.privacy.sensitiveTable.strategy')}
                  </th>
                  <th className="whitespace-nowrap px-3 py-2.5 font-medium">
                    {t('admin.governance.privacy.sensitiveTable.flags')}
                  </th>
                  <th className="whitespace-nowrap px-3 py-2.5 font-medium">
                    {t('admin.governance.privacy.sensitiveTable.permission')}
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {sensitiveFields.map((sf) => (
                  <tr key={sf.id} className="hover:bg-surface-subtle/60">
                    <td className="overflow-hidden px-3 py-2.5">
                      <span className="block truncate font-mono font-medium text-fg">
                        {`${sf.resourceType}.${sf.fieldPath}`}
                      </span>
                    </td>
                    <td className="overflow-hidden px-3 py-2.5">
                      <span className="block truncate text-fg">{sf.displayName}</span>
                    </td>
                    <td className="overflow-hidden px-3 py-2.5">
                      <Badge tone={classificationTone(sf.classificationLevel)} variant="soft">
                        {translateEnumLabel(t, 'classifications', sf.classificationLevel)}
                      </Badge>
                    </td>
                    <td className="overflow-hidden px-3 py-2.5">
                      <span className="block truncate text-fg">
                        {translateEnumLabel(t, 'maskStrategies', sf.maskStrategy)}
                      </span>
                    </td>
                    <td className="overflow-hidden px-3 py-2.5">
                      <span className="block truncate font-mono text-[11px] text-fg">
                        {`${sf.redactInLog ? t('admin.governance.common.yes') : t('admin.governance.common.no')} / ${
                          sf.maskInExport ? t('admin.governance.common.yes') : t('admin.governance.common.no')
                        }`}
                      </span>
                    </td>
                    <td className="overflow-hidden px-3 py-2.5">
                      <span className="block truncate font-mono text-muted">
                        {sf.requiredPermission ?? t('admin.governance.common.none')}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      )}

      {/* Sub-view 3: Consents (Definitions & User Records) */}
      {subView === 'consents' && (
        <div className="space-y-4">
          <div className="overflow-x-auto rounded-bento border border-border bg-panel shadow-sm">
            {consentDefs.length === 0 ? (
              <GovernanceEmptyCard
                icon={<CheckCircle2 className="size-5" />}
                title={t('admin.governance.privacy.emptyTitle')}
                description={t('admin.governance.privacy.emptyDesc')}
              />
            ) : (
              <table className="w-full table-fixed text-xs">
                <colgroup>
                  <col className="w-[24%]" />
                  <col className="w-[30%]" />
                  <col className="w-[16%]" />
                  <col className="w-[14%]" />
                  <col className="w-[16%]" />
                </colgroup>
                <thead>
                  <tr className="border-b border-border bg-surface-subtle text-left text-muted">
                    <th className="whitespace-nowrap px-3 py-2.5 font-medium">
                      {t('admin.governance.privacy.consentsTable.purposeVersion')}
                    </th>
                    <th className="whitespace-nowrap px-3 py-2.5 font-medium">
                      {t('admin.governance.privacy.consentsTable.title')}
                    </th>
                    <th className="whitespace-nowrap px-3 py-2.5 font-medium">
                      {t('admin.governance.privacy.consentsTable.level')}
                    </th>
                    <th className="whitespace-nowrap px-3 py-2.5 font-medium">
                      {t('admin.governance.privacy.consentsTable.mandatory')}
                    </th>
                    <th className="whitespace-nowrap px-3 py-2.5 font-medium">
                      {t('admin.governance.privacy.consentsTable.validity')}
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {consentDefs.map((cd) => (
                    <tr key={cd.id} className="hover:bg-surface-subtle/60">
                      <td className="overflow-hidden px-3 py-2.5">
                        <span className="block truncate font-mono font-medium text-fg">
                          {cd.purposeCode}
                        </span>
                        <span className="block truncate text-[11px] text-muted">
                          {cd.policyVersion}
                        </span>
                      </td>
                      <td className="overflow-hidden px-3 py-2.5">
                        <span className="block truncate font-medium text-fg">{cd.title}</span>
                      </td>
                      <td className="overflow-hidden px-3 py-2.5">
                        <Badge tone={classificationTone(cd.classificationLevel)} variant="soft">
                          {translateEnumLabel(t, 'classifications', cd.classificationLevel)}
                        </Badge>
                      </td>
                      <td className="overflow-hidden px-3 py-2.5">
                        <Badge tone={cd.isMandatory ? 'warn' : 'unknown'} variant="outline">
                          {cd.isMandatory
                            ? t('admin.governance.common.yes')
                            : t('admin.governance.common.no')}
                        </Badge>
                      </td>
                      <td className="overflow-hidden px-3 py-2.5 text-muted">
                        <span className="block truncate">
                          {cd.validityDays
                            ? t('admin.governance.common.daysCount', { count: cd.validityDays })
                            : t('admin.governance.common.none')}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>

          {consentRecords.length > 0 && (
            <div className="overflow-x-auto rounded-bento border border-border bg-panel shadow-sm">
              <table className="w-full table-fixed text-xs">
                <colgroup>
                  <col className="w-[14%]" />
                  <col className="w-[28%]" />
                  <col className="w-[18%]" />
                  <col className="w-[20%]" />
                  <col className="w-[20%]" />
                </colgroup>
                <thead>
                  <tr className="border-b border-border bg-surface-subtle text-left text-muted">
                    <th className="whitespace-nowrap px-3 py-2.5 font-medium">
                      {t('admin.governance.privacy.consentsTable.user')}
                    </th>
                    <th className="whitespace-nowrap px-3 py-2.5 font-medium">
                      {t('admin.governance.privacy.consentsTable.purposeVersion')}
                    </th>
                    <th className="whitespace-nowrap px-3 py-2.5 font-medium">
                      {t('admin.governance.privacy.consentsTable.status')}
                    </th>
                    <th className="whitespace-nowrap px-3 py-2.5 font-medium">
                      {t('admin.governance.privacy.consentsTable.grantedAt')}
                    </th>
                    <th className="whitespace-nowrap px-3 py-2.5 font-medium">
                      {t('admin.governance.privacy.consentsTable.validity')}
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {consentRecords.map((rec) => (
                    <tr key={rec.id} className="hover:bg-surface-subtle/60">
                      <td className="overflow-hidden px-3 py-2.5 font-mono text-fg">
                        {`#${rec.userId}`}
                      </td>
                      <td className="overflow-hidden px-3 py-2.5">
                        <span className="block truncate font-mono text-fg">
                          {`${rec.purposeCode} (${rec.policyVersion})`}
                        </span>
                      </td>
                      <td className="overflow-hidden px-3 py-2.5">
                        <Badge
                          tone={
                            rec.consentStatus === 'GRANTED'
                              ? 'ok'
                              : rec.consentStatus === 'WITHDRAWN'
                                ? 'crit'
                                : 'warn'
                          }
                          variant="soft"
                        >
                          {translateEnumLabel(t, 'consentStatuses', rec.consentStatus)}
                        </Badge>
                      </td>
                      <td className="overflow-hidden px-3 py-2.5 text-muted">
                        <span className="block truncate">{formatDateTime(rec.grantedAt, locale)}</span>
                      </td>
                      <td className="overflow-hidden px-3 py-2.5 text-muted">
                        <span className="block truncate">
                          {rec.expiresAt
                            ? formatDateTime(rec.expiresAt, locale)
                            : t('admin.governance.common.none')}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* Sub-view 4: Legal Holds */}
      {subView === 'legalHolds' && (
        <div className="overflow-x-auto rounded-bento border border-border bg-panel shadow-sm">
          {holds.length === 0 ? (
            <GovernanceEmptyCard
              icon={<FileLock2 className="size-5" />}
              title={t('admin.governance.privacy.emptyTitle')}
              description={t('admin.governance.privacy.emptyDesc')}
            />
          ) : (
            <table className="w-full table-fixed text-xs">
              <colgroup>
                <col className="w-[26%]" />
                <col className="w-[14%]" />
                <col className="w-[20%]" />
                <col className="w-[14%]" />
                <col className="w-[16%]" />
                <col className="w-[10%]" />
              </colgroup>
              <thead>
                <tr className="border-b border-border bg-surface-subtle text-left text-muted">
                  <th className="whitespace-nowrap px-3 py-2.5 font-medium">
                    {t('admin.governance.privacy.holdsTable.codeTitle')}
                  </th>
                  <th className="whitespace-nowrap px-3 py-2.5 font-medium">
                    {t('admin.governance.privacy.holdsTable.scope')}
                  </th>
                  <th className="whitespace-nowrap px-3 py-2.5 font-medium">
                    {t('admin.governance.privacy.holdsTable.target')}
                  </th>
                  <th className="whitespace-nowrap px-3 py-2.5 font-medium">
                    {t('admin.governance.privacy.holdsTable.status')}
                  </th>
                  <th className="whitespace-nowrap px-3 py-2.5 font-medium">
                    {t('admin.governance.privacy.holdsTable.period')}
                  </th>
                  <th className="whitespace-nowrap px-3 py-2.5 text-right font-medium">
                    {t('admin.governance.common.actions')}
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {holds.map((h) => (
                  <tr key={h.id} className="hover:bg-surface-subtle/60">
                    <td className="overflow-hidden px-3 py-2.5">
                      <span className="block truncate font-medium text-fg">{h.title}</span>
                      <span className="block truncate font-mono text-[11px] text-muted">
                        {h.holdCode}
                      </span>
                    </td>
                    <td className="overflow-hidden px-3 py-2.5">
                      <Badge tone="info" variant="outline">
                        {translateEnumLabel(t, 'holdScopes', h.scopeType)}
                      </Badge>
                    </td>
                    <td className="overflow-hidden px-3 py-2.5">
                      <span className="block truncate font-mono text-fg">
                        {h.targetUserId
                          ? `User #${h.targetUserId}`
                          : h.dataTypeCode ||
                            (h.resourceType ? `${h.resourceType}:${h.resourceId ?? ''}` : '') ||
                            t('admin.governance.common.none')}
                      </span>
                    </td>
                    <td className="overflow-hidden px-3 py-2.5">
                      <Badge
                        tone={legalHoldStatusTone(h.holdStatus, h.holdStatusName)}
                        variant="soft"
                      >
                        {translateEnumLabel(t, 'holdStatuses', h.holdStatusName)}
                      </Badge>
                    </td>
                    <td className="overflow-hidden px-3 py-2.5 text-muted">
                      <span className="block truncate">{formatDateTime(h.startsAt, locale)}</span>
                    </td>
                    <td className="px-3 py-2.5 text-right">
                      {canHoldManage && h.holdStatus === 1 && (
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          onClick={() => setReleaseTarget(h)}
                          className="h-7 gap-1 px-2 text-xs text-primary"
                        >
                          <Unlock className="size-3.5" />
                          <span>{t('admin.governance.privacy.actions.releaseHold')}</span>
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

      {/* Confirm Real Retention Sweep */}
      <ConfirmDialog
        open={sweepConfirmOpen}
        onOpenChange={setSweepConfirmOpen}
        title={t('admin.governance.privacy.confirmSweepTitle')}
        description={t('admin.governance.privacy.confirmSweepDesc')}
        confirmLabel={t('admin.governance.common.confirm')}
        tone="danger"
        onConfirm={() => runSweep(false)}
      />

      {/* Upsert Classification Dialog */}
      <Dialog open={classDialogOpen} onOpenChange={setClassDialogOpen}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>{t('admin.governance.privacy.dialogs.classificationTitle')}</DialogTitle>
          </DialogHeader>
          <DialogBody className="space-y-3 text-xs">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <Input
                value={dataTypeCode}
                onChange={(e) => setDataTypeCode(e.target.value)}
                placeholder={t('admin.governance.privacy.dialogs.dataTypeCode')}
              />
              <Input
                value={classModule}
                onChange={(e) => setClassModule(e.target.value)}
                placeholder={t('admin.governance.privacy.dialogs.moduleName')}
              />
            </div>
            <Input
              value={classDisplayName}
              onChange={(e) => setClassDisplayName(e.target.value)}
              placeholder={t('admin.governance.privacy.dialogs.displayName')}
            />
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <Select
                value={classLevel}
                onValueChange={(v) => setClassLevel(v as DataClassificationLevel)}
              >
                <SelectTrigger className="h-9 text-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {CLASSIFICATION_LEVELS.map((lvl) => (
                    <SelectItem key={lvl} value={lvl}>
                      {translateEnumLabel(t, 'classifications', lvl)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Input
                type="number"
                value={retentionDays}
                onChange={(e) => setRetentionDays(e.target.value)}
                placeholder={t('admin.governance.privacy.dialogs.retentionDays')}
              />
              <Select
                value={retentionAction}
                onValueChange={(v) => setRetentionAction(v as RetentionAction)}
              >
                <SelectTrigger className="h-9 text-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {RETENTION_ACTIONS.map((act) => (
                    <SelectItem key={act} value={act}>
                      {translateEnumLabel(t, 'retentionActions', act)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <Input
              value={legalBasis}
              onChange={(e) => setLegalBasis(e.target.value)}
              placeholder={t('admin.governance.privacy.dialogs.legalBasis')}
            />
            <label className="flex cursor-pointer items-center gap-2 text-xs text-fg">
              <Switch checked={containsPii} onCheckedChange={setContainsPii} />
              <span>{t('admin.governance.privacy.dialogs.containsPii')}</span>
            </label>
          </DialogBody>
          <DialogFooter>
            <Button variant="outline" onClick={() => setClassDialogOpen(false)}>
              {t('admin.governance.common.cancel')}
            </Button>
            <Button
              disabled={savingClass || !dataTypeCode.trim() || !classDisplayName.trim() || !classModule.trim()}
              onClick={() => saveClassification()}
            >
              {t('admin.governance.common.save')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Upsert Sensitive Field Dialog */}
      <Dialog open={sensitiveDialogOpen} onOpenChange={setSensitiveDialogOpen}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>{t('admin.governance.privacy.dialogs.sensitiveTitle')}</DialogTitle>
          </DialogHeader>
          <DialogBody className="space-y-3 text-xs">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <Input
                value={resourceType}
                onChange={(e) => setResourceType(e.target.value)}
                placeholder={t('admin.governance.privacy.dialogs.resourceType')}
              />
              <Input
                value={fieldPath}
                onChange={(e) => setFieldPath(e.target.value)}
                placeholder={t('admin.governance.privacy.dialogs.fieldPath')}
              />
            </div>
            <Input
              value={fieldDisplayName}
              onChange={(e) => setFieldDisplayName(e.target.value)}
              placeholder={t('admin.governance.privacy.dialogs.displayName')}
            />
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <Select
                value={fieldLevel}
                onValueChange={(v) => setFieldLevel(v as DataClassificationLevel)}
              >
                <SelectTrigger className="h-9 text-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {CLASSIFICATION_LEVELS.map((lvl) => (
                    <SelectItem key={lvl} value={lvl}>
                      {translateEnumLabel(t, 'classifications', lvl)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Select
                value={maskStrategy}
                onValueChange={(v) => setMaskStrategy(v as SensitiveMaskStrategy)}
              >
                <SelectTrigger className="h-9 text-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {MASK_STRATEGIES.map((ms) => (
                    <SelectItem key={ms} value={ms}>
                      {translateEnumLabel(t, 'maskStrategies', ms)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <Input
              value={requiredPerm}
              onChange={(e) => setRequiredPerm(e.target.value)}
              placeholder={t('admin.governance.privacy.dialogs.requiredPermission')}
            />
            <div className="flex flex-wrap gap-4">
              <label className="flex cursor-pointer items-center gap-2 text-xs text-fg">
                <Switch checked={redactInLog} onCheckedChange={setRedactInLog} />
                <span>{t('admin.governance.privacy.dialogs.redactInLog')}</span>
              </label>
              <label className="flex cursor-pointer items-center gap-2 text-xs text-fg">
                <Switch checked={maskInExport} onCheckedChange={setMaskInExport} />
                <span>{t('admin.governance.privacy.dialogs.maskInExport')}</span>
              </label>
            </div>
          </DialogBody>
          <DialogFooter>
            <Button variant="outline" onClick={() => setSensitiveDialogOpen(false)}>
              {t('admin.governance.common.cancel')}
            </Button>
            <Button
              disabled={savingSensitive || !resourceType.trim() || !fieldPath.trim() || !fieldDisplayName.trim()}
              onClick={() => saveSensitiveField()}
            >
              {t('admin.governance.common.save')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Upsert Consent Definition Dialog */}
      <Dialog open={consentDefDialogOpen} onOpenChange={setConsentDefDialogOpen}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>{t('admin.governance.privacy.dialogs.consentDefTitle')}</DialogTitle>
          </DialogHeader>
          <DialogBody className="space-y-3 text-xs">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <Input
                value={purposeCode}
                onChange={(e) => setPurposeCode(e.target.value)}
                placeholder={t('admin.governance.privacy.dialogs.purposeCode')}
              />
              <Input
                value={policyVersion}
                onChange={(e) => setPolicyVersion(e.target.value)}
                placeholder={t('admin.governance.privacy.dialogs.policyVersion')}
              />
            </div>
            <Input
              value={consentTitle}
              onChange={(e) => setConsentTitle(e.target.value)}
              placeholder={t('admin.governance.privacy.dialogs.displayName')}
            />
            <Textarea
              rows={2}
              value={consentDesc}
              onChange={(e) => setConsentDesc(e.target.value)}
              placeholder={t('admin.governance.privacy.dialogs.description')}
            />
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <Select
                value={consentLevel}
                onValueChange={(v) => setConsentLevel(v as DataClassificationLevel)}
              >
                <SelectTrigger className="h-9 text-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {CLASSIFICATION_LEVELS.map((lvl) => (
                    <SelectItem key={lvl} value={lvl}>
                      {translateEnumLabel(t, 'classifications', lvl)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Input
                type="number"
                value={validityDays}
                onChange={(e) => setValidityDays(e.target.value)}
                placeholder={t('admin.governance.privacy.dialogs.validityDays')}
              />
            </div>
            <label className="flex cursor-pointer items-center gap-2 text-xs text-fg">
              <Switch checked={isMandatory} onCheckedChange={setIsMandatory} />
              <span>{t('admin.governance.privacy.dialogs.isMandatory')}</span>
            </label>
          </DialogBody>
          <DialogFooter>
            <Button variant="outline" onClick={() => setConsentDefDialogOpen(false)}>
              {t('admin.governance.common.cancel')}
            </Button>
            <Button
              disabled={savingConsentDef || !purposeCode.trim() || !consentTitle.trim() || !consentDesc.trim()}
              onClick={() => saveConsentDef()}
            >
              {t('admin.governance.common.save')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Grant / Withdraw Consent Dialog */}
      <Dialog
        open={consentActionMode !== null}
        onOpenChange={(open) => {
          if (!open) setConsentActionMode(null);
        }}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>
              {consentActionMode === 'withdraw'
                ? t('admin.governance.privacy.dialogs.withdrawTitle')
                : t('admin.governance.privacy.dialogs.grantTitle')}
            </DialogTitle>
          </DialogHeader>
          <DialogBody className="space-y-3 text-xs">
            <Input
              value={consentActionPurpose}
              onChange={(e) => setConsentActionPurpose(e.target.value)}
              placeholder={t('admin.governance.privacy.dialogs.purposeCode')}
            />
            <Input
              type="number"
              value={consentActionUserId}
              onChange={(e) => setConsentActionUserId(e.target.value)}
              placeholder={t('admin.governance.privacy.dialogs.userIdOptional')}
            />
            {consentActionMode === 'withdraw' && (
              <Input
                value={consentWithdrawReason}
                onChange={(e) => setConsentWithdrawReason(e.target.value)}
                placeholder={t('admin.governance.privacy.dialogs.reason')}
              />
            )}
          </DialogBody>
          <DialogFooter>
            <Button variant="outline" onClick={() => setConsentActionMode(null)}>
              {t('admin.governance.common.cancel')}
            </Button>
            <Button
              disabled={submittingConsent || consentActionPurpose.trim().length < 2}
              onClick={() => submitConsentAction()}
            >
              {t('admin.governance.common.confirm')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Create Legal Hold Dialog */}
      <Dialog open={holdDialogOpen} onOpenChange={setHoldDialogOpen}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>{t('admin.governance.privacy.dialogs.legalHoldTitle')}</DialogTitle>
          </DialogHeader>
          <DialogBody className="space-y-3 text-xs">
            <Input
              value={holdTitle}
              onChange={(e) => setHoldTitle(e.target.value)}
              placeholder={t('admin.governance.privacy.dialogs.holdTitle')}
            />
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <Input
                value={caseRef}
                onChange={(e) => setCaseRef(e.target.value)}
                placeholder={t('admin.governance.privacy.dialogs.caseReference')}
              />
              <Select
                value={holdScope}
                onValueChange={(v) => setHoldScope(v as LegalHoldScopeType)}
              >
                <SelectTrigger className="h-9 text-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {HOLD_SCOPES.map((sc) => (
                    <SelectItem key={sc} value={sc}>
                      {translateEnumLabel(t, 'holdScopes', sc)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            {holdScope === 'USER' && (
              <Input
                type="number"
                value={holdUserId}
                onChange={(e) => setHoldUserId(e.target.value)}
                placeholder={t('admin.governance.privacy.dialogs.targetUserId')}
              />
            )}
            {holdScope === 'DATA_TYPE' && (
              <Input
                value={holdDataType}
                onChange={(e) => setHoldDataType(e.target.value)}
                placeholder={t('admin.governance.privacy.dialogs.dataTypeCode')}
              />
            )}
            {holdScope === 'RESOURCE' && (
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <Input
                  value={holdResourceType}
                  onChange={(e) => setHoldResourceType(e.target.value)}
                  placeholder={t('admin.governance.privacy.dialogs.resourceType')}
                />
                <Input
                  value={holdResourceId}
                  onChange={(e) => setHoldResourceId(e.target.value)}
                  placeholder={t('admin.governance.privacy.dialogs.resourceId')}
                />
              </div>
            )}
            <Textarea
              rows={2}
              value={holdReason}
              onChange={(e) => setHoldReason(e.target.value)}
              placeholder={t('admin.governance.privacy.dialogs.reason')}
            />
          </DialogBody>
          <DialogFooter>
            <Button variant="outline" onClick={() => setHoldDialogOpen(false)}>
              {t('admin.governance.common.cancel')}
            </Button>
            <Button
              disabled={savingHold || holdTitle.trim().length < 3 || holdReason.trim().length < 3}
              onClick={() => saveLegalHold()}
            >
              {t('admin.governance.common.create')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Release Legal Hold Dialog */}
      <Dialog
        open={releaseTarget !== null}
        onOpenChange={(open) => {
          if (!open) {
            setReleaseTarget(null);
            setReleaseReason('');
          }
        }}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{t('admin.governance.privacy.dialogs.releaseTitle')}</DialogTitle>
          </DialogHeader>
          <DialogBody className="space-y-3 text-xs">
            <div className="rounded-lg border border-border bg-surface-subtle p-2.5 text-fg">
              {releaseTarget ? `${releaseTarget.holdCode} · ${releaseTarget.title}` : ''}
            </div>
            <Textarea
              rows={2}
              value={releaseReason}
              onChange={(e) => setReleaseReason(e.target.value)}
              placeholder={t('admin.governance.privacy.dialogs.releaseReason')}
            />
          </DialogBody>
          <DialogFooter>
            <Button variant="outline" onClick={() => setReleaseTarget(null)}>
              {t('admin.governance.common.cancel')}
            </Button>
            <Button
              disabled={releasingHold || releaseReason.trim().length < 3}
              onClick={() => confirmReleaseHold()}
            >
              {t('admin.governance.privacy.actions.releaseHold')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
};

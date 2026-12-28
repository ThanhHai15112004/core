import React, { useDeferredValue, useMemo, useState } from 'react';
import { Building2, Compass, History, Pencil, Plus, Search, Trash2 } from 'lucide-react';
import { useAppMutation, useLiveQuery } from '@core/data';
import { useLocale } from '@core/i18n/index';
import { formatDateTime } from '@core/lib/format';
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
  toast,
  Table,
  TableHeader,
  TableBody,
  TableRow,
  TableHead,
  TableCell,
} from '@core/ui/primitives';
import { useAdminAuth } from '../../context/admin-auth-context';
import {
  adminProvidersPaymentsApi,
  type ProviderResolvePreviewResult,
  type ProviderTypeName,
  type ProviderUnitAssignmentItem,
} from '../../services/admin-providers-payments.api';
import { ProvidersPaymentsEmptyCard } from './ProvidersPaymentsEmptyCard';
import {
  ALL_FILTER,
  getHistoryActionLabel,
  getProviderTypeLabel,
  getResolutionSourceLabel,
  HISTORY_ACTIONS,
  PROVIDER_TYPES,
} from './providers-payments-helpers';

const NO_FALLBACK_VAL = '__none__';
const GLOBAL_UNIT_VAL = '__global__';

export const ProviderRoutingHistoryTab: React.FC = () => {
  const { t, locale } = useLocale();
  const { isSuperAdmin, hasPermission } = useAdminAuth();
  const canManage = isSuperAdmin || hasPermission('provider-registry.manage');

  // ── Resolve Preview State ──────────────────────────────────────────
  const [previewType, setPreviewType] = useState<ProviderTypeName>('EMAIL');
  const [previewUnitVal, setPreviewUnitVal] = useState(GLOBAL_UNIT_VAL);
  const [previewResult, setPreviewResult] = useState<ProviderResolvePreviewResult | null>(null);

  // ── Unit Assignment Filters & Dialog ───────────────────────────────
  const [assignmentTypeFilter, setAssignmentTypeFilter] = useState(ALL_FILTER);
  const [assignDialogOpen, setAssignDialogOpen] = useState(false);
  const [assignType, setAssignType] = useState<ProviderTypeName>('EMAIL');
  const [assignUnitId, setAssignUnitId] = useState('');
  const [assignPrimaryId, setAssignPrimaryId] = useState('');
  const [assignFallbackVal, setAssignFallbackVal] = useState(NO_FALLBACK_VAL);
  const [assignEnabled, setAssignEnabled] = useState(true);
  const [assignNotes, setAssignNotes] = useState('');
  const [deleteAssignmentTarget, setDeleteAssignmentTarget] =
    useState<ProviderUnitAssignmentItem | null>(null);

  // ── History Filters ────────────────────────────────────────────────
  const [historySearch, setHistorySearch] = useState('');
  const deferredHistorySearch = useDeferredValue(historySearch);
  const [historyActionFilter, setHistoryActionFilter] = useState(ALL_FILTER);

  const { data: unitsData } = useLiveQuery(['admin', 'providers-payments', 'org-units'], () =>
    adminProvidersPaymentsApi.listOrganizationUnits(),
  );
  const { data: providersData } = useLiveQuery(['admin', 'providers-payments', 'providers'], () =>
    adminProvidersPaymentsApi.listProviders({ limit: 100 }),
  );
  const { data: assignmentsData, refetch: refetchAssignments } = useLiveQuery(
    ['admin', 'providers-payments', 'unit-assignments'],
    () => adminProvidersPaymentsApi.listUnitAssignments({ limit: 100 }),
  );
  const { data: historiesData, refetch: refetchHistories } = useLiveQuery(
    ['admin', 'providers-payments', 'histories'],
    () => adminProvidersPaymentsApi.listHistories({ limit: 100 }),
  );

  const orgUnits = useMemo(() => unitsData ?? [], [unitsData]);
  const providers = useMemo(() => providersData ?? [], [providersData]);
  const assignments = useMemo(() => assignmentsData ?? [], [assignmentsData]);
  const histories = useMemo(() => historiesData ?? [], [historiesData]);

  const unitNameMap = useMemo(() => {
    const map = new Map<number, string>();
    for (const u of orgUnits) {
      map.set(u.id, `${u.name} (${u.code})`);
    }
    return map;
  }, [orgUnits]);

  const providersForAssignType = useMemo(
    () => providers.filter((p) => p.providerType === assignType),
    [providers, assignType],
  );

  const filteredAssignments = useMemo(
    () =>
      assignments.filter((a) =>
        assignmentTypeFilter === ALL_FILTER ? true : a.providerType === assignmentTypeFilter,
      ),
    [assignments, assignmentTypeFilter],
  );

  const filteredHistories = useMemo(() => {
    const q = deferredHistorySearch.trim().toLowerCase();
    return histories.filter((h) => {
      if (historyActionFilter !== ALL_FILTER && h.action !== historyActionFilter) return false;
      if (!q) return true;
      return (
        h.providerCode.toLowerCase().includes(q) ||
        (h.actorIdentifier ?? '').toLowerCase().includes(q) ||
        (h.reason ?? '').toLowerCase().includes(q)
      );
    });
  }, [histories, deferredHistorySearch, historyActionFilter]);

  const { mutate: runPreview, isPending: previewPending } = useAppMutation({
    mutationFn: () =>
      adminProvidersPaymentsApi.resolvePreview({
        providerType: previewType,
        organizationUnitId: previewUnitVal === GLOBAL_UNIT_VAL ? null : Number(previewUnitVal),
      }),
    success: false,
    onSuccess: (res) => {
      setPreviewResult(res);
    },
  });

  const openNewAssignmentDialog = () => {
    const defaultType: ProviderTypeName = 'EMAIL';
    const matchingProviders = providers.filter((p) => p.providerType === defaultType);
    setAssignType(defaultType);
    setAssignUnitId(orgUnits[0] ? String(orgUnits[0].id) : '1');
    setAssignPrimaryId(matchingProviders[0] ? String(matchingProviders[0].id) : '');
    setAssignFallbackVal(NO_FALLBACK_VAL);
    setAssignEnabled(true);
    setAssignNotes('');
    setAssignDialogOpen(true);
  };

  const openEditAssignmentDialog = (row: ProviderUnitAssignmentItem) => {
    setAssignType(row.providerType);
    setAssignUnitId(String(row.organizationUnitId));
    setAssignPrimaryId(String(row.primaryProviderId));
    setAssignFallbackVal(row.fallbackProviderId ? String(row.fallbackProviderId) : NO_FALLBACK_VAL);
    setAssignEnabled(row.isEnabled);
    setAssignNotes(row.notes ?? '');
    setAssignDialogOpen(true);
  };

  const { mutate: saveAssignment, isPending: savingAssignment } = useAppMutation({
    mutationFn: () =>
      adminProvidersPaymentsApi.upsertUnitAssignment({
        providerType: assignType,
        organizationUnitId: Number(assignUnitId),
        primaryProviderId: Number(assignPrimaryId),
        fallbackProviderId:
          assignFallbackVal === NO_FALLBACK_VAL ? null : Number(assignFallbackVal),
        isEnabled: assignEnabled,
        notes: assignNotes.trim() || null,
      }),
    success: false,
    onSuccess: () => {
      toast.success(t('admin.providersPayments.routing.toasts.assigned'));
      setAssignDialogOpen(false);
      void refetchAssignments();
      void refetchHistories();
    },
  });

  const { mutate: deleteAssignment, isPending: deletingAssignment } = useAppMutation({
    mutationFn: (id: number) => adminProvidersPaymentsApi.deleteUnitAssignment(id),
    success: false,
    onSuccess: () => {
      toast.success(t('admin.providersPayments.routing.toasts.unassigned'));
      setDeleteAssignmentTarget(null);
      void refetchAssignments();
      void refetchHistories();
    },
  });

  return (
    <div className="space-y-5">
      {/* Resolve Preview Panel */}
      <div className="rounded-xl border border-border bg-surface p-4 shadow-xs">
        <div className="flex items-center gap-2 text-xs font-semibold text-fg">
          <Compass className="size-4 text-primary" />
          <span>{t('admin.providersPayments.routing.preview.title')}</span>
        </div>

        <div className="mt-3 flex flex-wrap items-center gap-2">
          <Select
            value={previewType}
            onValueChange={(v) => setPreviewType(v as ProviderTypeName)}
          >
            <SelectTrigger className="h-9 w-40 text-xs">
              <SelectValue placeholder={t('admin.providersPayments.routing.preview.providerType')} />
            </SelectTrigger>
            <SelectContent>
              {PROVIDER_TYPES.map((tp) => (
                <SelectItem key={tp} value={tp}>
                  {getProviderTypeLabel(t, tp)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          <Select value={previewUnitVal} onValueChange={setPreviewUnitVal}>
            <SelectTrigger className="h-9 min-w-[240px] text-xs">
              <SelectValue placeholder={t('admin.providersPayments.routing.preview.orgUnit')} />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={GLOBAL_UNIT_VAL}>
                {t('admin.providersPayments.routing.preview.globalDefault')}
              </SelectItem>
              {orgUnits.map((u) => (
                <SelectItem key={u.id} value={String(u.id)}>
                  {u.name} ({u.code})
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          <Button size="sm" disabled={previewPending} onClick={() => runPreview()} className="h-9 text-xs">
            {t('admin.providersPayments.routing.preview.runTest')}
          </Button>
        </div>

        {previewResult && (
          <div className="mt-3 flex flex-wrap items-center gap-2 rounded-lg border border-border bg-surface-subtle px-3 py-2 text-xs">
            <Badge tone={previewResult.resolved ? 'ok' : 'crit'} variant="soft">
              {previewResult.resolved && previewResult.provider
                ? t('admin.providersPayments.routing.preview.resolvedResult', {
                    code: previewResult.provider.providerCode,
                    source: getResolutionSourceLabel(t, previewResult.resolutionSource),
                  })
                : t('admin.providersPayments.routing.preview.noMatch')}
            </Badge>
            {previewResult.usedFallback && (
              <Badge tone="warn" variant="outline">
                {t('admin.providersPayments.routing.preview.fallbackUsed')}
              </Badge>
            )}
            <span className="text-muted">{previewResult.reason}</span>
          </div>
        )}
      </div>

      {/* Unit Assignments */}
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-sm font-semibold text-fg">
            <Building2 className="size-4 text-primary" />
            <span>{t('admin.providersPayments.routing.assignments.title')}</span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Select value={assignmentTypeFilter} onValueChange={setAssignmentTypeFilter}>
              <SelectTrigger className="h-8 w-36 text-xs">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={ALL_FILTER}>{t('admin.providersPayments.common.all')}</SelectItem>
                {PROVIDER_TYPES.map((tp) => (
                  <SelectItem key={tp} value={tp}>
                    {getProviderTypeLabel(t, tp)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            {canManage && (
              <Button size="sm" onClick={openNewAssignmentDialog} className="h-8 gap-1.5 text-xs">
                <Plus className="size-3.5" />
                <span>{t('admin.providersPayments.routing.assignments.addButton')}</span>
              </Button>
            )}
          </div>
        </div>

        {filteredAssignments.length === 0 ? (
          <ProvidersPaymentsEmptyCard
            bordered
            icon={<Building2 className="size-5 text-muted" />}
            title={t('admin.providersPayments.routing.assignments.emptyTitle')}
            description={t('admin.providersPayments.routing.assignments.emptyDesc')}
          />
        ) : (
          <div className="overflow-x-auto rounded-xl border border-border bg-surface shadow-xs">
            <Table className="w-full table-fixed border-collapse text-left text-xs">
              <TableHeader>
                <TableRow className="border-b border-border bg-surface-subtle text-[11px] font-semibold tracking-wider text-muted uppercase">
                  <TableHead className="w-56 px-4 py-2.5 whitespace-nowrap">
                    {t('admin.providersPayments.routing.assignments.unitColumn')}
                  </TableHead>
                  <TableHead className="w-28 px-3 py-2.5 whitespace-nowrap">
                    {t('admin.providersPayments.routing.assignments.typeColumn')}
                  </TableHead>
                  <TableHead className="w-44 px-3 py-2.5 whitespace-nowrap">
                    {t('admin.providersPayments.routing.assignments.primaryColumn')}
                  </TableHead>
                  <TableHead className="w-44 px-3 py-2.5 whitespace-nowrap">
                    {t('admin.providersPayments.routing.assignments.fallbackColumn')}
                  </TableHead>
                  <TableHead className="w-24 px-3 py-2.5 whitespace-nowrap">
                    {t('admin.providersPayments.routing.assignments.enabledColumn')}
                  </TableHead>
                  <TableHead className="w-24 px-4 py-2.5 text-right whitespace-nowrap">
                    {t('admin.providersPayments.common.actions')}
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody className="divide-y divide-border">
                {filteredAssignments.map((row) => (
                  <TableRow key={row.id} className="hover:bg-surface-subtle/60">
                    <TableCell className="overflow-hidden px-4 py-2.5">
                      <div className="truncate font-medium text-fg">
                        {unitNameMap.get(row.organizationUnitId) ?? `#${row.organizationUnitId}`}
                      </div>
                      {row.notes && <div className="truncate text-[11px] text-muted">{row.notes}</div>}
                    </TableCell>
                    <TableCell className="px-3 py-2.5">
                      <Badge tone="info" variant="soft">
                        {getProviderTypeLabel(t, row.providerType)}
                      </Badge>
                    </TableCell>
                    <TableCell className="overflow-hidden px-3 py-2.5">
                      <div className="truncate font-medium text-fg">
                        {row.primaryProviderName ?? `#${row.primaryProviderId}`}
                      </div>
                      <div className="truncate font-mono text-[11px] text-muted">
                        {row.primaryProviderCode ?? t('admin.providersPayments.common.none')}
                      </div>
                    </TableCell>
                    <TableCell className="overflow-hidden px-3 py-2.5">
                      <div className="truncate font-medium text-fg">
                        {row.fallbackProviderName ?? t('admin.providersPayments.common.none')}
                      </div>
                      {row.fallbackProviderCode && (
                        <div className="truncate font-mono text-[11px] text-muted">
                          {row.fallbackProviderCode}
                        </div>
                      )}
                    </TableCell>
                    <TableCell className="px-3 py-2.5">
                      <Badge tone={row.isEnabled ? 'ok' : 'unknown'} variant="soft">
                        {row.isEnabled
                          ? t('admin.providersPayments.common.yes')
                          : t('admin.providersPayments.common.no')}
                      </Badge>
                    </TableCell>
                    <TableCell className="px-4 py-2.5 text-right">
                      {canManage && (
                        <div className="inline-flex items-center justify-end gap-1">
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() => openEditAssignmentDialog(row)}
                            title={t('admin.providersPayments.common.edit')}
                            aria-label={t('admin.providersPayments.common.edit')}
                            className="h-7 w-7 p-0"
                          >
                            <Pencil className="size-3.5" />
                          </Button>
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() => setDeleteAssignmentTarget(row)}
                            title={t('admin.providersPayments.common.delete')}
                            aria-label={t('admin.providersPayments.common.delete')}
                            className="h-7 w-7 p-0 text-crit hover:text-crit"
                          >
                            <Trash2 className="size-3.5" />
                          </Button>
                        </div>
                      )}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        )}
      </div>

      {/* Audit Config Histories */}
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-sm font-semibold text-fg">
            <History className="size-4 text-primary" />
            <span>{t('admin.providersPayments.routing.histories.title')}</span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative min-w-[220px]">
              <Search className="pointer-events-none absolute top-2 left-2.5 size-3.5 text-muted" />
              <Input
                value={historySearch}
                onChange={(e) => setHistorySearch(e.target.value)}
                placeholder={t('admin.providersPayments.routing.histories.searchPlaceholder')}
                className="h-8 pl-8 text-xs"
              />
            </div>

            <Select value={historyActionFilter} onValueChange={setHistoryActionFilter}>
              <SelectTrigger className="h-8 w-40 text-xs">
                <SelectValue
                  placeholder={t('admin.providersPayments.routing.histories.actionFilter')}
                />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={ALL_FILTER}>{t('admin.providersPayments.common.all')}</SelectItem>
                {HISTORY_ACTIONS.map((act) => (
                  <SelectItem key={act} value={act}>
                    {getHistoryActionLabel(t, act)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>

        {filteredHistories.length === 0 ? (
          <ProvidersPaymentsEmptyCard
            bordered
            icon={<History className="size-5 text-muted" />}
            title={t('admin.providersPayments.routing.histories.emptyTitle')}
            description={t('admin.providersPayments.routing.histories.emptyDesc')}
          />
        ) : (
          <div className="overflow-x-auto rounded-xl border border-border bg-surface shadow-xs">
            <Table className="w-full table-fixed border-collapse text-left text-xs">
              <TableHeader>
                <TableRow className="border-b border-border bg-surface-subtle text-[11px] font-semibold tracking-wider text-muted uppercase">
                  <TableHead className="w-40 px-4 py-2.5 whitespace-nowrap">
                    {t('admin.providersPayments.routing.histories.timeColumn')}
                  </TableHead>
                  <TableHead className="w-44 px-3 py-2.5 whitespace-nowrap">
                    {t('admin.providersPayments.routing.histories.providerColumn')}
                  </TableHead>
                  <TableHead className="w-32 px-3 py-2.5 whitespace-nowrap">
                    {t('admin.providersPayments.routing.histories.actionColumn')}
                  </TableHead>
                  <TableHead className="w-52 px-3 py-2.5 whitespace-nowrap">
                    {t('admin.providersPayments.routing.histories.actorColumn')}
                  </TableHead>
                  <TableHead className="w-48 px-4 py-2.5 whitespace-nowrap">
                    {t('admin.providersPayments.routing.histories.changedFieldsColumn')}
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody className="divide-y divide-border">
                {filteredHistories.map((h) => (
                  <TableRow key={h.id} className="hover:bg-surface-subtle/60">
                    <TableCell className="px-4 py-2.5 font-mono text-[11px] text-muted">
                      {formatDateTime(h.createdAt, locale)}
                    </TableCell>
                    <TableCell className="overflow-hidden px-3 py-2.5">
                      <div className="truncate font-mono text-fg">{h.providerCode}</div>
                      <div className="truncate text-[11px] text-muted">
                        {getProviderTypeLabel(t, h.providerType)}
                      </div>
                    </TableCell>
                    <TableCell className="px-3 py-2.5">
                      <Badge tone="info" variant="soft">
                        {getHistoryActionLabel(t, h.action)}
                      </Badge>
                    </TableCell>
                    <TableCell className="overflow-hidden px-3 py-2.5">
                      <div className="truncate font-medium text-fg">
                        {h.actorIdentifier ?? t('admin.providersPayments.common.none')}
                      </div>
                      {h.reason && <div className="truncate text-[11px] text-muted">{h.reason}</div>}
                    </TableCell>
                    <TableCell className="overflow-hidden px-4 py-2.5 font-mono text-[11px] text-muted">
                      <div className="truncate">
                        {h.changedFields.join(', ') || t('admin.providersPayments.common.none')}
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        )}
      </div>

      {/* Upsert Unit Assignment Dialog */}
      <Dialog open={assignDialogOpen} onOpenChange={setAssignDialogOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>{t('admin.providersPayments.routing.assignments.dialogTitle')}</DialogTitle>
          </DialogHeader>
          <DialogBody className="space-y-3">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-medium text-fg">
                  {t('admin.providersPayments.routing.assignments.typeColumn')}
                </label>
                <Select
                  value={assignType}
                  onValueChange={(val) => {
                    const nextType = val as ProviderTypeName;
                    setAssignType(nextType);
                    const nextProviders = providers.filter((p) => p.providerType === nextType);
                    setAssignPrimaryId(nextProviders[0] ? String(nextProviders[0].id) : '');
                    setAssignFallbackVal(NO_FALLBACK_VAL);
                  }}
                >
                  <SelectTrigger className="h-9 text-xs">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {PROVIDER_TYPES.map((tp) => (
                      <SelectItem key={tp} value={tp}>
                        {getProviderTypeLabel(t, tp)}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-fg">
                  {t('admin.providersPayments.routing.assignments.unitColumn')}
                </label>
                <Select value={assignUnitId} onValueChange={setAssignUnitId}>
                  <SelectTrigger className="h-9 text-xs">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {orgUnits.map((u) => (
                      <SelectItem key={u.id} value={String(u.id)}>
                        {u.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-fg">
                {t('admin.providersPayments.routing.assignments.primaryProvider')}
              </label>
              <Select value={assignPrimaryId} onValueChange={setAssignPrimaryId}>
                <SelectTrigger className="h-9 text-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {providersForAssignType.map((p) => (
                    <SelectItem key={p.id} value={String(p.id)}>
                      {p.displayName} ({p.providerCode})
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-fg">
                {t('admin.providersPayments.routing.assignments.fallbackProvider')}
              </label>
              <Select value={assignFallbackVal} onValueChange={setAssignFallbackVal}>
                <SelectTrigger className="h-9 text-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={NO_FALLBACK_VAL}>
                    {t('admin.providersPayments.routing.assignments.noFallback')}
                  </SelectItem>
                  {providersForAssignType.map((p) => (
                    <SelectItem key={p.id} value={String(p.id)}>
                      {p.displayName} ({p.providerCode})
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <label className="inline-flex cursor-pointer items-center gap-2 text-xs text-fg">
              <Switch checked={assignEnabled} onCheckedChange={setAssignEnabled} />
              <span>{t('admin.providersPayments.routing.assignments.isEnabled')}</span>
            </label>

            <div>
              <label className="mb-1 block text-xs font-medium text-fg">
                {t('admin.providersPayments.routing.assignments.notes')}
              </label>
              <Input
                value={assignNotes}
                onChange={(e) => setAssignNotes(e.target.value)}
                className="h-9 text-xs"
              />
            </div>
          </DialogBody>
          <DialogFooter>
            <Button variant="outline" size="sm" onClick={() => setAssignDialogOpen(false)}>
              {t('admin.providersPayments.common.cancel')}
            </Button>
            <Button
              size="sm"
              disabled={savingAssignment || !assignUnitId || !assignPrimaryId}
              onClick={() => saveAssignment()}
            >
              {savingAssignment
                ? t('admin.providersPayments.common.saving')
                : t('admin.providersPayments.common.save')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={Boolean(deleteAssignmentTarget)}
        onOpenChange={(open) => {
          if (!open) setDeleteAssignmentTarget(null);
        }}
        title={t('admin.providersPayments.common.confirmDeleteTitle')}
        description={t('admin.providersPayments.routing.assignments.confirmDelete')}
        confirmLabel={t('admin.providersPayments.common.delete')}
        tone="danger"
        loading={deletingAssignment}
        onConfirm={() => {
          if (deleteAssignmentTarget) deleteAssignment(deleteAssignmentTarget.id);
        }}
      />
    </div>
  );
};

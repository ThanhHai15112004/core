import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Clock,
  Download,
  Eye,
  Plus,
  RefreshCw,
  ShieldAlert,
  UserCheck,
  XCircle,
} from 'lucide-react';
import { useAppMutation, useLiveQuery } from '@core/data';
import { useLocale } from '@core/i18n/index';
import { formatDateTime, formatNumber } from '@core/lib/format';
import { CopyButton } from '@core/ui/blocks';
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
  Textarea,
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
  adminGovernanceApi,
  type DsarExportFormat,
  type DsarRequestItem,
  type DsarRequestType,
  triggerGovernanceDownload,
} from '../../services/admin-governance.api';
import {
  ALL_FILTER,
  dsarStatusTone,
  extractDsarDownloadToken,
  translateEnumLabel,
} from './governance-helpers';
import { GovernanceEmptyCard, GovernanceKpiCard } from './governance-ui';

const DSAR_TYPES: readonly DsarRequestType[] = ['ACCESS', 'EXPORT', 'ERASURE'];

export const DsarTab: React.FC = () => {
  const { t, locale } = useLocale();
  const { isSuperAdmin, hasPermission } = useAdminAuth();
  const canRequest =
    isSuperAdmin || hasPermission('data-governance.dsar.request') || hasPermission('data-governance.manage');
  const canApprove =
    isSuperAdmin || hasPermission('data-governance.dsar.approve') || hasPermission('data-governance.manage');

  const [typeFilter, setTypeFilter] = useState(ALL_FILTER);
  const [createOpen, setCreateOpen] = useState(false);
  const [selected, setSelected] = useState<DsarRequestItem | null>(null);
  const [approveTarget, setApproveTarget] = useState<DsarRequestItem | null>(null);
  const [rejectTarget, setRejectTarget] = useState<DsarRequestItem | null>(null);

  // Create form state
  const [requestType, setRequestType] = useState<DsarRequestType>('ACCESS');
  const [subjectUserId, setSubjectUserId] = useState('');
  const [exportFormat, setExportFormat] = useState<DsarExportFormat>('json');
  const [reason, setReason] = useState('');

  // Decision form state
  const [decisionComment, setDecisionComment] = useState('');
  const [downloadingId, setDownloadingId] = useState<number | null>(null);

  const { data: overview, refetch: refetchOverview } = useLiveQuery(
    ['admin', 'governance', 'privacy-overview'],
    () => adminGovernanceApi.getDataGovernanceOverview(),
  );

  const {
    data: requestsData,
    isFetching,
    refetch: refetchRequests,
  } = useLiveQuery(['admin', 'governance', 'dsar-requests', typeFilter], () =>
    adminGovernanceApi.listDsarRequests({
      requestType: typeFilter === ALL_FILTER ? undefined : typeFilter,
      limit: 100,
    }),
  );

  const requests = useMemo(() => requestsData ?? [], [requestsData]);

  const kpi = useMemo(() => {
    let pendingApproval = 0;
    let completed = 0;
    for (const r of requests) {
      if (r.status === 2 || r.statusName === 'PENDING_APPROVAL') pendingApproval += 1;
      if (r.status === 4 || r.status === 5 || r.statusName === 'COMPLETED') completed += 1;
    }
    return {
      total: requests.length,
      pendingApproval: overview?.counts.pendingApprovalErasureCount ?? pendingApproval,
      completed,
      slaDays: overview?.dsarSlaDays ?? 30,
    };
  }, [requests, overview]);

  const refreshAll = () => {
    void refetchOverview();
    void refetchRequests();
  };

  const { mutate: createDsar, isPending: creating } = useAppMutation({
    mutationFn: () =>
      adminGovernanceApi.createDsarRequest({
        requestType,
        subjectUserId: subjectUserId.trim() ? Number(subjectUserId) : undefined,
        exportFormat: requestType === 'EXPORT' ? exportFormat : undefined,
        reason: reason.trim() || null,
      }),
    success: false,
    onSuccess: (created) => {
      toast.success(t('admin.governance.dsar.toasts.created'));
      setCreateOpen(false);
      setSubjectUserId('');
      setReason('');
      setSelected(created);
      refreshAll();
    },
  });

  const { mutate: approveDsar, isPending: approving } = useAppMutation({
    mutationFn: () =>
      adminGovernanceApi.approveDsarRequest(approveTarget?.id ?? 0, {
        comment: decisionComment.trim() || undefined,
      }),
    success: false,
    onSuccess: (updated) => {
      toast.success(t('admin.governance.dsar.toasts.approved'));
      setApproveTarget(null);
      setDecisionComment('');
      setSelected(updated);
      refreshAll();
    },
  });

  const { mutate: rejectDsar, isPending: rejecting } = useAppMutation({
    mutationFn: () =>
      adminGovernanceApi.rejectDsarRequest(rejectTarget?.id ?? 0, decisionComment.trim()),
    success: false,
    onSuccess: (updated) => {
      toast.success(t('admin.governance.dsar.toasts.rejected'));
      setRejectTarget(null);
      setDecisionComment('');
      setSelected(updated);
      refreshAll();
    },
  });

  const { mutate: downloadExport } = useAppMutation({
    mutationFn: async (item: DsarRequestItem) => {
      const token = extractDsarDownloadToken(item.downloadUrl);
      if (!token) return null;
      setDownloadingId(item.id);
      try {
        const payload = await adminGovernanceApi.downloadDsarExport(token);
        triggerGovernanceDownload(payload.fileName, payload.content, payload.contentType);
        toast.success(t('admin.governance.dsar.toasts.downloaded'));
        return payload;
      } finally {
        setDownloadingId(null);
      }
    },
    success: false,
  });

  return (
    <div className="space-y-4">
      {/* Bento KPIs */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <GovernanceKpiCard
          label={t('admin.governance.dsar.kpi.total')}
          value={formatNumber(kpi.total, locale)}
          icon={<UserCheck className="size-4" />}
        />
        <GovernanceKpiCard
          label={t('admin.governance.dsar.kpi.pendingApproval')}
          value={formatNumber(kpi.pendingApproval, locale)}
          icon={<ShieldAlert className="size-4" />}
          toneClass="bg-pastel-amber-bg text-pastel-amber-fg"
        />
        <GovernanceKpiCard
          label={t('admin.governance.dsar.kpi.completed')}
          value={formatNumber(kpi.completed, locale)}
          icon={<CheckCircle2 className="size-4" />}
          toneClass="bg-pastel-mint-bg text-pastel-mint-fg"
        />
        <GovernanceKpiCard
          label={t('admin.governance.dsar.kpi.slaDays')}
          value={t('admin.governance.common.daysCount', { count: kpi.slaDays })}
          icon={<Clock className="size-4" />}
          toneClass="bg-pastel-sky-bg text-pastel-sky-fg"
        />
      </div>

      {/* Filter & Actions */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-bento border border-border bg-panel p-3.5 shadow-sm">
        <div className="flex flex-wrap items-center gap-2">
          <Select value={typeFilter} onValueChange={setTypeFilter}>
            <SelectTrigger className="h-8 w-48 text-xs">
              <SelectValue placeholder={t('admin.governance.dsar.filters.typeFilter')} />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={ALL_FILTER}>{t('admin.governance.common.all')}</SelectItem>
              {DSAR_TYPES.map((tp) => (
                <SelectItem key={tp} value={tp}>
                  {translateEnumLabel(t, 'dsarTypes', tp)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {canRequest && (
            <Button
              type="button"
              size="sm"
              onClick={() => setCreateOpen(true)}
              className="h-8 gap-1.5 text-xs"
            >
              <Plus className="size-3.5" />
              <span>{t('admin.governance.dsar.filters.createBtn')}</span>
            </Button>
          )}
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={refreshAll}
            disabled={isFetching}
            className="h-8 gap-1.5 text-xs"
          >
            <RefreshCw className={`size-3.5 ${isFetching ? 'animate-spin' : ''}`} />
            <span>{t('admin.governance.common.refresh')}</span>
          </Button>
        </div>
      </div>

      {/* DSAR Table */}
      <div className="overflow-x-auto rounded-bento border border-border bg-panel shadow-sm">
        {requests.length === 0 ? (
          <GovernanceEmptyCard
            icon={<UserCheck className="size-5" />}
            title={t('admin.governance.dsar.emptyTitle')}
            description={t('admin.governance.dsar.emptyDesc')}
          />
        ) : (
          <Table className="w-full table-fixed text-xs">
            <colgroup>
              <col className="w-[18%]" />
              <col className="w-[14%]" />
              <col className="w-[12%]" />
              <col className="w-[16%]" />
              <col className="w-[14%]" />
              <col className="w-[14%]" />
              <col className="w-[12%]" />
            </colgroup>
            <TableHeader>
              <TableRow className="border-b border-border bg-surface-subtle text-left text-muted">
                <TableHead className="whitespace-nowrap px-3 py-2.5 font-medium">
                  {t('admin.governance.dsar.table.code')}
                </TableHead>
                <TableHead className="whitespace-nowrap px-3 py-2.5 font-medium">
                  {t('admin.governance.dsar.table.type')}
                </TableHead>
                <TableHead className="whitespace-nowrap px-3 py-2.5 font-medium">
                  {t('admin.governance.dsar.table.subjectUser')}
                </TableHead>
                <TableHead className="whitespace-nowrap px-3 py-2.5 font-medium">
                  {t('admin.governance.dsar.table.status')}
                </TableHead>
                <TableHead className="whitespace-nowrap px-3 py-2.5 font-medium">
                  {t('admin.governance.dsar.table.dueAt')}
                </TableHead>
                <TableHead className="whitespace-nowrap px-3 py-2.5 font-medium">
                  {t('admin.governance.dsar.table.createdAt')}
                </TableHead>
                <TableHead className="whitespace-nowrap px-3 py-2.5 text-right font-medium">
                  {t('admin.governance.common.actions')}
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody className="divide-y divide-border">
              {requests.map((item) => {
                const token = extractDsarDownloadToken(item.downloadUrl);
                const awaitingApproval =
                  item.status === 2 || item.statusName === 'PENDING_APPROVAL';
                return (
                  <TableRow key={item.id} className="hover:bg-surface-subtle/60">
                    <TableCell className="overflow-hidden px-3 py-2.5">
                      <span className="block truncate font-mono font-medium text-fg">
                        {item.requestCode}
                      </span>
                    </TableCell>
                    <TableCell className="overflow-hidden px-3 py-2.5">
                      <Badge tone="info" variant="outline">
                        {translateEnumLabel(t, 'dsarTypes', item.requestType)}
                      </Badge>
                    </TableCell>
                    <TableCell className="overflow-hidden px-3 py-2.5 font-mono text-fg">
                      {`#${item.subjectUserId}`}
                    </TableCell>
                    <TableCell className="overflow-hidden px-3 py-2.5">
                      <Badge tone={dsarStatusTone(item.status, item.statusName)} variant="soft">
                        {translateEnumLabel(t, 'dsarStatuses', item.statusName)}
                      </Badge>
                    </TableCell>
                    <TableCell className="overflow-hidden px-3 py-2.5 text-muted">
                      <span className="block truncate">{formatDateTime(item.dueAt, locale)}</span>
                    </TableCell>
                    <TableCell className="overflow-hidden px-3 py-2.5 text-muted">
                      <span className="block truncate">
                        {formatDateTime(item.createdAt, locale)}
                      </span>
                    </TableCell>
                    <TableCell className="px-3 py-2.5 text-right">
                      <div className="inline-flex items-center gap-1">
                        {token && (
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            disabled={downloadingId === item.id}
                            aria-label={t('admin.governance.dsar.actions.downloadExport')}
                            title={t('admin.governance.dsar.actions.downloadExport')}
                            onClick={() => downloadExport(item)}
                            className="h-7 px-2 text-xs text-primary"
                          >
                            <Download className="size-3.5" />
                          </Button>
                        )}
                        {canApprove && awaitingApproval && (
                          <>
                            <Button
                              type="button"
                              variant="ghost"
                              size="sm"
                              aria-label={t('admin.governance.dsar.actions.approve')}
                              title={t('admin.governance.dsar.actions.approve')}
                              onClick={() => setApproveTarget(item)}
                              className="h-7 px-2 text-xs text-emerald-600"
                            >
                              <CheckCircle2 className="size-3.5" />
                            </Button>
                            <Button
                              type="button"
                              variant="ghost"
                              size="sm"
                              aria-label={t('admin.governance.dsar.actions.reject')}
                              title={t('admin.governance.dsar.actions.reject')}
                              onClick={() => setRejectTarget(item)}
                              className="h-7 px-2 text-xs text-rose-600"
                            >
                              <XCircle className="size-3.5" />
                            </Button>
                          </>
                        )}
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          aria-label={t('admin.governance.common.detail')}
                          onClick={() => setSelected(item)}
                          className="h-7 px-2 text-xs"
                        >
                          <Eye className="size-3.5" />
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        )}
      </div>

      {/* Create DSAR Dialog */}
      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{t('admin.governance.dsar.dialogs.createTitle')}</DialogTitle>
          </DialogHeader>
          <DialogBody className="space-y-3 text-xs">
            <Select
              value={requestType}
              onValueChange={(v) => setRequestType(v as DsarRequestType)}
            >
              <SelectTrigger className="h-9 text-xs">
                <SelectValue placeholder={t('admin.governance.dsar.dialogs.requestType')} />
              </SelectTrigger>
              <SelectContent>
                {DSAR_TYPES.map((tp) => (
                  <SelectItem key={tp} value={tp}>
                    {translateEnumLabel(t, 'dsarTypes', tp)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            <Input
              type="number"
              value={subjectUserId}
              onChange={(e) => setSubjectUserId(e.target.value)}
              placeholder={t('admin.governance.dsar.dialogs.subjectUserId')}
            />

            {requestType === 'EXPORT' && (
              <Select
                value={exportFormat}
                onValueChange={(v) => setExportFormat(v as DsarExportFormat)}
              >
                <SelectTrigger className="h-9 text-xs">
                  <SelectValue placeholder={t('admin.governance.dsar.dialogs.exportFormat')} />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="json">{'JSON'}</SelectItem>
                  <SelectItem value="csv">{'CSV'}</SelectItem>
                </SelectContent>
              </Select>
            )}

            <Textarea
              rows={2}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder={t('admin.governance.dsar.dialogs.reason')}
            />
          </DialogBody>
          <DialogFooter>
            <Button variant="outline" onClick={() => setCreateOpen(false)}>
              {t('admin.governance.common.cancel')}
            </Button>
            <Button disabled={creating} onClick={() => createDsar()}>
              {t('admin.governance.common.create')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Approve DSAR Dialog */}
      <Dialog
        open={approveTarget !== null}
        onOpenChange={(open) => {
          if (!open) {
            setApproveTarget(null);
            setDecisionComment('');
          }
        }}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{t('admin.governance.dsar.dialogs.approveTitle')}</DialogTitle>
          </DialogHeader>
          <DialogBody className="space-y-3 text-xs">
            <div className="rounded-lg border border-border bg-surface-subtle p-2.5 font-mono text-fg">
              {approveTarget?.requestCode}
            </div>
            <Textarea
              rows={2}
              value={decisionComment}
              onChange={(e) => setDecisionComment(e.target.value)}
              placeholder={t('admin.governance.dsar.dialogs.approveComment')}
            />
          </DialogBody>
          <DialogFooter>
            <Button variant="outline" onClick={() => setApproveTarget(null)}>
              {t('admin.governance.common.cancel')}
            </Button>
            <Button disabled={approving} onClick={() => approveDsar()}>
              {t('admin.governance.dsar.actions.approve')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Reject DSAR Dialog */}
      <Dialog
        open={rejectTarget !== null}
        onOpenChange={(open) => {
          if (!open) {
            setRejectTarget(null);
            setDecisionComment('');
          }
        }}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{t('admin.governance.dsar.dialogs.rejectTitle')}</DialogTitle>
          </DialogHeader>
          <DialogBody className="space-y-3 text-xs">
            <div className="rounded-lg border border-border bg-surface-subtle p-2.5 font-mono text-fg">
              {rejectTarget?.requestCode}
            </div>
            <Textarea
              rows={2}
              value={decisionComment}
              onChange={(e) => setDecisionComment(e.target.value)}
              placeholder={t('admin.governance.dsar.dialogs.rejectComment')}
            />
          </DialogBody>
          <DialogFooter>
            <Button variant="outline" onClick={() => setRejectTarget(null)}>
              {t('admin.governance.common.cancel')}
            </Button>
            <Button
              variant="destructive"
              disabled={rejecting || decisionComment.trim().length < 3}
              onClick={() => rejectDsar()}
            >
              {t('admin.governance.dsar.actions.reject')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Detail Drawer */}
      <Sheet
        open={selected !== null}
        onOpenChange={(open) => {
          if (!open) setSelected(null);
        }}
      >
        <SheetContent side="right" className="w-full overflow-y-auto sm:max-w-xl">
          <SheetTitle className="flex items-center gap-2 text-base font-semibold">
            <UserCheck className="size-4 text-primary" />
            <span>{t('admin.governance.dsar.drawer.title')}</span>
          </SheetTitle>
          <SheetDescription className="mt-1 font-mono text-xs text-muted">
            {selected?.requestCode}
          </SheetDescription>

          {selected && (
            <div className="mt-4 space-y-4 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border bg-surface-subtle p-3">
                <div className="flex items-center gap-2">
                  <Badge tone="info" variant="outline">
                    {translateEnumLabel(t, 'dsarTypes', selected.requestType)}
                  </Badge>
                  <Badge tone={dsarStatusTone(selected.status, selected.statusName)} variant="soft">
                    {translateEnumLabel(t, 'dsarStatuses', selected.statusName)}
                  </Badge>
                </div>
                {extractDsarDownloadToken(selected.downloadUrl) && (
                  <Button
                    size="sm"
                    onClick={() => downloadExport(selected)}
                    className="h-7 gap-1.5 text-xs"
                  >
                    <Download className="size-3.5" />
                    <span>{t('admin.governance.dsar.actions.downloadExport')}</span>
                  </Button>
                )}
              </div>

              {selected.reason && (
                <div className="rounded-lg border border-border p-2.5">
                  <div className="text-[11px] text-muted">
                    {t('admin.governance.dsar.drawer.reason')}
                  </div>
                  <div className="mt-1 text-fg">{selected.reason}</div>
                </div>
              )}

              {selected.decisionComment && (
                <div className="rounded-lg border border-border p-2.5">
                  <div className="text-[11px] text-muted">
                    {t('admin.governance.dsar.drawer.decisionComment')}
                  </div>
                  <div className="mt-1 text-fg">{selected.decisionComment}</div>
                </div>
              )}

              <div>
                <div className="mb-1.5 font-medium text-fg">
                  {t('admin.governance.dsar.drawer.exceptions', {
                    count: selected.retainedExceptions.length,
                  })}
                </div>
                {selected.retainedExceptions.length === 0 ? (
                  <p className="text-muted">{t('admin.governance.dsar.drawer.noExceptions')}</p>
                ) : (
                  <div className="space-y-2">
                    {selected.retainedExceptions.map((ex, idx) => (
                      <div
                        key={`${ex.moduleName}-${ex.dataTypeCode}-${idx}`}
                        className="rounded-lg border border-border p-2.5"
                      >
                        <div className="font-mono font-medium text-fg">
                          {`${ex.moduleName} · ${ex.dataTypeCode} (${ex.retainedCount})`}
                        </div>
                        <div className="mt-0.5 text-muted">{ex.reason}</div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div>
                <div className="mb-1 flex items-center justify-between font-medium text-fg">
                  <span>{t('admin.governance.dsar.drawer.summary')}</span>
                  <CopyButton value={JSON.stringify(selected.summary ?? null, null, 2)} />
                </div>
                <pre className="max-h-56 overflow-auto rounded-lg border border-border bg-surface-subtle p-2.5 font-mono text-[11px]">
                  {JSON.stringify(selected.summary ?? null, null, 2)}
                </pre>
              </div>
            </div>
          )}
        </SheetContent>
      </Sheet>
    </div>
  );
};

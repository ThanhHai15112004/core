import React, { useDeferredValue, useMemo, useState } from 'react';
import { CopyCheck, Eye, Key, RefreshCw, Search, ShieldAlert, Trash2 } from 'lucide-react';
import { useAppMutation, useLiveQuery } from '@core/data';
import { useLocale } from '@core/i18n/index';
import { formatDateTime, formatNumber } from '@core/lib/format';
import { ConfirmDialog, CopyButton } from '@core/ui/blocks';
import {
  Badge,
  Button,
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
  adminReliabilityApi,
  type IdempotencyRecordItem,
  type IdempotencyScope,
  type IdempotencyStatusName,
} from '../../services/admin-reliability.api';
import { ReliabilityEmptyCard } from './ReliabilityEmptyCard';
import {
  ALL_FILTER,
  alertStatusTone,
  getAlertStatusLabel,
  getIdempotencyScopeLabel,
  getIdempotencyStatusLabel,
  IDEMPOTENCY_SCOPES,
  IDEMPOTENCY_STATUSES,
  idempotencyStatusTone,
} from './reliability-helpers';

const IdempotencyDetailDrawer: React.FC<{
  recordId: number | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}> = ({ recordId, open, onOpenChange }) => {
  const { t } = useLocale();
  const id = recordId ?? 0;

  const { data: detail } = useLiveQuery(
    ['admin', 'reliability', 'idempotency-detail', id],
    () => adminReliabilityApi.getIdempotencyRecordById(id),
    { enabled: open && id > 0 },
  );

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="right" className="w-full overflow-y-auto sm:max-w-lg">
        <SheetTitle className="flex items-center gap-2 text-base font-semibold">
          <Key className="size-4 text-primary" />
          <span>{t('admin.reliability.idempotency.drawer.title')}</span>
        </SheetTitle>
        <SheetDescription className="mt-1 truncate font-mono text-xs text-muted">
          {detail?.idempotencyKey}
        </SheetDescription>

        {detail && (
          <div className="mt-4 space-y-3 text-xs">
            <div className="flex flex-wrap items-center gap-2">
              <Badge tone="info" variant="outline">
                {getIdempotencyScopeLabel(t, detail.scope)}
              </Badge>
              <Badge tone={idempotencyStatusTone(detail.statusName)} variant="soft">
                {getIdempotencyStatusLabel(t, detail.statusName)}
              </Badge>
            </div>

            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              <div className="rounded-lg border border-border p-2.5">
                <div className="text-[11px] text-muted">
                  {t('admin.reliability.idempotency.drawer.fingerprint')}
                </div>
                <div className="mt-0.5 truncate font-mono text-fg">{detail.requestFingerprint}</div>
              </div>
              <div className="rounded-lg border border-border p-2.5">
                <div className="text-[11px] text-muted">
                  {t('admin.reliability.idempotency.drawer.client')}
                </div>
                <div className="mt-0.5 truncate font-mono text-fg">
                  {detail.clientIdentifier ?? detail.lockOwner ?? t('admin.reliability.common.none')}
                </div>
              </div>
            </div>

            <div>
              <div className="mb-1 flex items-center justify-between font-medium text-fg">
                <span>{t('admin.reliability.idempotency.drawer.responseBody')}</span>
                <CopyButton value={JSON.stringify(detail.responseBody ?? null, null, 2)} />
              </div>
              <pre className="max-h-56 overflow-auto rounded-lg border border-border bg-surface-subtle p-2.5 font-mono text-[11px]">
                {JSON.stringify(detail.responseBody ?? null, null, 2)}
              </pre>
            </div>

            <div>
              <div className="mb-1 font-medium text-fg">
                {t('admin.reliability.idempotency.drawer.headers')}
              </div>
              <pre className="max-h-32 overflow-auto rounded-lg border border-border bg-surface-subtle p-2.5 font-mono text-[11px]">
                {JSON.stringify(detail.responseHeaders ?? {}, null, 2)}
              </pre>
            </div>
          </div>
        )}
      </SheetContent>
    </Sheet>
  );
};

export const IdempotencyTab: React.FC = () => {
  const { t, locale } = useLocale();
  const { isSuperAdmin, hasPermission } = useAdminAuth();
  const canManage = isSuperAdmin || hasPermission('idempotency.manage');

  const [windowHours, setWindowHours] = useState('24');
  const [search, setSearch] = useState('');
  const deferredSearch = useDeferredValue(search);
  const [scopeFilter, setScopeFilter] = useState(ALL_FILTER);
  const [statusFilter, setStatusFilter] = useState(ALL_FILTER);
  const [onlyDuplicates, setOnlyDuplicates] = useState(false);
  const [includeExpired, setIncludeExpired] = useState(false);

  const [detailId, setDetailId] = useState<number | null>(null);
  const [purgeOpen, setPurgeOpen] = useState(false);
  const [revokeTarget, setRevokeTarget] = useState<IdempotencyRecordItem | null>(null);

  const { data: metrics, refetch: refetchMetrics } = useLiveQuery(
    ['admin', 'reliability', 'idempotency-metrics', windowHours],
    () => adminReliabilityApi.getIdempotencyMetrics(Number(windowHours) || 24),
  );

  const {
    data: recordsData,
    isFetching,
    refetch: refetchRecords,
  } = useLiveQuery(
    ['admin', 'reliability', 'idempotency-records', onlyDuplicates, includeExpired],
    () =>
      adminReliabilityApi.listIdempotencyRecords({
        onlyDuplicates: onlyDuplicates ? true : undefined,
        includeExpired: includeExpired ? true : undefined,
        limit: 100,
      }),
  );

  const records = useMemo(() => recordsData ?? [], [recordsData]);

  const reloadAll = () => {
    void refetchMetrics();
    void refetchRecords();
  };

  const filtered = useMemo(() => {
    const q = deferredSearch.trim().toLowerCase();
    return records.filter((rec) => {
      if (scopeFilter !== ALL_FILTER && rec.scope !== (scopeFilter as IdempotencyScope)) {
        return false;
      }
      if (
        statusFilter !== ALL_FILTER &&
        rec.statusName !== (statusFilter as IdempotencyStatusName)
      ) {
        return false;
      }
      if (!q) return true;
      return (
        rec.idempotencyKey.toLowerCase().includes(q) ||
        rec.scopeTarget.toLowerCase().includes(q) ||
        (rec.clientIdentifier ?? '').toLowerCase().includes(q)
      );
    });
  }, [records, deferredSearch, scopeFilter, statusFilter]);

  const { mutate: runPurge, isPending: purging } = useAppMutation({
    mutationFn: () => adminReliabilityApi.purgeExpiredIdempotency(),
    success: false,
    onSuccess: (res) => {
      toast.success(
        t('admin.reliability.idempotency.toasts.purged', {
          count: res.purgedCount,
        }),
      );
      setPurgeOpen(false);
      reloadAll();
    },
  });

  const { mutate: runRevoke, isPending: revoking } = useAppMutation({
    mutationFn: (id: number) => adminReliabilityApi.revokeIdempotencyRecord(id),
    success: false,
    onSuccess: () => {
      toast.success(t('admin.reliability.idempotency.toasts.revoked'));
      setRevokeTarget(null);
      reloadAll();
    },
  });

  const kpiCards = [
    {
      label: t('admin.reliability.idempotency.kpi.activeKeys'),
      value: formatNumber(metrics?.activeKeysCount ?? 0, locale),
      icon: Key,
      toneClass: 'text-primary',
    },
    {
      label: t('admin.reliability.idempotency.kpi.duplicates'),
      value: `${formatNumber(metrics?.totalDuplicateHits ?? 0, locale)} (${metrics?.duplicateRatePercent ?? 0}%)`,
      icon: CopyCheck,
      toneClass: 'text-info',
    },
    {
      label: t('admin.reliability.idempotency.kpi.conflicts'),
      value: formatNumber(metrics?.totalConflictHits ?? 0, locale),
      icon: ShieldAlert,
      toneClass: 'text-crit',
    },
    {
      label: t('admin.reliability.idempotency.kpi.expiredPurge'),
      value: formatNumber(metrics?.expiredPendingPurgeCount ?? 0, locale),
      icon: Trash2,
      toneClass: 'text-warn',
    },
  ];

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {kpiCards.map((card) => {
          const Icon = card.icon;
          return (
            <div
              key={card.label}
              className="rounded-xl border border-border bg-surface p-3.5 shadow-xs"
            >
              <div className="flex items-center justify-between text-xs text-muted">
                <span>{card.label}</span>
                <Icon className={`size-4 ${card.toneClass}`} />
              </div>
              <div className="mt-1.5 font-mono text-2xl font-semibold text-fg">{card.value}</div>
            </div>
          );
        })}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border bg-surface px-4 py-2.5 shadow-xs">
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <Badge tone={alertStatusTone(metrics?.alertStatus ?? 'HEALTHY')} variant="soft">
            {getAlertStatusLabel(t, metrics?.alertStatus ?? 'HEALTHY')}
          </Badge>
          {(metrics?.byScope ?? []).map((sc) => (
            <Badge key={sc.scope} tone="unknown" variant="outline" className="font-mono text-[11px]">
              {getIdempotencyScopeLabel(t, sc.scope)}: {sc.uniqueKeys}
            </Badge>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Select value={windowHours} onValueChange={setWindowHours}>
            <SelectTrigger className="h-8 w-28 text-xs">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {['6', '24', '72', '168'].map((h) => (
                <SelectItem key={h} value={h}>
                  {t('admin.reliability.idempotency.windowLabel', { hours: h })}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          {canManage && (
            <Button
              size="sm"
              variant="outline"
              onClick={() => setPurgeOpen(true)}
              className="h-8 gap-1.5 text-xs"
            >
              <Trash2 className="size-3.5" />
              <span>{t('admin.reliability.idempotency.purgeButton')}</span>
            </Button>
          )}
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <div className="relative min-w-[220px] flex-1">
          <Search className="pointer-events-none absolute top-2.5 left-3 size-3.5 text-muted" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={t('admin.reliability.idempotency.searchPlaceholder')}
            className="h-9 pl-8 text-xs"
          />
        </div>

        <Select value={scopeFilter} onValueChange={setScopeFilter}>
          <SelectTrigger className="h-9 w-36 text-xs">
            <SelectValue placeholder={t('admin.reliability.idempotency.scopeFilter')} />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={ALL_FILTER}>{t('admin.reliability.common.all')}</SelectItem>
            {IDEMPOTENCY_SCOPES.map((sc) => (
              <SelectItem key={sc} value={sc}>
                {getIdempotencyScopeLabel(t, sc)}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        <Select value={statusFilter} onValueChange={setStatusFilter}>
          <SelectTrigger className="h-9 w-36 text-xs">
            <SelectValue placeholder={t('admin.reliability.idempotency.statusFilter')} />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={ALL_FILTER}>{t('admin.reliability.common.all')}</SelectItem>
            {IDEMPOTENCY_STATUSES.map((st) => (
              <SelectItem key={st} value={st}>
                {getIdempotencyStatusLabel(t, st)}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        <label className="inline-flex cursor-pointer items-center gap-1.5 text-xs text-fg">
          <Switch checked={onlyDuplicates} onCheckedChange={setOnlyDuplicates} />
          <span>{t('admin.reliability.idempotency.onlyDuplicates')}</span>
        </label>

        <label className="inline-flex cursor-pointer items-center gap-1.5 text-xs text-fg">
          <Switch checked={includeExpired} onCheckedChange={setIncludeExpired} />
          <span>{t('admin.reliability.idempotency.includeExpired')}</span>
        </label>

        <Button
          size="sm"
          variant="outline"
          onClick={reloadAll}
          disabled={isFetching}
          className="h-9 gap-1.5 text-xs"
        >
          <RefreshCw className={`size-3.5 ${isFetching ? 'animate-spin' : ''}`} />
          <span>{t('admin.reliability.common.refresh')}</span>
        </Button>
      </div>

      {filtered.length === 0 ? (
        <ReliabilityEmptyCard
          bordered
          icon={<Key className="size-5 text-muted" />}
          title={t('admin.reliability.idempotency.emptyTitle')}
          description={t('admin.reliability.idempotency.emptyDesc')}
        />
      ) : (
        <div className="overflow-x-auto rounded-xl border border-border bg-surface shadow-xs">
          <Table className="w-full table-fixed border-collapse text-left text-xs">
            <TableHeader>
              <TableRow className="border-b border-border bg-surface-subtle text-[11px] font-semibold tracking-wider text-muted uppercase">
                <TableHead className="w-64 px-4 py-2.5 whitespace-nowrap">
                  {t('admin.reliability.idempotency.table.keyTarget')}
                </TableHead>
                <TableHead className="w-32 px-3 py-2.5 whitespace-nowrap">
                  {t('admin.reliability.idempotency.table.scope')}
                </TableHead>
                <TableHead className="w-32 px-3 py-2.5 whitespace-nowrap">
                  {t('admin.reliability.idempotency.table.hits')}
                </TableHead>
                <TableHead className="w-36 px-3 py-2.5 whitespace-nowrap">
                  {t('admin.reliability.idempotency.table.status')}
                </TableHead>
                <TableHead className="w-40 px-3 py-2.5 whitespace-nowrap">
                  {t('admin.reliability.idempotency.table.expiresAt')}
                </TableHead>
                <TableHead className="w-28 px-4 py-2.5 text-right whitespace-nowrap">
                  {t('admin.reliability.common.actions')}
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody className="divide-y divide-border">
              {filtered.map((rec) => (
                <TableRow key={rec.id} className="hover:bg-surface-subtle/60">
                  <TableCell className="overflow-hidden px-4 py-2.5">
                    <button
                      type="button"
                      onClick={() => setDetailId(rec.id)}
                      className="block w-full min-w-0 max-w-full overflow-hidden text-left"
                    >
                      <div className="truncate font-mono font-medium text-fg hover:text-primary">
                        {rec.idempotencyKey}
                      </div>
                      <div className="truncate font-mono text-[11px] text-muted">
                        {rec.scopeTarget}
                      </div>
                    </button>
                  </TableCell>
                  <TableCell className="px-3 py-2.5">
                    <Badge tone="info" variant="outline">
                      {getIdempotencyScopeLabel(t, rec.scope)}
                    </Badge>
                  </TableCell>
                  <TableCell className="px-3 py-2.5 font-mono text-[11px]">
                    <span className="text-fg">{rec.duplicateHits}</span>
                    <span className="text-muted"> / </span>
                    <span className={rec.conflictHits > 0 ? 'text-crit' : 'text-muted'}>
                      {rec.conflictHits}
                    </span>
                  </TableCell>
                  <TableCell className="px-3 py-2.5">
                    <Badge tone={idempotencyStatusTone(rec.statusName)} variant="soft">
                      {getIdempotencyStatusLabel(t, rec.statusName)}
                    </Badge>
                    {rec.responseStatusCode && (
                      <span className="ml-1.5 font-mono text-[11px] text-muted">
                        {rec.responseStatusCode}
                      </span>
                    )}
                  </TableCell>
                  <TableCell className="px-3 py-2.5 font-mono text-[11px] text-muted">
                    {formatDateTime(rec.expiresAt, locale)}
                  </TableCell>
                  <TableCell className="px-4 py-2.5 text-right">
                    <div className="inline-flex items-center justify-end gap-1">
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => setDetailId(rec.id)}
                        title={t('admin.reliability.common.detail')}
                        aria-label={t('admin.reliability.common.detail')}
                        className="h-7 w-7 p-0"
                      >
                        <Eye className="size-3.5" />
                      </Button>
                      {canManage && (
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() => setRevokeTarget(rec)}
                          title={t('admin.reliability.idempotency.revokeAction')}
                          aria-label={t('admin.reliability.idempotency.revokeAction')}
                          className="h-7 w-7 p-0 text-crit hover:text-crit"
                        >
                          <Trash2 className="size-3.5" />
                        </Button>
                      )}
                    </div>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}

      <IdempotencyDetailDrawer
        recordId={detailId}
        open={Boolean(detailId)}
        onOpenChange={(open) => {
          if (!open) setDetailId(null);
        }}
      />

      <ConfirmDialog
        open={purgeOpen}
        onOpenChange={setPurgeOpen}
        title={t('admin.reliability.idempotency.confirmPurgeTitle')}
        description={t('admin.reliability.idempotency.confirmPurgeDesc')}
        confirmLabel={t('admin.reliability.common.confirm')}
        tone="primary"
        loading={purging}
        onConfirm={() => runPurge()}
      />

      <ConfirmDialog
        open={Boolean(revokeTarget)}
        onOpenChange={(open) => {
          if (!open) setRevokeTarget(null);
        }}
        title={t('admin.reliability.idempotency.confirmRevokeTitle')}
        description={t('admin.reliability.idempotency.confirmRevokeDesc', {
          key: revokeTarget?.idempotencyKey ?? '',
        })}
        confirmLabel={t('admin.reliability.common.confirm')}
        tone="danger"
        loading={revoking}
        onConfirm={() => {
          if (revokeTarget) runRevoke(revokeTarget.id);
        }}
      />
    </div>
  );
};

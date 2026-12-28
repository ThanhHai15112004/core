import React, { useDeferredValue, useEffect, useMemo, useState } from 'react';
import {
  Activity,
  AlertOctagon,
  CheckCircle2,
  Clock,
  Eye,
  Layers,
  Play,
  RefreshCw,
  RotateCcw,
  Search,
  Trash2,
} from 'lucide-react';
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
import { adminReliabilityApi } from '../../services/admin-reliability.api';
import { ReliabilityEmptyCard } from './ReliabilityEmptyCard';
import {
  ALL_FILTER,
  alertStatusTone,
  getAlertStatusLabel,
  getOutboxStatusLabel,
  OUTBOX_STATUSES,
  outboxStatusTone,
} from './reliability-helpers';

const OutboxEventDrawer: React.FC<{
  eventId: number | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  canReplay: boolean;
  onReplayed: () => void;
}> = ({ eventId, open, onOpenChange, canReplay, onReplayed }) => {
  const { t } = useLocale();
  const [reason, setReason] = useState('');
  const [force, setForce] = useState(false);
  const id = eventId ?? 0;

  const { data: detail, refetch } = useLiveQuery(
    ['admin', 'reliability', 'outbox-detail', id],
    () => adminReliabilityApi.getOutboxEventById(id),
    { enabled: open && id > 0 },
  );

  useEffect(() => {
    if (!open) {
      setReason('');
      setForce(false);
    }
  }, [open, id]);

  const { mutate: runReplay, isPending: replaying } = useAppMutation({
    mutationFn: () =>
      adminReliabilityApi.replayOutboxEvent(id, {
        reason: reason.trim(),
        force,
      }),
    success: false,
    onSuccess: () => {
      toast.success(t('admin.reliability.outbox.toasts.replayed'));
      setReason('');
      void refetch();
      onReplayed();
    },
  });

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="right" className="w-full overflow-y-auto sm:max-w-xl">
        <SheetTitle className="flex items-center gap-2 text-base font-semibold">
          <Layers className="size-4 text-primary" />
          <span>{detail?.eventType ?? t('admin.reliability.outbox.drawer.title')}</span>
        </SheetTitle>
        <SheetDescription className="mt-1 font-mono text-xs text-muted">
          {detail?.eventId}
        </SheetDescription>

        {detail && (
          <div className="mt-4 space-y-4 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border bg-surface-subtle p-3">
              <Badge tone={outboxStatusTone(detail.statusName)} variant="soft">
                {getOutboxStatusLabel(t, detail.statusName)}
              </Badge>
              <span className="font-mono text-[11px] text-muted">
                {detail.sourceModule} → {detail.destinationTopic}
              </span>
            </div>

            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              <div className="rounded-lg border border-border p-2.5">
                <div className="text-[11px] text-muted">
                  {t('admin.reliability.outbox.drawer.aggregate')}
                </div>
                <div className="mt-0.5 truncate font-mono text-fg">
                  {detail.aggregateType
                    ? `${detail.aggregateType}:${detail.aggregateId ?? ''}`
                    : t('admin.reliability.common.none')}
                </div>
              </div>
              <div className="rounded-lg border border-border p-2.5">
                <div className="text-[11px] text-muted">
                  {t('admin.reliability.outbox.drawer.correlationId')}
                </div>
                <div className="mt-0.5 truncate font-mono text-fg">
                  {detail.correlationId ?? detail.requestId ?? t('admin.reliability.common.none')}
                </div>
              </div>
            </div>

            {detail.lastErrorMessage && (
              <div className="rounded-lg border border-crit/30 bg-crit/5 p-2.5 text-crit">
                <div className="text-[11px] font-semibold">
                  {t('admin.reliability.outbox.drawer.lastError')}
                </div>
                <div className="mt-0.5 font-mono text-[11px]">{detail.lastErrorMessage}</div>
              </div>
            )}

            <div>
              <div className="mb-1 flex items-center justify-between font-medium text-fg">
                <span>{t('admin.reliability.outbox.drawer.payload')}</span>
                <CopyButton value={JSON.stringify(detail.payload ?? {}, null, 2)} />
              </div>
              <pre className="max-h-48 overflow-auto rounded-lg border border-border bg-surface-subtle p-2.5 font-mono text-[11px]">
                {JSON.stringify(detail.payload ?? {}, null, 2)}
              </pre>
            </div>

            <div>
              <div className="mb-1 font-medium text-fg">
                {t('admin.reliability.outbox.drawer.metadata')}
              </div>
              <pre className="max-h-32 overflow-auto rounded-lg border border-border bg-surface-subtle p-2.5 font-mono text-[11px]">
                {JSON.stringify(detail.metadata ?? {}, null, 2)}
              </pre>
            </div>

            {canReplay && (
              <div className="space-y-2.5 rounded-xl border border-border bg-surface-subtle p-3">
                <div className="flex items-center gap-1.5 font-semibold text-fg">
                  <RotateCcw className="size-3.5 text-primary" />
                  <span>{t('admin.reliability.outbox.drawer.replaySection')}</span>
                </div>
                <Input
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  placeholder={t('admin.reliability.outbox.drawer.replayReasonPlaceholder')}
                  className="h-8 bg-surface text-xs"
                />
                <label className="inline-flex cursor-pointer items-center gap-2 text-xs text-fg">
                  <Switch checked={force} onCheckedChange={setForce} />
                  <span>{t('admin.reliability.outbox.drawer.forceReplay')}</span>
                </label>
                <div>
                  <Button
                    size="sm"
                    disabled={replaying || reason.trim().length < 3}
                    onClick={() => runReplay()}
                    className="h-8 text-xs"
                  >
                    {t('admin.reliability.outbox.drawer.replayButton')}
                  </Button>
                </div>
              </div>
            )}
          </div>
        )}
      </SheetContent>
    </Sheet>
  );
};

export const OutboxTab: React.FC = () => {
  const { t, locale } = useLocale();
  const { isSuperAdmin, hasPermission } = useAdminAuth();
  const canManage = isSuperAdmin || hasPermission('outbox.manage');
  const canReplay = isSuperAdmin || hasPermission('outbox.replay') || canManage;

  const [search, setSearch] = useState('');
  const deferredSearch = useDeferredValue(search);
  const [statusFilter, setStatusFilter] = useState(ALL_FILTER);
  const [detailId, setDetailId] = useState<number | null>(null);
  const [cleanupOpen, setCleanupOpen] = useState(false);

  const { data: metrics, refetch: refetchMetrics } = useLiveQuery(
    ['admin', 'reliability', 'outbox-metrics'],
    () => adminReliabilityApi.getOutboxMetrics(),
  );

  const {
    data: eventsData,
    isFetching,
    refetch: refetchEvents,
  } = useLiveQuery(['admin', 'reliability', 'outbox-events'], () =>
    adminReliabilityApi.listOutboxEvents({ limit: 100 }),
  );

  const events = useMemo(() => eventsData ?? [], [eventsData]);

  const reloadAll = () => {
    void refetchMetrics();
    void refetchEvents();
  };

  const filtered = useMemo(() => {
    const q = deferredSearch.trim().toLowerCase();
    return events.filter((ev) => {
      if (statusFilter !== ALL_FILTER && ev.statusName !== statusFilter) return false;
      if (!q) return true;
      return (
        ev.eventType.toLowerCase().includes(q) ||
        ev.eventId.toLowerCase().includes(q) ||
        ev.sourceModule.toLowerCase().includes(q) ||
        (ev.correlationId ?? '').toLowerCase().includes(q)
      );
    });
  }, [events, deferredSearch, statusFilter]);

  const { mutate: runProcessNow, isPending: processing } = useAppMutation({
    mutationFn: () => adminReliabilityApi.processOutboxNow(),
    success: false,
    onSuccess: (res) => {
      toast.success(
        t('admin.reliability.outbox.toasts.processed', {
          published: res.publishedCount,
          claimed: res.claimedCount,
        }),
      );
      reloadAll();
    },
  });

  const { mutate: runCleanup, isPending: cleaning } = useAppMutation({
    mutationFn: () => adminReliabilityApi.cleanupOutbox(),
    success: false,
    onSuccess: (res) => {
      toast.success(
        t('admin.reliability.outbox.toasts.cleaned', {
          count: res.totalDeletedCount,
        }),
      );
      setCleanupOpen(false);
      reloadAll();
    },
  });

  const kpiCards = [
    {
      label: t('admin.reliability.outbox.kpi.backlog'),
      value: metrics?.totalBacklogCount ?? 0,
      icon: Layers,
      toneClass: 'text-primary',
    },
    {
      label: t('admin.reliability.outbox.kpi.active'),
      value: (metrics?.pendingCount ?? 0) + (metrics?.processingCount ?? 0),
      icon: Clock,
      toneClass: 'text-info',
    },
    {
      label: t('admin.reliability.outbox.kpi.failedDlt'),
      value: (metrics?.failedCount ?? 0) + (metrics?.deadLetterCount ?? 0),
      icon: AlertOctagon,
      toneClass: 'text-crit',
    },
    {
      label: t('admin.reliability.outbox.kpi.published24h'),
      value: metrics?.publishedLast24hCount ?? 0,
      icon: CheckCircle2,
      toneClass: 'text-ok',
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
              <div className="mt-1.5 font-mono text-2xl font-semibold text-fg">
                {formatNumber(card.value, locale)}
              </div>
            </div>
          );
        })}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border bg-surface px-4 py-2.5 shadow-xs">
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <Badge tone={alertStatusTone(metrics?.lagStatus ?? 'HEALTHY')} variant="soft">
            {getAlertStatusLabel(t, metrics?.lagStatus ?? 'HEALTHY')}
          </Badge>
          <span className="font-mono text-[11px] text-muted">
            {t('admin.reliability.outbox.opsStrip.oldestAge', {
              age:
                metrics?.oldestPendingAgeSec !== null && metrics?.oldestPendingAgeSec !== undefined
                  ? t('admin.reliability.common.sec', { value: Math.round(metrics.oldestPendingAgeSec) })
                  : t('admin.reliability.common.none'),
            })}
          </span>
          <span className="font-mono text-[11px] text-muted">
            {t('admin.reliability.outbox.opsStrip.avgLag', {
              lag:
                metrics?.avgPublishLagMs !== null && metrics?.avgPublishLagMs !== undefined
                  ? t('admin.reliability.common.ms', { value: Math.round(metrics.avgPublishLagMs) })
                  : t('admin.reliability.common.none'),
            })}
          </span>
        </div>

        {canManage && (
          <div className="flex flex-wrap items-center gap-2">
            <Button
              size="sm"
              variant="outline"
              disabled={processing}
              onClick={() => runProcessNow()}
              className="h-8 gap-1.5 text-xs"
            >
              <Play className="size-3.5" />
              <span>{t('admin.reliability.outbox.opsStrip.processNow')}</span>
            </Button>
            <Button
              size="sm"
              variant="outline"
              onClick={() => setCleanupOpen(true)}
              className="h-8 gap-1.5 text-xs"
            >
              <Trash2 className="size-3.5" />
              <span>{t('admin.reliability.outbox.opsStrip.cleanup')}</span>
            </Button>
          </div>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <div className="relative min-w-[220px] flex-1">
          <Search className="pointer-events-none absolute top-2.5 left-3 size-3.5 text-muted" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={t('admin.reliability.outbox.searchPlaceholder')}
            className="h-9 pl-8 text-xs"
          />
        </div>

        <Select value={statusFilter} onValueChange={setStatusFilter}>
          <SelectTrigger className="h-9 w-40 text-xs">
            <SelectValue placeholder={t('admin.reliability.outbox.statusFilter')} />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={ALL_FILTER}>{t('admin.reliability.common.all')}</SelectItem>
            {OUTBOX_STATUSES.map((st) => (
              <SelectItem key={st} value={st}>
                {getOutboxStatusLabel(t, st)}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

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
          icon={<Activity className="size-5 text-muted" />}
          title={t('admin.reliability.outbox.emptyTitle')}
          description={t('admin.reliability.outbox.emptyDesc')}
        />
      ) : (
        <div className="overflow-x-auto rounded-xl border border-border bg-surface shadow-xs">
          <Table className="w-full table-fixed border-collapse text-left text-xs">
            <TableHeader>
              <TableRow className="border-b border-border bg-surface-subtle text-[11px] font-semibold tracking-wider text-muted uppercase">
                <TableHead className="w-60 px-4 py-2.5 whitespace-nowrap">
                  {t('admin.reliability.outbox.table.event')}
                </TableHead>
                <TableHead className="w-48 px-3 py-2.5 whitespace-nowrap">
                  {t('admin.reliability.outbox.table.sourceDest')}
                </TableHead>
                <TableHead className="w-32 px-3 py-2.5 whitespace-nowrap">
                  {t('admin.reliability.outbox.table.attempts')}
                </TableHead>
                <TableHead className="w-32 px-3 py-2.5 whitespace-nowrap">
                  {t('admin.reliability.outbox.table.status')}
                </TableHead>
                <TableHead className="w-40 px-3 py-2.5 whitespace-nowrap">
                  {t('admin.reliability.outbox.table.occurredAt')}
                </TableHead>
                <TableHead className="w-24 px-4 py-2.5 text-right whitespace-nowrap">
                  {t('admin.reliability.common.actions')}
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody className="divide-y divide-border">
              {filtered.map((ev) => (
                <TableRow key={ev.id} className="hover:bg-surface-subtle/60">
                  <TableCell className="overflow-hidden px-4 py-2.5">
                    <button
                      type="button"
                      onClick={() => setDetailId(ev.id)}
                      className="block w-full min-w-0 max-w-full overflow-hidden text-left"
                    >
                      <div className="truncate font-mono font-medium text-fg hover:text-primary">
                        {ev.eventType}
                      </div>
                      <div className="truncate font-mono text-[11px] text-muted">{ev.eventId}</div>
                    </button>
                  </TableCell>
                  <TableCell className="overflow-hidden px-3 py-2.5">
                    <div className="truncate font-medium text-fg">{ev.sourceModule}</div>
                    <div className="truncate font-mono text-[11px] text-muted">
                      {ev.destinationQueue}
                    </div>
                  </TableCell>
                  <TableCell className="px-3 py-2.5 font-mono text-[11px]">
                    <div className="text-fg">
                      {ev.attemptCount} / {ev.maxRetries}
                    </div>
                    <div className="text-muted">
                      {ev.publishLagMs !== null
                        ? t('admin.reliability.common.ms', { value: ev.publishLagMs })
                        : t('admin.reliability.common.none')}
                    </div>
                  </TableCell>
                  <TableCell className="px-3 py-2.5">
                    <Badge tone={outboxStatusTone(ev.statusName)} variant="soft">
                      {getOutboxStatusLabel(t, ev.statusName)}
                    </Badge>
                  </TableCell>
                  <TableCell className="px-3 py-2.5 font-mono text-[11px] text-muted">
                    {formatDateTime(ev.occurredAt, locale)}
                  </TableCell>
                  <TableCell className="px-4 py-2.5 text-right">
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => setDetailId(ev.id)}
                      title={t('admin.reliability.common.detail')}
                      aria-label={t('admin.reliability.common.detail')}
                      className="h-7 w-7 p-0"
                    >
                      <Eye className="size-3.5" />
                    </Button>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}

      <OutboxEventDrawer
        eventId={detailId}
        open={Boolean(detailId)}
        onOpenChange={(open) => {
          if (!open) setDetailId(null);
        }}
        canReplay={canReplay}
        onReplayed={reloadAll}
      />

      <ConfirmDialog
        open={cleanupOpen}
        onOpenChange={setCleanupOpen}
        title={t('admin.reliability.outbox.confirmCleanupTitle')}
        description={t('admin.reliability.outbox.confirmCleanupDesc')}
        confirmLabel={t('admin.reliability.common.confirm')}
        tone="primary"
        loading={cleaning}
        onConfirm={() => runCleanup()}
      />
    </div>
  );
};

import React, { useDeferredValue, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowDownToLine,
  CheckCircle2,
  Clock,
  Eye,
  RefreshCw,
  RotateCcw,
  Search,
} from 'lucide-react';
import { useAppMutation, useLiveQuery } from '@core/data';
import { useLocale } from '@core/i18n/index';
import { formatDateTime, formatNumber } from '@core/lib/format';
import {
  Badge,
  Button,
  Input,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  toast,
  Table,
  TableHeader,
  TableBody,
  TableRow,
  TableHead,
  TableCell,
} from '@core/ui/primitives';
import { useAdminAuth } from '../../context/admin-auth-context';
import { adminWebhooksApi } from '../../services/admin-webhooks.api';
import { InboundEventDrawer } from './InboundWebhookDialogs';
import { WebhooksEmptyCard } from './WebhooksEmptyCard';
import {
  ALL_FILTER,
  getInboundEventStatusLabel,
  INBOUND_EVENT_STATUSES,
  inboundEventStatusTone,
} from './webhooks-helpers';

export const InboundEventsTab: React.FC = () => {
  const { t, locale } = useLocale();
  const { isSuperAdmin, hasPermission } = useAdminAuth();
  const canReprocess =
    isSuperAdmin ||
    hasPermission('inbound-webhooks.replay') ||
    hasPermission('inbound-webhooks.manage');

  const [search, setSearch] = useState('');
  const deferredSearch = useDeferredValue(search);
  const [providerFilter, setProviderFilter] = useState(ALL_FILTER);
  const [statusFilter, setStatusFilter] = useState(ALL_FILTER);

  const [detailId, setDetailId] = useState<number | null>(null);
  const [busyId, setBusyId] = useState<number | null>(null);

  const { data: providersData } = useLiveQuery(['admin', 'webhooks', 'inbound-providers'], () =>
    adminWebhooksApi.listInboundProviders({ limit: 100 }),
  );

  const {
    data: eventsData,
    isFetching,
    refetch,
  } = useLiveQuery(['admin', 'webhooks', 'inbound-events'], () =>
    adminWebhooksApi.listInboundEvents({ limit: 100 }),
  );

  const providers = useMemo(() => providersData ?? [], [providersData]);
  const events = useMemo(() => eventsData ?? [], [eventsData]);

  const filtered = useMemo(() => {
    const q = deferredSearch.trim().toLowerCase();
    return events.filter((ev) => {
      if (providerFilter !== ALL_FILTER && ev.providerCode !== providerFilter) return false;
      if (statusFilter !== ALL_FILTER && ev.statusName !== statusFilter) return false;
      if (!q) return true;
      return (
        ev.eventUid.toLowerCase().includes(q) ||
        (ev.externalEventId ?? '').toLowerCase().includes(q) ||
        ev.providerCode.toLowerCase().includes(q) ||
        (ev.eventType ?? '').toLowerCase().includes(q)
      );
    });
  }, [events, deferredSearch, providerFilter, statusFilter]);

  const { mutate: runReprocess } = useAppMutation({
    mutationFn: async (id: number) => {
      setBusyId(id);
      try {
        return await adminWebhooksApi.reprocessInboundEvent(id);
      } finally {
        setBusyId(null);
      }
    },
    success: false,
    onSuccess: () => {
      toast.success(t('admin.webhooks.inboundEvents.toasts.reprocessed'));
      void refetch();
    },
  });

  const kpiCards = [
    {
      label: t('admin.webhooks.inboundEvents.kpi.total'),
      value: events.length,
      icon: ArrowDownToLine,
      toneClass: 'text-primary',
    },
    {
      label: t('admin.webhooks.inboundEvents.kpi.processed'),
      value: events.filter((e) => e.statusName === 'PROCESSED').length,
      icon: CheckCircle2,
      toneClass: 'text-ok',
    },
    {
      label: t('admin.webhooks.inboundEvents.kpi.pending'),
      value: events.filter((e) => e.statusName === 'QUEUED' || e.statusName === 'PROCESSING').length,
      icon: Clock,
      toneClass: 'text-info',
    },
    {
      label: t('admin.webhooks.inboundEvents.kpi.failedOrRejected'),
      value: events.filter((e) => e.statusName === 'FAILED' || e.statusName === 'REJECTED').length,
      icon: AlertTriangle,
      toneClass: 'text-crit',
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

      <div className="flex flex-wrap items-center gap-2">
        <div className="relative min-w-[220px] flex-1">
          <Search className="pointer-events-none absolute top-2.5 left-3 size-3.5 text-muted" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={t('admin.webhooks.inboundEvents.searchPlaceholder')}
            className="h-9 pl-8 text-xs"
          />
        </div>

        <Select value={providerFilter} onValueChange={setProviderFilter}>
          <SelectTrigger className="h-9 w-44 text-xs">
            <SelectValue placeholder={t('admin.webhooks.inboundEvents.providerFilter')} />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={ALL_FILTER}>{t('admin.webhooks.common.all')}</SelectItem>
            {providers.map((p) => (
              <SelectItem key={p.providerCode} value={p.providerCode}>
                {p.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        <Select value={statusFilter} onValueChange={setStatusFilter}>
          <SelectTrigger className="h-9 w-36 text-xs">
            <SelectValue placeholder={t('admin.webhooks.inboundEvents.statusFilter')} />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={ALL_FILTER}>{t('admin.webhooks.common.all')}</SelectItem>
            {INBOUND_EVENT_STATUSES.map((st) => (
              <SelectItem key={st} value={st}>
                {getInboundEventStatusLabel(t, st)}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        <Button
          size="sm"
          variant="outline"
          onClick={() => void refetch()}
          disabled={isFetching}
          className="h-9 gap-1.5 text-xs"
        >
          <RefreshCw className={`size-3.5 ${isFetching ? 'animate-spin' : ''}`} />
          <span>{t('admin.webhooks.common.refresh')}</span>
        </Button>
      </div>

      {filtered.length === 0 ? (
        <WebhooksEmptyCard
          bordered
          icon={<ArrowDownToLine className="size-5 text-muted" />}
          title={t('admin.webhooks.inboundEvents.emptyTitle')}
          description={t('admin.webhooks.inboundEvents.emptyDesc')}
        />
      ) : (
        <div className="overflow-x-auto rounded-xl border border-border bg-surface shadow-xs">
          <Table className="w-full table-fixed border-collapse text-left text-xs">
            <TableHeader>
              <TableRow className="border-b border-border bg-surface-subtle text-[11px] font-semibold tracking-wider text-muted uppercase">
                <TableHead className="w-56 px-4 py-2.5 whitespace-nowrap">
                  {t('admin.webhooks.inboundEvents.table.event')}
                </TableHead>
                <TableHead className="w-44 px-3 py-2.5 whitespace-nowrap">
                  {t('admin.webhooks.inboundEvents.table.provider')}
                </TableHead>
                <TableHead className="w-36 px-3 py-2.5 whitespace-nowrap">
                  {t('admin.webhooks.inboundEvents.table.attempts')}
                </TableHead>
                <TableHead className="w-32 px-3 py-2.5 whitespace-nowrap">
                  {t('admin.webhooks.inboundEvents.table.sourceIp')}
                </TableHead>
                <TableHead className="w-28 px-3 py-2.5 whitespace-nowrap">
                  {t('admin.webhooks.inboundEvents.table.status')}
                </TableHead>
                <TableHead className="w-40 px-3 py-2.5 whitespace-nowrap">
                  {t('admin.webhooks.inboundEvents.table.receivedAt')}
                </TableHead>
                <TableHead className="w-28 px-4 py-2.5 text-right whitespace-nowrap">
                  {t('admin.webhooks.common.actions')}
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
                        {ev.eventUid}
                      </div>
                      <div className="truncate font-mono text-[11px] text-muted">
                        {ev.externalEventId ?? t('admin.webhooks.common.none')}
                      </div>
                    </button>
                  </TableCell>
                  <TableCell className="overflow-hidden px-3 py-2.5">
                    <div className="truncate font-mono text-fg">{ev.providerCode}</div>
                    <div className="truncate text-[11px] text-muted">
                      {ev.eventType ?? t('admin.webhooks.common.none')}
                    </div>
                  </TableCell>
                  <TableCell className="px-3 py-2.5 font-mono text-[11px]">
                    <div className="text-fg">
                      {ev.attemptCount} / {ev.maxAttempts}
                    </div>
                    {ev.duplicateCount > 0 && (
                      <div className="text-warn">
                        {t('admin.webhooks.inboundEvents.duplicateCount', {
                          count: ev.duplicateCount,
                        })}
                      </div>
                    )}
                  </TableCell>
                  <TableCell className="px-3 py-2.5 font-mono text-[11px] text-muted">
                    {ev.sourceIpMasked ?? t('admin.webhooks.common.none')}
                  </TableCell>
                  <TableCell className="px-3 py-2.5">
                    <Badge tone={inboundEventStatusTone(ev.statusName)} variant="soft">
                      {getInboundEventStatusLabel(t, ev.statusName)}
                    </Badge>
                  </TableCell>
                  <TableCell className="px-3 py-2.5 font-mono text-[11px] text-muted">
                    {formatDateTime(ev.receivedAt, locale)}
                  </TableCell>
                  <TableCell className="px-4 py-2.5 text-right">
                    <div className="inline-flex items-center justify-end gap-1">
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => setDetailId(ev.id)}
                        title={t('admin.webhooks.common.detail')}
                        aria-label={t('admin.webhooks.common.detail')}
                        className="h-7 w-7 p-0"
                      >
                        <Eye className="size-3.5" />
                      </Button>
                      {canReprocess && ev.statusName === 'FAILED' && (
                        <Button
                          size="sm"
                          variant="ghost"
                          disabled={busyId === ev.id}
                          onClick={() => runReprocess(ev.id)}
                          title={t('admin.webhooks.inboundEvents.reprocessAction')}
                          aria-label={t('admin.webhooks.inboundEvents.reprocessAction')}
                          className="h-7 w-7 p-0"
                        >
                          <RotateCcw className="size-3.5" />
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

      <InboundEventDrawer
        eventId={detailId}
        open={Boolean(detailId)}
        onOpenChange={(open) => {
          if (!open) setDetailId(null);
        }}
        canReprocess={canReprocess}
        onReprocessed={() => void refetch()}
      />
    </div>
  );
};

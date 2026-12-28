import React, { useDeferredValue, useMemo, useState } from 'react';
import { Activity, CheckCircle2, Clock, Eye, RefreshCw, RotateCcw, Search, XCircle } from 'lucide-react';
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
import { WebhookDeliveryDrawer } from './OutboundWebhookDialogs';
import { WebhooksEmptyCard } from './WebhooksEmptyCard';
import {
  ALL_FILTER,
  DELIVERY_STATUSES,
  deliveryStatusTone,
  getDeliveryStatusLabel,
  getTriggerSourceLabel,
  TRIGGER_SOURCES,
} from './webhooks-helpers';

export const OutboundDeliveriesTab: React.FC = () => {
  const { t, locale } = useLocale();
  const { isSuperAdmin, hasPermission } = useAdminAuth();
  const canReplay = isSuperAdmin || hasPermission('webhooks.replay') || hasPermission('webhooks.manage');

  const [search, setSearch] = useState('');
  const deferredSearch = useDeferredValue(search);
  const [endpointFilter, setEndpointFilter] = useState(ALL_FILTER);
  const [statusFilter, setStatusFilter] = useState(ALL_FILTER);
  const [sourceFilter, setSourceFilter] = useState(ALL_FILTER);

  const [detailId, setDetailId] = useState<number | null>(null);
  const [busyId, setBusyId] = useState<number | null>(null);

  const { data: endpointsData } = useLiveQuery(['admin', 'webhooks', 'endpoints'], () =>
    adminWebhooksApi.listEndpoints({ limit: 100 }),
  );

  const {
    data: deliveriesData,
    isFetching,
    refetch,
  } = useLiveQuery(['admin', 'webhooks', 'deliveries'], () =>
    adminWebhooksApi.listDeliveries({ limit: 100 }),
  );

  const endpoints = useMemo(() => endpointsData ?? [], [endpointsData]);
  const deliveries = useMemo(() => deliveriesData ?? [], [deliveriesData]);

  const filtered = useMemo(() => {
    const q = deferredSearch.trim().toLowerCase();
    return deliveries.filter((dlv) => {
      if (endpointFilter !== ALL_FILTER && String(dlv.endpointId) !== endpointFilter) return false;
      if (statusFilter !== ALL_FILTER && dlv.statusName !== statusFilter) return false;
      if (sourceFilter !== ALL_FILTER && dlv.triggerSource !== sourceFilter) return false;
      if (!q) return true;
      return (
        dlv.deliveryUid.toLowerCase().includes(q) ||
        dlv.eventName.toLowerCase().includes(q) ||
        (dlv.lastErrorMessage ?? '').toLowerCase().includes(q)
      );
    });
  }, [deliveries, deferredSearch, endpointFilter, statusFilter, sourceFilter]);

  const { mutate: runQuickReplay } = useAppMutation({
    mutationFn: async (id: number) => {
      setBusyId(id);
      try {
        return await adminWebhooksApi.replayDelivery(id);
      } finally {
        setBusyId(null);
      }
    },
    success: false,
    onSuccess: () => {
      toast.success(t('admin.webhooks.deliveries.toasts.replayed'));
      void refetch();
    },
  });

  const kpiCards = [
    {
      label: t('admin.webhooks.deliveries.kpi.total'),
      value: deliveries.length,
      icon: Activity,
      toneClass: 'text-primary',
    },
    {
      label: t('admin.webhooks.deliveries.kpi.delivered'),
      value: deliveries.filter((d) => d.statusName === 'DELIVERED').length,
      icon: CheckCircle2,
      toneClass: 'text-ok',
    },
    {
      label: t('admin.webhooks.deliveries.kpi.inProgress'),
      value: deliveries.filter((d) => d.statusName === 'PENDING' || d.statusName === 'RETRYING').length,
      icon: Clock,
      toneClass: 'text-info',
    },
    {
      label: t('admin.webhooks.deliveries.kpi.failed'),
      value: deliveries.filter((d) => d.statusName === 'FAILED').length,
      icon: XCircle,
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
            placeholder={t('admin.webhooks.deliveries.searchPlaceholder')}
            className="h-9 pl-8 text-xs"
          />
        </div>

        <Select value={endpointFilter} onValueChange={setEndpointFilter}>
          <SelectTrigger className="h-9 w-44 text-xs">
            <SelectValue placeholder={t('admin.webhooks.deliveries.endpointFilter')} />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={ALL_FILTER}>{t('admin.webhooks.common.all')}</SelectItem>
            {endpoints.map((ep) => (
              <SelectItem key={ep.id} value={String(ep.id)}>
                {ep.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        <Select value={statusFilter} onValueChange={setStatusFilter}>
          <SelectTrigger className="h-9 w-36 text-xs">
            <SelectValue placeholder={t('admin.webhooks.deliveries.statusFilter')} />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={ALL_FILTER}>{t('admin.webhooks.common.all')}</SelectItem>
            {DELIVERY_STATUSES.map((st) => (
              <SelectItem key={st} value={st}>
                {getDeliveryStatusLabel(t, st)}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        <Select value={sourceFilter} onValueChange={setSourceFilter}>
          <SelectTrigger className="h-9 w-40 text-xs">
            <SelectValue placeholder={t('admin.webhooks.deliveries.sourceFilter')} />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={ALL_FILTER}>{t('admin.webhooks.common.all')}</SelectItem>
            {TRIGGER_SOURCES.map((src) => (
              <SelectItem key={src} value={src}>
                {getTriggerSourceLabel(t, src)}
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
          icon={<Activity className="size-5 text-muted" />}
          title={t('admin.webhooks.deliveries.emptyTitle')}
          description={t('admin.webhooks.deliveries.emptyDesc')}
        />
      ) : (
        <div className="overflow-x-auto rounded-xl border border-border bg-surface shadow-xs">
          <Table className="w-full table-fixed border-collapse text-left text-xs">
            <TableHeader>
              <TableRow className="border-b border-border bg-surface-subtle text-[11px] font-semibold tracking-wider text-muted uppercase">
                <TableHead className="w-56 px-4 py-2.5 whitespace-nowrap">
                  {t('admin.webhooks.deliveries.table.delivery')}
                </TableHead>
                <TableHead className="w-48 px-3 py-2.5 whitespace-nowrap">
                  {t('admin.webhooks.deliveries.table.endpoint')}
                </TableHead>
                <TableHead className="w-32 px-3 py-2.5 whitespace-nowrap">
                  {t('admin.webhooks.deliveries.table.attempts')}
                </TableHead>
                <TableHead className="w-32 px-3 py-2.5 whitespace-nowrap">
                  {t('admin.webhooks.deliveries.table.source')}
                </TableHead>
                <TableHead className="w-32 px-3 py-2.5 whitespace-nowrap">
                  {t('admin.webhooks.deliveries.table.status')}
                </TableHead>
                <TableHead className="w-40 px-3 py-2.5 whitespace-nowrap">
                  {t('admin.webhooks.deliveries.table.createdAt')}
                </TableHead>
                <TableHead className="w-28 px-4 py-2.5 text-right whitespace-nowrap">
                  {t('admin.webhooks.common.actions')}
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody className="divide-y divide-border">
              {filtered.map((dlv) => (
                <TableRow key={dlv.id} className="hover:bg-surface-subtle/60">
                  <TableCell className="overflow-hidden px-4 py-2.5">
                    <button
                      type="button"
                      onClick={() => setDetailId(dlv.id)}
                      className="block w-full min-w-0 max-w-full overflow-hidden text-left"
                    >
                      <div className="truncate font-mono font-medium text-fg hover:text-primary">
                        {dlv.deliveryUid}
                      </div>
                      <div className="truncate font-mono text-[11px] text-muted">
                        {dlv.eventName}
                      </div>
                    </button>
                  </TableCell>
                  <TableCell className="overflow-hidden px-3 py-2.5">
                    <div className="truncate font-medium text-fg">
                      {dlv.endpointName ?? `#${dlv.endpointId}`}
                    </div>
                    {dlv.endpointUrl && (
                      <div className="truncate font-mono text-[11px] text-muted">
                        {dlv.endpointUrl}
                      </div>
                    )}
                  </TableCell>
                  <TableCell className="px-3 py-2.5 font-mono text-[11px]">
                    <div className="text-fg">
                      {dlv.attemptCount} / {dlv.maxAttempts}
                    </div>
                    <div className="text-muted">
                      {dlv.lastHttpStatus ?? t('admin.webhooks.common.none')}
                    </div>
                  </TableCell>
                  <TableCell className="px-3 py-2.5">
                    <Badge tone="info" variant="outline">
                      {getTriggerSourceLabel(t, dlv.triggerSource)}
                    </Badge>
                  </TableCell>
                  <TableCell className="px-3 py-2.5">
                    <Badge tone={deliveryStatusTone(dlv.statusName)} variant="soft">
                      {getDeliveryStatusLabel(t, dlv.statusName)}
                    </Badge>
                  </TableCell>
                  <TableCell className="px-3 py-2.5 font-mono text-[11px] text-muted">
                    {formatDateTime(dlv.createdAt, locale)}
                  </TableCell>
                  <TableCell className="px-4 py-2.5 text-right">
                    <div className="inline-flex items-center justify-end gap-1">
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => setDetailId(dlv.id)}
                        title={t('admin.webhooks.common.detail')}
                        aria-label={t('admin.webhooks.common.detail')}
                        className="h-7 w-7 p-0"
                      >
                        <Eye className="size-3.5" />
                      </Button>
                      {canReplay && (
                        <Button
                          size="sm"
                          variant="ghost"
                          disabled={busyId === dlv.id}
                          onClick={() => runQuickReplay(dlv.id)}
                          title={t('admin.webhooks.deliveries.replayAction')}
                          aria-label={t('admin.webhooks.deliveries.replayAction')}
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

      <WebhookDeliveryDrawer
        deliveryId={detailId}
        open={Boolean(detailId)}
        onOpenChange={(open) => {
          if (!open) setDetailId(null);
        }}
        canReplay={canReplay}
        onReplayed={() => void refetch()}
      />
    </div>
  );
};

import React, { useDeferredValue, useMemo, useState } from 'react';
import {
  Activity,
  Ban,
  CheckCircle2,
  RefreshCw,
  RotateCcw,
  Search,
  XCircle,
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
import { adminNotificationsApi } from '../../services/admin-notifications.api';
import { NotificationEmptyCard } from './NotificationEmptyCard';
import {
  ALL_FILTER,
  DELIVERY_STATUS_OPTIONS,
  EXTERNAL_CHANNEL_OPTIONS,
  deliveryStatusTone,
} from './notification-helpers';

export const DeliveriesTab: React.FC = () => {
  const { t, locale } = useLocale();
  const { isSuperAdmin, hasPermission } = useAdminAuth();
  const canSend =
    isSuperAdmin ||
    hasPermission('notification-delivery.send') ||
    hasPermission('notifications.send');

  const [search, setSearch] = useState('');
  const deferredSearch = useDeferredValue(search);
  const [channelFilter, setChannelFilter] = useState(ALL_FILTER);
  const [statusFilter, setStatusFilter] = useState(ALL_FILTER);

  const { data: quotaSummary, refetch: refetchQuota } = useLiveQuery(
    ['admin', 'notifications', 'quota'],
    () => adminNotificationsApi.getQuotaSummary(),
  );

  const {
    data: deliveriesData,
    isFetching,
    refetch,
  } = useLiveQuery(['admin', 'notifications', 'deliveries'], () =>
    adminNotificationsApi.listDeliveries(),
  );

  const deliveries = useMemo(() => deliveriesData ?? [], [deliveriesData]);

  const kpi = useMemo(() => {
    let succeeded = 0;
    let failed = 0;
    let suppressed = 0;
    for (const d of deliveries) {
      if (d.statusName === 'SENT' || d.statusName === 'DELIVERED') succeeded += 1;
      if (d.statusName === 'FAILED') failed += 1;
      if (d.statusName === 'SUPPRESSED') suppressed += 1;
    }
    return { total: deliveries.length, succeeded, failed, suppressed };
  }, [deliveries]);

  const filtered = useMemo(() => {
    const q = deferredSearch.trim().toLowerCase();
    return deliveries.filter((d) => {
      if (channelFilter !== ALL_FILTER && d.channelName !== channelFilter) return false;
      if (statusFilter !== ALL_FILTER && d.statusName !== statusFilter) return false;
      if (!q) return true;
      return (
        d.destination.toLowerCase().includes(q) ||
        (d.renderedSubject ?? '').toLowerCase().includes(q) ||
        d.providerCode.toLowerCase().includes(q)
      );
    });
  }, [deliveries, deferredSearch, channelFilter, statusFilter]);

  const refreshAll = () => {
    void refetch();
    void refetchQuota();
  };

  const { mutate: runRetryOne, isPending: isRetryingOne } = useAppMutation({
    mutationFn: (id: number) => adminNotificationsApi.retryDelivery(id),
    success: false,
    onSuccess: (_res, id) => {
      toast.success(t('admin.notifications.toast.retriedOne', { id }));
      refreshAll();
    },
  });

  const { mutate: runRetryDue, isPending: isRetryingDue } = useAppMutation({
    mutationFn: () => adminNotificationsApi.retryDueDeliveries(),
    success: false,
    onSuccess: (res) => {
      toast.success(
        t('admin.notifications.toast.retriedDue', {
          retried: formatNumber(res.retriedCount, locale),
          succeeded: formatNumber(res.succeededCount, locale),
        }),
      );
      refreshAll();
    },
  });

  const kpiCards = [
    {
      label: t('admin.notifications.deliveries.kpi.total'),
      value: kpi.total,
      icon: Activity,
      toneClass: 'text-primary',
    },
    {
      label: t('admin.notifications.deliveries.kpi.succeeded'),
      value: kpi.succeeded,
      icon: CheckCircle2,
      toneClass: 'text-ok',
    },
    {
      label: t('admin.notifications.deliveries.kpi.failed'),
      value: kpi.failed,
      icon: XCircle,
      toneClass: 'text-crit',
    },
    {
      label: t('admin.notifications.deliveries.kpi.suppressed'),
      value: kpi.suppressed,
      icon: Ban,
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
              <div className="mt-1.5 font-mono text-2xl font-semibold text-fg">
                {formatNumber(card.value, locale)}
              </div>
            </div>
          );
        })}
      </div>

      {quotaSummary && (
        <section className="space-y-3 rounded-xl border border-border bg-surface p-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex items-center gap-2 font-semibold text-fg">
              <span>{t('admin.notifications.deliveries.quotaTitle')}</span>
              {quotaSummary.hardStopOnExceed && (
                <Badge variant="soft" tone="warn">
                  {t('admin.notifications.deliveries.hardStopBadge')}
                </Badge>
              )}
            </div>
            <span className="font-mono text-muted">
              {t('admin.notifications.deliveries.monthlyCostLabel', {
                cost: formatNumber(quotaSummary.totalMonthlyCost, locale),
                currency: quotaSummary.currency,
              })}
            </span>
          </div>

          <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
            {quotaSummary.channels.map((ch) => {
              const pct = Math.min(100, Math.round(ch.dailyUsagePercent));
              return (
                <div
                  key={ch.channelName}
                  className="space-y-1.5 rounded-lg border border-border bg-surface-subtle/40 p-2.5 text-xs"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-fg">
                      {t(`admin.notifications.channels.${ch.channelName}`)}
                    </span>
                    <span className="font-mono text-[11px] text-muted">{ch.providerCode}</span>
                  </div>
                  <div className="font-mono text-[11px] text-muted">
                    {ch.dailyQuotaLimit > 0
                      ? t('admin.notifications.deliveries.dailyProgress', {
                          sent: formatNumber(ch.dailySent, locale),
                          limit: formatNumber(ch.dailyQuotaLimit, locale),
                        })
                      : t('admin.notifications.deliveries.unlimitedQuota', {
                          sent: formatNumber(ch.dailySent, locale),
                        })}
                  </div>
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-surface-subtle">
                    <div
                      className={ch.isQuotaExceeded ? 'h-full bg-crit' : 'h-full bg-primary'}
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border bg-surface p-3">
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative w-64">
            <Search className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-muted" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={t('admin.notifications.deliveries.searchPlaceholder')}
              className="pl-8"
            />
          </div>

          <Select value={channelFilter} onValueChange={setChannelFilter}>
            <SelectTrigger className="w-32">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={ALL_FILTER}>{t('admin.notifications.common.allChannels')}</SelectItem>
              {EXTERNAL_CHANNEL_OPTIONS.map((ch) => (
                <SelectItem key={ch} value={ch}>
                  {t(`admin.notifications.channels.${ch}`)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          <Select value={statusFilter} onValueChange={setStatusFilter}>
            <SelectTrigger className="w-36">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={ALL_FILTER}>{t('admin.notifications.common.allStatuses')}</SelectItem>
              {DELIVERY_STATUS_OPTIONS.map((st) => (
                <SelectItem key={st} value={st}>
                  {t(`admin.notifications.deliveryStatuses.${st}`)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <div className="flex items-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={isFetching}
            onClick={refreshAll}
          >
            <RefreshCw className={`mr-1.5 size-3.5 ${isFetching ? 'animate-spin' : ''}`} />
            {t('admin.notifications.common.refresh')}
          </Button>

          {canSend && (
            <Button
              type="button"
              size="sm"
              disabled={isRetryingDue}
              onClick={() => runRetryDue()}
            >
              <RotateCcw className="mr-1.5 size-3.5" />
              {isRetryingDue
                ? t('admin.notifications.deliveries.retryingDue')
                : t('admin.notifications.deliveries.retryDue')}
            </Button>
          )}
        </div>
      </div>

      {filtered.length === 0 ? (
        <NotificationEmptyCard
          bordered
          icon={<Activity className="size-6 text-muted" />}
          title={t('admin.notifications.deliveries.emptyTitle')}
          description={t('admin.notifications.deliveries.emptyDescription')}
        />
      ) : (
        <div className="overflow-x-auto rounded-xl border border-border bg-surface">
          <Table className="w-full table-fixed text-left text-xs">
            <TableHeader className="border-b border-border bg-surface-subtle/60 text-[11px] font-semibold uppercase tracking-wide text-muted">
              <TableRow>
                <TableHead className="px-4 py-2.5">
                  {t('admin.notifications.deliveries.columns.destination')}
                </TableHead>
                <TableHead className="w-24 px-3 py-2.5">
                  {t('admin.notifications.deliveries.columns.channel')}
                </TableHead>
                <TableHead className="w-20 px-3 py-2.5 text-center">
                  {t('admin.notifications.deliveries.columns.attempts')}
                </TableHead>
                <TableHead className="w-24 px-3 py-2.5">
                  {t('admin.notifications.deliveries.columns.cost')}
                </TableHead>
                <TableHead className="w-28 px-3 py-2.5">
                  {t('admin.notifications.deliveries.columns.status')}
                </TableHead>
                <TableHead className="w-36 px-3 py-2.5">
                  {t('admin.notifications.deliveries.columns.queuedAt')}
                </TableHead>
                <TableHead className="w-24 px-4 py-2.5 text-right whitespace-nowrap">
                  {t('admin.notifications.deliveries.columns.actions')}
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody className="divide-y divide-border">
              {filtered.map((d) => (
                <TableRow key={d.id} className="transition-colors hover:bg-surface-subtle/40">
                  <TableCell className="overflow-hidden px-4 py-3">
                    <div className="truncate font-semibold text-fg">{d.destination}</div>
                    <div className="mt-0.5 truncate font-mono text-[11px] text-muted">
                      {[d.providerCode, d.renderedSubject || d.errorMessage]
                        .filter(Boolean)
                        .join(' · ')}
                    </div>
                  </TableCell>
                  <TableCell className="px-3 py-3 whitespace-nowrap">
                    <Badge variant="outline" tone="unknown">
                      {t(`admin.notifications.channels.${d.channelName}`)}
                    </Badge>
                  </TableCell>
                  <TableCell className="px-3 py-3 text-center font-mono text-fg whitespace-nowrap">
                    {`${formatNumber(d.attemptCount, locale)} / ${formatNumber(d.maxAttempts, locale)}`}
                  </TableCell>
                  <TableCell className="px-3 py-3 font-mono text-[11px] text-fg whitespace-nowrap">
                    {`${formatNumber(d.estimatedCost, locale)} ${d.currency}`}
                  </TableCell>
                  <TableCell className="px-3 py-3 whitespace-nowrap">
                    <Badge variant="soft" tone={deliveryStatusTone(d.statusName)}>
                      {t(`admin.notifications.deliveryStatuses.${d.statusName}`)}
                    </Badge>
                  </TableCell>
                  <TableCell className="px-3 py-3 font-mono text-[11px] text-muted">
                    {formatDateTime(d.queuedAt, locale)}
                  </TableCell>
                  <TableCell className="px-4 py-3 text-right">
                    {canSend && d.statusName === 'FAILED' && (
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        disabled={isRetryingOne}
                        title={t('admin.notifications.deliveries.retryOne')}
                        aria-label={t('admin.notifications.deliveries.retryOne')}
                        onClick={() => runRetryOne(d.id)}
                      >
                        <RotateCcw className="size-3.5 text-primary" />
                      </Button>
                    )}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}
    </div>
  );
};

import React, { useDeferredValue, useMemo, useState } from 'react';
import { Bell, CheckCheck, Eye, FilterX, Plus, RefreshCw, Search, Send } from 'lucide-react';
import { useLiveQuery } from '@core/data';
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
  Table,
  TableHeader,
  TableBody,
  TableRow,
  TableHead,
  TableCell,
} from '@core/ui/primitives';
import { useAdminAuth } from '../../context/admin-auth-context';
import { adminNotificationsApi } from '../../services/admin-notifications.api';
import { DispatchDetailDrawer, SendNotificationDialog } from './NotificationDialogs';
import { NotificationEmptyCard } from './NotificationEmptyCard';
import {
  ALL_FILTER,
  CATEGORY_OPTIONS,
  PRIORITY_OPTIONS,
  priorityTone,
} from './notification-helpers';

export const DispatchesTab: React.FC = () => {
  const { t, locale } = useLocale();
  const { isSuperAdmin, hasPermission } = useAdminAuth();
  const canSend = isSuperAdmin || hasPermission('notifications.send');

  const [search, setSearch] = useState('');
  const deferredSearch = useDeferredValue(search);
  const [categoryFilter, setCategoryFilter] = useState(ALL_FILTER);
  const [priorityFilter, setPriorityFilter] = useState(ALL_FILTER);

  const [sendOpen, setSendOpen] = useState(false);
  const [detailId, setDetailId] = useState<number | null>(null);

  const {
    data: dispatchesData,
    isFetching,
    refetch,
  } = useLiveQuery(['admin', 'notifications', 'dispatches'], () =>
    adminNotificationsApi.listDispatches({ limit: 100 }),
  );

  const dispatches = useMemo(() => dispatchesData ?? [], [dispatchesData]);

  const kpi = useMemo(() => {
    let delivered = 0;
    let read = 0;
    let skipped = 0;
    for (const d of dispatches) {
      delivered += d.totalDelivered;
      read += d.readCount;
      skipped += d.totalSkippedByPref;
    }
    return { total: dispatches.length, delivered, read, skipped };
  }, [dispatches]);

  const filtered = useMemo(() => {
    const q = deferredSearch.trim().toLowerCase();
    return dispatches.filter((d) => {
      if (categoryFilter !== ALL_FILTER && d.categoryName !== categoryFilter) return false;
      if (priorityFilter !== ALL_FILTER && d.priorityName !== priorityFilter) return false;
      if (!q) return true;
      return (
        d.title.toLowerCase().includes(q) ||
        d.code.toLowerCase().includes(q) ||
        d.content.toLowerCase().includes(q)
      );
    });
  }, [dispatches, deferredSearch, categoryFilter, priorityFilter]);

  const kpiCards = [
    {
      label: t('admin.notifications.dispatches.kpi.total'),
      value: kpi.total,
      icon: Bell,
      toneClass: 'text-primary',
    },
    {
      label: t('admin.notifications.dispatches.kpi.delivered'),
      value: kpi.delivered,
      icon: Send,
      toneClass: 'text-info',
    },
    {
      label: t('admin.notifications.dispatches.kpi.read'),
      value: kpi.read,
      icon: CheckCheck,
      toneClass: 'text-ok',
    },
    {
      label: t('admin.notifications.dispatches.kpi.skipped'),
      value: kpi.skipped,
      icon: FilterX,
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

      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border bg-surface p-3">
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative w-64">
            <Search className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-muted" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={t('admin.notifications.dispatches.searchPlaceholder')}
              className="pl-8"
            />
          </div>

          <Select value={categoryFilter} onValueChange={setCategoryFilter}>
            <SelectTrigger className="w-40">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={ALL_FILTER}>
                {t('admin.notifications.common.allCategories')}
              </SelectItem>
              {CATEGORY_OPTIONS.map((opt) => (
                <SelectItem key={opt} value={opt}>
                  {t(`admin.notifications.categories.${opt}`)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          <Select value={priorityFilter} onValueChange={setPriorityFilter}>
            <SelectTrigger className="w-36">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={ALL_FILTER}>
                {t('admin.notifications.common.allPriorities')}
              </SelectItem>
              {PRIORITY_OPTIONS.map((opt) => (
                <SelectItem key={opt} value={opt}>
                  {t(`admin.notifications.priorities.${opt}`)}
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
            onClick={() => void refetch()}
          >
            <RefreshCw className={`mr-1.5 size-3.5 ${isFetching ? 'animate-spin' : ''}`} />
            {t('admin.notifications.common.refresh')}
          </Button>

          {canSend && (
            <Button type="button" size="sm" onClick={() => setSendOpen(true)}>
              <Plus className="mr-1.5 size-3.5" />
              {t('admin.notifications.dispatches.sendNew')}
            </Button>
          )}
        </div>
      </div>

      {filtered.length === 0 ? (
        <NotificationEmptyCard
          bordered
          icon={<Bell className="size-6 text-muted" />}
          title={t('admin.notifications.dispatches.emptyTitle')}
          description={t('admin.notifications.dispatches.emptyDescription')}
        />
      ) : (
        <div className="overflow-x-auto rounded-xl border border-border bg-surface">
          <Table className="w-full table-fixed text-left text-xs">
            <TableHeader className="border-b border-border bg-surface-subtle/60 text-[11px] font-semibold uppercase tracking-wide text-muted">
              <TableRow>
                <TableHead className="px-4 py-2.5">
                  {t('admin.notifications.dispatches.columns.notification')}
                </TableHead>
                <TableHead className="w-28 px-3 py-2.5">
                  {t('admin.notifications.dispatches.columns.category')}
                </TableHead>
                <TableHead className="w-24 px-3 py-2.5">
                  {t('admin.notifications.dispatches.columns.priority')}
                </TableHead>
                <TableHead className="w-28 px-3 py-2.5">
                  {t('admin.notifications.dispatches.columns.target')}
                </TableHead>
                <TableHead className="w-32 px-3 py-2.5">
                  {t('admin.notifications.dispatches.columns.channels')}
                </TableHead>
                <TableHead className="w-24 px-3 py-2.5 text-center">
                  {t('admin.notifications.dispatches.columns.readRate')}
                </TableHead>
                <TableHead className="w-24 px-4 py-2.5 text-right whitespace-nowrap">
                  {t('admin.notifications.dispatches.columns.actions')}
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody className="divide-y divide-border">
              {filtered.map((d) => (
                <TableRow key={d.id} className="transition-colors hover:bg-surface-subtle/40">
                  <TableCell className="overflow-hidden px-4 py-3">
                    <button
                      type="button"
                      onClick={() => setDetailId(d.id)}
                      className="block w-full min-w-0 max-w-full overflow-hidden text-left font-medium text-fg hover:text-primary"
                    >
                      <div className="truncate font-semibold">{d.title}</div>
                      <div className="mt-0.5 truncate font-mono text-[11px] text-muted">
                        {`${d.code} · ${formatDateTime(d.dispatchedAt, locale)}`}
                      </div>
                    </button>
                  </TableCell>
                  <TableCell className="px-3 py-3 whitespace-nowrap">
                    <Badge variant="outline" tone="unknown">
                      {d.categoryLabel ||
                        t(`admin.notifications.categories.${d.categoryName}`)}
                    </Badge>
                  </TableCell>
                  <TableCell className="px-3 py-3 whitespace-nowrap">
                    <Badge variant="soft" tone={priorityTone(d.priorityName)}>
                      {t(`admin.notifications.priorities.${d.priorityName}`)}
                    </Badge>
                  </TableCell>
                  <TableCell className="px-3 py-3 text-[11px] text-muted whitespace-nowrap">
                    {t(`admin.notifications.targets.${d.targetTypeName}`)}
                  </TableCell>
                  <TableCell className="px-3 py-3">
                    <div className="flex flex-wrap gap-1">
                      {d.channels.slice(0, 2).map((ch) => (
                        <Badge key={ch} variant="soft" tone="info">
                          {t(`admin.notifications.channels.${ch}`)}
                        </Badge>
                      ))}
                    </div>
                  </TableCell>
                  <TableCell className="px-3 py-3 text-center font-mono text-fg whitespace-nowrap">
                    {`${formatNumber(d.readCount, locale)} / ${formatNumber(d.totalDelivered, locale)}`}
                  </TableCell>
                  <TableCell className="px-4 py-3 text-right">
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      title={t('admin.notifications.dispatches.viewDetail')}
                      aria-label={t('admin.notifications.dispatches.viewDetail')}
                      onClick={() => setDetailId(d.id)}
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

      {sendOpen && (
        <SendNotificationDialog
          open={sendOpen}
          onOpenChange={setSendOpen}
          onSent={() => void refetch()}
        />
      )}

      <DispatchDetailDrawer dispatchId={detailId} onClose={() => setDetailId(null)} />
    </div>
  );
};

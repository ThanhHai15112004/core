import React, { useDeferredValue, useMemo, useState } from 'react';
import { Ban, Mail, Plus, RefreshCw, Search, ShieldOff, Smartphone, Trash2 } from 'lucide-react';
import { useAppMutation, useLiveQuery } from '@core/data';
import { useLocale } from '@core/i18n/index';
import { formatDateTime, formatNumber } from '@core/lib/format';
import { ConfirmDialog } from '@core/ui/blocks';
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
import {
  adminNotificationsApi,
  type NotificationSuppressionItem,
} from '../../services/admin-notifications.api';
import { AddSuppressionDialog } from './NotificationDialogs';
import { NotificationEmptyCard } from './NotificationEmptyCard';
import { ALL_FILTER, EXTERNAL_CHANNEL_OPTIONS } from './notification-helpers';

export const SuppressionsTab: React.FC = () => {
  const { t, locale } = useLocale();
  const { isSuperAdmin, hasPermission } = useAdminAuth();
  const canManage =
    isSuperAdmin ||
    hasPermission('notification-delivery.manage') ||
    hasPermission('notifications.manage');

  const [search, setSearch] = useState('');
  const deferredSearch = useDeferredValue(search);
  const [channelFilter, setChannelFilter] = useState(ALL_FILTER);
  const [addOpen, setAddOpen] = useState(false);
  const [removeTarget, setRemoveTarget] = useState<NotificationSuppressionItem | null>(null);

  const {
    data: suppressionsData,
    isFetching,
    refetch,
  } = useLiveQuery(['admin', 'notifications', 'suppressions'], () =>
    adminNotificationsApi.listSuppressions(),
  );

  const suppressions = useMemo(() => suppressionsData ?? [], [suppressionsData]);

  const kpi = useMemo(() => {
    let active = 0;
    let email = 0;
    let smsPush = 0;
    for (const s of suppressions) {
      if (s.isActive) active += 1;
      if (s.channelName === 'EMAIL') email += 1;
      if (s.channelName === 'SMS' || s.channelName === 'PUSH') smsPush += 1;
    }
    return { total: suppressions.length, active, email, smsPush };
  }, [suppressions]);

  const filtered = useMemo(() => {
    const q = deferredSearch.trim().toLowerCase();
    return suppressions.filter((s) => {
      if (channelFilter !== ALL_FILTER && s.channelName !== channelFilter) return false;
      if (!q) return true;
      return (
        s.destination.toLowerCase().includes(q) ||
        (s.errorMessage ?? '').toLowerCase().includes(q) ||
        s.reasonName.toLowerCase().includes(q)
      );
    });
  }, [suppressions, deferredSearch, channelFilter]);

  const { mutate: runRemove, isPending: isRemoving } = useAppMutation({
    mutationFn: (id: number) => adminNotificationsApi.removeSuppression(id),
    success: false,
    onSuccess: () => {
      toast.success(t('admin.notifications.toast.suppressionRemoved'));
      setRemoveTarget(null);
      void refetch();
    },
  });

  const kpiCards = [
    {
      label: t('admin.notifications.suppressions.kpi.total'),
      value: kpi.total,
      icon: Ban,
      toneClass: 'text-primary',
    },
    {
      label: t('admin.notifications.suppressions.kpi.active'),
      value: kpi.active,
      icon: ShieldOff,
      toneClass: 'text-crit',
    },
    {
      label: t('admin.notifications.suppressions.kpi.email'),
      value: kpi.email,
      icon: Mail,
      toneClass: 'text-warn',
    },
    {
      label: t('admin.notifications.suppressions.kpi.smsPush'),
      value: kpi.smsPush,
      icon: Smartphone,
      toneClass: 'text-info',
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
              placeholder={t('admin.notifications.suppressions.searchPlaceholder')}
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

          {canManage && (
            <Button type="button" size="sm" onClick={() => setAddOpen(true)}>
              <Plus className="mr-1.5 size-3.5" />
              {t('admin.notifications.suppressions.addButton')}
            </Button>
          )}
        </div>
      </div>

      {filtered.length === 0 ? (
        <NotificationEmptyCard
          bordered
          icon={<Ban className="size-6 text-muted" />}
          title={t('admin.notifications.suppressions.emptyTitle')}
          description={t('admin.notifications.suppressions.emptyDescription')}
        />
      ) : (
        <div className="overflow-x-auto rounded-xl border border-border bg-surface">
          <Table className="w-full table-fixed text-left text-xs">
            <TableHeader className="border-b border-border bg-surface-subtle/60 text-[11px] font-semibold uppercase tracking-wide text-muted">
              <TableRow>
                <TableHead className="px-4 py-2.5">
                  {t('admin.notifications.suppressions.columns.destination')}
                </TableHead>
                <TableHead className="w-24 px-3 py-2.5">
                  {t('admin.notifications.suppressions.columns.channel')}
                </TableHead>
                <TableHead className="w-40 px-3 py-2.5">
                  {t('admin.notifications.suppressions.columns.reason')}
                </TableHead>
                <TableHead className="w-28 px-3 py-2.5">
                  {t('admin.notifications.suppressions.columns.status')}
                </TableHead>
                <TableHead className="w-40 px-3 py-2.5">
                  {t('admin.notifications.suppressions.columns.suppressedAt')}
                </TableHead>
                <TableHead className="w-24 px-4 py-2.5 text-right whitespace-nowrap">
                  {t('admin.notifications.suppressions.columns.actions')}
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody className="divide-y divide-border">
              {filtered.map((item) => (
                <TableRow key={item.id} className="transition-colors hover:bg-surface-subtle/40">
                  <TableCell className="overflow-hidden px-4 py-3">
                    <div className="truncate font-semibold text-fg">{item.destination}</div>
                    {item.errorMessage && (
                      <div className="mt-0.5 truncate text-[11px] text-muted">
                        {item.errorMessage}
                      </div>
                    )}
                  </TableCell>
                  <TableCell className="px-3 py-3 whitespace-nowrap">
                    <Badge variant="outline" tone="unknown">
                      {t(`admin.notifications.channels.${item.channelName}`)}
                    </Badge>
                  </TableCell>
                  <TableCell className="px-3 py-3 whitespace-nowrap">
                    <Badge variant="soft" tone="warn">
                      {t(`admin.notifications.suppressionReasons.${item.reasonName}`)}
                    </Badge>
                  </TableCell>
                  <TableCell className="px-3 py-3 whitespace-nowrap">
                    <Badge variant="soft" tone={item.isActive ? 'crit' : 'unknown'}>
                      {item.isActive
                        ? t('admin.notifications.suppressions.activeBadge')
                        : t('admin.notifications.suppressions.inactiveBadge')}
                    </Badge>
                  </TableCell>
                  <TableCell className="px-3 py-3 font-mono text-[11px] text-muted">
                    {formatDateTime(item.suppressedAt, locale)}
                  </TableCell>
                  <TableCell className="px-4 py-3 text-right">
                    {canManage && (
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        title={t('admin.notifications.suppressions.removeButton')}
                        aria-label={t('admin.notifications.suppressions.removeButton')}
                        onClick={() => setRemoveTarget(item)}
                      >
                        <Trash2 className="size-3.5 text-crit" />
                      </Button>
                    )}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}

      {addOpen && (
        <AddSuppressionDialog
          open={addOpen}
          onOpenChange={setAddOpen}
          onAdded={() => void refetch()}
        />
      )}

      <ConfirmDialog
        open={removeTarget !== null}
        onOpenChange={(o) => !o && setRemoveTarget(null)}
        title={t('admin.notifications.suppressions.confirmRemoveTitle')}
        description={t('admin.notifications.suppressions.confirmRemoveDesc', {
          destination: removeTarget?.destination ?? '',
        })}
        confirmLabel={t('admin.notifications.suppressions.confirmRemoveBtn')}
        tone="danger"
        loading={isRemoving}
        onConfirm={() => {
          if (removeTarget) runRemove(removeTarget.id);
        }}
      />
    </div>
  );
};

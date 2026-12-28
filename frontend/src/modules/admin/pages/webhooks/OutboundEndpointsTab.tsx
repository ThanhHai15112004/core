import React, { useDeferredValue, useMemo, useState } from 'react';
import {
  AlertOctagon,
  CheckCircle2,
  KeyRound,
  PauseCircle,
  Pencil,
  Play,
  Plus,
  RefreshCw,
  Search,
  Send,
  Trash2,
  Webhook,
} from 'lucide-react';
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
  adminWebhooksApi,
  type WebhookEndpointItem,
} from '../../services/admin-webhooks.api';
import {
  SecretRevealDialog,
  SendTestEventDialog,
  WebhookEndpointDialog,
} from './OutboundWebhookDialogs';
import { WebhooksEmptyCard } from './WebhooksEmptyCard';
import {
  ALL_FILTER,
  ENDPOINT_STATUSES,
  endpointStatusTone,
  getEndpointStatusLabel,
} from './webhooks-helpers';

export const OutboundEndpointsTab: React.FC = () => {
  const { t, locale } = useLocale();
  const { isSuperAdmin, hasPermission } = useAdminAuth();
  const canManage = isSuperAdmin || hasPermission('webhooks.manage');
  const canRotate = isSuperAdmin || hasPermission('webhooks.secret.rotate') || canManage;

  const [search, setSearch] = useState('');
  const deferredSearch = useDeferredValue(search);
  const [statusFilter, setStatusFilter] = useState(ALL_FILTER);

  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<WebhookEndpointItem | null>(null);
  const [testTarget, setTestTarget] = useState<WebhookEndpointItem | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<WebhookEndpointItem | null>(null);
  const [revealSecret, setRevealSecret] = useState<{ secret: string; prefix: string } | null>(null);
  const [busyId, setBusyId] = useState<number | null>(null);

  const { data: catalogData } = useLiveQuery(['admin', 'webhooks', 'catalog'], () =>
    adminWebhooksApi.listEventCatalog(),
  );

  const {
    data: endpointsData,
    isFetching,
    refetch,
  } = useLiveQuery(['admin', 'webhooks', 'endpoints'], () =>
    adminWebhooksApi.listEndpoints({ limit: 100 }),
  );

  const catalog = useMemo(() => catalogData ?? [], [catalogData]);
  const endpoints = useMemo(() => endpointsData ?? [], [endpointsData]);

  const filtered = useMemo(() => {
    const q = deferredSearch.trim().toLowerCase();
    return endpoints.filter((ep) => {
      if (statusFilter !== ALL_FILTER && ep.statusName !== statusFilter) return false;
      if (!q) return true;
      return (
        ep.name.toLowerCase().includes(q) ||
        ep.url.toLowerCase().includes(q) ||
        ep.events.some((ev) => ev.toLowerCase().includes(q))
      );
    });
  }, [endpoints, deferredSearch, statusFilter]);

  const { mutate: rotateSecret } = useAppMutation({
    mutationFn: async (id: number) => {
      setBusyId(id);
      try {
        return await adminWebhooksApi.rotateEndpointSecret(id);
      } finally {
        setBusyId(null);
      }
    },
    success: false,
    onSuccess: (res) => {
      toast.success(t('admin.webhooks.endpoints.toasts.rotated'));
      setRevealSecret({ secret: res.signingSecret, prefix: res.signingSecretPrefix });
      void refetch();
    },
  });

  const { mutate: reactivate } = useAppMutation({
    mutationFn: async (id: number) => {
      setBusyId(id);
      try {
        return await adminWebhooksApi.reactivateEndpoint(id);
      } finally {
        setBusyId(null);
      }
    },
    success: false,
    onSuccess: () => {
      toast.success(t('admin.webhooks.endpoints.toasts.reactivated'));
      void refetch();
    },
  });

  const { mutate: removeEndpoint, isPending: deleting } = useAppMutation({
    mutationFn: (id: number) => adminWebhooksApi.deleteEndpoint(id),
    success: false,
    onSuccess: () => {
      toast.success(t('admin.webhooks.endpoints.toasts.deleted'));
      setDeleteTarget(null);
      void refetch();
    },
  });

  const kpiCards = [
    {
      label: t('admin.webhooks.endpoints.kpi.total'),
      value: endpoints.length,
      icon: Webhook,
      toneClass: 'text-primary',
    },
    {
      label: t('admin.webhooks.endpoints.kpi.active'),
      value: endpoints.filter((e) => e.statusName === 'ACTIVE').length,
      icon: CheckCircle2,
      toneClass: 'text-ok',
    },
    {
      label: t('admin.webhooks.endpoints.kpi.paused'),
      value: endpoints.filter((e) => e.statusName === 'PAUSED').length,
      icon: PauseCircle,
      toneClass: 'text-warn',
    },
    {
      label: t('admin.webhooks.endpoints.kpi.autoDisabled'),
      value: endpoints.filter((e) => e.statusName === 'AUTO_DISABLED').length,
      icon: AlertOctagon,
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
            placeholder={t('admin.webhooks.endpoints.searchPlaceholder')}
            className="h-9 pl-8 text-xs"
          />
        </div>

        <Select value={statusFilter} onValueChange={setStatusFilter}>
          <SelectTrigger className="h-9 w-40 text-xs">
            <SelectValue placeholder={t('admin.webhooks.endpoints.statusFilter')} />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={ALL_FILTER}>{t('admin.webhooks.common.all')}</SelectItem>
            {ENDPOINT_STATUSES.map((st) => (
              <SelectItem key={st} value={st}>
                {getEndpointStatusLabel(t, st)}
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

        {canManage && (
          <Button
            size="sm"
            onClick={() => {
              setEditing(null);
              setDialogOpen(true);
            }}
            className="h-9 gap-1.5 text-xs"
          >
            <Plus className="size-3.5" />
            <span>{t('admin.webhooks.endpoints.addButton')}</span>
          </Button>
        )}
      </div>

      {filtered.length === 0 ? (
        <WebhooksEmptyCard
          bordered
          icon={<Webhook className="size-5 text-muted" />}
          title={t('admin.webhooks.endpoints.emptyTitle')}
          description={t('admin.webhooks.endpoints.emptyDesc')}
        />
      ) : (
        <div className="overflow-x-auto rounded-xl border border-border bg-surface shadow-xs">
          <Table className="w-full table-fixed border-collapse text-left text-xs">
            <TableHeader>
              <TableRow className="border-b border-border bg-surface-subtle text-[11px] font-semibold tracking-wider text-muted uppercase">
                <TableHead className="w-64 px-4 py-2.5 whitespace-nowrap">
                  {t('admin.webhooks.endpoints.table.endpoint')}
                </TableHead>
                <TableHead className="w-48 px-3 py-2.5 whitespace-nowrap">
                  {t('admin.webhooks.endpoints.table.events')}
                </TableHead>
                <TableHead className="w-32 px-3 py-2.5 whitespace-nowrap">
                  {t('admin.webhooks.endpoints.table.policy')}
                </TableHead>
                <TableHead className="w-36 px-3 py-2.5 whitespace-nowrap">
                  {t('admin.webhooks.endpoints.table.status')}
                </TableHead>
                <TableHead className="w-40 px-3 py-2.5 whitespace-nowrap">
                  {t('admin.webhooks.endpoints.table.lastSuccess')}
                </TableHead>
                <TableHead className="w-40 px-4 py-2.5 text-right whitespace-nowrap">
                  {t('admin.webhooks.common.actions')}
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody className="divide-y divide-border">
              {filtered.map((ep) => {
                const isRowBusy = busyId === ep.id;
                const extraCount = ep.events.length > 2 ? ep.events.length - 2 : 0;
                return (
                  <TableRow key={ep.id} className="hover:bg-surface-subtle/60">
                    <TableCell className="overflow-hidden px-4 py-2.5">
                      <div className="truncate font-medium text-fg">{ep.name}</div>
                      <div className="truncate font-mono text-[11px] text-muted">{ep.url}</div>
                    </TableCell>
                    <TableCell className="overflow-hidden px-3 py-2.5">
                      <div className="flex flex-wrap gap-1">
                        {ep.events.slice(0, 2).map((ev) => (
                          <Badge key={ev} tone="info" variant="outline" className="font-mono text-[11px]">
                            {ev}
                          </Badge>
                        ))}
                        {extraCount > 0 && (
                          <span className="text-[11px] text-muted">
                            {t('admin.webhooks.endpoints.moreEvents', { count: extraCount })}
                          </span>
                        )}
                      </div>
                    </TableCell>
                    <TableCell className="px-3 py-2.5 font-mono text-[11px] text-muted">
                      <div>{t('admin.webhooks.common.ms', { value: ep.timeoutMs })}</div>
                      <div>
                        {ep.maxRetries}x / {ep.failureThreshold}
                      </div>
                    </TableCell>
                    <TableCell className="px-3 py-2.5">
                      <Badge tone={endpointStatusTone(ep.statusName)} variant="soft">
                        {getEndpointStatusLabel(t, ep.statusName)}
                      </Badge>
                      {ep.consecutiveFailures > 0 && (
                        <div className="mt-1 text-[11px] text-crit">
                          {t('admin.webhooks.endpoints.consecutiveFail', {
                            count: ep.consecutiveFailures,
                          })}
                        </div>
                      )}
                    </TableCell>
                    <TableCell className="px-3 py-2.5 font-mono text-[11px] text-muted">
                      {ep.lastSuccessAt
                        ? formatDateTime(ep.lastSuccessAt, locale)
                        : t('admin.webhooks.common.none')}
                    </TableCell>
                    <TableCell className="px-4 py-2.5 text-right">
                      <div className="inline-flex items-center justify-end gap-1">
                        {canManage && (
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() => setTestTarget(ep)}
                            title={t('admin.webhooks.endpoints.actions.sendTest')}
                            aria-label={t('admin.webhooks.endpoints.actions.sendTest')}
                            className="h-7 w-7 p-0"
                          >
                            <Send className="size-3.5" />
                          </Button>
                        )}
                        {canRotate && (
                          <Button
                            size="sm"
                            variant="ghost"
                            disabled={isRowBusy}
                            onClick={() => rotateSecret(ep.id)}
                            title={t('admin.webhooks.endpoints.actions.rotateSecret')}
                            aria-label={t('admin.webhooks.endpoints.actions.rotateSecret')}
                            className="h-7 w-7 p-0"
                          >
                            <KeyRound className="size-3.5" />
                          </Button>
                        )}
                        {canManage && ep.statusName !== 'ACTIVE' && (
                          <Button
                            size="sm"
                            variant="ghost"
                            disabled={isRowBusy}
                            onClick={() => reactivate(ep.id)}
                            title={t('admin.webhooks.endpoints.actions.reactivate')}
                            aria-label={t('admin.webhooks.endpoints.actions.reactivate')}
                            className="h-7 w-7 p-0 text-ok hover:text-ok"
                          >
                            <Play className="size-3.5" />
                          </Button>
                        )}
                        {canManage && (
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() => {
                              setEditing(ep);
                              setDialogOpen(true);
                            }}
                            title={t('admin.webhooks.common.edit')}
                            aria-label={t('admin.webhooks.common.edit')}
                            className="h-7 w-7 p-0"
                          >
                            <Pencil className="size-3.5" />
                          </Button>
                        )}
                        {canManage && (
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() => setDeleteTarget(ep)}
                            title={t('admin.webhooks.common.delete')}
                            aria-label={t('admin.webhooks.common.delete')}
                            className="h-7 w-7 p-0 text-crit hover:text-crit"
                          >
                            <Trash2 className="size-3.5" />
                          </Button>
                        )}
                      </div>
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </div>
      )}

      <WebhookEndpointDialog
        open={dialogOpen}
        onOpenChange={setDialogOpen}
        editing={editing}
        catalog={catalog}
        onCreatedWithSecret={(secret, prefix) => {
          setRevealSecret({ secret, prefix });
          void refetch();
        }}
        onUpdated={() => void refetch()}
      />

      <SendTestEventDialog
        endpoint={testTarget}
        open={Boolean(testTarget)}
        onOpenChange={(open) => {
          if (!open) setTestTarget(null);
        }}
        onSent={() => void refetch()}
      />

      <SecretRevealDialog
        open={Boolean(revealSecret)}
        onOpenChange={(open) => {
          if (!open) setRevealSecret(null);
        }}
        secret={revealSecret?.secret ?? null}
        prefix={revealSecret?.prefix}
      />

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onOpenChange={(open) => {
          if (!open) setDeleteTarget(null);
        }}
        title={t('admin.webhooks.common.confirmDeleteTitle')}
        description={t('admin.webhooks.endpoints.confirmDelete', {
          name: deleteTarget?.name ?? '',
        })}
        confirmLabel={t('admin.webhooks.common.delete')}
        tone="danger"
        loading={deleting}
        onConfirm={() => {
          if (deleteTarget) removeEndpoint(deleteTarget.id);
        }}
      />
    </div>
  );
};

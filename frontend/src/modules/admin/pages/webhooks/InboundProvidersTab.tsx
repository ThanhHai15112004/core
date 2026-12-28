import React, { useDeferredValue, useMemo, useState } from 'react';
import {
  ArrowDownToLine,
  CheckCircle2,
  KeyRound,
  PauseCircle,
  Pencil,
  Play,
  Plus,
  RefreshCw,
  Search,
  ShieldCheck,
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
  type InboundWebhookProviderItem,
} from '../../services/admin-webhooks.api';
import { InboundProviderDialog, SimulateInboundDialog } from './InboundWebhookDialogs';
import { SecretRevealDialog } from './OutboundWebhookDialogs';
import { WebhooksEmptyCard } from './WebhooksEmptyCard';
import {
  ALL_FILTER,
  getAuthTypeLabel,
  getInboundProviderStatusLabel,
  INBOUND_PROVIDER_STATUSES,
  inboundProviderStatusTone,
} from './webhooks-helpers';

export const InboundProvidersTab: React.FC = () => {
  const { t, locale } = useLocale();
  const { isSuperAdmin, hasPermission } = useAdminAuth();
  const canManage = isSuperAdmin || hasPermission('inbound-webhooks.manage');
  const canRotate = isSuperAdmin || hasPermission('inbound-webhooks.secret.rotate') || canManage;

  const [search, setSearch] = useState('');
  const deferredSearch = useDeferredValue(search);
  const [statusFilter, setStatusFilter] = useState(ALL_FILTER);

  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<InboundWebhookProviderItem | null>(null);
  const [simTarget, setSimTarget] = useState<InboundWebhookProviderItem | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<InboundWebhookProviderItem | null>(null);
  const [revealSecret, setRevealSecret] = useState<{ secret: string; prefix: string } | null>(null);
  const [busyId, setBusyId] = useState<number | null>(null);

  const {
    data: providersData,
    isFetching,
    refetch,
  } = useLiveQuery(['admin', 'webhooks', 'inbound-providers'], () =>
    adminWebhooksApi.listInboundProviders({ limit: 100 }),
  );

  const providers = useMemo(() => providersData ?? [], [providersData]);

  const filtered = useMemo(() => {
    const q = deferredSearch.trim().toLowerCase();
    return providers.filter((p) => {
      if (statusFilter !== ALL_FILTER && p.statusName !== statusFilter) return false;
      if (!q) return true;
      return (
        p.providerCode.toLowerCase().includes(q) ||
        p.name.toLowerCase().includes(q) ||
        p.receivePath.toLowerCase().includes(q)
      );
    });
  }, [providers, deferredSearch, statusFilter]);

  const { mutate: rotateSecret } = useAppMutation({
    mutationFn: async (id: number) => {
      setBusyId(id);
      try {
        return await adminWebhooksApi.rotateInboundSecret(id, {});
      } finally {
        setBusyId(null);
      }
    },
    success: false,
    onSuccess: (res) => {
      toast.success(t('admin.webhooks.inboundProviders.toasts.rotated'));
      setRevealSecret({ secret: res.signingSecret, prefix: res.signingSecretPrefix });
      void refetch();
    },
  });

  const { mutate: deleteProvider, isPending: deleting } = useAppMutation({
    mutationFn: (id: number) => adminWebhooksApi.deleteInboundProvider(id),
    success: false,
    onSuccess: () => {
      toast.success(t('admin.webhooks.inboundProviders.toasts.deleted'));
      setDeleteTarget(null);
      void refetch();
    },
  });

  const kpiCards = [
    {
      label: t('admin.webhooks.inboundProviders.kpi.total'),
      value: providers.length,
      icon: ArrowDownToLine,
      toneClass: 'text-primary',
    },
    {
      label: t('admin.webhooks.inboundProviders.kpi.active'),
      value: providers.filter((p) => p.statusName === 'ACTIVE').length,
      icon: CheckCircle2,
      toneClass: 'text-ok',
    },
    {
      label: t('admin.webhooks.inboundProviders.kpi.paused'),
      value: providers.filter((p) => p.statusName === 'PAUSED').length,
      icon: PauseCircle,
      toneClass: 'text-warn',
    },
    {
      label: t('admin.webhooks.inboundProviders.kpi.hmacAuth'),
      value: providers.filter((p) => p.authType !== 'STATIC_TOKEN').length,
      icon: ShieldCheck,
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

      <div className="flex flex-wrap items-center gap-2">
        <div className="relative min-w-[220px] flex-1">
          <Search className="pointer-events-none absolute top-2.5 left-3 size-3.5 text-muted" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={t('admin.webhooks.inboundProviders.searchPlaceholder')}
            className="h-9 pl-8 text-xs"
          />
        </div>

        <Select value={statusFilter} onValueChange={setStatusFilter}>
          <SelectTrigger className="h-9 w-40 text-xs">
            <SelectValue placeholder={t('admin.webhooks.inboundProviders.statusFilter')} />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={ALL_FILTER}>{t('admin.webhooks.common.all')}</SelectItem>
            {INBOUND_PROVIDER_STATUSES.map((st) => (
              <SelectItem key={st} value={st}>
                {getInboundProviderStatusLabel(t, st)}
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
            <span>{t('admin.webhooks.inboundProviders.addButton')}</span>
          </Button>
        )}
      </div>

      {filtered.length === 0 ? (
        <WebhooksEmptyCard
          bordered
          icon={<ArrowDownToLine className="size-5 text-muted" />}
          title={t('admin.webhooks.inboundProviders.emptyTitle')}
          description={t('admin.webhooks.inboundProviders.emptyDesc')}
        />
      ) : (
        <div className="overflow-x-auto rounded-xl border border-border bg-surface shadow-xs">
          <Table className="w-full table-fixed border-collapse text-left text-xs">
            <TableHeader>
              <TableRow className="border-b border-border bg-surface-subtle text-[11px] font-semibold tracking-wider text-muted uppercase">
                <TableHead className="w-56 px-4 py-2.5 whitespace-nowrap">
                  {t('admin.webhooks.inboundProviders.table.provider')}
                </TableHead>
                <TableHead className="w-64 px-3 py-2.5 whitespace-nowrap">
                  {t('admin.webhooks.inboundProviders.table.receivePath')}
                </TableHead>
                <TableHead className="w-44 px-3 py-2.5 whitespace-nowrap">
                  {t('admin.webhooks.inboundProviders.table.auth')}
                </TableHead>
                <TableHead className="w-28 px-3 py-2.5 whitespace-nowrap">
                  {t('admin.webhooks.inboundProviders.table.status')}
                </TableHead>
                <TableHead className="w-40 px-3 py-2.5 whitespace-nowrap">
                  {t('admin.webhooks.inboundProviders.table.lastReceived')}
                </TableHead>
                <TableHead className="w-36 px-4 py-2.5 text-right whitespace-nowrap">
                  {t('admin.webhooks.common.actions')}
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody className="divide-y divide-border">
              {filtered.map((p) => (
                <TableRow key={p.id} className="hover:bg-surface-subtle/60">
                  <TableCell className="overflow-hidden px-4 py-2.5">
                    <div className="truncate font-medium text-fg">{p.name}</div>
                    <div className="truncate font-mono text-[11px] text-muted">{p.providerCode}</div>
                  </TableCell>
                  <TableCell className="overflow-hidden px-3 py-2.5">
                    <div className="flex items-center gap-1.5 font-mono text-[11px] text-fg">
                      <span className="truncate">{p.receivePath}</span>
                      <CopyButton value={p.receivePath} />
                    </div>
                  </TableCell>
                  <TableCell className="overflow-hidden px-3 py-2.5">
                    <Badge tone="info" variant="outline">
                      {getAuthTypeLabel(t, p.authType)}
                    </Badge>
                    <div className="mt-1 truncate font-mono text-[11px] text-muted">
                      {p.signatureHeader}
                    </div>
                  </TableCell>
                  <TableCell className="px-3 py-2.5">
                    <Badge tone={inboundProviderStatusTone(p.statusName)} variant="soft">
                      {getInboundProviderStatusLabel(t, p.statusName)}
                    </Badge>
                  </TableCell>
                  <TableCell className="px-3 py-2.5 font-mono text-[11px] text-muted">
                    {p.lastReceivedAt
                      ? formatDateTime(p.lastReceivedAt, locale)
                      : t('admin.webhooks.common.none')}
                  </TableCell>
                  <TableCell className="px-4 py-2.5 text-right">
                    <div className="inline-flex items-center justify-end gap-1">
                      {canManage && (
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() => setSimTarget(p)}
                          title={t('admin.webhooks.inboundProviders.actions.simulate')}
                          aria-label={t('admin.webhooks.inboundProviders.actions.simulate')}
                          className="h-7 w-7 p-0"
                        >
                          <Play className="size-3.5" />
                        </Button>
                      )}
                      {canRotate && (
                        <Button
                          size="sm"
                          variant="ghost"
                          disabled={busyId === p.id}
                          onClick={() => rotateSecret(p.id)}
                          title={t('admin.webhooks.inboundProviders.actions.rotateSecret')}
                          aria-label={t('admin.webhooks.inboundProviders.actions.rotateSecret')}
                          className="h-7 w-7 p-0"
                        >
                          <KeyRound className="size-3.5" />
                        </Button>
                      )}
                      {canManage && (
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() => {
                            setEditing(p);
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
                          onClick={() => setDeleteTarget(p)}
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
              ))}
            </TableBody>
          </Table>
        </div>
      )}

      <InboundProviderDialog
        open={dialogOpen}
        onOpenChange={setDialogOpen}
        editing={editing}
        onCreatedWithSecret={(secret, prefix) => {
          setRevealSecret({ secret, prefix });
          void refetch();
        }}
        onUpdated={() => void refetch()}
      />

      <SimulateInboundDialog
        provider={simTarget}
        open={Boolean(simTarget)}
        onOpenChange={(open) => {
          if (!open) setSimTarget(null);
        }}
        onSimulated={() => void refetch()}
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
        description={t('admin.webhooks.inboundProviders.confirmDelete', {
          name: deleteTarget?.name ?? '',
        })}
        confirmLabel={t('admin.webhooks.common.delete')}
        tone="danger"
        loading={deleting}
        onConfirm={() => {
          if (deleteTarget) deleteProvider(deleteTarget.id);
        }}
      />
    </div>
  );
};

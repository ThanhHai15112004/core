import React, { useDeferredValue, useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  Eye,
  HeartPulse,
  Pause,
  Pencil,
  Play,
  Plus,
  RefreshCw,
  Search,
  Server,
  Star,
  Trash2,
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
  adminProvidersPaymentsApi,
  type ProviderRegistryEntryItem,
} from '../../services/admin-providers-payments.api';
import { ProviderDetailDrawer, ProviderEntryDialog } from './ProviderRegistryDialogs';
import { ProvidersPaymentsEmptyCard } from './ProvidersPaymentsEmptyCard';
import {
  ALL_FILTER,
  getHealthStatusLabel,
  getProviderRoleLabel,
  getProviderStatusLabel,
  getProviderTypeLabel,
  HEALTH_STATUSES,
  healthStatusTone,
  PROVIDER_STATUSES,
  PROVIDER_TYPES,
  providerStatusTone,
} from './providers-payments-helpers';

export const ProviderRegistryTab: React.FC = () => {
  const { t, locale } = useLocale();
  const { isSuperAdmin, hasPermission } = useAdminAuth();
  const canManage = isSuperAdmin || hasPermission('provider-registry.manage');
  const canHealth = isSuperAdmin || hasPermission('provider-registry.health');

  const [search, setSearch] = useState('');
  const deferredSearch = useDeferredValue(search);
  const [typeFilter, setTypeFilter] = useState(ALL_FILTER);
  const [statusFilter, setStatusFilter] = useState(ALL_FILTER);
  const [healthFilter, setHealthFilter] = useState(ALL_FILTER);

  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<ProviderRegistryEntryItem | null>(null);
  const [detailProvider, setDetailProvider] = useState<ProviderRegistryEntryItem | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<ProviderRegistryEntryItem | null>(null);
  const [busyId, setBusyId] = useState<number | null>(null);

  const { data: catalog } = useLiveQuery(['admin', 'providers-payments', 'catalog'], () =>
    adminProvidersPaymentsApi.getCatalog(),
  );

  const { data: dashboard, refetch: refetchDashboard } = useLiveQuery(
    ['admin', 'providers-payments', 'dashboard'],
    () => adminProvidersPaymentsApi.getDashboard(),
  );

  const {
    data: providersData,
    isFetching,
    refetch: refetchProviders,
  } = useLiveQuery(['admin', 'providers-payments', 'providers'], () =>
    adminProvidersPaymentsApi.listProviders({ limit: 100 }),
  );

  const providers = useMemo(() => providersData ?? [], [providersData]);

  const reloadAll = () => {
    void refetchProviders();
    void refetchDashboard();
  };

  const filtered = useMemo(() => {
    const q = deferredSearch.trim().toLowerCase();
    return providers.filter((p) => {
      if (typeFilter !== ALL_FILTER && p.providerType !== typeFilter) return false;
      if (statusFilter !== ALL_FILTER && p.statusName !== statusFilter) return false;
      if (healthFilter !== ALL_FILTER && p.healthStatusName !== healthFilter) return false;
      if (!q) return true;
      return (
        p.providerCode.toLowerCase().includes(q) ||
        p.displayName.toLowerCase().includes(q) ||
        p.driverCode.toLowerCase().includes(q)
      );
    });
  }, [providers, deferredSearch, typeFilter, statusFilter, healthFilter]);

  const { mutate: checkAllHealth, isPending: checkingAll } = useAppMutation({
    mutationFn: () =>
      adminProvidersPaymentsApi.checkAllProvidersHealth(
        typeFilter !== ALL_FILTER ? (typeFilter as ProviderRegistryEntryItem['providerType']) : undefined,
      ),
    success: false,
    onSuccess: (items) => {
      toast.success(
        t('admin.providersPayments.registry.toasts.healthCheckedAll', {
          count: items.length,
        }),
      );
      reloadAll();
    },
  });

  const { mutate: runRowHealth } = useAppMutation({
    mutationFn: async (id: number) => {
      setBusyId(id);
      try {
        return await adminProvidersPaymentsApi.checkProviderHealth(id);
      } finally {
        setBusyId(null);
      }
    },
    success: false,
    onSuccess: (res) => {
      toast.success(
        t('admin.providersPayments.registry.toasts.healthChecked', {
          status: getHealthStatusLabel(t, res.healthStatusName),
        }),
      );
      reloadAll();
    },
  });

  const { mutate: setPrimary } = useAppMutation({
    mutationFn: async (id: number) => {
      setBusyId(id);
      try {
        return await adminProvidersPaymentsApi.setPrimaryProvider(id);
      } finally {
        setBusyId(null);
      }
    },
    success: false,
    onSuccess: () => {
      toast.success(t('admin.providersPayments.registry.toasts.setPrimary'));
      reloadAll();
    },
  });

  const { mutate: togglePause } = useAppMutation({
    mutationFn: async (item: ProviderRegistryEntryItem) => {
      setBusyId(item.id);
      try {
        if (item.statusName === 'PAUSED') {
          return await adminProvidersPaymentsApi.resumeProvider(item.id);
        }
        return await adminProvidersPaymentsApi.pauseProvider(item.id);
      } finally {
        setBusyId(null);
      }
    },
    success: false,
    onSuccess: (res) => {
      toast.success(
        res.statusName === 'PAUSED'
          ? t('admin.providersPayments.registry.toasts.paused')
          : t('admin.providersPayments.registry.toasts.resumed'),
      );
      reloadAll();
    },
  });

  const { mutate: removeProvider, isPending: deleting } = useAppMutation({
    mutationFn: (id: number) => adminProvidersPaymentsApi.deleteProvider(id),
    success: false,
    onSuccess: () => {
      toast.success(t('admin.providersPayments.registry.toasts.deleted'));
      setDeleteTarget(null);
      reloadAll();
    },
  });

  const totals = dashboard?.totals;
  const kpiCards = [
    {
      label: t('admin.providersPayments.registry.kpi.total'),
      value: formatNumber(totals?.totalProviders ?? providers.length, locale),
      icon: Server,
      toneClass: 'text-primary',
    },
    {
      label: t('admin.providersPayments.registry.kpi.healthy'),
      value: formatNumber(
        totals?.healthyCount ?? providers.filter((p) => p.healthStatusName === 'HEALTHY').length,
        locale,
      ),
      icon: CheckCircle2,
      toneClass: 'text-ok',
    },
    {
      label: t('admin.providersPayments.registry.kpi.issues'),
      value: formatNumber(
        (totals?.degradedCount ?? 0) + (totals?.downCount ?? 0) ||
          providers.filter(
            (p) => p.healthStatusName === 'DEGRADED' || p.healthStatusName === 'DOWN',
          ).length,
        locale,
      ),
      icon: AlertTriangle,
      toneClass: 'text-warn',
    },
    {
      label: t('admin.providersPayments.registry.kpi.avgLatency'),
      value:
        totals?.overallAvgLatencyMs !== null && totals?.overallAvgLatencyMs !== undefined
          ? t('admin.providersPayments.common.ms', {
              value: Math.round(totals.overallAvgLatencyMs),
            })
          : t('admin.providersPayments.common.none'),
      icon: Activity,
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
              <div className="mt-1.5 font-mono text-2xl font-semibold text-fg">{card.value}</div>
            </div>
          );
        })}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border bg-surface px-4 py-2.5 shadow-xs">
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <Badge tone={dashboard?.policy.fallbackEnabled ? 'ok' : 'unknown'} variant="soft">
            {dashboard?.policy.fallbackEnabled
              ? t('admin.providersPayments.registry.policyStrip.fallbackOn')
              : t('admin.providersPayments.registry.policyStrip.fallbackOff')}
          </Badge>
          <Badge tone={dashboard?.policy.unitRoutingEnabled ? 'info' : 'unknown'} variant="soft">
            {dashboard?.policy.unitRoutingEnabled
              ? t('admin.providersPayments.registry.policyStrip.unitRoutingOn')
              : t('admin.providersPayments.registry.policyStrip.unitRoutingOff')}
          </Badge>
          {dashboard?.windowMinutes && (
            <span className="font-mono text-[11px] text-muted">
              {t('admin.providersPayments.registry.policyStrip.window', {
                minutes: dashboard.windowMinutes,
              })}
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {canHealth && (
            <Button
              size="sm"
              variant="outline"
              disabled={checkingAll}
              onClick={() => checkAllHealth()}
              className="h-8 gap-1.5 text-xs"
            >
              <HeartPulse className="size-3.5" />
              <span>
                {checkingAll
                  ? t('admin.providersPayments.registry.actions.checkingAll')
                  : t('admin.providersPayments.registry.actions.checkAllHealth')}
              </span>
            </Button>
          )}
          {canManage && (
            <Button
              size="sm"
              onClick={() => {
                setEditing(null);
                setDialogOpen(true);
              }}
              className="h-8 gap-1.5 text-xs"
            >
              <Plus className="size-3.5" />
              <span>{t('admin.providersPayments.registry.actions.addProvider')}</span>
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
            placeholder={t('admin.providersPayments.registry.filters.searchPlaceholder')}
            className="h-9 pl-8 text-xs"
          />
        </div>

        <Select value={typeFilter} onValueChange={setTypeFilter}>
          <SelectTrigger className="h-9 w-40 text-xs">
            <SelectValue placeholder={t('admin.providersPayments.registry.filters.type')} />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={ALL_FILTER}>{t('admin.providersPayments.common.all')}</SelectItem>
            {PROVIDER_TYPES.map((tp) => (
              <SelectItem key={tp} value={tp}>
                {getProviderTypeLabel(t, tp)}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        <Select value={statusFilter} onValueChange={setStatusFilter}>
          <SelectTrigger className="h-9 w-36 text-xs">
            <SelectValue placeholder={t('admin.providersPayments.registry.filters.status')} />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={ALL_FILTER}>{t('admin.providersPayments.common.all')}</SelectItem>
            {PROVIDER_STATUSES.map((st) => (
              <SelectItem key={st} value={st}>
                {getProviderStatusLabel(t, st)}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        <Select value={healthFilter} onValueChange={setHealthFilter}>
          <SelectTrigger className="h-9 w-36 text-xs">
            <SelectValue placeholder={t('admin.providersPayments.registry.filters.health')} />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={ALL_FILTER}>{t('admin.providersPayments.common.all')}</SelectItem>
            {HEALTH_STATUSES.map((hs) => (
              <SelectItem key={hs} value={hs}>
                {getHealthStatusLabel(t, hs)}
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
          <span>{t('admin.providersPayments.common.refresh')}</span>
        </Button>
      </div>

      {filtered.length === 0 ? (
        <ProvidersPaymentsEmptyCard
          bordered
          icon={<Server className="size-5 text-muted" />}
          title={t('admin.providersPayments.registry.emptyTitle')}
          description={t('admin.providersPayments.registry.emptyDesc')}
        />
      ) : (
        <div className="overflow-x-auto rounded-xl border border-border bg-surface shadow-xs">
          <Table className="w-full table-fixed border-collapse text-left text-xs">
            <TableHeader>
              <TableRow className="border-b border-border bg-surface-subtle text-[11px] font-semibold tracking-wider text-muted uppercase">
                <TableHead className="w-64 px-4 py-2.5 whitespace-nowrap">
                  {t('admin.providersPayments.registry.table.provider')}
                </TableHead>
                <TableHead className="w-36 px-3 py-2.5 whitespace-nowrap">
                  {t('admin.providersPayments.registry.table.typeDriver')}
                </TableHead>
                <TableHead className="w-36 px-3 py-2.5 whitespace-nowrap">
                  {t('admin.providersPayments.registry.table.rolePriority')}
                </TableHead>
                <TableHead className="w-28 px-3 py-2.5 whitespace-nowrap">
                  {t('admin.providersPayments.registry.table.status')}
                </TableHead>
                <TableHead className="w-40 px-3 py-2.5 whitespace-nowrap">
                  {t('admin.providersPayments.registry.table.health')}
                </TableHead>
                <TableHead className="w-44 px-4 py-2.5 text-right whitespace-nowrap">
                  {t('admin.providersPayments.common.actions')}
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody className="divide-y divide-border">
              {filtered.map((item) => {
                const isRowBusy = busyId === item.id;
                return (
                  <TableRow key={item.id} className="transition-colors hover:bg-surface-subtle/60">
                    <TableCell className="overflow-hidden px-4 py-2.5">
                      <button
                        type="button"
                        onClick={() => setDetailProvider(item)}
                        className="block w-full min-w-0 max-w-full overflow-hidden text-left"
                      >
                        <div className="truncate font-medium text-fg hover:text-primary">
                          {item.displayName}
                        </div>
                        <div className="truncate font-mono text-[11px] text-muted">
                          {item.providerCode}
                        </div>
                      </button>
                    </TableCell>
                    <TableCell className="overflow-hidden px-3 py-2.5">
                      <Badge tone="info" variant="soft">
                        {getProviderTypeLabel(t, item.providerType)}
                      </Badge>
                      <div className="mt-1 truncate font-mono text-[11px] text-muted">
                        {item.driverCode}
                      </div>
                    </TableCell>
                    <TableCell className="overflow-hidden px-3 py-2.5">
                      <div className="flex flex-wrap items-center gap-1">
                        <Badge tone={item.isPrimary ? 'ok' : 'unknown'} variant="outline">
                          {getProviderRoleLabel(t, item.role)}
                        </Badge>
                        {item.isPrimary && (
                          <Badge tone="ok" variant="soft">
                            {t('admin.providersPayments.registry.badges.primary')}
                          </Badge>
                        )}
                      </div>
                      <div className="mt-1 font-mono text-[11px] text-muted">
                        #{item.priority}
                        {item.fallbackAllowed
                          ? ` · ${t('admin.providersPayments.registry.badges.fallbackOk')}`
                          : ''}
                      </div>
                    </TableCell>
                    <TableCell className="px-3 py-2.5">
                      <Badge tone={providerStatusTone(item.statusName)} variant="soft">
                        {getProviderStatusLabel(t, item.statusName)}
                      </Badge>
                    </TableCell>
                    <TableCell className="overflow-hidden px-3 py-2.5">
                      <div className="flex items-center gap-1.5">
                        <Badge tone={healthStatusTone(item.healthStatusName)} variant="soft">
                          {getHealthStatusLabel(t, item.healthStatusName)}
                        </Badge>
                        {item.lastHealthLatencyMs !== null && (
                          <span className="font-mono text-[11px] text-muted">
                            {t('admin.providersPayments.common.ms', {
                              value: item.lastHealthLatencyMs,
                            })}
                          </span>
                        )}
                      </div>
                      <div className="mt-1 truncate text-[11px] text-muted">
                        {item.lastHealthCheckAt
                          ? formatDateTime(item.lastHealthCheckAt, locale)
                          : t('admin.providersPayments.common.none')}
                      </div>
                    </TableCell>
                    <TableCell className="px-4 py-2.5 text-right">
                      <div className="inline-flex items-center justify-end gap-1">
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() => setDetailProvider(item)}
                          title={t('admin.providersPayments.common.detail')}
                          aria-label={t('admin.providersPayments.common.detail')}
                          className="h-7 w-7 p-0"
                        >
                          <Eye className="size-3.5" />
                        </Button>
                        {canHealth && (
                          <Button
                            size="sm"
                            variant="ghost"
                            disabled={isRowBusy}
                            onClick={() => runRowHealth(item.id)}
                            title={t('admin.providersPayments.registry.actions.checkHealth')}
                            aria-label={t('admin.providersPayments.registry.actions.checkHealth')}
                            className="h-7 w-7 p-0"
                          >
                            <HeartPulse className="size-3.5" />
                          </Button>
                        )}
                        {canManage && !item.isPrimary && (
                          <Button
                            size="sm"
                            variant="ghost"
                            disabled={isRowBusy}
                            onClick={() => setPrimary(item.id)}
                            title={t('admin.providersPayments.registry.actions.setPrimary')}
                            aria-label={t('admin.providersPayments.registry.actions.setPrimary')}
                            className="h-7 w-7 p-0"
                          >
                            <Star className="size-3.5" />
                          </Button>
                        )}
                        {canManage && item.statusName !== 'DISABLED' && (
                          <Button
                            size="sm"
                            variant="ghost"
                            disabled={isRowBusy}
                            onClick={() => togglePause(item)}
                            title={
                              item.statusName === 'PAUSED'
                                ? t('admin.providersPayments.registry.actions.resume')
                                : t('admin.providersPayments.registry.actions.pause')
                            }
                            aria-label={
                              item.statusName === 'PAUSED'
                                ? t('admin.providersPayments.registry.actions.resume')
                                : t('admin.providersPayments.registry.actions.pause')
                            }
                            className="h-7 w-7 p-0"
                          >
                            {item.statusName === 'PAUSED' ? (
                              <Play className="size-3.5 text-ok" />
                            ) : (
                              <Pause className="size-3.5 text-warn" />
                            )}
                          </Button>
                        )}
                        {canManage && (
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() => {
                              setEditing(item);
                              setDialogOpen(true);
                            }}
                            title={t('admin.providersPayments.common.edit')}
                            aria-label={t('admin.providersPayments.common.edit')}
                            className="h-7 w-7 p-0"
                          >
                            <Pencil className="size-3.5" />
                          </Button>
                        )}
                        {canManage && (
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() => setDeleteTarget(item)}
                            title={t('admin.providersPayments.common.delete')}
                            aria-label={t('admin.providersPayments.common.delete')}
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

      <ProviderEntryDialog
        open={dialogOpen}
        onOpenChange={setDialogOpen}
        editing={editing}
        catalog={catalog}
        onSaved={reloadAll}
      />

      <ProviderDetailDrawer
        provider={detailProvider}
        open={Boolean(detailProvider)}
        onOpenChange={(open) => {
          if (!open) setDetailProvider(null);
        }}
        canHealthCheck={canHealth}
        onChanged={reloadAll}
      />

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onOpenChange={(open) => {
          if (!open) setDeleteTarget(null);
        }}
        title={t('admin.providersPayments.common.confirmDeleteTitle')}
        description={t('admin.providersPayments.registry.confirmDelete', {
          name: deleteTarget?.displayName ?? '',
        })}
        confirmLabel={t('admin.providersPayments.common.delete')}
        tone="danger"
        loading={deleting}
        onConfirm={() => {
          if (deleteTarget) removeProvider(deleteTarget.id);
        }}
      />
    </div>
  );
};

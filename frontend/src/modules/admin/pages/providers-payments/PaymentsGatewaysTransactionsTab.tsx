import React, { useDeferredValue, useMemo, useState } from 'react';
import {
  CheckCircle2,
  CreditCard,
  Eye,
  Pencil,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  Trash2,
  Wallet,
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
  type PaymentProviderItem,
} from '../../services/admin-providers-payments.api';
import {
  CreatePaymentDialog,
  PaymentProviderDialog,
  PaymentTransactionDrawer,
} from './PaymentDialogs';
import { ProvidersPaymentsEmptyCard } from './ProvidersPaymentsEmptyCard';
import {
  ALL_FILTER,
  formatMinorMoney,
  getTransactionStatusLabel,
  TRANSACTION_STATUS_OPTIONS,
  transactionStatusTone,
} from './providers-payments-helpers';

export const PaymentsGatewaysTransactionsTab: React.FC = () => {
  const { t, locale } = useLocale();
  const { isSuperAdmin, hasPermission } = useAdminAuth();
  const canManage = isSuperAdmin || hasPermission('payments.manage');
  const canCreate = isSuperAdmin || hasPermission('payments.create');
  const canRefund = isSuperAdmin || hasPermission('payments.refund');

  const [gatewayDialogOpen, setGatewayDialogOpen] = useState(false);
  const [editingGateway, setEditingGateway] = useState<PaymentProviderItem | null>(null);
  const [deleteGatewayTarget, setDeleteGatewayTarget] = useState<PaymentProviderItem | null>(null);

  const [createPaymentOpen, setCreatePaymentOpen] = useState(false);
  const [drawerTxnId, setDrawerTxnId] = useState<number | null>(null);

  const [search, setSearch] = useState('');
  const deferredSearch = useDeferredValue(search);
  const [providerFilter, setProviderFilter] = useState(ALL_FILTER);
  const [statusFilter, setStatusFilter] = useState(ALL_FILTER);

  const { data: driversData } = useLiveQuery(['admin', 'providers-payments', 'payment-drivers'], () =>
    adminProvidersPaymentsApi.listPaymentDrivers(),
  );

  const { data: gatewaysData, refetch: refetchGateways } = useLiveQuery(
    ['admin', 'providers-payments', 'payment-providers'],
    () => adminProvidersPaymentsApi.listPaymentProviders({ limit: 100 }),
  );

  const {
    data: transactionsData,
    isFetching,
    refetch: refetchTxns,
  } = useLiveQuery(['admin', 'providers-payments', 'payment-transactions'], () =>
    adminProvidersPaymentsApi.listTransactions({ limit: 100 }),
  );

  const drivers = useMemo(() => driversData ?? [], [driversData]);
  const gateways = useMemo(() => gatewaysData ?? [], [gatewaysData]);
  const transactions = useMemo(() => transactionsData ?? [], [transactionsData]);

  const reloadAll = () => {
    void refetchGateways();
    void refetchTxns();
  };

  const filteredTxns = useMemo(() => {
    const q = deferredSearch.trim().toLowerCase();
    return transactions.filter((txn) => {
      if (providerFilter !== ALL_FILTER && txn.providerCode !== providerFilter) return false;
      if (statusFilter !== ALL_FILTER && txn.statusName !== statusFilter) return false;
      if (!q) return true;
      return (
        txn.paymentCode.toLowerCase().includes(q) ||
        txn.merchantOrderRef.toLowerCase().includes(q) ||
        (txn.providerTransactionId ?? '').toLowerCase().includes(q)
      );
    });
  }, [transactions, deferredSearch, providerFilter, statusFilter]);

  const { mutate: deleteGateway, isPending: deletingGateway } = useAppMutation({
    mutationFn: (id: number) => adminProvidersPaymentsApi.deletePaymentProvider(id),
    success: false,
    onSuccess: () => {
      toast.success(t('admin.providersPayments.payments.toasts.providerDeleted'));
      setDeleteGatewayTarget(null);
      reloadAll();
    },
  });

  const kpiCards = [
    {
      label: t('admin.providersPayments.payments.kpi.activeGateways'),
      value: formatNumber(gateways.filter((g) => g.isEnabled).length, locale),
      icon: Wallet,
      toneClass: 'text-primary',
    },
    {
      label: t('admin.providersPayments.payments.kpi.transactions'),
      value: formatNumber(transactions.length, locale),
      icon: CreditCard,
      toneClass: 'text-info',
    },
    {
      label: t('admin.providersPayments.payments.kpi.succeeded'),
      value: formatNumber(transactions.filter((x) => x.statusName === 'SUCCEEDED').length, locale),
      icon: CheckCircle2,
      toneClass: 'text-ok',
    },
    {
      label: t('admin.providersPayments.payments.kpi.refunded'),
      value: formatNumber(
        transactions.filter(
          (x) => x.statusName === 'REFUNDED' || x.statusName === 'PARTIALLY_REFUNDED',
        ).length,
        locale,
      ),
      icon: RotateCcw,
      toneClass: 'text-warn',
    },
  ];

  return (
    <div className="space-y-5">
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

      {/* Configured Payment Gateways */}
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-sm font-semibold text-fg">
            <Wallet className="size-4 text-primary" />
            <span>{t('admin.providersPayments.payments.gateways.title')}</span>
          </div>
          {canManage && (
            <Button
              size="sm"
              onClick={() => {
                setEditingGateway(null);
                setGatewayDialogOpen(true);
              }}
              className="h-8 gap-1.5 text-xs"
            >
              <Plus className="size-3.5" />
              <span>{t('admin.providersPayments.payments.gateways.addButton')}</span>
            </Button>
          )}
        </div>

        {gateways.length === 0 ? (
          <ProvidersPaymentsEmptyCard
            bordered
            icon={<Wallet className="size-5 text-muted" />}
            title={t('admin.providersPayments.payments.gateways.emptyTitle')}
            description={t('admin.providersPayments.payments.gateways.emptyDesc')}
          />
        ) : (
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
            {gateways.map((gw) => (
              <div
                key={gw.id}
                className="flex flex-col justify-between rounded-xl border border-border bg-surface p-4 shadow-xs"
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="truncate text-sm font-semibold text-fg">{gw.displayName}</div>
                      <div className="truncate font-mono text-[11px] text-muted">
                        {gw.providerCode} · {gw.driverCode.toUpperCase()}
                      </div>
                    </div>
                    <Badge tone={gw.isEnabled ? 'ok' : 'unknown'} variant="soft">
                      {gw.isEnabled
                        ? t('admin.providersPayments.paymentProviderStatuses.ACTIVE')
                        : t('admin.providersPayments.paymentProviderStatuses.INACTIVE')}
                    </Badge>
                  </div>

                  <div className="mt-3 flex flex-wrap gap-1.5">
                    <Badge
                      tone={gw.environment === 'PRODUCTION' ? 'crit' : 'info'}
                      variant="outline"
                    >
                      {t(`admin.providersPayments.paymentEnvironments.${gw.environment}`)}
                    </Badge>
                    {gw.isDefault && (
                      <Badge tone="ok" variant="soft">
                        {t('admin.providersPayments.payments.gateways.defaultBadge')}
                      </Badge>
                    )}
                    {gw.supportsPartialRefund && (
                      <Badge tone="unknown" variant="outline">
                        {t('admin.providersPayments.payments.gateways.partialRefundBadge')}
                      </Badge>
                    )}
                  </div>
                </div>

                <div className="mt-3 flex items-center justify-between border-t border-border pt-2.5 text-[11px]">
                  <span className="truncate font-mono text-muted">
                    {gw.allowedCurrencies.join(', ') || t('admin.providersPayments.common.none')}
                  </span>
                  {canManage && (
                    <div className="inline-flex items-center gap-1">
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => {
                          setEditingGateway(gw);
                          setGatewayDialogOpen(true);
                        }}
                        title={t('admin.providersPayments.common.edit')}
                        aria-label={t('admin.providersPayments.common.edit')}
                        className="h-7 w-7 p-0"
                      >
                        <Pencil className="size-3.5" />
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => setDeleteGatewayTarget(gw)}
                        title={t('admin.providersPayments.common.delete')}
                        aria-label={t('admin.providersPayments.common.delete')}
                        className="h-7 w-7 p-0 text-crit hover:text-crit"
                      >
                        <Trash2 className="size-3.5" />
                      </Button>
                    </div>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Payment Transactions */}
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-sm font-semibold text-fg">
            <CreditCard className="size-4 text-primary" />
            <span>{t('admin.providersPayments.payments.transactions.title')}</span>
          </div>
          {canCreate && (
            <Button
              size="sm"
              onClick={() => setCreatePaymentOpen(true)}
              className="h-8 gap-1.5 text-xs"
            >
              <Plus className="size-3.5" />
              <span>{t('admin.providersPayments.payments.transactions.createButton')}</span>
            </Button>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative min-w-[220px] flex-1">
            <Search className="pointer-events-none absolute top-2.5 left-3 size-3.5 text-muted" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={t('admin.providersPayments.payments.transactions.searchPlaceholder')}
              className="h-9 pl-8 text-xs"
            />
          </div>

          <Select value={providerFilter} onValueChange={setProviderFilter}>
            <SelectTrigger className="h-9 w-44 text-xs">
              <SelectValue
                placeholder={t('admin.providersPayments.payments.transactions.providerFilter')}
              />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={ALL_FILTER}>{t('admin.providersPayments.common.all')}</SelectItem>
              {gateways.map((gw) => (
                <SelectItem key={gw.providerCode} value={gw.providerCode}>
                  {gw.displayName}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          <Select value={statusFilter} onValueChange={setStatusFilter}>
            <SelectTrigger className="h-9 w-40 text-xs">
              <SelectValue
                placeholder={t('admin.providersPayments.payments.transactions.statusFilter')}
              />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={ALL_FILTER}>{t('admin.providersPayments.common.all')}</SelectItem>
              {TRANSACTION_STATUS_OPTIONS.map((opt) => (
                <SelectItem key={opt.key} value={opt.key}>
                  {getTransactionStatusLabel(t, opt.key)}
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

        {filteredTxns.length === 0 ? (
          <ProvidersPaymentsEmptyCard
            bordered
            icon={<CreditCard className="size-5 text-muted" />}
            title={t('admin.providersPayments.payments.transactions.emptyTitle')}
            description={t('admin.providersPayments.payments.transactions.emptyDesc')}
          />
        ) : (
          <div className="overflow-x-auto rounded-xl border border-border bg-surface shadow-xs">
            <Table className="w-full table-fixed border-collapse text-left text-xs">
              <TableHeader>
                <TableRow className="border-b border-border bg-surface-subtle text-[11px] font-semibold tracking-wider text-muted uppercase">
                  <TableHead className="w-60 px-4 py-2.5 whitespace-nowrap">
                    {t('admin.providersPayments.payments.transactions.codeColumn')}
                  </TableHead>
                  <TableHead className="w-40 px-3 py-2.5 whitespace-nowrap">
                    {t('admin.providersPayments.payments.transactions.gatewayColumn')}
                  </TableHead>
                  <TableHead className="w-40 px-3 py-2.5 whitespace-nowrap">
                    {t('admin.providersPayments.payments.transactions.amountColumn')}
                  </TableHead>
                  <TableHead className="w-32 px-3 py-2.5 whitespace-nowrap">
                    {t('admin.providersPayments.payments.transactions.statusColumn')}
                  </TableHead>
                  <TableHead className="w-40 px-3 py-2.5 whitespace-nowrap">
                    {t('admin.providersPayments.payments.transactions.timeColumn')}
                  </TableHead>
                  <TableHead className="w-24 px-4 py-2.5 text-right whitespace-nowrap">
                    {t('admin.providersPayments.common.actions')}
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody className="divide-y divide-border">
                {filteredTxns.map((txn) => (
                  <TableRow key={txn.id} className="hover:bg-surface-subtle/60">
                    <TableCell className="overflow-hidden px-4 py-2.5">
                      <button
                        type="button"
                        onClick={() => setDrawerTxnId(txn.id)}
                        className="block w-full min-w-0 max-w-full overflow-hidden text-left"
                      >
                        <div className="truncate font-mono font-medium text-fg hover:text-primary">
                          {txn.paymentCode}
                        </div>
                        <div className="truncate text-[11px] text-muted">
                          {txn.merchantOrderRef}
                        </div>
                      </button>
                    </TableCell>
                    <TableCell className="overflow-hidden px-3 py-2.5">
                      <div className="truncate font-mono text-fg">{txn.providerCode}</div>
                      <div className="truncate text-[11px] text-muted">
                        {txn.driverCode.toUpperCase()}
                      </div>
                    </TableCell>
                    <TableCell className="overflow-hidden px-3 py-2.5 font-mono">
                      <div className="truncate font-medium text-fg">
                        {formatMinorMoney(txn.amount, txn.currency)}
                      </div>
                      {txn.refundedAmount > 0 && (
                        <div className="truncate text-[11px] text-warn">
                          -{formatMinorMoney(txn.refundedAmount, txn.currency)}
                        </div>
                      )}
                    </TableCell>
                    <TableCell className="px-3 py-2.5">
                      <Badge tone={transactionStatusTone(txn.statusName)} variant="soft">
                        {getTransactionStatusLabel(t, txn.statusName)}
                      </Badge>
                    </TableCell>
                    <TableCell className="px-3 py-2.5 font-mono text-[11px] text-muted">
                      {formatDateTime(txn.createdAt, locale)}
                    </TableCell>
                    <TableCell className="px-4 py-2.5 text-right">
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => setDrawerTxnId(txn.id)}
                        title={t('admin.providersPayments.common.detail')}
                        aria-label={t('admin.providersPayments.common.detail')}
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
      </div>

      <PaymentProviderDialog
        open={gatewayDialogOpen}
        onOpenChange={setGatewayDialogOpen}
        editing={editingGateway}
        drivers={drivers}
        onSaved={reloadAll}
      />

      <CreatePaymentDialog
        open={createPaymentOpen}
        onOpenChange={setCreatePaymentOpen}
        providers={gateways}
        onCreated={reloadAll}
      />

      <PaymentTransactionDrawer
        transactionId={drawerTxnId}
        open={Boolean(drawerTxnId)}
        onOpenChange={(open) => {
          if (!open) setDrawerTxnId(null);
        }}
        canManage={canManage}
        canRefund={canRefund}
        onChanged={reloadAll}
      />

      <ConfirmDialog
        open={Boolean(deleteGatewayTarget)}
        onOpenChange={(open) => {
          if (!open) setDeleteGatewayTarget(null);
        }}
        title={t('admin.providersPayments.common.confirmDeleteTitle')}
        description={t('admin.providersPayments.payments.gateways.confirmDelete', {
          name: deleteGatewayTarget?.displayName ?? '',
        })}
        confirmLabel={t('admin.providersPayments.common.delete')}
        tone="danger"
        loading={deletingGateway}
        onConfirm={() => {
          if (deleteGatewayTarget) deleteGateway(deleteGatewayTarget.id);
        }}
      />
    </div>
  );
};

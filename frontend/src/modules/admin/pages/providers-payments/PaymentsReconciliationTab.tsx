import React, { useDeferredValue, useMemo, useState } from 'react';
import { AlertCircle, Eye, Play, RefreshCw, RotateCcw, Scale, Search, Webhook } from 'lucide-react';
import { useLiveQuery } from '@core/data';
import { useLocale } from '@core/i18n/index';
import { formatDate, formatDateTime, formatNumber } from '@core/lib/format';
import { cn } from '@core/lib/cn';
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
import {
  adminProvidersPaymentsApi,
  type PaymentCallbackItem,
} from '../../services/admin-providers-payments.api';
import { ProvidersPaymentsEmptyCard } from './ProvidersPaymentsEmptyCard';
import {
  ALL_FILTER,
  callbackStatusTone,
  formatMinorMoney,
  getCallbackStatusLabel,
  getReconciliationStatusLabel,
  getRefundStatusLabel,
  RECONCILIATION_SOURCES,
  reconciliationRunTone,
  refundStatusTone,
} from './providers-payments-helpers';
import {
  CallbackDetailDrawer,
  ReconciliationDetailDrawer,
  RunReconciliationDialog,
} from './ReconciliationDialogs';

type SubView = 'runs' | 'refunds' | 'callbacks';

export const PaymentsReconciliationTab: React.FC = () => {
  const { t, locale } = useLocale();
  const { isSuperAdmin, hasPermission } = useAdminAuth();
  const canReconcile = isSuperAdmin || hasPermission('payments.reconcile');

  const [subView, setSubView] = useState<SubView>('runs');
  const [providerFilter, setProviderFilter] = useState(ALL_FILTER);
  const [sourceFilter, setSourceFilter] = useState(ALL_FILTER);
  const [search, setSearch] = useState('');
  const deferredSearch = useDeferredValue(search);

  const [runDialogOpen, setRunDialogOpen] = useState(false);
  const [detailReconcileId, setDetailReconcileId] = useState<number | null>(null);
  const [detailCallback, setDetailCallback] = useState<PaymentCallbackItem | null>(null);

  const { data: providersData } = useLiveQuery(
    ['admin', 'providers-payments', 'payment-providers'],
    () => adminProvidersPaymentsApi.listPaymentProviders({ limit: 100 }),
  );
  const {
    data: runsData,
    isFetching: fetchingRuns,
    refetch: refetchRuns,
  } = useLiveQuery(['admin', 'providers-payments', 'reconciliations'], () =>
    adminProvidersPaymentsApi.listReconciliations({ limit: 100 }),
  );
  const {
    data: refundsData,
    isFetching: fetchingRefunds,
    refetch: refetchRefunds,
  } = useLiveQuery(['admin', 'providers-payments', 'refunds'], () =>
    adminProvidersPaymentsApi.listRefunds({ limit: 100 }),
  );
  const {
    data: callbacksData,
    isFetching: fetchingCallbacks,
    refetch: refetchCallbacks,
  } = useLiveQuery(['admin', 'providers-payments', 'callbacks'], () =>
    adminProvidersPaymentsApi.listCallbacks({ limit: 100 }),
  );

  const providers = useMemo(() => providersData ?? [], [providersData]);
  const runs = useMemo(() => runsData ?? [], [runsData]);
  const refunds = useMemo(() => refundsData ?? [], [refundsData]);
  const callbacks = useMemo(() => callbacksData ?? [], [callbacksData]);

  const reloadAll = () => {
    void refetchRuns();
    void refetchRefunds();
    void refetchCallbacks();
  };

  const totalDiscrepancies = useMemo(
    () =>
      runs.reduce(
        (acc, r) => acc + r.mismatchCount + r.missingAtProviderCount + r.missingInternallyCount,
        0,
      ),
    [runs],
  );

  const filteredRuns = useMemo(
    () =>
      runs.filter((r) => {
        if (providerFilter !== ALL_FILTER && r.providerCode !== providerFilter) return false;
        if (sourceFilter !== ALL_FILTER && r.sourceMode !== sourceFilter) return false;
        return true;
      }),
    [runs, providerFilter, sourceFilter],
  );

  const filteredRefunds = useMemo(() => {
    const q = deferredSearch.trim().toLowerCase();
    return refunds.filter((rf) => {
      if (!q) return true;
      return (
        rf.refundCode.toLowerCase().includes(q) ||
        rf.paymentCode.toLowerCase().includes(q) ||
        (rf.reason ?? '').toLowerCase().includes(q)
      );
    });
  }, [refunds, deferredSearch]);

  const filteredCallbacks = useMemo(() => {
    const q = deferredSearch.trim().toLowerCase();
    return callbacks.filter((cb) => {
      if (!q) return true;
      return (
        cb.callbackUid.toLowerCase().includes(q) ||
        (cb.paymentCode ?? '').toLowerCase().includes(q) ||
        cb.providerCode.toLowerCase().includes(q)
      );
    });
  }, [callbacks, deferredSearch]);

  const kpiCards = [
    {
      label: t('admin.providersPayments.reconciliation.kpi.runs'),
      value: runs.length,
      icon: Scale,
      toneClass: 'text-primary',
    },
    {
      label: t('admin.providersPayments.reconciliation.kpi.discrepancies'),
      value: totalDiscrepancies,
      icon: AlertCircle,
      toneClass: 'text-warn',
    },
    {
      label: t('admin.providersPayments.reconciliation.kpi.refunds'),
      value: refunds.length,
      icon: RotateCcw,
      toneClass: 'text-info',
    },
    {
      label: t('admin.providersPayments.reconciliation.kpi.callbacks'),
      value: callbacks.length,
      icon: Webhook,
      toneClass: 'text-ok',
    },
  ];

  const isFetching = fetchingRuns || fetchingRefunds || fetchingCallbacks;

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

      {/* Sub-view Switcher */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="inline-flex rounded-lg border border-border bg-surface-subtle p-1">
          {(
            [
              { id: 'runs', label: t('admin.providersPayments.reconciliation.subTabs.runs') },
              { id: 'refunds', label: t('admin.providersPayments.reconciliation.subTabs.refunds') },
              {
                id: 'callbacks',
                label: t('admin.providersPayments.reconciliation.subTabs.callbacks'),
              },
            ] as const
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setSubView(item.id)}
              className={cn(
                'rounded-md px-3 py-1.5 text-xs font-medium transition-colors',
                subView === item.id
                  ? 'bg-surface text-fg shadow-xs'
                  : 'text-muted hover:text-fg',
              )}
            >
              {item.label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2">
          <Button
            size="sm"
            variant="outline"
            onClick={reloadAll}
            disabled={isFetching}
            className="h-8 gap-1.5 text-xs"
          >
            <RefreshCw className={`size-3.5 ${isFetching ? 'animate-spin' : ''}`} />
            <span>{t('admin.providersPayments.common.refresh')}</span>
          </Button>
          {subView === 'runs' && canReconcile && (
            <Button size="sm" onClick={() => setRunDialogOpen(true)} className="h-8 gap-1.5 text-xs">
              <Play className="size-3.5" />
              <span>{t('admin.providersPayments.reconciliation.runs.runButton')}</span>
            </Button>
          )}
        </div>
      </div>

      {/* Sub-view: Reconciliation Runs */}
      {subView === 'runs' && (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center gap-2">
            <Select value={providerFilter} onValueChange={setProviderFilter}>
              <SelectTrigger className="h-9 w-48 text-xs">
                <SelectValue
                  placeholder={t('admin.providersPayments.reconciliation.runs.providerFilter')}
                />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={ALL_FILTER}>{t('admin.providersPayments.common.all')}</SelectItem>
                {providers.map((p) => (
                  <SelectItem key={p.providerCode} value={p.providerCode}>
                    {p.displayName}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            <Select value={sourceFilter} onValueChange={setSourceFilter}>
              <SelectTrigger className="h-9 w-44 text-xs">
                <SelectValue
                  placeholder={t('admin.providersPayments.reconciliation.runs.sourceFilter')}
                />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={ALL_FILTER}>{t('admin.providersPayments.common.all')}</SelectItem>
                {RECONCILIATION_SOURCES.map((src) => (
                  <SelectItem key={src} value={src}>
                    {t(`admin.providersPayments.reconciliationSources.${src}`)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {filteredRuns.length === 0 ? (
            <ProvidersPaymentsEmptyCard
              bordered
              icon={<Scale className="size-5 text-muted" />}
              title={t('admin.providersPayments.reconciliation.runs.emptyTitle')}
              description={t('admin.providersPayments.reconciliation.runs.emptyDesc')}
            />
          ) : (
            <div className="overflow-x-auto rounded-xl border border-border bg-surface shadow-xs">
              <Table className="w-full table-fixed border-collapse text-left text-xs">
                <TableHeader>
                  <TableRow className="border-b border-border bg-surface-subtle text-[11px] font-semibold tracking-wider text-muted uppercase">
                    <TableHead className="w-56 px-4 py-2.5 whitespace-nowrap">
                      {t('admin.providersPayments.reconciliation.runs.codeColumn')}
                    </TableHead>
                    <TableHead className="w-44 px-3 py-2.5 whitespace-nowrap">
                      {t('admin.providersPayments.reconciliation.runs.periodColumn')}
                    </TableHead>
                    <TableHead className="w-36 px-3 py-2.5 whitespace-nowrap">
                      {t('admin.providersPayments.reconciliation.runs.countsColumn')}
                    </TableHead>
                    <TableHead className="w-44 px-3 py-2.5 whitespace-nowrap">
                      {t('admin.providersPayments.reconciliation.runs.amountColumn')}
                    </TableHead>
                    <TableHead className="w-28 px-3 py-2.5 whitespace-nowrap">
                      {t('admin.providersPayments.reconciliation.runs.statusColumn')}
                    </TableHead>
                    <TableHead className="w-24 px-4 py-2.5 text-right whitespace-nowrap">
                      {t('admin.providersPayments.common.actions')}
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody className="divide-y divide-border">
                  {filteredRuns.map((run) => {
                    const issues =
                      run.mismatchCount +
                      run.missingAtProviderCount +
                      run.missingInternallyCount;
                    return (
                      <TableRow key={run.id} className="hover:bg-surface-subtle/60">
                        <TableCell className="overflow-hidden px-4 py-2.5">
                          <button
                            type="button"
                            onClick={() => setDetailReconcileId(run.id)}
                            className="block w-full min-w-0 max-w-full overflow-hidden text-left"
                          >
                            <div className="truncate font-mono font-medium text-fg hover:text-primary">
                              {run.reconciliationCode}
                            </div>
                            <div className="truncate text-[11px] text-muted">
                              {run.providerCode} ·{' '}
                              {t(`admin.providersPayments.reconciliationSources.${run.sourceMode}`)}
                            </div>
                          </button>
                        </TableCell>
                        <TableCell className="px-3 py-2.5 font-mono text-[11px] text-muted">
                          <div>{formatDate(run.periodStart, locale)}</div>
                          <div>{formatDate(run.periodEnd, locale)}</div>
                        </TableCell>
                        <TableCell className="px-3 py-2.5 font-mono text-[11px]">
                          <div className="text-ok">
                            {t('admin.providersPayments.reconciliation.runs.matchedShort', {
                              matched: run.matchedCount,
                            })}
                          </div>
                          <div className={issues > 0 ? 'text-crit' : 'text-muted'}>
                            {t('admin.providersPayments.reconciliation.runs.mismatchShort', {
                              mismatch: issues,
                            })}
                          </div>
                        </TableCell>
                        <TableCell className="overflow-hidden px-3 py-2.5 font-mono text-[11px]">
                          <div className="truncate text-fg">
                            {formatMinorMoney(run.internalTotalAmount, run.currency)}
                          </div>
                          <div className="truncate text-muted">
                            {formatMinorMoney(run.providerTotalAmount, run.currency)}
                          </div>
                        </TableCell>
                        <TableCell className="px-3 py-2.5">
                          <Badge tone={reconciliationRunTone(run.statusName)} variant="soft">
                            {getReconciliationStatusLabel(t, run.statusName)}
                          </Badge>
                        </TableCell>
                        <TableCell className="px-4 py-2.5 text-right">
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() => setDetailReconcileId(run.id)}
                            title={t('admin.providersPayments.common.detail')}
                            aria-label={t('admin.providersPayments.common.detail')}
                            className="h-7 w-7 p-0"
                          >
                            <Eye className="size-3.5" />
                          </Button>
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </div>
          )}
        </div>
      )}

      {/* Sub-view: Refunds History */}
      {subView === 'refunds' && (
        <div className="space-y-3">
          <div className="relative max-w-md">
            <Search className="pointer-events-none absolute top-2.5 left-3 size-3.5 text-muted" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={t('admin.providersPayments.reconciliation.refunds.searchPlaceholder')}
              className="h-9 pl-8 text-xs"
            />
          </div>

          {filteredRefunds.length === 0 ? (
            <ProvidersPaymentsEmptyCard
              bordered
              icon={<RotateCcw className="size-5 text-muted" />}
              title={t('admin.providersPayments.reconciliation.refunds.emptyTitle')}
              description={t('admin.providersPayments.reconciliation.refunds.emptyDesc')}
            />
          ) : (
            <div className="overflow-x-auto rounded-xl border border-border bg-surface shadow-xs">
              <Table className="w-full table-fixed border-collapse text-left text-xs">
                <TableHeader>
                  <TableRow className="border-b border-border bg-surface-subtle text-[11px] font-semibold tracking-wider text-muted uppercase">
                    <TableHead className="w-56 px-4 py-2.5 whitespace-nowrap">
                      {t('admin.providersPayments.reconciliation.refunds.codeColumn')}
                    </TableHead>
                    <TableHead className="w-28 px-3 py-2.5 whitespace-nowrap">
                      {t('admin.providersPayments.reconciliation.refunds.typeColumn')}
                    </TableHead>
                    <TableHead className="w-36 px-3 py-2.5 whitespace-nowrap">
                      {t('admin.providersPayments.reconciliation.refunds.amountColumn')}
                    </TableHead>
                    <TableHead className="w-32 px-3 py-2.5 whitespace-nowrap">
                      {t('admin.providersPayments.reconciliation.refunds.statusColumn')}
                    </TableHead>
                    <TableHead className="w-52 px-4 py-2.5 whitespace-nowrap">
                      {t('admin.providersPayments.reconciliation.refunds.reasonColumn')}
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody className="divide-y divide-border">
                  {filteredRefunds.map((rf) => (
                    <TableRow key={rf.id} className="hover:bg-surface-subtle/60">
                      <TableCell className="overflow-hidden px-4 py-2.5 font-mono">
                        <div className="truncate font-medium text-fg">{rf.refundCode}</div>
                        <div className="truncate text-[11px] text-muted">
                          {rf.paymentCode} · {rf.providerCode}
                        </div>
                      </TableCell>
                      <TableCell className="px-3 py-2.5">
                        <Badge tone="info" variant="outline">
                          {t(`admin.providersPayments.refundTypes.${rf.refundType}`)}
                        </Badge>
                      </TableCell>
                      <TableCell className="px-3 py-2.5 font-mono font-medium text-fg">
                        {formatMinorMoney(rf.amount, rf.currency)}
                      </TableCell>
                      <TableCell className="px-3 py-2.5">
                        <Badge tone={refundStatusTone(rf.statusName)} variant="soft">
                          {getRefundStatusLabel(t, rf.statusName)}
                        </Badge>
                      </TableCell>
                      <TableCell className="overflow-hidden px-4 py-2.5">
                        <div className="truncate text-fg">
                          {rf.reason ?? t('admin.providersPayments.common.none')}
                        </div>
                        <div className="font-mono text-[11px] text-muted">
                          {formatDateTime(rf.createdAt, locale)}
                        </div>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </div>
      )}

      {/* Sub-view: Callback Logs */}
      {subView === 'callbacks' && (
        <div className="space-y-3">
          <div className="relative max-w-md">
            <Search className="pointer-events-none absolute top-2.5 left-3 size-3.5 text-muted" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={t('admin.providersPayments.reconciliation.callbacks.searchPlaceholder')}
              className="h-9 pl-8 text-xs"
            />
          </div>

          {filteredCallbacks.length === 0 ? (
            <ProvidersPaymentsEmptyCard
              bordered
              icon={<Webhook className="size-5 text-muted" />}
              title={t('admin.providersPayments.reconciliation.callbacks.emptyTitle')}
              description={t('admin.providersPayments.reconciliation.callbacks.emptyDesc')}
            />
          ) : (
            <div className="overflow-x-auto rounded-xl border border-border bg-surface shadow-xs">
              <Table className="w-full table-fixed border-collapse text-left text-xs">
                <TableHeader>
                  <TableRow className="border-b border-border bg-surface-subtle text-[11px] font-semibold tracking-wider text-muted uppercase">
                    <TableHead className="w-56 px-4 py-2.5 whitespace-nowrap">
                      {t('admin.providersPayments.reconciliation.callbacks.uidColumn')}
                    </TableHead>
                    <TableHead className="w-36 px-3 py-2.5 whitespace-nowrap">
                      {t('admin.providersPayments.reconciliation.callbacks.gatewayColumn')}
                    </TableHead>
                    <TableHead className="w-44 px-3 py-2.5 whitespace-nowrap">
                      {t('admin.providersPayments.reconciliation.callbacks.verificationColumn')}
                    </TableHead>
                    <TableHead className="w-36 px-3 py-2.5 whitespace-nowrap">
                      {t('admin.providersPayments.reconciliation.callbacks.amountColumn')}
                    </TableHead>
                    <TableHead className="w-40 px-3 py-2.5 whitespace-nowrap">
                      {t('admin.providersPayments.reconciliation.callbacks.timeColumn')}
                    </TableHead>
                    <TableHead className="w-24 px-4 py-2.5 text-right whitespace-nowrap">
                      {t('admin.providersPayments.common.actions')}
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody className="divide-y divide-border">
                  {filteredCallbacks.map((cb) => (
                    <TableRow key={cb.id} className="hover:bg-surface-subtle/60">
                      <TableCell className="overflow-hidden px-4 py-2.5 font-mono">
                        <button
                          type="button"
                          onClick={() => setDetailCallback(cb)}
                          className="block w-full min-w-0 max-w-full overflow-hidden text-left"
                        >
                          <div className="truncate font-medium text-fg hover:text-primary">
                            {cb.callbackUid}
                          </div>
                          <div className="truncate text-[11px] text-muted">
                            {cb.paymentCode ?? t('admin.providersPayments.common.none')}
                          </div>
                        </button>
                      </TableCell>
                      <TableCell className="overflow-hidden px-3 py-2.5 font-mono">
                        <div className="truncate text-fg">{cb.providerCode}</div>
                        <div className="text-[11px] text-muted">{cb.httpMethod}</div>
                      </TableCell>
                      <TableCell className="px-3 py-2.5">
                        <div className="flex flex-wrap items-center gap-1">
                          <Badge tone={callbackStatusTone(cb.verificationStatusName)} variant="soft">
                            {getCallbackStatusLabel(t, cb.verificationStatusName)}
                          </Badge>
                          <Badge tone={cb.signatureValid ? 'ok' : 'crit'} variant="outline">
                            {cb.signatureValid
                              ? t('admin.providersPayments.reconciliation.callbacks.sigValid')
                              : t('admin.providersPayments.reconciliation.callbacks.sigInvalid')}
                          </Badge>
                        </div>
                      </TableCell>
                      <TableCell className="px-3 py-2.5 font-mono text-fg">
                        {formatMinorMoney(cb.reportedAmount, cb.reportedCurrency)}
                      </TableCell>
                      <TableCell className="px-3 py-2.5 font-mono text-[11px] text-muted">
                        {formatDateTime(cb.createdAt, locale)}
                      </TableCell>
                      <TableCell className="px-4 py-2.5 text-right">
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() => setDetailCallback(cb)}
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
      )}

      <RunReconciliationDialog
        open={runDialogOpen}
        onOpenChange={setRunDialogOpen}
        providers={providers}
        onCompleted={reloadAll}
      />

      <ReconciliationDetailDrawer
        reconciliationId={detailReconcileId}
        open={Boolean(detailReconcileId)}
        onOpenChange={(open) => {
          if (!open) setDetailReconcileId(null);
        }}
        canReconcile={canReconcile}
        onChanged={reloadAll}
      />

      <CallbackDetailDrawer
        callback={detailCallback}
        open={Boolean(detailCallback)}
        onOpenChange={(open) => {
          if (!open) setDetailCallback(null);
        }}
      />
    </div>
  );
};

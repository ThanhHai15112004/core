import React, { useEffect, useMemo, useState } from 'react';
import { FileCheck2, Scale, Webhook } from 'lucide-react';
import { toast } from 'sonner';
import { useAppMutation, useLiveQuery } from '@core/data';
import { useLocale } from '@core/i18n/index';
import { formatDateTime } from '@core/lib/format';
import {
  Badge,
  Button,
  Dialog,
  DialogBody,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  Input,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Sheet,
  SheetContent,
  SheetDescription,
  SheetTitle,
  Textarea,
} from '@core/ui/primitives';
import {
  adminProvidersPaymentsApi,
  type PaymentCallbackItem,
  type PaymentProviderItem,
  type PaymentReconciliationResolveAction,
  type PaymentReconciliationSource,
} from '../../services/admin-providers-payments.api';
import {
  ALL_FILTER,
  callbackStatusTone,
  DISCREPANCY_OPTIONS,
  discrepancyTone,
  formatMinorMoney,
  getCallbackStatusLabel,
  getDiscrepancyLabel,
  getResolutionStatusLabel,
  RECONCILIATION_SOURCES,
  RESOLUTION_STATUS_OPTIONS,
  resolutionStatusTone,
  RESOLVE_ACTIONS,
} from './providers-payments-helpers';

/** Dialog chạy phiên đối soát thanh toán 2 chiều. */
export const RunReconciliationDialog: React.FC<{
  open: boolean;
  onOpenChange: (open: boolean) => void;
  providers: readonly PaymentProviderItem[];
  onCompleted: () => void;
}> = ({ open, onOpenChange, providers, onCompleted }) => {
  const { t } = useLocale();
  const [providerCode, setProviderCode] = useState('');
  const [sourceMode, setSourceMode] = useState<PaymentReconciliationSource>('LIVE_QUERY');
  const [periodStart, setPeriodStart] = useState('');
  const [periodEnd, setPeriodEnd] = useState('');
  const [statementCsv, setStatementCsv] = useState('');

  useEffect(() => {
    if (!open) return;
    const now = new Date();
    const weekAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
    setProviderCode(providers[0]?.providerCode ?? 'sandbox-default');
    setSourceMode('LIVE_QUERY');
    setPeriodStart(weekAgo.toISOString().slice(0, 10));
    setPeriodEnd(now.toISOString().slice(0, 10));
    setStatementCsv('');
  }, [open, providers]);

  const { mutate: runReconcile, isPending } = useAppMutation({
    mutationFn: () =>
      adminProvidersPaymentsApi.runReconciliation({
        providerCode: providerCode.trim(),
        sourceMode,
        periodStart: `${periodStart}T00:00:00.000Z`,
        periodEnd: `${periodEnd}T23:59:59.999Z`,
        ...(sourceMode === 'STATEMENT' && statementCsv.trim()
          ? { statementCsv: statementCsv.trim() }
          : {}),
      }),
    success: false,
    onSuccess: () => {
      toast.success(t('admin.providersPayments.reconciliation.toasts.reconcileDone'));
      onCompleted();
      onOpenChange(false);
    },
  });

  const canSubmit = !isPending && Boolean(providerCode.trim()) && Boolean(periodStart) && Boolean(periodEnd);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>{t('admin.providersPayments.reconciliation.runs.runDialog.title')}</DialogTitle>
        </DialogHeader>

        <DialogBody className="space-y-3">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium text-fg">
                {t('admin.providersPayments.reconciliation.runs.runDialog.providerCode')}
              </label>
              <Select value={providerCode} onValueChange={setProviderCode}>
                <SelectTrigger className="h-9 text-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {providers.map((p) => (
                    <SelectItem key={p.providerCode} value={p.providerCode}>
                      {p.displayName} ({p.providerCode})
                    </SelectItem>
                  ))}
                  {providers.length === 0 && (
                    <SelectItem value="sandbox-default">{'sandbox-default'}</SelectItem>
                  )}
                </SelectContent>
              </Select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-fg">
                {t('admin.providersPayments.reconciliation.runs.runDialog.sourceMode')}
              </label>
              <Select
                value={sourceMode}
                onValueChange={(v) => setSourceMode(v as PaymentReconciliationSource)}
              >
                <SelectTrigger className="h-9 text-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {RECONCILIATION_SOURCES.map((src) => (
                    <SelectItem key={src} value={src}>
                      {t(`admin.providersPayments.reconciliationSources.${src}`)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium text-fg">
                {t('admin.providersPayments.reconciliation.runs.runDialog.periodStart')}
              </label>
              <Input
                type="date"
                value={periodStart}
                onChange={(e) => setPeriodStart(e.target.value)}
                className="h-9 font-mono text-xs"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-fg">
                {t('admin.providersPayments.reconciliation.runs.runDialog.periodEnd')}
              </label>
              <Input
                type="date"
                value={periodEnd}
                onChange={(e) => setPeriodEnd(e.target.value)}
                className="h-9 font-mono text-xs"
              />
            </div>
          </div>

          {sourceMode === 'STATEMENT' && (
            <div>
              <label className="mb-1 block text-xs font-medium text-fg">
                {t('admin.providersPayments.reconciliation.runs.runDialog.statementCsv')}
              </label>
              <Textarea
                rows={4}
                value={statementCsv}
                onChange={(e) => setStatementCsv(e.target.value)}
                placeholder={t(
                  'admin.providersPayments.reconciliation.runs.runDialog.statementCsvPlaceholder',
                )}
                className="font-mono text-xs"
              />
            </div>
          )}
        </DialogBody>

        <DialogFooter>
          <Button variant="outline" size="sm" onClick={() => onOpenChange(false)}>
            {t('admin.providersPayments.common.cancel')}
          </Button>
          <Button size="sm" disabled={!canSubmit} onClick={() => runReconcile()}>
            {t('admin.providersPayments.reconciliation.runs.runDialog.submit')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};

/** Drawer chi tiết phiên đối soát và xử lý sai lệch. */
export const ReconciliationDetailDrawer: React.FC<{
  reconciliationId: number | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  canReconcile: boolean;
  onChanged: () => void;
}> = ({ reconciliationId, open, onOpenChange, canReconcile, onChanged }) => {
  const { t } = useLocale();
  const [discrepancyFilter, setDiscrepancyFilter] = useState(ALL_FILTER);
  const [resolutionFilter, setResolutionFilter] = useState(ALL_FILTER);
  const [actionByItem, setActionByItem] = useState<
    Record<number, PaymentReconciliationResolveAction>
  >({});
  const [noteByItem, setNoteByItem] = useState<Record<number, string>>({});
  const [busyItemId, setBusyItemId] = useState<number | null>(null);

  const id = reconciliationId ?? 0;

  const { data: detail, refetch } = useLiveQuery(
    ['admin', 'providers-payments', 'reconcile-detail', id, discrepancyFilter, resolutionFilter],
    () =>
      adminProvidersPaymentsApi.getReconciliationById(id, {
        ...(discrepancyFilter !== ALL_FILTER
          ? { discrepancyStatus: Number(discrepancyFilter) }
          : {}),
        ...(resolutionFilter !== ALL_FILTER
          ? { resolutionStatus: Number(resolutionFilter) }
          : {}),
      }),
    { enabled: open && id > 0 },
  );

  const items = useMemo(() => detail?.items ?? [], [detail]);

  const { mutate: resolveItem } = useAppMutation({
    mutationFn: async (itemId: number) => {
      setBusyItemId(itemId);
      try {
        const action = actionByItem[itemId] ?? 'MARK_RESOLVED';
        const note = noteByItem[itemId]?.trim();
        return await adminProvidersPaymentsApi.resolveReconciliationItem(id, itemId, {
          action,
          ...(note ? { note } : {}),
        });
      } finally {
        setBusyItemId(null);
      }
    },
    success: false,
    onSuccess: () => {
      toast.success(t('admin.providersPayments.reconciliation.toasts.itemResolved'));
      void refetch();
      onChanged();
    },
  });

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="right" className="w-full overflow-y-auto sm:max-w-xl">
        <SheetTitle className="flex items-center gap-2 text-base font-semibold">
          <Scale className="size-4 text-primary" />
          <span>
            {detail?.reconciliationCode ??
              t('admin.providersPayments.reconciliation.runs.drawer.title')}
          </span>
        </SheetTitle>
        <SheetDescription className="mt-1 font-mono text-xs text-muted">
          {detail?.providerCode}
        </SheetDescription>

        {detail && (
          <div className="mt-4 space-y-4">
            <div className="grid grid-cols-3 gap-2 text-xs">
              <div className="rounded-lg border border-border p-2.5">
                <div className="text-[11px] text-muted">
                  {t('admin.providersPayments.reconciliation.runs.drawer.internalTotal')}
                </div>
                <div className="mt-1 font-mono font-semibold text-fg">
                  {formatMinorMoney(detail.internalTotalAmount, detail.currency)}
                </div>
              </div>
              <div className="rounded-lg border border-border p-2.5">
                <div className="text-[11px] text-muted">
                  {t('admin.providersPayments.reconciliation.runs.drawer.providerTotal')}
                </div>
                <div className="mt-1 font-mono font-semibold text-fg">
                  {formatMinorMoney(detail.providerTotalAmount, detail.currency)}
                </div>
              </div>
              <div className="rounded-lg border border-border p-2.5">
                <div className="text-[11px] text-muted">
                  {t('admin.providersPayments.reconciliation.runs.drawer.diffAmount')}
                </div>
                <div className="mt-1 font-mono font-semibold text-fg">
                  {formatMinorMoney(detail.amountDifference, detail.currency)}
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <Select value={discrepancyFilter} onValueChange={setDiscrepancyFilter}>
                <SelectTrigger className="h-8 w-44 text-xs">
                  <SelectValue
                    placeholder={t(
                      'admin.providersPayments.reconciliation.runs.drawer.discrepancyFilter',
                    )}
                  />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={ALL_FILTER}>{t('admin.providersPayments.common.all')}</SelectItem>
                  {DISCREPANCY_OPTIONS.map((opt) => (
                    <SelectItem key={opt.code} value={String(opt.code)}>
                      {getDiscrepancyLabel(t, opt.key)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>

              <Select value={resolutionFilter} onValueChange={setResolutionFilter}>
                <SelectTrigger className="h-8 w-40 text-xs">
                  <SelectValue
                    placeholder={t(
                      'admin.providersPayments.reconciliation.runs.drawer.resolutionFilter',
                    )}
                  />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={ALL_FILTER}>{t('admin.providersPayments.common.all')}</SelectItem>
                  {RESOLUTION_STATUS_OPTIONS.map((opt) => (
                    <SelectItem key={opt.code} value={String(opt.code)}>
                      {getResolutionStatusLabel(t, opt.key)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-2">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-fg">
                <FileCheck2 className="size-3.5 text-primary" />
                <span>
                  {t('admin.providersPayments.reconciliation.runs.drawer.linesTitle', {
                    count: items.length,
                  })}
                </span>
              </div>

              {items.length === 0 ? (
                <div className="rounded-lg border border-dashed border-border p-4 text-center text-xs text-muted">
                  {t('admin.providersPayments.reconciliation.runs.drawer.noLines')}
                </div>
              ) : (
                items.map((line) => (
                  <div key={line.id} className="space-y-2 rounded-lg border border-border p-3 text-xs">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="font-mono font-medium text-fg">
                        {line.paymentCode ??
                          line.merchantOrderRef ??
                          line.providerTransactionId ??
                          `#${line.id}`}
                      </div>
                      <div className="flex items-center gap-1.5">
                        <Badge tone={discrepancyTone(line.discrepancyStatusName)} variant="soft">
                          {getDiscrepancyLabel(t, line.discrepancyStatusName)}
                        </Badge>
                        <Badge tone={resolutionStatusTone(line.resolutionStatusName)} variant="outline">
                          {getResolutionStatusLabel(t, line.resolutionStatusName)}
                        </Badge>
                      </div>
                    </div>

                    <div className="font-mono text-[11px] text-muted">
                      {t('admin.providersPayments.reconciliation.runs.drawer.internalVsProvider', {
                        internal: formatMinorMoney(line.internalAmount, line.currency),
                        provider: formatMinorMoney(line.providerAmount, line.currency),
                      })}
                    </div>

                    {canReconcile &&
                      line.discrepancyStatusName !== 'MATCHED' &&
                      line.resolutionStatusName === 'OPEN' && (
                        <div className="flex flex-wrap items-center gap-2 border-t border-border pt-2">
                          <Select
                            value={actionByItem[line.id] ?? 'MARK_RESOLVED'}
                            onValueChange={(val) =>
                              setActionByItem((prev) => ({
                                ...prev,
                                [line.id]: val as PaymentReconciliationResolveAction,
                              }))
                            }
                          >
                            <SelectTrigger className="h-8 w-44 text-xs">
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                              {RESOLVE_ACTIONS.map((act) => (
                                <SelectItem key={act} value={act}>
                                  {t(`admin.providersPayments.resolveActions.${act}`)}
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>

                          <Input
                            value={noteByItem[line.id] ?? ''}
                            onChange={(e) =>
                              setNoteByItem((prev) => ({ ...prev, [line.id]: e.target.value }))
                            }
                            placeholder={t(
                              'admin.providersPayments.reconciliation.runs.drawer.resolveNotePlaceholder',
                            )}
                            className="h-8 min-w-[140px] flex-1 text-xs"
                          />

                          <Button
                            size="sm"
                            disabled={busyItemId === line.id}
                            onClick={() => resolveItem(line.id)}
                            className="h-8 text-xs"
                          >
                            {t('admin.providersPayments.reconciliation.runs.drawer.resolveButton')}
                          </Button>
                        </div>
                      )}
                  </div>
                ))
              )}
            </div>
          </div>
        )}
      </SheetContent>
    </Sheet>
  );
};

/** Drawer xem chi tiết bản ghi Callback thanh toán. */
export const CallbackDetailDrawer: React.FC<{
  callback: PaymentCallbackItem | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}> = ({ callback, open, onOpenChange }) => {
  const { t, locale } = useLocale();

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="right" className="w-full overflow-y-auto sm:max-w-lg">
        <SheetTitle className="flex items-center gap-2 text-base font-semibold">
          <Webhook className="size-4 text-primary" />
          <span>{t('admin.providersPayments.reconciliation.callbacks.drawer.title')}</span>
        </SheetTitle>
        <SheetDescription className="mt-1 font-mono text-xs text-muted">
          {callback?.callbackUid}
        </SheetDescription>

        {callback && (
          <div className="mt-4 space-y-3 text-xs">
            <div className="flex flex-wrap items-center gap-2">
              <Badge tone={callbackStatusTone(callback.verificationStatusName)} variant="soft">
                {getCallbackStatusLabel(t, callback.verificationStatusName)}
              </Badge>
              <Badge tone={callback.signatureValid ? 'ok' : 'crit'} variant="outline">
                {callback.signatureValid
                  ? t('admin.providersPayments.reconciliation.callbacks.sigValid')
                  : t('admin.providersPayments.reconciliation.callbacks.sigInvalid')}
              </Badge>
              <span className="font-mono text-[11px] text-muted">
                {formatDateTime(callback.createdAt, locale)}
              </span>
            </div>

            {callback.rejectionReason && (
              <div className="rounded-lg border border-crit/30 bg-crit/5 p-2.5 text-crit">
                <div className="text-[11px] font-semibold">
                  {t('admin.providersPayments.reconciliation.callbacks.drawer.rejectionReason')}
                </div>
                <div className="mt-0.5">{callback.rejectionReason}</div>
              </div>
            )}

            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              <div className="rounded-lg border border-border p-2.5">
                <div className="text-[11px] text-muted">
                  {t('admin.providersPayments.reconciliation.callbacks.drawer.sourceIp')}
                </div>
                <div className="mt-0.5 font-mono text-fg">
                  {callback.sourceIpMasked ?? t('admin.providersPayments.common.none')}
                </div>
              </div>
              <div className="rounded-lg border border-border p-2.5">
                <div className="text-[11px] text-muted">
                  {t('admin.providersPayments.reconciliation.callbacks.drawer.sha256')}
                </div>
                <div className="mt-0.5 truncate font-mono text-fg">{callback.payloadSha256}</div>
              </div>
            </div>

            <div>
              <div className="mb-1 font-medium text-fg">
                {t('admin.providersPayments.reconciliation.callbacks.drawer.headers')}
              </div>
              <pre className="max-h-36 overflow-auto rounded-lg border border-border bg-surface-subtle p-2.5 font-mono text-[11px]">
                {JSON.stringify(callback.headers ?? {}, null, 2)}
              </pre>
            </div>

            <div>
              <div className="mb-1 font-medium text-fg">
                {t('admin.providersPayments.reconciliation.callbacks.drawer.payload')}
              </div>
              <pre className="max-h-56 overflow-auto rounded-lg border border-border bg-surface-subtle p-2.5 font-mono text-[11px]">
                {JSON.stringify(callback.payload ?? {}, null, 2)}
              </pre>
            </div>
          </div>
        )}
      </SheetContent>
    </Sheet>
  );
};

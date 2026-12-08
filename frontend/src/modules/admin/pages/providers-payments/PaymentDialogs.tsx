import React, { useEffect, useMemo, useState } from 'react';
import { CreditCard, RotateCcw, Webhook } from 'lucide-react';
import { toast } from 'sonner';
import { useAppMutation, useLiveQuery } from '@core/data';
import { useLocale } from '@core/i18n/index';
import { formatDateTime } from '@core/lib/format';
import { CopyButton } from '@core/ui/blocks';
import {
  Badge,
  Button,
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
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
  Switch,
  Textarea,
} from '@core/ui/primitives';
import {
  adminProvidersPaymentsApi,
  type PaymentDriverMetadata,
  type PaymentEnvironment,
  type PaymentProviderItem,
  type PaymentTransactionItem,
} from '../../services/admin-providers-payments.api';
import {
  callbackStatusTone,
  formatMinorMoney,
  getCallbackStatusLabel,
  getRefundStatusLabel,
  getTransactionStatusLabel,
  parseJsonObject,
  parseStringRecord,
  PAYMENT_DRIVERS,
  PAYMENT_ENVIRONMENTS,
  refundStatusTone,
  TRANSACTION_STATUS_OPTIONS,
  transactionStatusTone,
} from './providers-payments-helpers';

const AUTO_DEFAULT_PROVIDER = '__auto__';

/** Dialog tạo hoặc cập nhật cổng thanh toán (Payment Provider). */
export const PaymentProviderDialog: React.FC<{
  open: boolean;
  onOpenChange: (open: boolean) => void;
  editing: PaymentProviderItem | null;
  drivers: readonly PaymentDriverMetadata[];
  onSaved: () => void;
}> = ({ open, onOpenChange, editing, drivers, onSaved }) => {
  const { t } = useLocale();
  const isEdit = Boolean(editing);

  const [driverCode, setDriverCode] = useState<string>('sandbox');
  const [providerCode, setProviderCode] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [description, setDescription] = useState('');
  const [environment, setEnvironment] = useState<PaymentEnvironment>('SANDBOX');
  const [currenciesCsv, setCurrenciesCsv] = useState('VND, USD');
  const [isDefault, setIsDefault] = useState(false);
  const [isEnabled, setIsEnabled] = useState(true);
  const [supportsPartialRefund, setSupportsPartialRefund] = useState(true);
  const [configJson, setConfigJson] = useState('{}');
  const [secretsJson, setSecretsJson] = useState('');
  const [jsonError, setJsonError] = useState<string | null>(null);

  const selectedDriverMeta = useMemo(
    () => drivers.find((d) => d.driverCode === driverCode),
    [drivers, driverCode],
  );

  useEffect(() => {
    if (!open) return;
    setJsonError(null);
    if (editing) {
      setDriverCode(editing.driverCode);
      setProviderCode(editing.providerCode);
      setDisplayName(editing.displayName);
      setDescription(editing.description ?? '');
      setEnvironment(editing.environment);
      setCurrenciesCsv(editing.allowedCurrencies.join(', '));
      setIsDefault(editing.isDefault);
      setIsEnabled(editing.isEnabled);
      setSupportsPartialRefund(editing.supportsPartialRefund);
      setConfigJson(JSON.stringify(editing.config ?? {}, null, 2));
      setSecretsJson('');
    } else {
      setDriverCode('sandbox');
      setProviderCode('');
      setDisplayName('');
      setDescription('');
      setEnvironment('SANDBOX');
      setCurrenciesCsv('VND, USD');
      setIsDefault(false);
      setIsEnabled(true);
      setSupportsPartialRefund(true);
      setConfigJson('{}');
      setSecretsJson('');
    }
  }, [open, editing]);

  const { mutate: saveGateway, isPending } = useAppMutation({
    mutationFn: async () => {
      const parsedConfig = parseJsonObject(configJson);
      if (!parsedConfig) {
        setJsonError(t('admin.providersPayments.common.jsonInvalid'));
        throw new Error('INVALID_CONFIG');
      }

      let parsedSecrets: Record<string, string> | undefined;
      if (secretsJson.trim()) {
        const res = parseStringRecord(secretsJson);
        if (!res) {
          setJsonError(t('admin.providersPayments.common.jsonInvalid'));
          throw new Error('INVALID_SECRETS');
        }
        parsedSecrets = res;
      }

      setJsonError(null);
      const allowedCurrencies = currenciesCsv
        .split(',')
        .map((c) => c.trim().toUpperCase())
        .filter((c) => /^[A-Z]{3}$/.test(c));

      if (editing) {
        return adminProvidersPaymentsApi.updatePaymentProvider(editing.id, {
          displayName: displayName.trim(),
          description: description.trim() || null,
          environment,
          isDefault,
          isEnabled,
          status: isEnabled ? 1 : 2,
          supportsPartialRefund,
          allowedCurrencies,
          config: parsedConfig,
          ...(parsedSecrets ? { secrets: parsedSecrets } : {}),
        });
      }

      return adminProvidersPaymentsApi.createPaymentProvider({
        providerCode: providerCode.trim().toLowerCase(),
        driverCode,
        displayName: displayName.trim(),
        description: description.trim() || null,
        environment,
        isDefault,
        isEnabled,
        status: isEnabled ? 1 : 2,
        supportsPartialRefund,
        allowedCurrencies,
        config: parsedConfig,
        ...(parsedSecrets ? { secrets: parsedSecrets } : {}),
      });
    },
    success: false,
    onSuccess: () => {
      toast.success(
        isEdit
          ? t('admin.providersPayments.payments.toasts.providerUpdated')
          : t('admin.providersPayments.payments.toasts.providerCreated'),
      );
      onSaved();
      onOpenChange(false);
    },
  });

  const canSubmit =
    !isPending &&
    displayName.trim().length >= 2 &&
    (isEdit || providerCode.trim().length >= 2);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>
            {isEdit
              ? t('admin.providersPayments.payments.gateways.dialogEditTitle')
              : t('admin.providersPayments.payments.gateways.dialogCreateTitle')}
          </DialogTitle>
          <DialogDescription>
            {selectedDriverMeta?.description ?? t('admin.providersPayments.payments.gateways.title')}
          </DialogDescription>
        </DialogHeader>

        <DialogBody className="max-h-[70vh] space-y-3 overflow-y-auto">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium text-fg">
                {t('admin.providersPayments.payments.gateways.driverCode')}
              </label>
              <Select value={driverCode} onValueChange={setDriverCode} disabled={isEdit}>
                <SelectTrigger className="h-9 text-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {PAYMENT_DRIVERS.map((drv) => (
                    <SelectItem key={drv} value={drv}>
                      {drv.toUpperCase()}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-fg">
                {t('admin.providersPayments.payments.gateways.environment')}
              </label>
              <Select
                value={environment}
                onValueChange={(v) => setEnvironment(v as PaymentEnvironment)}
              >
                <SelectTrigger className="h-9 text-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {PAYMENT_ENVIRONMENTS.map((env) => (
                    <SelectItem key={env} value={env}>
                      {t(`admin.providersPayments.paymentEnvironments.${env}`)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium text-fg">
                {t('admin.providersPayments.payments.gateways.providerCode')}
              </label>
              <Input
                value={providerCode}
                onChange={(e) => setProviderCode(e.target.value)}
                disabled={isEdit}
                placeholder={t('admin.providersPayments.payments.gateways.providerCodePlaceholder')}
                className="h-9 font-mono text-xs"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-fg">
                {t('admin.providersPayments.payments.gateways.displayName')}
              </label>
              <Input
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                className="h-9 text-xs"
              />
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-fg">
              {t('admin.providersPayments.payments.gateways.allowedCurrencies')}
            </label>
            <Input
              value={currenciesCsv}
              onChange={(e) => setCurrenciesCsv(e.target.value)}
              className="h-9 font-mono text-xs"
            />
          </div>

          <div className="flex flex-wrap items-center gap-4">
            <label className="inline-flex cursor-pointer items-center gap-2 text-xs text-fg">
              <Switch checked={isEnabled} onCheckedChange={setIsEnabled} />
              <span>{t('admin.providersPayments.payments.gateways.isEnabled')}</span>
            </label>
            <label className="inline-flex cursor-pointer items-center gap-2 text-xs text-fg">
              <Switch checked={isDefault} onCheckedChange={setIsDefault} />
              <span>{t('admin.providersPayments.payments.gateways.isDefault')}</span>
            </label>
            <label className="inline-flex cursor-pointer items-center gap-2 text-xs text-fg">
              <Switch
                checked={supportsPartialRefund}
                onCheckedChange={setSupportsPartialRefund}
              />
              <span>{t('admin.providersPayments.payments.gateways.supportsPartialRefund')}</span>
            </label>
          </div>

          {selectedDriverMeta && (
            <div className="rounded-lg bg-surface-subtle px-3 py-2 text-[11px] text-muted">
              {t('admin.providersPayments.payments.gateways.requiredHint', {
                config:
                  selectedDriverMeta.requiredConfigFields.join(', ') ||
                  t('admin.providersPayments.common.none'),
                secrets:
                  selectedDriverMeta.requiredSecretFields.join(', ') ||
                  t('admin.providersPayments.common.none'),
              })}
            </div>
          )}

          <div>
            <label className="mb-1 block text-xs font-medium text-fg">
              {t('admin.providersPayments.registry.dialog.configJson')}
            </label>
            <Textarea
              rows={3}
              value={configJson}
              onChange={(e) => setConfigJson(e.target.value)}
              className="font-mono text-xs"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-fg">
              {t('admin.providersPayments.registry.dialog.secretsJson')}
            </label>
            <Textarea
              rows={2}
              value={secretsJson}
              onChange={(e) => setSecretsJson(e.target.value)}
              placeholder="{}"
              className="font-mono text-xs"
            />
          </div>

          {jsonError && <p className="text-xs font-medium text-crit">{jsonError}</p>}
        </DialogBody>

        <DialogFooter>
          <Button variant="outline" size="sm" onClick={() => onOpenChange(false)}>
            {t('admin.providersPayments.common.cancel')}
          </Button>
          <Button size="sm" disabled={!canSubmit} onClick={() => saveGateway()}>
            {isPending
              ? t('admin.providersPayments.common.saving')
              : t('admin.providersPayments.common.save')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};

/** Dialog khởi tạo giao dịch thanh toán thử nghiệm. */
export const CreatePaymentDialog: React.FC<{
  open: boolean;
  onOpenChange: (open: boolean) => void;
  providers: readonly PaymentProviderItem[];
  onCreated: () => void;
}> = ({ open, onOpenChange, providers, onCreated }) => {
  const { t } = useLocale();
  const [providerCode, setProviderCode] = useState(AUTO_DEFAULT_PROVIDER);
  const [merchantOrderRef, setMerchantOrderRef] = useState('');
  const [amount, setAmount] = useState('150000');
  const [currency, setCurrency] = useState('VND');
  const [description, setDescription] = useState('');
  const [idempotencyKey, setIdempotencyKey] = useState('');

  useEffect(() => {
    if (!open) return;
    setProviderCode(AUTO_DEFAULT_PROVIDER);
    setMerchantOrderRef(`ORD-${Date.now().toString().slice(-6)}`);
    setAmount('150000');
    setCurrency('VND');
    setDescription('');
    setIdempotencyKey('');
  }, [open]);

  const { mutate: submitCreate, isPending } = useAppMutation({
    mutationFn: () =>
      adminProvidersPaymentsApi.createPayment(
        {
          ...(providerCode !== AUTO_DEFAULT_PROVIDER ? { providerCode } : {}),
          merchantOrderRef: merchantOrderRef.trim(),
          amount: Math.max(1, Number(amount) || 1),
          currency: currency.trim().toUpperCase() || 'VND',
          ...(description.trim() ? { description: description.trim() } : {}),
          ...(idempotencyKey.trim() ? { idempotencyKey: idempotencyKey.trim() } : {}),
        },
        idempotencyKey.trim() || undefined,
      ),
    success: false,
    onSuccess: (res) => {
      toast.success(
        res.idempotentReplay
          ? t('admin.providersPayments.payments.toasts.paymentReplayed')
          : t('admin.providersPayments.payments.toasts.paymentCreated'),
      );
      onCreated();
      onOpenChange(false);
    },
  });

  const canSubmit = !isPending && merchantOrderRef.trim().length >= 1 && Number(amount) > 0;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>
            {t('admin.providersPayments.payments.transactions.createDialog.title')}
          </DialogTitle>
        </DialogHeader>

        <DialogBody className="space-y-3">
          <div>
            <label className="mb-1 block text-xs font-medium text-fg">
              {t('admin.providersPayments.payments.transactions.createDialog.providerCode')}
            </label>
            <Select value={providerCode} onValueChange={setProviderCode}>
              <SelectTrigger className="h-9 text-xs">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={AUTO_DEFAULT_PROVIDER}>
                  {t('admin.providersPayments.payments.transactions.createDialog.autoDefault')}
                </SelectItem>
                {providers.map((p) => (
                  <SelectItem key={p.id} value={p.providerCode}>
                    {p.displayName} ({p.providerCode})
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium text-fg">
                {t('admin.providersPayments.payments.transactions.createDialog.merchantOrderRef')}
              </label>
              <Input
                value={merchantOrderRef}
                onChange={(e) => setMerchantOrderRef(e.target.value)}
                placeholder={t(
                  'admin.providersPayments.payments.transactions.createDialog.merchantOrderPlaceholder',
                )}
                className="h-9 font-mono text-xs"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-fg">
                {t('admin.providersPayments.payments.transactions.createDialog.currency')}
              </label>
              <Input
                value={currency}
                onChange={(e) => setCurrency(e.target.value)}
                maxLength={3}
                className="h-9 font-mono text-xs uppercase"
              />
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-fg">
              {t('admin.providersPayments.payments.transactions.createDialog.amount')}
            </label>
            <Input
              type="number"
              min={1}
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              className="h-9 font-mono text-xs"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-fg">
              {t('admin.providersPayments.payments.transactions.createDialog.description')}
            </label>
            <Input
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="h-9 text-xs"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-fg">
              {t('admin.providersPayments.payments.transactions.createDialog.idempotencyKey')}
            </label>
            <Input
              value={idempotencyKey}
              onChange={(e) => setIdempotencyKey(e.target.value)}
              className="h-9 font-mono text-xs"
            />
          </div>
        </DialogBody>

        <DialogFooter>
          <Button variant="outline" size="sm" onClick={() => onOpenChange(false)}>
            {t('admin.providersPayments.common.cancel')}
          </Button>
          <Button size="sm" disabled={!canSubmit} onClick={() => submitCreate()}>
            {t('admin.providersPayments.common.create')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};

/** Drawer chi tiết giao dịch thanh toán + hoàn tiền & giả lập Sandbox callback. */
export const PaymentTransactionDrawer: React.FC<{
  transactionId: number | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  canManage: boolean;
  canRefund: boolean;
  onChanged: () => void;
}> = ({ transactionId, open, onOpenChange, canManage, canRefund, onChanged }) => {
  const { t, locale } = useLocale();
  const [refundAmount, setRefundAmount] = useState('');
  const [refundReason, setRefundReason] = useState('');
  const [simStatus, setSimStatus] = useState('3');
  const [tamperSig, setTamperSig] = useState(false);

  const id = transactionId ?? 0;

  const { data: detail, refetch } = useLiveQuery(
    ['admin', 'providers-payments', 'txn-detail', id],
    () => adminProvidersPaymentsApi.getTransactionById(id),
    { enabled: open && id > 0 },
  );

  useEffect(() => {
    if (!open) return;
    setRefundAmount('');
    setRefundReason('');
    setSimStatus('3');
    setTamperSig(false);
  }, [open, id]);

  const { mutate: runRefund, isPending: refunding } = useAppMutation({
    mutationFn: () => {
      const amtNum = Number(refundAmount.trim());
      return adminProvidersPaymentsApi.refundPayment(id, {
        ...(refundAmount.trim() && Number.isFinite(amtNum) && amtNum > 0 ? { amount: amtNum } : {}),
        ...(refundReason.trim() ? { reason: refundReason.trim() } : {}),
      });
    },
    success: false,
    onSuccess: () => {
      toast.success(t('admin.providersPayments.payments.toasts.refundCreated'));
      setRefundAmount('');
      setRefundReason('');
      void refetch();
      onChanged();
    },
  });

  const { mutate: runSimulate, isPending: simulating } = useAppMutation({
    mutationFn: () =>
      adminProvidersPaymentsApi.simulateSandboxCallback(id, {
        status: Number(simStatus),
        tamperSignature: tamperSig,
      }),
    success: false,
    onSuccess: (res) => {
      toast.success(
        t('admin.providersPayments.payments.toasts.callbackSimulated', {
          status: getCallbackStatusLabel(t, res.verificationStatusName),
        }),
      );
      void refetch();
      onChanged();
    },
  });

  const txn: PaymentTransactionItem | undefined = detail;
  const allowRefund =
    canRefund &&
    txn &&
    txn.refundableAmount > 0 &&
    (txn.statusName === 'SUCCEEDED' || txn.statusName === 'PARTIALLY_REFUNDED');
  const allowSimulate = canManage && txn && txn.driverCode === 'sandbox';

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="right" className="w-full overflow-y-auto sm:max-w-lg">
        <SheetTitle className="flex items-center gap-2 text-base font-semibold">
          <CreditCard className="size-4 text-primary" />
          <span>
            {txn?.paymentCode ?? t('admin.providersPayments.payments.transactions.drawer.title')}
          </span>
        </SheetTitle>
        <SheetDescription className="mt-1 font-mono text-xs text-muted">
          {txn?.merchantOrderRef}
        </SheetDescription>

        {txn && (
          <div className="mt-4 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border bg-surface-subtle p-3">
              <div>
                <div className="font-mono text-lg font-semibold text-fg">
                  {formatMinorMoney(txn.amount, txn.currency)}
                </div>
                <div className="text-[11px] text-muted">
                  {t('admin.providersPayments.payments.transactions.drawer.refundable')}:{' '}
                  <span className="font-mono font-medium text-fg">
                    {formatMinorMoney(txn.refundableAmount, txn.currency)}
                  </span>
                </div>
              </div>
              <Badge tone={transactionStatusTone(txn.statusName)} variant="soft">
                {getTransactionStatusLabel(t, txn.statusName)}
              </Badge>
            </div>

            <div className="grid grid-cols-1 gap-2 text-xs sm:grid-cols-2">
              <div className="rounded-lg border border-border p-2.5">
                <div className="text-[11px] text-muted">
                  {t('admin.providersPayments.payments.transactions.drawer.idempotencyKey')}
                </div>
                <div className="mt-1 flex items-center justify-between gap-1 font-mono text-[11px] text-fg">
                  <span className="truncate">{txn.idempotencyKey}</span>
                  <CopyButton value={txn.idempotencyKey} />
                </div>
              </div>
              <div className="rounded-lg border border-border p-2.5">
                <div className="text-[11px] text-muted">
                  {t('admin.providersPayments.payments.transactions.drawer.providerTxnId')}
                </div>
                <div className="mt-1 truncate font-mono text-[11px] text-fg">
                  {txn.providerTransactionId ?? t('admin.providersPayments.common.none')}
                </div>
              </div>
            </div>

            {txn.checkoutUrl && (
              <div className="rounded-lg border border-border p-2.5 text-xs">
                <div className="mb-1 flex items-center justify-between text-[11px] text-muted">
                  <span>{t('admin.providersPayments.payments.transactions.drawer.checkoutUrl')}</span>
                  <CopyButton value={txn.checkoutUrl} />
                </div>
                <div className="truncate font-mono text-[11px] text-fg">{txn.checkoutUrl}</div>
              </div>
            )}

            {allowSimulate && (
              <div className="space-y-2.5 rounded-xl border border-border bg-surface-subtle p-3">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-fg">
                  <Webhook className="size-3.5 text-primary" />
                  <span>
                    {t('admin.providersPayments.payments.transactions.drawer.simulateSection')}
                  </span>
                </div>
                <Select value={simStatus} onValueChange={setSimStatus}>
                  <SelectTrigger className="h-8 bg-surface text-xs">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {TRANSACTION_STATUS_OPTIONS.filter((o) =>
                      ['SUCCEEDED', 'FAILED', 'CANCELLED', 'PROCESSING'].includes(o.key),
                    ).map((opt) => (
                      <SelectItem key={opt.code} value={String(opt.code)}>
                        {getTransactionStatusLabel(t, opt.key)}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <label className="inline-flex cursor-pointer items-center gap-2 text-xs text-fg">
                  <Switch checked={tamperSig} onCheckedChange={setTamperSig} />
                  <span>
                    {t('admin.providersPayments.payments.transactions.drawer.tamperSignature')}
                  </span>
                </label>
                <div>
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={simulating}
                    onClick={() => runSimulate()}
                    className="h-8 text-xs"
                  >
                    {t('admin.providersPayments.payments.transactions.drawer.submitSimulate')}
                  </Button>
                </div>
              </div>
            )}

            {allowRefund && (
              <div className="space-y-2.5 rounded-xl border border-border bg-surface-subtle p-3">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-fg">
                  <RotateCcw className="size-3.5 text-warn" />
                  <span>
                    {t('admin.providersPayments.payments.transactions.drawer.refundSection')}
                  </span>
                </div>
                <Input
                  type="number"
                  min={1}
                  max={txn.refundableAmount}
                  value={refundAmount}
                  onChange={(e) => setRefundAmount(e.target.value)}
                  placeholder={t('admin.providersPayments.payments.transactions.drawer.refundAmount')}
                  className="h-8 bg-surface font-mono text-xs"
                />
                <Input
                  value={refundReason}
                  onChange={(e) => setRefundReason(e.target.value)}
                  placeholder={t('admin.providersPayments.payments.transactions.drawer.refundReason')}
                  className="h-8 bg-surface text-xs"
                />
                <Button size="sm" disabled={refunding} onClick={() => runRefund()} className="h-8 text-xs">
                  {t('admin.providersPayments.payments.transactions.drawer.submitRefund')}
                </Button>
              </div>
            )}

            {txn.refunds && txn.refunds.length > 0 && (
              <div className="space-y-1.5">
                <div className="text-xs font-medium text-fg">
                  {t('admin.providersPayments.payments.transactions.drawer.refundsHistory', {
                    count: txn.refunds.length,
                  })}
                </div>
                {txn.refunds.map((rf) => (
                  <div
                    key={rf.id}
                    className="flex items-center justify-between rounded-lg border border-border px-3 py-2 text-xs"
                  >
                    <div>
                      <div className="font-mono font-medium text-fg">{rf.refundCode}</div>
                      <div className="text-[11px] text-muted">{formatDateTime(rf.createdAt, locale)}</div>
                    </div>
                    <div className="text-right">
                      <div className="font-mono font-medium text-fg">
                        {formatMinorMoney(rf.amount, rf.currency)}
                      </div>
                      <Badge tone={refundStatusTone(rf.statusName)} variant="soft">
                        {getRefundStatusLabel(t, rf.statusName)}
                      </Badge>
                    </div>
                  </div>
                ))}
              </div>
            )}

            {txn.callbacks && txn.callbacks.length > 0 && (
              <div className="space-y-1.5">
                <div className="text-xs font-medium text-fg">
                  {t('admin.providersPayments.payments.transactions.drawer.callbacksHistory', {
                    count: txn.callbacks.length,
                  })}
                </div>
                {txn.callbacks.map((cb) => (
                  <div
                    key={cb.id}
                    className="flex items-center justify-between rounded-lg border border-border px-3 py-2 text-xs"
                  >
                    <div className="min-w-0">
                      <div className="truncate font-mono text-[11px] text-fg">{cb.callbackUid}</div>
                      <div className="text-[11px] text-muted">{formatDateTime(cb.createdAt, locale)}</div>
                    </div>
                    <Badge tone={callbackStatusTone(cb.verificationStatusName)} variant="soft">
                      {getCallbackStatusLabel(t, cb.verificationStatusName)}
                    </Badge>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </SheetContent>
    </Sheet>
  );
};

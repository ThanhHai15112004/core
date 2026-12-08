import React, { useEffect, useState } from 'react';
import { Activity, ArrowDownToLine, Play, RotateCcw } from 'lucide-react';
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
  adminWebhooksApi,
  type InboundWebhookAuthType,
  type InboundWebhookProviderItem,
  type InboundWebhookProviderStatusName,
  type InboundWebhookSignatureFormat,
} from '../../services/admin-webhooks.api';
import {
  getAuthTypeLabel,
  getInboundEventStatusLabel,
  getSignatureFormatLabel,
  INBOUND_AUTH_TYPES,
  INBOUND_SIGNATURE_FORMATS,
  inboundEventStatusTone,
  parseJsonObject,
} from './webhooks-helpers';

/** Dialog tạo hoặc cập nhật nguồn nhận Inbound Webhook. */
export const InboundProviderDialog: React.FC<{
  open: boolean;
  onOpenChange: (open: boolean) => void;
  editing: InboundWebhookProviderItem | null;
  onCreatedWithSecret: (secret: string, prefix: string) => void;
  onUpdated: () => void;
}> = ({ open, onOpenChange, editing, onCreatedWithSecret, onUpdated }) => {
  const { t } = useLocale();
  const isEdit = Boolean(editing);

  const [providerCode, setProviderCode] = useState('');
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [status, setStatus] = useState<InboundWebhookProviderStatusName>('ACTIVE');
  const [authType, setAuthType] = useState<InboundWebhookAuthType>('HMAC_SHA256');
  const [signatureHeader, setSignatureHeader] = useState('x-webhook-signature');
  const [signaturePrefix, setSignaturePrefix] = useState('');
  const [signatureFormat, setSignatureFormat] =
    useState<InboundWebhookSignatureFormat>('TIMESTAMP_DOT_BODY');
  const [timestampHeader, setTimestampHeader] = useState('x-webhook-timestamp');
  const [requireTimestamp, setRequireTimestamp] = useState(true);
  const [toleranceSec, setToleranceSec] = useState('300');
  const [eventIdHeader, setEventIdHeader] = useState('x-webhook-id');
  const [eventIdPath, setEventIdPath] = useState('id');
  const [eventTypeHeader, setEventTypeHeader] = useState('x-webhook-event');
  const [eventTypePath, setEventTypePath] = useState('type');
  const [sensitiveFieldsCsv, setSensitiveFieldsCsv] = useState('');
  const [maxRetries, setMaxRetries] = useState('5');
  const [signingSecret, setSigningSecret] = useState('');

  useEffect(() => {
    if (!open) return;
    if (editing) {
      setProviderCode(editing.providerCode);
      setName(editing.name);
      setDescription(editing.description ?? '');
      setStatus(editing.statusName);
      setAuthType(editing.authType);
      setSignatureHeader(editing.signatureHeader);
      setSignaturePrefix(editing.signaturePrefix ?? '');
      setSignatureFormat(editing.signatureFormat);
      setTimestampHeader(editing.timestampHeader);
      setRequireTimestamp(editing.requireTimestamp);
      setToleranceSec(String(editing.toleranceSec));
      setEventIdHeader(editing.eventIdHeader);
      setEventIdPath(editing.eventIdPayloadPath ?? '');
      setEventTypeHeader(editing.eventTypeHeader);
      setEventTypePath(editing.eventTypePayloadPath ?? '');
      setSensitiveFieldsCsv(editing.sensitiveFields.join(', '));
      setMaxRetries(String(editing.maxRetries));
      setSigningSecret('');
    } else {
      setProviderCode('');
      setName('');
      setDescription('');
      setStatus('ACTIVE');
      setAuthType('HMAC_SHA256');
      setSignatureHeader('x-webhook-signature');
      setSignaturePrefix('');
      setSignatureFormat('TIMESTAMP_DOT_BODY');
      setTimestampHeader('x-webhook-timestamp');
      setRequireTimestamp(true);
      setToleranceSec('300');
      setEventIdHeader('x-webhook-id');
      setEventIdPath('id');
      setEventTypeHeader('x-webhook-event');
      setEventTypePath('type');
      setSensitiveFieldsCsv('');
      setMaxRetries('5');
      setSigningSecret('');
    }
  }, [open, editing]);

  const { mutate: saveProvider, isPending } = useAppMutation({
    mutationFn: async () => {
      const sensitiveFields = sensitiveFieldsCsv
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);

      const basePayload = {
        name: name.trim(),
        description: description.trim() || null,
        status,
        authType,
        signatureHeader: signatureHeader.trim(),
        signaturePrefix: signaturePrefix.trim() || null,
        signatureFormat,
        timestampHeader: timestampHeader.trim(),
        requireTimestamp,
        toleranceSec: Math.max(10, Number(toleranceSec) || 300),
        eventIdHeader: eventIdHeader.trim(),
        eventIdPayloadPath: eventIdPath.trim() || null,
        eventTypeHeader: eventTypeHeader.trim(),
        eventTypePayloadPath: eventTypePath.trim() || null,
        sensitiveFields,
        maxRetries: Math.max(0, Math.min(9, Number(maxRetries) || 5)),
      };

      if (editing) {
        const updated = await adminWebhooksApi.updateInboundProvider(editing.id, basePayload);
        return { kind: 'updated' as const, data: updated };
      }

      const created = await adminWebhooksApi.createInboundProvider({
        ...basePayload,
        providerCode: providerCode.trim().toLowerCase(),
        ...(signingSecret.trim() ? { signingSecret: signingSecret.trim() } : {}),
      });
      return { kind: 'created' as const, data: created };
    },
    success: false,
    onSuccess: (res) => {
      onOpenChange(false);
      if (res.kind === 'created') {
        toast.success(t('admin.webhooks.inboundProviders.toasts.created'));
        onCreatedWithSecret(res.data.signingSecret, res.data.signingSecretPrefix);
      } else {
        toast.success(t('admin.webhooks.inboundProviders.toasts.updated'));
        onUpdated();
      }
    },
  });

  const canSubmit =
    !isPending &&
    name.trim().length >= 2 &&
    (isEdit || providerCode.trim().length >= 2);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-xl">
        <DialogHeader>
          <DialogTitle>
            {isEdit
              ? t('admin.webhooks.inboundProviders.dialog.editTitle')
              : t('admin.webhooks.inboundProviders.dialog.createTitle')}
          </DialogTitle>
        </DialogHeader>

        <DialogBody className="max-h-[70vh] space-y-3 overflow-y-auto">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium text-fg">
                {t('admin.webhooks.inboundProviders.dialog.providerCode')}
              </label>
              <Input
                value={providerCode}
                onChange={(e) => setProviderCode(e.target.value)}
                disabled={isEdit}
                placeholder={t('admin.webhooks.inboundProviders.dialog.providerCodePlaceholder')}
                className="h-9 font-mono text-xs"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-fg">
                {t('admin.webhooks.inboundProviders.dialog.name')}
              </label>
              <Input
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="h-9 text-xs"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-fg">
                {t('admin.webhooks.inboundProviders.dialog.status')}
              </label>
              <Select
                value={status}
                onValueChange={(v) => setStatus(v as InboundWebhookProviderStatusName)}
              >
                <SelectTrigger className="h-9 text-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="ACTIVE">
                    {t('admin.webhooks.inboundProviderStatuses.ACTIVE')}
                  </SelectItem>
                  <SelectItem value="PAUSED">
                    {t('admin.webhooks.inboundProviderStatuses.PAUSED')}
                  </SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-fg">
                {t('admin.webhooks.inboundProviders.dialog.authType')}
              </label>
              <Select
                value={authType}
                onValueChange={(v) => setAuthType(v as InboundWebhookAuthType)}
              >
                <SelectTrigger className="h-9 text-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {INBOUND_AUTH_TYPES.map((a) => (
                    <SelectItem key={a} value={a}>
                      {getAuthTypeLabel(t, a)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-fg">
                {t('admin.webhooks.inboundProviders.dialog.signatureFormat')}
              </label>
              <Select
                value={signatureFormat}
                onValueChange={(v) => setSignatureFormat(v as InboundWebhookSignatureFormat)}
              >
                <SelectTrigger className="h-9 text-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {INBOUND_SIGNATURE_FORMATS.map((fmt) => (
                    <SelectItem key={fmt} value={fmt}>
                      {getSignatureFormatLabel(t, fmt)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium text-fg">
                {t('admin.webhooks.inboundProviders.dialog.signatureHeader')}
              </label>
              <Input
                value={signatureHeader}
                onChange={(e) => setSignatureHeader(e.target.value)}
                className="h-9 font-mono text-xs"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-fg">
                {t('admin.webhooks.inboundProviders.dialog.signaturePrefix')}
              </label>
              <Input
                value={signaturePrefix}
                onChange={(e) => setSignaturePrefix(e.target.value)}
                className="h-9 font-mono text-xs"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-fg">
                {t('admin.webhooks.inboundProviders.dialog.timestampHeader')}
              </label>
              <Input
                value={timestampHeader}
                onChange={(e) => setTimestampHeader(e.target.value)}
                className="h-9 font-mono text-xs"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-fg">
                {t('admin.webhooks.inboundProviders.dialog.toleranceSec')}
              </label>
              <Input
                type="number"
                min={10}
                max={86400}
                value={toleranceSec}
                onChange={(e) => setToleranceSec(e.target.value)}
                className="h-9 font-mono text-xs"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-fg">
                {t('admin.webhooks.inboundProviders.dialog.maxRetries')}
              </label>
              <Input
                type="number"
                min={0}
                max={9}
                value={maxRetries}
                onChange={(e) => setMaxRetries(e.target.value)}
                className="h-9 font-mono text-xs"
              />
            </div>
          </div>

          <label className="inline-flex cursor-pointer items-center gap-2 text-xs text-fg">
            <Switch checked={requireTimestamp} onCheckedChange={setRequireTimestamp} />
            <span>{t('admin.webhooks.inboundProviders.dialog.requireTimestamp')}</span>
          </label>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium text-fg">
                {t('admin.webhooks.inboundProviders.dialog.eventIdHeader')}
              </label>
              <Input
                value={eventIdHeader}
                onChange={(e) => setEventIdHeader(e.target.value)}
                className="h-9 font-mono text-xs"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-fg">
                {t('admin.webhooks.inboundProviders.dialog.eventIdPayloadPath')}
              </label>
              <Input
                value={eventIdPath}
                onChange={(e) => setEventIdPath(e.target.value)}
                className="h-9 font-mono text-xs"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium text-fg">
                {t('admin.webhooks.inboundProviders.dialog.eventTypeHeader')}
              </label>
              <Input
                value={eventTypeHeader}
                onChange={(e) => setEventTypeHeader(e.target.value)}
                className="h-9 font-mono text-xs"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-fg">
                {t('admin.webhooks.inboundProviders.dialog.eventTypePayloadPath')}
              </label>
              <Input
                value={eventTypePath}
                onChange={(e) => setEventTypePath(e.target.value)}
                className="h-9 font-mono text-xs"
              />
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-fg">
              {t('admin.webhooks.inboundProviders.dialog.sensitiveFields')}
            </label>
            <Input
              value={sensitiveFieldsCsv}
              onChange={(e) => setSensitiveFieldsCsv(e.target.value)}
              className="h-9 font-mono text-xs"
            />
          </div>

          {!isEdit && (
            <div>
              <label className="mb-1 block text-xs font-medium text-fg">
                {t('admin.webhooks.inboundProviders.dialog.signingSecret')}
              </label>
              <Input
                value={signingSecret}
                onChange={(e) => setSigningSecret(e.target.value)}
                className="h-9 font-mono text-xs"
              />
            </div>
          )}

          <div>
            <label className="mb-1 block text-xs font-medium text-fg">
              {t('admin.webhooks.inboundProviders.dialog.description')}
            </label>
            <Input
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="h-9 text-xs"
            />
          </div>
        </DialogBody>

        <DialogFooter>
          <Button variant="outline" size="sm" onClick={() => onOpenChange(false)}>
            {t('admin.webhooks.common.cancel')}
          </Button>
          <Button size="sm" disabled={!canSubmit} onClick={() => saveProvider()}>
            {isPending ? t('admin.webhooks.common.saving') : t('admin.webhooks.common.save')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};

/** Dialog giả lập gửi Inbound Webhook vào hệ thống để kiểm thử chữ ký & queue. */
export const SimulateInboundDialog: React.FC<{
  provider: InboundWebhookProviderItem | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSimulated: () => void;
}> = ({ provider, open, onOpenChange, onSimulated }) => {
  const { t } = useLocale();
  const [eventType, setEventType] = useState('webhook.simulated');
  const [externalEventId, setExternalEventId] = useState('');
  const [payloadJson, setPayloadJson] = useState(
    '{\n  "message": "Simulated inbound webhook event"\n}',
  );
  const [jsonError, setJsonError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setEventType('webhook.simulated');
    setExternalEventId('');
    setPayloadJson('{\n  "message": "Simulated inbound webhook event"\n}');
    setJsonError(null);
  }, [open]);

  const { mutate: runSim, isPending } = useAppMutation({
    mutationFn: () => {
      if (!provider) throw new Error('NO_PROVIDER');
      const parsed = parseJsonObject(payloadJson);
      if (!parsed) {
        setJsonError(t('admin.webhooks.common.jsonInvalid'));
        throw new Error('INVALID_JSON');
      }
      setJsonError(null);
      return adminWebhooksApi.simulateInboundWebhook(provider.id, {
        eventType: eventType.trim() || 'webhook.simulated',
        ...(externalEventId.trim() ? { externalEventId: externalEventId.trim() } : {}),
        payload: parsed,
      });
    },
    success: false,
    onSuccess: (res) => {
      toast.success(
        t('admin.webhooks.inboundProviders.toasts.simulated', {
          status: getInboundEventStatusLabel(t, res.receiveResult.statusName),
        }),
      );
      onSimulated();
      onOpenChange(false);
    },
  });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Play className="size-4 text-primary" />
            <span>{t('admin.webhooks.inboundProviders.simulateDialog.title')}</span>
          </DialogTitle>
          <DialogDescription className="font-mono text-xs">
            {provider?.name} ({provider?.providerCode})
          </DialogDescription>
        </DialogHeader>

        <DialogBody className="space-y-3">
          <div>
            <label className="mb-1 block text-xs font-medium text-fg">
              {t('admin.webhooks.inboundProviders.simulateDialog.eventType')}
            </label>
            <Input
              value={eventType}
              onChange={(e) => setEventType(e.target.value)}
              className="h-9 font-mono text-xs"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-fg">
              {t('admin.webhooks.inboundProviders.simulateDialog.externalEventId')}
            </label>
            <Input
              value={externalEventId}
              onChange={(e) => setExternalEventId(e.target.value)}
              className="h-9 font-mono text-xs"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-fg">
              {t('admin.webhooks.inboundProviders.simulateDialog.payloadJson')}
            </label>
            <Textarea
              rows={4}
              value={payloadJson}
              onChange={(e) => setPayloadJson(e.target.value)}
              className="font-mono text-xs"
            />
          </div>
          {jsonError && <p className="text-xs font-medium text-crit">{jsonError}</p>}
        </DialogBody>

        <DialogFooter>
          <Button variant="outline" size="sm" onClick={() => onOpenChange(false)}>
            {t('admin.webhooks.common.cancel')}
          </Button>
          <Button size="sm" disabled={isPending} onClick={() => runSim()}>
            {t('admin.webhooks.inboundProviders.simulateDialog.submit')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};

/** Drawer xem chi tiết sự kiện Inbound Webhook và Reprocess nếu FAILED. */
export const InboundEventDrawer: React.FC<{
  eventId: number | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  canReprocess: boolean;
  onReprocessed: () => void;
}> = ({ eventId, open, onOpenChange, canReprocess, onReprocessed }) => {
  const { t, locale } = useLocale();
  const [reason, setReason] = useState('');
  const id = eventId ?? 0;

  const { data: detail, refetch } = useLiveQuery(
    ['admin', 'webhooks', 'inbound-event-detail', id],
    () => adminWebhooksApi.getInboundEventById(id),
    { enabled: open && id > 0 },
  );

  useEffect(() => {
    if (!open) setReason('');
  }, [open, id]);

  const { mutate: runReprocess, isPending: reprocessing } = useAppMutation({
    mutationFn: () => adminWebhooksApi.reprocessInboundEvent(id, reason.trim() || undefined),
    success: false,
    onSuccess: () => {
      toast.success(t('admin.webhooks.inboundEvents.toasts.reprocessed'));
      setReason('');
      void refetch();
      onReprocessed();
    },
  });

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="right" className="w-full overflow-y-auto sm:max-w-xl">
        <SheetTitle className="flex items-center gap-2 text-base font-semibold">
          <ArrowDownToLine className="size-4 text-primary" />
          <span>{detail?.eventUid ?? t('admin.webhooks.inboundEvents.drawer.title')}</span>
        </SheetTitle>
        <SheetDescription className="mt-1 font-mono text-xs text-muted">
          {detail?.providerCode} · {detail?.eventType ?? t('admin.webhooks.common.none')}
        </SheetDescription>

        {detail && (
          <div className="mt-4 space-y-4 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border bg-surface-subtle p-3">
              <Badge tone={inboundEventStatusTone(detail.statusName)} variant="soft">
                {getInboundEventStatusLabel(t, detail.statusName)}
              </Badge>
              <span className="font-mono text-[11px] text-muted">
                {detail.attemptCount} / {detail.maxAttempts}
                {detail.duplicateCount > 0
                  ? ` · ${t('admin.webhooks.inboundEvents.duplicateCount', {
                      count: detail.duplicateCount,
                    })}`
                  : ''}
              </span>
            </div>

            {detail.rejectionReason && (
              <div className="rounded-lg border border-crit/30 bg-crit/5 p-2.5 text-crit">
                <div className="text-[11px] font-semibold">
                  {t('admin.webhooks.inboundEvents.drawer.rejectionReason')}
                </div>
                <div className="mt-0.5">{detail.rejectionReason}</div>
              </div>
            )}

            {detail.lastErrorMessage && (
              <div className="rounded-lg border border-crit/30 bg-crit/5 p-2.5 text-crit">
                <div className="text-[11px] font-semibold">
                  {t('admin.webhooks.inboundEvents.drawer.lastError')}
                </div>
                <div className="mt-0.5 font-mono text-[11px]">{detail.lastErrorMessage}</div>
              </div>
            )}

            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              <div className="rounded-lg border border-border p-2.5">
                <div className="text-[11px] text-muted">
                  {t('admin.webhooks.inboundEvents.drawer.externalId')}
                </div>
                <div className="mt-0.5 truncate font-mono text-fg">
                  {detail.externalEventId ?? t('admin.webhooks.common.none')}
                </div>
              </div>
              <div className="rounded-lg border border-border p-2.5">
                <div className="text-[11px] text-muted">
                  {t('admin.webhooks.inboundEvents.drawer.sourceIp')}
                </div>
                <div className="mt-0.5 font-mono text-fg">
                  {detail.sourceIpMasked ?? t('admin.webhooks.common.none')}
                </div>
              </div>
            </div>

            <div>
              <div className="mb-1 flex items-center justify-between font-medium text-fg">
                <span>{t('admin.webhooks.inboundEvents.drawer.payload')}</span>
                <CopyButton value={JSON.stringify(detail.payload ?? {}, null, 2)} />
              </div>
              <pre className="max-h-44 overflow-auto rounded-lg border border-border bg-surface-subtle p-2.5 font-mono text-[11px]">
                {JSON.stringify(detail.payload ?? {}, null, 2)}
              </pre>
            </div>

            <div>
              <div className="mb-1 font-medium text-fg">
                {t('admin.webhooks.inboundEvents.drawer.headers')}
              </div>
              <pre className="max-h-32 overflow-auto rounded-lg border border-border bg-surface-subtle p-2.5 font-mono text-[11px]">
                {JSON.stringify(detail.headers ?? {}, null, 2)}
              </pre>
            </div>

            {canReprocess && detail.statusName === 'FAILED' && (
              <div className="space-y-2 rounded-xl border border-border bg-surface-subtle p-3">
                <div className="flex items-center gap-1.5 font-semibold text-fg">
                  <RotateCcw className="size-3.5 text-primary" />
                  <span>{t('admin.webhooks.inboundEvents.drawer.reprocessSection')}</span>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <Input
                    value={reason}
                    onChange={(e) => setReason(e.target.value)}
                    placeholder={t('admin.webhooks.inboundEvents.drawer.reprocessReasonPlaceholder')}
                    className="h-8 min-w-[180px] flex-1 bg-surface text-xs"
                  />
                  <Button
                    size="sm"
                    disabled={reprocessing}
                    onClick={() => runReprocess()}
                    className="h-8 text-xs"
                  >
                    {t('admin.webhooks.inboundEvents.reprocessAction')}
                  </Button>
                </div>
              </div>
            )}

            <div className="space-y-2">
              <div className="flex items-center gap-1.5 font-semibold text-fg">
                <Activity className="size-3.5 text-primary" />
                <span>
                  {t('admin.webhooks.inboundEvents.drawer.attemptsTitle', {
                    count: detail.attempts?.length ?? 0,
                  })}
                </span>
              </div>

              {!detail.attempts || detail.attempts.length === 0 ? (
                <div className="rounded-lg border border-dashed border-border p-4 text-center text-muted">
                  {t('admin.webhooks.inboundEvents.drawer.noAttempts')}
                </div>
              ) : (
                detail.attempts.map((att) => (
                  <div key={att.id} className="rounded-lg border border-border p-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5">
                        <Badge tone={att.isSuccess ? 'ok' : 'crit'} variant="soft">
                          #{att.attemptNumber}
                        </Badge>
                        <span className="font-mono text-fg">{att.handlerName}</span>
                      </div>
                      <span className="font-mono text-[11px] text-muted">
                        {t('admin.webhooks.common.ms', { value: att.durationMs })} ·{' '}
                        {formatDateTime(att.attemptedAt, locale)}
                      </span>
                    </div>
                    {att.errorMessage && (
                      <div className="mt-1 font-mono text-[11px] text-crit">{att.errorMessage}</div>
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

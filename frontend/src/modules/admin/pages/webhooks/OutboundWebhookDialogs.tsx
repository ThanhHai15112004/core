import React, { useEffect, useState } from 'react';
import { Activity, KeyRound, RotateCcw, Send, Webhook } from 'lucide-react';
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
  Textarea,
} from '@core/ui/primitives';
import {
  adminWebhooksApi,
  type WebhookEndpointItem,
  type WebhookEventCatalogItem,
} from '../../services/admin-webhooks.api';
import {
  deliveryStatusTone,
  getDeliveryStatusLabel,
  getTriggerSourceLabel,
  parseJsonObject,
  parseStringRecord,
} from './webhooks-helpers';

/** Dialog hiển thị Signing Secret một lần sau khi tạo hoặc xoay khóa. */
export const SecretRevealDialog: React.FC<{
  open: boolean;
  onOpenChange: (open: boolean) => void;
  secret: string | null;
  prefix?: string | null;
}> = ({ open, onOpenChange, secret, prefix }) => {
  const { t } = useLocale();
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <KeyRound className="size-4 text-warn" />
            <span>{t('admin.webhooks.secretDialog.title')}</span>
          </DialogTitle>
          <DialogDescription>{t('admin.webhooks.secretDialog.description')}</DialogDescription>
        </DialogHeader>
        <DialogBody className="space-y-3">
          {prefix && (
            <div className="text-xs text-muted">
              {t('admin.webhooks.secretDialog.prefixLabel')}:{' '}
              <span className="font-mono text-fg">{prefix}</span>
            </div>
          )}
          <div className="rounded-lg border border-border bg-surface-subtle p-3">
            <div className="mb-1 flex items-center justify-between text-[11px] font-medium text-muted">
              <span>{t('admin.webhooks.secretDialog.secretLabel')}</span>
              {secret && <CopyButton value={secret} />}
            </div>
            <div className="break-all font-mono text-xs text-fg">
              {secret ?? t('admin.webhooks.common.none')}
            </div>
          </div>
        </DialogBody>
        <DialogFooter>
          <Button size="sm" onClick={() => onOpenChange(false)}>
            {t('admin.webhooks.common.close')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};

/** Dialog tạo hoặc cập nhật Outbound Webhook Endpoint. */
export const WebhookEndpointDialog: React.FC<{
  open: boolean;
  onOpenChange: (open: boolean) => void;
  editing: WebhookEndpointItem | null;
  catalog: readonly WebhookEventCatalogItem[];
  onCreatedWithSecret: (secret: string, prefix: string) => void;
  onUpdated: () => void;
}> = ({ open, onOpenChange, editing, catalog, onCreatedWithSecret, onUpdated }) => {
  const { t } = useLocale();
  const isEdit = Boolean(editing);

  const [name, setName] = useState('');
  const [url, setUrl] = useState('');
  const [description, setDescription] = useState('');
  const [status, setStatus] = useState<'ACTIVE' | 'PAUSED'>('ACTIVE');
  const [eventsText, setEventsText] = useState('*');
  const [timeoutMs, setTimeoutMs] = useState('10000');
  const [maxRetries, setMaxRetries] = useState('5');
  const [failureThreshold, setFailureThreshold] = useState('10');
  const [headersJson, setHeadersJson] = useState('{}');
  const [jsonError, setJsonError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setJsonError(null);
    if (editing) {
      setName(editing.name);
      setUrl(editing.url);
      setDescription(editing.description ?? '');
      setStatus(editing.statusName === 'PAUSED' ? 'PAUSED' : 'ACTIVE');
      setEventsText(editing.events.join(', '));
      setTimeoutMs(String(editing.timeoutMs));
      setMaxRetries(String(editing.maxRetries));
      setFailureThreshold(String(editing.failureThreshold));
      setHeadersJson(JSON.stringify(editing.customHeaders ?? {}, null, 2));
    } else {
      setName('');
      setUrl('');
      setDescription('');
      setStatus('ACTIVE');
      setEventsText('*');
      setTimeoutMs('10000');
      setMaxRetries('5');
      setFailureThreshold('10');
      setHeadersJson('{}');
    }
  }, [open, editing]);

  const toggleCatalogEvent = (evName: string) => {
    const current = eventsText
      .split(/[\n,]+/)
      .map((s) => s.trim())
      .filter(Boolean);
    if (current.includes(evName)) {
      const next = current.filter((x) => x !== evName);
      setEventsText(next.length > 0 ? next.join(', ') : '*');
    } else {
      const next = current.filter((x) => x !== '*');
      setEventsText([...next, evName].join(', '));
    }
  };

  const { mutate: saveEndpoint, isPending } = useAppMutation({
    mutationFn: async () => {
      const parsedHeaders = parseStringRecord(headersJson);
      if (!parsedHeaders) {
        setJsonError(t('admin.webhooks.common.jsonInvalid'));
        throw new Error('INVALID_HEADERS');
      }
      setJsonError(null);

      const events = eventsText
        .split(/[\n,]+/)
        .map((s) => s.trim())
        .filter(Boolean);

      const payload = {
        name: name.trim(),
        url: url.trim(),
        description: description.trim() || null,
        status,
        events: events.length > 0 ? events : ['*'],
        timeoutMs: Math.max(1000, Number(timeoutMs) || 10000),
        maxRetries: Math.max(0, Math.min(9, Number(maxRetries) || 5)),
        failureThreshold: Math.max(2, Number(failureThreshold) || 10),
        customHeaders: parsedHeaders,
      };

      if (editing) {
        const updated = await adminWebhooksApi.updateEndpoint(editing.id, payload);
        return { kind: 'updated' as const, data: updated };
      }

      const created = await adminWebhooksApi.createEndpoint(payload);
      return { kind: 'created' as const, data: created };
    },
    success: false,
    onSuccess: (res) => {
      onOpenChange(false);
      if (res.kind === 'created') {
        toast.success(t('admin.webhooks.endpoints.toasts.created'));
        onCreatedWithSecret(res.data.signingSecret, res.data.signingSecretPrefix);
      } else {
        toast.success(t('admin.webhooks.endpoints.toasts.updated'));
        onUpdated();
      }
    },
  });

  const canSubmit = !isPending && name.trim().length >= 2 && url.trim().length >= 8;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-xl">
        <DialogHeader>
          <DialogTitle>
            {isEdit
              ? t('admin.webhooks.endpoints.dialog.editTitle')
              : t('admin.webhooks.endpoints.dialog.createTitle')}
          </DialogTitle>
        </DialogHeader>

        <DialogBody className="max-h-[70vh] space-y-3 overflow-y-auto">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-medium text-fg">
                {t('admin.webhooks.endpoints.dialog.name')}
              </label>
              <Input
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder={t('admin.webhooks.endpoints.dialog.namePlaceholder')}
                className="h-9 text-xs"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-fg">
                {t('admin.webhooks.endpoints.dialog.status')}
              </label>
              <Select value={status} onValueChange={(v) => setStatus(v as 'ACTIVE' | 'PAUSED')}>
                <SelectTrigger className="h-9 text-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="ACTIVE">{t('admin.webhooks.endpointStatuses.ACTIVE')}</SelectItem>
                  <SelectItem value="PAUSED">{t('admin.webhooks.endpointStatuses.PAUSED')}</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-fg">
              {t('admin.webhooks.endpoints.dialog.url')}
            </label>
            <Input
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              placeholder={t('admin.webhooks.endpoints.dialog.urlPlaceholder')}
              className="h-9 font-mono text-xs"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-fg">
              {t('admin.webhooks.endpoints.dialog.description')}
            </label>
            <Input
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="h-9 text-xs"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-fg">
              {t('admin.webhooks.endpoints.dialog.eventsInput')}
            </label>
            <Textarea
              rows={2}
              value={eventsText}
              onChange={(e) => setEventsText(e.target.value)}
              placeholder={t('admin.webhooks.endpoints.dialog.eventsPlaceholder')}
              className="font-mono text-xs"
            />
          </div>

          {catalog.length > 0 && (
            <div>
              <div className="mb-1.5 text-[11px] font-medium text-muted">
                {t('admin.webhooks.endpoints.dialog.catalogPick')}
              </div>
              <div className="flex max-h-24 flex-wrap gap-1 overflow-y-auto rounded-lg border border-border bg-surface-subtle p-2">
                {catalog.slice(0, 24).map((ev) => {
                  const selected = eventsText
                    .split(/[\n,]+/)
                    .map((s) => s.trim())
                    .includes(ev.eventName);
                  return (
                    <button
                      key={ev.eventName}
                      type="button"
                      onClick={() => toggleCatalogEvent(ev.eventName)}
                      className={`rounded px-2 py-0.5 font-mono text-[11px] transition-colors ${
                        selected
                          ? 'bg-primary text-primary-fg'
                          : 'border border-border bg-surface text-fg hover:border-primary'
                      }`}
                    >
                      {ev.eventName}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-fg">
                {t('admin.webhooks.endpoints.dialog.timeoutMs')}
              </label>
              <Input
                type="number"
                min={1000}
                max={60000}
                value={timeoutMs}
                onChange={(e) => setTimeoutMs(e.target.value)}
                className="h-9 font-mono text-xs"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-fg">
                {t('admin.webhooks.endpoints.dialog.maxRetries')}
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

            <div>
              <label className="mb-1 block text-xs font-medium text-fg">
                {t('admin.webhooks.endpoints.dialog.failureThreshold')}
              </label>
              <Input
                type="number"
                min={2}
                max={100}
                value={failureThreshold}
                onChange={(e) => setFailureThreshold(e.target.value)}
                className="h-9 font-mono text-xs"
              />
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-fg">
              {t('admin.webhooks.endpoints.dialog.customHeadersJson')}
            </label>
            <Textarea
              rows={2}
              value={headersJson}
              onChange={(e) => setHeadersJson(e.target.value)}
              placeholder={'{}'}
              className="font-mono text-xs"
            />
          </div>

          {jsonError && <p className="text-xs font-medium text-crit">{jsonError}</p>}
        </DialogBody>

        <DialogFooter>
          <Button variant="outline" size="sm" onClick={() => onOpenChange(false)}>
            {t('admin.webhooks.common.cancel')}
          </Button>
          <Button size="sm" disabled={!canSubmit} onClick={() => saveEndpoint()}>
            {isPending ? t('admin.webhooks.common.saving') : t('admin.webhooks.common.save')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};

/** Dialog gửi sự kiện kiểm thử Webhook tới một Endpoint. */
export const SendTestEventDialog: React.FC<{
  endpoint: WebhookEndpointItem | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSent: () => void;
}> = ({ endpoint, open, onOpenChange, onSent }) => {
  const { t } = useLocale();
  const [eventName, setEventName] = useState('webhook.test');
  const [payloadJson, setPayloadJson] = useState('{\n  "message": "Test webhook delivery"\n}');
  const [jsonError, setJsonError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setEventName('webhook.test');
    setPayloadJson('{\n  "message": "Test webhook delivery"\n}');
    setJsonError(null);
  }, [open]);

  const { mutate: runSend, isPending } = useAppMutation({
    mutationFn: () => {
      if (!endpoint) throw new Error('NO_ENDPOINT');
      const parsed = parseJsonObject(payloadJson);
      if (!parsed) {
        setJsonError(t('admin.webhooks.common.jsonInvalid'));
        throw new Error('INVALID_JSON');
      }
      setJsonError(null);
      return adminWebhooksApi.sendTestEvent(endpoint.id, {
        eventName: eventName.trim() || 'webhook.test',
        payload: parsed,
      });
    },
    success: false,
    onSuccess: () => {
      toast.success(t('admin.webhooks.endpoints.toasts.testSent'));
      onSent();
      onOpenChange(false);
    },
  });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Send className="size-4 text-primary" />
            <span>{t('admin.webhooks.endpoints.testDialog.title')}</span>
          </DialogTitle>
          <DialogDescription className="font-mono text-xs">
            {endpoint?.name} · {endpoint?.url}
          </DialogDescription>
        </DialogHeader>

        <DialogBody className="space-y-3">
          <div>
            <label className="mb-1 block text-xs font-medium text-fg">
              {t('admin.webhooks.endpoints.testDialog.eventName')}
            </label>
            <Input
              value={eventName}
              onChange={(e) => setEventName(e.target.value)}
              className="h-9 font-mono text-xs"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-fg">
              {t('admin.webhooks.endpoints.testDialog.payloadJson')}
            </label>
            <Textarea
              rows={5}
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
          <Button size="sm" disabled={isPending || !eventName.trim()} onClick={() => runSend()}>
            {t('admin.webhooks.endpoints.testDialog.submit')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};

/** Drawer xem chi tiết Outbound Delivery kèm danh sách Attempts và Manual Replay. */
export const WebhookDeliveryDrawer: React.FC<{
  deliveryId: number | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  canReplay: boolean;
  onReplayed: () => void;
}> = ({ deliveryId, open, onOpenChange, canReplay, onReplayed }) => {
  const { t, locale } = useLocale();
  const [reason, setReason] = useState('');
  const id = deliveryId ?? 0;

  const { data: detail, refetch } = useLiveQuery(
    ['admin', 'webhooks', 'delivery-detail', id],
    () => adminWebhooksApi.getDeliveryById(id),
    { enabled: open && id > 0 },
  );

  useEffect(() => {
    if (!open) setReason('');
  }, [open, id]);

  const { mutate: runReplay, isPending: replaying } = useAppMutation({
    mutationFn: () => adminWebhooksApi.replayDelivery(id, reason.trim() || undefined),
    success: false,
    onSuccess: () => {
      toast.success(t('admin.webhooks.deliveries.toasts.replayed'));
      setReason('');
      void refetch();
      onReplayed();
    },
  });

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="right" className="w-full overflow-y-auto sm:max-w-xl">
        <SheetTitle className="flex items-center gap-2 text-base font-semibold">
          <Webhook className="size-4 text-primary" />
          <span>{detail?.deliveryUid ?? t('admin.webhooks.deliveries.drawer.title')}</span>
        </SheetTitle>
        <SheetDescription className="mt-1 font-mono text-xs text-muted">
          {detail?.eventName}
        </SheetDescription>

        {detail && (
          <div className="mt-4 space-y-4 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border bg-surface-subtle p-3">
              <div className="flex flex-wrap items-center gap-1.5">
                <Badge tone={deliveryStatusTone(detail.statusName)} variant="soft">
                  {getDeliveryStatusLabel(t, detail.statusName)}
                </Badge>
                <Badge tone="info" variant="outline">
                  {getTriggerSourceLabel(t, detail.triggerSource)}
                </Badge>
                {detail.lastHttpStatus && (
                  <Badge tone="unknown" variant="outline" className="font-mono">
                    {detail.lastHttpStatus}
                  </Badge>
                )}
              </div>
              <span className="font-mono text-[11px] text-muted">
                {detail.attemptCount} / {detail.maxAttempts}
              </span>
            </div>

            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              <div className="rounded-lg border border-border p-2.5">
                <div className="text-[11px] text-muted">
                  {t('admin.webhooks.deliveries.drawer.endpoint')}
                </div>
                <div className="mt-0.5 truncate font-medium text-fg">
                  {detail.endpointName ?? t('admin.webhooks.common.none')}
                </div>
                <div className="truncate font-mono text-[11px] text-muted">
                  {detail.endpointUrl ?? ''}
                </div>
              </div>
              <div className="rounded-lg border border-border p-2.5">
                <div className="text-[11px] text-muted">
                  {t('admin.webhooks.deliveries.drawer.correlationId')}
                </div>
                <div className="mt-0.5 truncate font-mono text-fg">
                  {detail.correlationId ?? t('admin.webhooks.common.none')}
                </div>
              </div>
            </div>

            {detail.lastErrorMessage && (
              <div className="rounded-lg border border-crit/30 bg-crit/5 p-2.5 text-crit">
                <div className="text-[11px] font-semibold">
                  {t('admin.webhooks.deliveries.drawer.lastError')}
                </div>
                <div className="mt-0.5 break-words font-mono text-[11px]">
                  {detail.lastErrorCode ? `[${detail.lastErrorCode}] ` : ''}
                  {detail.lastErrorMessage}
                </div>
              </div>
            )}

            <div>
              <div className="mb-1 flex items-center justify-between font-medium text-fg">
                <span>{t('admin.webhooks.deliveries.drawer.payload')}</span>
                <CopyButton value={JSON.stringify(detail.payload ?? {}, null, 2)} />
              </div>
              <pre className="max-h-44 overflow-auto rounded-lg border border-border bg-surface-subtle p-2.5 font-mono text-[11px]">
                {JSON.stringify(detail.payload ?? {}, null, 2)}
              </pre>
            </div>

            {canReplay && (
              <div className="space-y-2 rounded-xl border border-border bg-surface-subtle p-3">
                <div className="flex items-center gap-1.5 font-semibold text-fg">
                  <RotateCcw className="size-3.5 text-primary" />
                  <span>{t('admin.webhooks.deliveries.drawer.replaySection')}</span>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <Input
                    value={reason}
                    onChange={(e) => setReason(e.target.value)}
                    placeholder={t('admin.webhooks.deliveries.drawer.replayReasonPlaceholder')}
                    className="h-8 min-w-[180px] flex-1 bg-surface text-xs"
                  />
                  <Button
                    size="sm"
                    disabled={replaying}
                    onClick={() => runReplay()}
                    className="h-8 text-xs"
                  >
                    {t('admin.webhooks.deliveries.replayAction')}
                  </Button>
                </div>
              </div>
            )}

            <div className="space-y-2">
              <div className="flex items-center gap-1.5 font-semibold text-fg">
                <Activity className="size-3.5 text-primary" />
                <span>
                  {t('admin.webhooks.deliveries.drawer.attemptsTitle', {
                    count: detail.attempts?.length ?? 0,
                  })}
                </span>
              </div>

              {!detail.attempts || detail.attempts.length === 0 ? (
                <div className="rounded-lg border border-dashed border-border p-4 text-center text-muted">
                  {t('admin.webhooks.deliveries.drawer.noAttempts')}
                </div>
              ) : (
                detail.attempts.map((att) => (
                  <div key={att.id} className="rounded-lg border border-border p-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5">
                        <Badge tone={att.isSuccess ? 'ok' : 'crit'} variant="soft">
                          {t('admin.webhooks.deliveries.drawer.attemptNum', {
                            num: att.attemptNumber,
                          })}
                        </Badge>
                        {att.responseStatus && (
                          <span className="font-mono text-[11px] text-fg">
                            {att.responseStatus}
                          </span>
                        )}
                      </div>
                      <span className="font-mono text-[11px] text-muted">
                        {t('admin.webhooks.common.ms', { value: att.durationMs })} ·{' '}
                        {formatDateTime(att.attemptedAt, locale)}
                      </span>
                    </div>
                    {att.errorMessage && (
                      <div className="mt-1 break-words font-mono text-[11px] text-crit">
                        {att.errorMessage}
                      </div>
                    )}
                    {att.responseBodySnippet && (
                      <pre className="mt-1.5 max-h-20 overflow-auto rounded bg-surface-subtle p-1.5 font-mono text-[11px] text-muted">
                        {att.responseBodySnippet}
                      </pre>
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

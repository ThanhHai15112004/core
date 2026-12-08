import React, { useEffect, useMemo, useState } from 'react';
import { Activity, KeyRound, Play, Server } from 'lucide-react';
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
  type ProviderCatalogView,
  type ProviderRegistryEntryItem,
  type ProviderRoleName,
  type ProviderStatusName,
  type ProviderTypeName,
} from '../../services/admin-providers-payments.api';
import {
  getHealthStatusLabel,
  getProviderRoleLabel,
  getProviderStatusLabel,
  getProviderTypeLabel,
  healthStatusTone,
  parseJsonObject,
  parseStringRecord,
  PROVIDER_ROLES,
  PROVIDER_STATUSES,
  PROVIDER_TYPES,
  providerStatusTone,
} from './providers-payments-helpers';

/** Dialog đăng ký hoặc cập nhật nhà cung cấp trong Provider Registry. */
export const ProviderEntryDialog: React.FC<{
  open: boolean;
  onOpenChange: (open: boolean) => void;
  editing: ProviderRegistryEntryItem | null;
  catalog: ProviderCatalogView | undefined;
  onSaved: () => void;
}> = ({ open, onOpenChange, editing, catalog, onSaved }) => {
  const { t } = useLocale();
  const isEdit = Boolean(editing);

  const [providerType, setProviderType] = useState<ProviderTypeName>('EMAIL');
  const [driverCode, setDriverCode] = useState('smtp');
  const [providerCode, setProviderCode] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [description, setDescription] = useState('');
  const [role, setRole] = useState<ProviderRoleName>('PRIMARY');
  const [priority, setPriority] = useState('100');
  const [status, setStatus] = useState<ProviderStatusName>('ACTIVE');
  const [isPrimary, setIsPrimary] = useState(false);
  const [fallbackAllowed, setFallbackAllowed] = useState(true);
  const [configJson, setConfigJson] = useState('{}');
  const [secretsJson, setSecretsJson] = useState('');
  const [reason, setReason] = useState('');
  const [jsonError, setJsonError] = useState<string | null>(null);

  const driversForType = useMemo(
    () => catalog?.driversByType[providerType] ?? [],
    [catalog, providerType],
  );

  const selectedDriverMeta = useMemo(
    () => driversForType.find((d) => d.driverCode === driverCode) ?? driversForType[0],
    [driversForType, driverCode],
  );

  useEffect(() => {
    if (!open) return;
    setJsonError(null);
    if (editing) {
      setProviderType(editing.providerType);
      setDriverCode(editing.driverCode);
      setProviderCode(editing.providerCode);
      setDisplayName(editing.displayName);
      setDescription(editing.description ?? '');
      setRole(editing.role);
      setPriority(String(editing.priority));
      setStatus(editing.statusName);
      setIsPrimary(editing.isPrimary);
      setFallbackAllowed(editing.fallbackAllowed);
      setConfigJson(JSON.stringify(editing.config ?? {}, null, 2));
      setSecretsJson('');
      setReason('');
    } else {
      const defaultType: ProviderTypeName = 'EMAIL';
      const firstDriver = catalog?.driversByType[defaultType]?.[0]?.driverCode ?? 'smtp';
      setProviderType(defaultType);
      setDriverCode(firstDriver);
      setProviderCode('');
      setDisplayName('');
      setDescription('');
      setRole('PRIMARY');
      setPriority('100');
      setStatus('ACTIVE');
      setIsPrimary(false);
      setFallbackAllowed(true);
      setConfigJson('{}');
      setSecretsJson('');
      setReason('');
    }
  }, [open, editing, catalog]);

  const handleTypeChange = (nextType: ProviderTypeName) => {
    setProviderType(nextType);
    const firstDriver = catalog?.driversByType[nextType]?.[0]?.driverCode;
    if (firstDriver) setDriverCode(firstDriver);
  };

  const { mutate: saveProvider, isPending } = useAppMutation({
    mutationFn: async () => {
      const parsedConfig = parseJsonObject(configJson);
      if (!parsedConfig) {
        setJsonError(t('admin.providersPayments.common.jsonInvalid'));
        throw new Error('INVALID_CONFIG_JSON');
      }

      let parsedSecrets: Record<string, string> | undefined;
      if (secretsJson.trim()) {
        const res = parseStringRecord(secretsJson);
        if (!res) {
          setJsonError(t('admin.providersPayments.common.jsonInvalid'));
          throw new Error('INVALID_SECRETS_JSON');
        }
        parsedSecrets = res;
      }

      setJsonError(null);
      const priorityNum = Math.max(1, Number(priority) || 100);

      if (editing) {
        return adminProvidersPaymentsApi.updateProvider(editing.id, {
          driverCode,
          displayName: displayName.trim(),
          description: description.trim() || null,
          role,
          priority: priorityNum,
          isPrimary,
          fallbackAllowed,
          status,
          config: parsedConfig,
          ...(parsedSecrets ? { secrets: parsedSecrets } : {}),
          ...(reason.trim() ? { reason: reason.trim() } : {}),
        });
      }

      return adminProvidersPaymentsApi.createProvider({
        providerType,
        providerCode: providerCode.trim().toLowerCase(),
        driverCode,
        displayName: displayName.trim(),
        description: description.trim() || null,
        role,
        priority: priorityNum,
        isPrimary,
        fallbackAllowed,
        status,
        config: parsedConfig,
        ...(parsedSecrets ? { secrets: parsedSecrets } : {}),
        ...(reason.trim() ? { reason: reason.trim() } : {}),
      });
    },
    success: false,
    onSuccess: () => {
      toast.success(
        isEdit
          ? t('admin.providersPayments.registry.toasts.updated')
          : t('admin.providersPayments.registry.toasts.created'),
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
      <DialogContent className="max-w-xl">
        <DialogHeader>
          <DialogTitle>
            {isEdit
              ? t('admin.providersPayments.registry.dialog.editTitle')
              : t('admin.providersPayments.registry.dialog.createTitle')}
          </DialogTitle>
          <DialogDescription>
            {selectedDriverMeta?.description ?? t('admin.providersPayments.tabs.registry')}
          </DialogDescription>
        </DialogHeader>

        <DialogBody className="max-h-[70vh] space-y-3 overflow-y-auto">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium text-fg">
                {t('admin.providersPayments.registry.dialog.providerType')}
              </label>
              <Select
                value={providerType}
                onValueChange={(val) => handleTypeChange(val as ProviderTypeName)}
                disabled={isEdit}
              >
                <SelectTrigger className="h-9 text-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {PROVIDER_TYPES.map((tp) => (
                    <SelectItem key={tp} value={tp}>
                      {getProviderTypeLabel(t, tp)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-fg">
                {t('admin.providersPayments.registry.dialog.driverCode')}
              </label>
              <Select value={driverCode} onValueChange={setDriverCode}>
                <SelectTrigger className="h-9 text-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {driversForType.length > 0 ? (
                    driversForType.map((d) => (
                      <SelectItem key={d.driverCode} value={d.driverCode}>
                        {d.displayName} ({d.driverCode})
                      </SelectItem>
                    ))
                  ) : (
                    <SelectItem value={driverCode}>{driverCode}</SelectItem>
                  )}
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium text-fg">
                {t('admin.providersPayments.registry.dialog.providerCode')}
              </label>
              <Input
                value={providerCode}
                onChange={(e) => setProviderCode(e.target.value)}
                disabled={isEdit}
                placeholder={t('admin.providersPayments.registry.dialog.providerCodePlaceholder')}
                className="h-9 font-mono text-xs"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-fg">
                {t('admin.providersPayments.registry.dialog.displayName')}
              </label>
              <Input
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                placeholder={t('admin.providersPayments.registry.dialog.displayNamePlaceholder')}
                className="h-9 text-xs"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-fg">
                {t('admin.providersPayments.registry.dialog.role')}
              </label>
              <Select value={role} onValueChange={(v) => setRole(v as ProviderRoleName)}>
                <SelectTrigger className="h-9 text-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {PROVIDER_ROLES.map((r) => (
                    <SelectItem key={r} value={r}>
                      {getProviderRoleLabel(t, r)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-fg">
                {t('admin.providersPayments.registry.dialog.priority')}
              </label>
              <Input
                type="number"
                min={1}
                max={10000}
                value={priority}
                onChange={(e) => setPriority(e.target.value)}
                className="h-9 font-mono text-xs"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-fg">
                {t('admin.providersPayments.registry.dialog.status')}
              </label>
              <Select value={status} onValueChange={(v) => setStatus(v as ProviderStatusName)}>
                <SelectTrigger className="h-9 text-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {PROVIDER_STATUSES.map((st) => (
                    <SelectItem key={st} value={st}>
                      {getProviderStatusLabel(t, st)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-4 pt-1">
            <label className="inline-flex cursor-pointer items-center gap-2 text-xs text-fg">
              <Switch checked={isPrimary} onCheckedChange={setIsPrimary} />
              <span>{t('admin.providersPayments.registry.dialog.isPrimary')}</span>
            </label>
            <label className="inline-flex cursor-pointer items-center gap-2 text-xs text-fg">
              <Switch checked={fallbackAllowed} onCheckedChange={setFallbackAllowed} />
              <span>{t('admin.providersPayments.registry.dialog.fallbackAllowed')}</span>
            </label>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-fg">
              {t('admin.providersPayments.registry.dialog.description')}
            </label>
            <Input
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="h-9 text-xs"
            />
          </div>

          {selectedDriverMeta && (
            <div className="rounded-lg bg-surface-subtle px-3 py-2 text-[11px] text-muted">
              {t('admin.providersPayments.registry.dialog.suggestedKeys', {
                config:
                  selectedDriverMeta.suggestedConfigKeys.join(', ') ||
                  t('admin.providersPayments.common.none'),
                secrets:
                  selectedDriverMeta.suggestedSecretKeys.join(', ') ||
                  t('admin.providersPayments.common.none'),
              })}
            </div>
          )}

          <div>
            <label className="mb-1 block text-xs font-medium text-fg">
              {t('admin.providersPayments.registry.dialog.configJson')}
            </label>
            <Textarea
              rows={4}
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

          <div>
            <label className="mb-1 block text-xs font-medium text-fg">
              {t('admin.providersPayments.registry.dialog.reason')}
            </label>
            <Input value={reason} onChange={(e) => setReason(e.target.value)} className="h-9 text-xs" />
          </div>

          {jsonError && <p className="text-xs font-medium text-crit">{jsonError}</p>}
        </DialogBody>

        <DialogFooter>
          <Button variant="outline" size="sm" onClick={() => onOpenChange(false)}>
            {t('admin.providersPayments.common.cancel')}
          </Button>
          <Button size="sm" disabled={!canSubmit} onClick={() => saveProvider()}>
            {isPending
              ? t('admin.providersPayments.common.saving')
              : t('admin.providersPayments.common.save')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};

/** Drawer xem chi tiết Provider Registry và lịch sử health check. */
export const ProviderDetailDrawer: React.FC<{
  provider: ProviderRegistryEntryItem | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  canHealthCheck: boolean;
  onChanged: () => void;
}> = ({ provider, open, onOpenChange, canHealthCheck, onChanged }) => {
  const { t, locale } = useLocale();
  const providerId = provider?.id ?? 0;

  const {
    data: checksData,
    refetch: refetchChecks,
  } = useLiveQuery(
    ['admin', 'providers-payments', 'health-checks', providerId],
    () => adminProvidersPaymentsApi.listHealthChecks(providerId, { limit: 20 }),
    { enabled: open && providerId > 0 },
  );

  const checks = useMemo(() => checksData ?? [], [checksData]);

  const { mutate: runHealth, isPending: checking } = useAppMutation({
    mutationFn: () => adminProvidersPaymentsApi.checkProviderHealth(providerId),
    success: false,
    onSuccess: (res) => {
      toast.success(
        t('admin.providersPayments.registry.toasts.healthChecked', {
          status: getHealthStatusLabel(t, res.healthStatusName),
        }),
      );
      void refetchChecks();
      onChanged();
    },
  });

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="right" className="w-full overflow-y-auto sm:max-w-lg">
        <SheetTitle className="flex items-center gap-2 text-base font-semibold">
          <Server className="size-4 text-primary" />
          <span>{provider?.displayName ?? t('admin.providersPayments.registry.drawer.title')}</span>
        </SheetTitle>
        <SheetDescription className="mt-1 font-mono text-xs text-muted">
          {provider?.providerCode}
        </SheetDescription>

        {provider && (
          <div className="mt-4 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border bg-surface-subtle p-3">
              <div className="flex flex-wrap items-center gap-1.5">
                <Badge tone="info" variant="soft">
                  {getProviderTypeLabel(t, provider.providerType)}
                </Badge>
                <Badge tone={providerStatusTone(provider.statusName)} variant="soft">
                  {getProviderStatusLabel(t, provider.statusName)}
                </Badge>
                <Badge tone={healthStatusTone(provider.healthStatusName)} variant="outline">
                  {getHealthStatusLabel(t, provider.healthStatusName)}
                </Badge>
              </div>
              {canHealthCheck && (
                <Button
                  size="sm"
                  variant="outline"
                  disabled={checking}
                  onClick={() => runHealth()}
                  className="h-7 gap-1 px-2.5 text-xs"
                >
                  <Play className="size-3" />
                  <span>{t('admin.providersPayments.registry.actions.checkHealth')}</span>
                </Button>
              )}
            </div>

            <div className="grid grid-cols-2 gap-2 text-xs">
              <div className="rounded-lg border border-border p-2.5">
                <div className="text-[11px] text-muted">
                  {t('admin.providersPayments.registry.drawer.routing')}
                </div>
                <div className="mt-1 font-medium text-fg">
                  {getProviderRoleLabel(t, provider.role)} · #{provider.priority}
                </div>
              </div>
              <div className="rounded-lg border border-border p-2.5">
                <div className="text-[11px] text-muted">
                  {t('admin.providersPayments.registry.drawer.secretsHint')}
                </div>
                <div className="mt-1 flex items-center gap-1 font-mono text-fg">
                  <KeyRound className="size-3 text-muted" />
                  <span>{provider.secretHint ?? t('admin.providersPayments.common.none')}</span>
                </div>
              </div>
            </div>

            {provider.configuredSecretKeys.length > 0 && (
              <div>
                <div className="mb-1.5 text-xs font-medium text-fg">
                  {t('admin.providersPayments.registry.drawer.configuredSecrets')}
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {provider.configuredSecretKeys.map((key) => (
                    <Badge key={key} tone="unknown" variant="outline" className="font-mono text-[11px]">
                      {key}
                    </Badge>
                  ))}
                </div>
              </div>
            )}

            <div>
              <div className="mb-1.5 flex items-center justify-between text-xs font-medium text-fg">
                <span>{t('admin.providersPayments.registry.drawer.config')}</span>
                <CopyButton value={JSON.stringify(provider.config ?? {}, null, 2)} />
              </div>
              <pre className="max-h-40 overflow-auto rounded-lg border border-border bg-surface-subtle p-2.5 font-mono text-[11px] text-fg">
                {JSON.stringify(provider.config ?? {}, null, 2)}
              </pre>
            </div>

            <div>
              <div className="mb-2 flex items-center gap-1.5 text-xs font-medium text-fg">
                <Activity className="size-3.5 text-primary" />
                <span>{t('admin.providersPayments.registry.drawer.healthHistory')}</span>
              </div>
              {checks.length === 0 ? (
                <div className="rounded-lg border border-dashed border-border p-4 text-center text-xs text-muted">
                  {t('admin.providersPayments.registry.drawer.noHealthHistory')}
                </div>
              ) : (
                <div className="space-y-2">
                  {checks.map((chk) => (
                    <div
                      key={chk.id}
                      className="flex items-center justify-between rounded-lg border border-border px-3 py-2 text-xs"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <Badge tone={healthStatusTone(chk.healthStatusName)} variant="soft">
                            {getHealthStatusLabel(t, chk.healthStatusName)}
                          </Badge>
                          <span className="font-mono text-[11px] text-muted">{chk.checkSource}</span>
                        </div>
                        {chk.errorMessage && (
                          <div className="mt-1 truncate text-[11px] text-crit">{chk.errorMessage}</div>
                        )}
                      </div>
                      <div className="shrink-0 text-right font-mono text-[11px] text-muted">
                        <div>
                          {chk.latencyMs !== null
                            ? t('admin.providersPayments.common.ms', { value: chk.latencyMs })
                            : t('admin.providersPayments.common.none')}
                          {chk.httpStatus ? ` · ${chk.httpStatus}` : ''}
                        </div>
                        <div>{formatDateTime(chk.checkedAt, locale)}</div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </SheetContent>
    </Sheet>
  );
};

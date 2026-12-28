import React, { useState } from 'react';
import { Activity, Globe, Info, Link2, Plus, Radar, ShieldCheck, Trash2, Unlink, Zap } from 'lucide-react';
import { useAppMutation, useLiveQuery } from '@core/data';
import { useLocale } from '@core/i18n/index';
import { formatNumber } from '@core/lib/format';
import { ConfirmDialog, RelativeTime } from '@core/ui/blocks';
import {
  Button,
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  Hint,
  Input,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Switch,
  toast,
  Table,
  TableHeader,
  TableBody,
  TableRow,
  TableHead,
  TableCell,
} from '@core/ui/primitives';
import type { FederatedIdentityItem, FederatedProviderItem } from '../../../auth/types/federated-identity.types';
import { useAdminAuth } from '../../context/admin-auth-context';
import { adminAccessApi } from '../../services/admin-access.api';
import { AccessStatusPill } from './access-badges';

export const FederatedSsoTab: React.FC = () => {
  const { t, locale } = useLocale();
  const { hasPermission } = useAdminAuth();
  const canReadSso = hasPermission('federated-identity.read');
  const canManageSso = hasPermission('federated-identity.manage');

  const [unlinkTarget, setUnlinkTarget] = useState<FederatedIdentityItem | null>(null);
  const [deleteProviderTarget, setDeleteProviderTarget] = useState<FederatedProviderItem | null>(null);

  const [upsertOpen, setUpsertOpen] = useState(false);
  const [providerCode, setProviderCode] = useState('google');
  const [driverCode, setDriverCode] = useState('google');
  const [displayName, setDisplayName] = useState('');
  const [issuerUrl, setIssuerUrl] = useState('');
  const [clientId, setClientId] = useState('');
  const [clientSecret, setClientSecret] = useState('');
  const [isEnabled, setIsEnabled] = useState(true);

  const { data: publicProviders } = useLiveQuery(
    ['admin', 'access', 'sso-public'],
    () => adminAccessApi.listPublicProviders(),
  );

  const { data: myAccounts, refetch: refetchMyAccounts } = useLiveQuery(
    ['admin', 'access', 'sso-my-accounts'],
    () => adminAccessApi.listMyAccounts(),
  );

  const { data: drivers } = useLiveQuery(
    ['admin', 'access', 'sso-drivers'],
    () => adminAccessApi.listDrivers(),
    { enabled: canReadSso },
  );

  const { data: providers, refetch: refetchProviders } = useLiveQuery(
    ['admin', 'access', 'sso-providers'],
    () => adminAccessApi.listProviders(),
    { enabled: canReadSso },
  );

  const { data: summary } = useLiveQuery(
    ['admin', 'access', 'sso-summary'],
    () => adminAccessApi.getSsoMonitoringSummary(24),
    { enabled: canReadSso },
  );

  const { data: eventsRes } = useLiveQuery(
    ['admin', 'access', 'sso-events'],
    () => adminAccessApi.listSsoMonitoringEvents(20),
    { enabled: canReadSso },
  );

  const { mutate: runUnlink, isPending: unlinking } = useAppMutation({
    mutationFn: () => adminAccessApi.unlinkMyAccount(unlinkTarget!.id),
    success: false,
    onSuccess: () => {
      toast.success(t('admin.access.toast.unlinked'));
      setUnlinkTarget(null);
      void refetchMyAccounts();
    },
  });

  const { mutate: saveProvider, isPending: savingProvider } = useAppMutation({
    mutationFn: () =>
      adminAccessApi.upsertProvider(providerCode.trim(), {
        driverCode,
        displayName: displayName.trim() || providerCode.trim(),
        issuerUrl: issuerUrl.trim() || null,
        clientId: clientId.trim() || null,
        ...(clientSecret.trim() ? { clientSecret: clientSecret.trim() } : {}),
        isEnabled,
      }),
    success: false,
    onSuccess: () => {
      toast.success(t('admin.access.toast.providerSaved'));
      setUpsertOpen(false);
      setClientSecret('');
      void refetchProviders();
    },
  });

  const { mutate: removeProvider, isPending: deletingProvider } = useAppMutation({
    mutationFn: () => adminAccessApi.deleteProvider(deleteProviderTarget!.providerCode),
    success: false,
    onSuccess: () => {
      toast.success(t('admin.access.toast.providerDeleted'));
      setDeleteProviderTarget(null);
      void refetchProviders();
    },
  });

  const { mutate: testProvider } = useAppMutation({
    mutationFn: (code: string) => adminAccessApi.testProvider(code),
    success: false,
    onSuccess: () => toast.success(t('admin.access.toast.providerTested')),
  });

  const { mutate: discoverProvider } = useAppMutation({
    mutationFn: (code: string) => adminAccessApi.discoverProvider(code),
    success: false,
    onSuccess: () => toast.success(t('admin.access.toast.providerDiscovered')),
  });

  const openUpsertModal = (existing?: FederatedProviderItem) => {
    if (existing) {
      setProviderCode(existing.providerCode);
      setDriverCode(existing.driverCode);
      setDisplayName(existing.displayName);
      setIssuerUrl(existing.issuerUrl ?? '');
      setClientId(existing.clientId ?? '');
      setClientSecret('');
      setIsEnabled(existing.isEnabled);
    } else {
      setProviderCode('');
      setDriverCode(drivers?.[0]?.driverCode ?? 'google');
      setDisplayName('');
      setIssuerUrl('');
      setClientId('');
      setClientSecret('');
      setIsEnabled(true);
    }
    setUpsertOpen(true);
  };

  const pubList = publicProviders ?? [];
  const linkedList = myAccounts ?? [];
  const providerList = providers ?? [];
  const eventList = eventsRes?.data ?? [];

  return (
    <div className="space-y-4">
      {/* Public Providers & Own Linked Accounts */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <div className="rounded-2xl border border-border bg-panel p-4">
          <div className="flex items-center gap-2 text-sm font-semibold text-fg">
            <Globe className="size-4 text-primary" />
            <span>{t('admin.access.sso.publicTitle')}</span>
          </div>
          <div className="mt-3 flex flex-wrap gap-2">
            {pubList.length === 0 ? (
              <span className="text-xs text-muted">{t('admin.access.common.empty')}</span>
            ) : (
              pubList.map((p) => (
                <div
                  key={p.providerCode}
                  className="flex items-center gap-2 rounded-xl border border-border bg-bg px-3 py-2 text-xs"
                >
                  <span className="font-semibold text-fg">{p.displayName}</span>
                  <span className="font-mono text-2xs text-muted">{p.providerCode}</span>
                </div>
              ))
            )}
          </div>
        </div>

        <div className="rounded-2xl border border-border bg-panel p-4">
          <div className="flex items-center gap-2 text-sm font-semibold text-fg">
            <Link2 className="size-4 text-primary" />
            <span>{t('admin.access.sso.myLinksTitle')}</span>
          </div>
          <div className="mt-3 space-y-2">
            {linkedList.length === 0 ? (
              <span className="text-xs text-muted">{t('admin.access.sso.noMyLinks')}</span>
            ) : (
              linkedList.map((acc) => (
                <div
                  key={acc.id}
                  className="flex items-center justify-between gap-2 rounded-xl border border-border bg-bg px-3 py-2 text-xs"
                >
                  <div className="min-w-0">
                    <div className="font-semibold text-fg">{acc.providerCode}</div>
                    <div className="truncate text-2xs text-muted">
                      {acc.emailAtProvider || acc.providerSubject}
                    </div>
                  </div>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="h-7 px-2 text-2xs text-crit-fg"
                    onClick={() => setUnlinkTarget(acc)}
                  >
                    <Unlink className="size-3" />
                    <span>{t('admin.access.sso.unlinkBtn')}</span>
                  </Button>
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      {!canReadSso ? (
        <div className="flex items-start gap-2.5 rounded-2xl border border-info-border bg-info-bg px-4 py-3 text-xs text-info-fg">
          <Info className="mt-0.5 size-4 shrink-0" />
          <span>{t('admin.access.sso.adminLockedNotice')}</span>
        </div>
      ) : (
        <>
          {/* Admin KPIs */}
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <div className="rounded-2xl border border-border bg-panel p-4">
              <div className="flex items-center justify-between text-xs text-muted">
                <span>{t('admin.access.sso.kpiProviders')}</span>
                <Globe className="size-4 text-primary" />
              </div>
              <div className="mt-1.5 text-2xl font-bold text-fg tabular-nums">
                {formatNumber(providerList.length, locale)}
              </div>
            </div>
            <div className="rounded-2xl border border-border bg-panel p-4">
              <div className="flex items-center justify-between text-xs text-muted">
                <span>{t('admin.access.sso.kpiEvents')}</span>
                <Activity className="size-4 text-muted" />
              </div>
              <div className="mt-1.5 text-2xl font-bold text-fg tabular-nums">
                {formatNumber(summary?.totalAttempts ?? 0, locale)}
              </div>
            </div>
            <div className="rounded-2xl border border-border bg-panel p-4">
              <div className="flex items-center justify-between text-xs text-muted">
                <span>{t('admin.access.sso.kpiSuccess')}</span>
                <ShieldCheck className="size-4 text-ok-fg" />
              </div>
              <div className="mt-1.5 text-2xl font-bold text-ok-fg tabular-nums">
                {formatNumber(summary?.successCount ?? 0, locale)}
              </div>
            </div>
            <div className="rounded-2xl border border-border bg-panel p-4">
              <div className="flex items-center justify-between text-xs text-muted">
                <span>{t('admin.access.sso.kpiErrors')}</span>
                <span className="size-2 rounded-full bg-crit" />
              </div>
              <div className="mt-1.5 text-2xl font-bold text-crit-fg tabular-nums">
                {formatNumber(summary?.failureCount ?? 0, locale)}
              </div>
            </div>
          </div>

          {/* Providers Table */}
          <div className="overflow-hidden rounded-2xl border border-border bg-panel">
            <div className="flex items-center justify-between gap-3 border-b border-border px-4 py-3">
              <div className="text-sm font-semibold text-fg">
                {t('admin.access.sso.providersTitle')}
              </div>
              {canManageSso && (
                <Button type="button" variant="default" size="sm" onClick={() => openUpsertModal()}>
                  <Plus />
                  <span>{t('admin.access.sso.upsertBtn')}</span>
                </Button>
              )}
            </div>

            <div className="overflow-x-auto">
              <Table className="w-full border-collapse text-left text-xs">
                <TableHeader>
                  <TableRow className="border-b border-border bg-bg text-muted">
                    <TableHead className="px-3 py-2.5">{t('admin.access.sso.colProvider')}</TableHead>
                    <TableHead className="px-3 py-2.5">{t('admin.access.sso.colDriver')}</TableHead>
                    <TableHead className="px-3 py-2.5">{t('admin.access.sso.colClientId')}</TableHead>
                    <TableHead className="px-3 py-2.5">{t('admin.access.sso.colStatus')}</TableHead>
                    <TableHead className="px-3 py-2.5 text-right" />
                  </TableRow>
                </TableHeader>
                <TableBody className="divide-y divide-border">
                  {providerList.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={5} className="py-8 text-center text-xs text-muted">
                        {t('admin.access.common.empty')}
                      </TableCell>
                    </TableRow>
                  ) : (
                    providerList.map((prov) => (
                      <TableRow key={prov.id} className="hover:bg-panel-2">
                        <TableCell className="px-3 py-2.5">
                          <div className="font-semibold text-fg">{prov.displayName}</div>
                          <div className="font-mono text-2xs text-muted">{prov.providerCode}</div>
                        </TableCell>
                        <TableCell className="px-3 py-2.5 font-mono text-2xs text-fg-2">
                          {prov.driverCode}
                        </TableCell>
                        <TableCell className="max-w-44 truncate px-3 py-2.5 font-mono text-2xs text-muted">
                          {prov.clientId || '—'}
                        </TableCell>
                        <TableCell className="px-3 py-2.5">
                          <AccessStatusPill statusName={prov.statusName} />
                        </TableCell>
                        <TableCell className="px-3 py-2.5 text-right whitespace-nowrap">
                          {canManageSso && (
                            <div className="inline-flex items-center gap-1">
                              <Hint content={t('admin.access.sso.testBtn')}>
                                <Button
                                  type="button"
                                  variant="ghost"
                                  size="icon-xs"
                                  onClick={() => testProvider(prov.providerCode)}
                                  aria-label={t('admin.access.sso.testBtn')}
                                >
                                  <Zap />
                                </Button>
                              </Hint>
                              <Hint content={t('admin.access.sso.discoverBtn')}>
                                <Button
                                  type="button"
                                  variant="ghost"
                                  size="icon-xs"
                                  onClick={() => discoverProvider(prov.providerCode)}
                                  aria-label={t('admin.access.sso.discoverBtn')}
                                >
                                  <Radar />
                                </Button>
                              </Hint>
                              <Button
                                type="button"
                                variant="ghost"
                                size="sm"
                                className="h-7 px-2 text-2xs"
                                onClick={() => openUpsertModal(prov)}
                              >
                                {t('admin.access.sso.upsertBtn')}
                              </Button>
                              <Hint content={t('admin.access.common.delete')}>
                                <Button
                                  type="button"
                                  variant="ghost"
                                  size="icon-xs"
                                  onClick={() => setDeleteProviderTarget(prov)}
                                  aria-label={t('admin.access.common.delete')}
                                >
                                  <Trash2 className="text-crit-fg" />
                                </Button>
                              </Hint>
                            </div>
                          )}
                        </TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </div>
          </div>

          {/* Events Table */}
          <div className="overflow-hidden rounded-2xl border border-border bg-panel">
            <div className="border-b border-border px-4 py-3 text-sm font-semibold text-fg">
              {t('admin.access.sso.eventsTitle')}
            </div>
            <div className="overflow-x-auto">
              <Table className="w-full border-collapse text-left text-xs">
                <TableHeader>
                  <TableRow className="border-b border-border bg-bg text-muted">
                    <TableHead className="px-3 py-2.5">{t('admin.access.sso.colProvider')}</TableHead>
                    <TableHead className="px-3 py-2.5">{t('admin.access.policy.colEvent')}</TableHead>
                    <TableHead className="px-3 py-2.5">{t('admin.access.policy.colStatus')}</TableHead>
                    <TableHead className="px-3 py-2.5">{t('admin.access.policy.colTime')}</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody className="divide-y divide-border">
                  {eventList.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={4} className="py-8 text-center text-xs text-muted">
                        {t('admin.access.common.empty')}
                      </TableCell>
                    </TableRow>
                  ) : (
                    eventList.map((ev) => (
                      <TableRow key={ev.id} className="hover:bg-panel-2">
                        <TableCell className="px-3 py-2.5 font-mono text-2xs font-medium text-fg">
                          {ev.providerCode}
                        </TableCell>
                        <TableCell className="px-3 py-2.5 text-2xs text-fg-2">
                          {`${ev.flowType} · ${ev.stage}`}
                        </TableCell>
                        <TableCell className="px-3 py-2.5">
                          <AccessStatusPill statusName={ev.outcome} />
                        </TableCell>
                        <TableCell className="px-3 py-2.5 text-muted">
                          <RelativeTime value={ev.occurredAt} />
                        </TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </div>
          </div>
        </>
      )}

      {/* Upsert Provider Modal */}
      <Dialog open={upsertOpen} onOpenChange={setUpsertOpen}>
        <DialogContent className="max-w-lg bg-panel">
          <DialogHeader>
            <DialogTitle>{t('admin.access.sso.upsertModalTitle')}</DialogTitle>
            <DialogDescription>{t('admin.access.sso.upsertModalDesc')}</DialogDescription>
          </DialogHeader>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!providerCode.trim()) return;
              saveProvider(undefined);
            }}
          >
            <DialogBody className="space-y-3">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="space-y-1">
                  <label className="text-xs font-medium text-fg-2">
                    {t('admin.access.sso.providerCode')}
                  </label>
                  <Input
                    required
                    value={providerCode}
                    onChange={(e) => setProviderCode(e.target.value)}
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-medium text-fg-2">
                    {t('admin.access.sso.driverCode')}
                  </label>
                  <Select value={driverCode} onValueChange={setDriverCode}>
                    <SelectTrigger className="w-full text-xs">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {(drivers ?? []).map((d) => (
                        <SelectItem key={d.driverCode} value={d.driverCode}>
                          {d.displayName}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="space-y-1">
                  <label className="text-xs font-medium text-fg-2">
                    {t('admin.access.sso.displayName')}
                  </label>
                  <Input value={displayName} onChange={(e) => setDisplayName(e.target.value)} />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-medium text-fg-2">
                    {t('admin.access.sso.issuerUrl')}
                  </label>
                  <Input value={issuerUrl} onChange={(e) => setIssuerUrl(e.target.value)} />
                </div>
              </div>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="space-y-1">
                  <label className="text-xs font-medium text-fg-2">
                    {t('admin.access.sso.clientId')}
                  </label>
                  <Input value={clientId} onChange={(e) => setClientId(e.target.value)} />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-medium text-fg-2">
                    {t('admin.access.sso.clientSecret')}
                  </label>
                  <Input
                    type="password"
                    value={clientSecret}
                    onChange={(e) => setClientSecret(e.target.value)}
                  />
                </div>
              </div>
              <div className="flex items-center justify-between rounded-xl border border-border bg-bg px-3.5 py-2.5 text-xs">
                <span className="text-fg-2">{t('admin.access.sso.enabledSwitch')}</span>
                <Switch checked={isEnabled} onCheckedChange={setIsEnabled} />
              </div>
            </DialogBody>
            <DialogFooter>
              <Button type="button" variant="ghost" onClick={() => setUpsertOpen(false)}>
                {t('admin.access.common.cancel')}
              </Button>
              <Button type="submit" variant="default" disabled={savingProvider}>
                {t('admin.access.common.save')}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={unlinkTarget !== null}
        onOpenChange={(open) => {
          if (!open) setUnlinkTarget(null);
        }}
        title={t('admin.access.sso.unlinkConfirmTitle', {
          provider: unlinkTarget?.providerCode ?? '',
        })}
        description={t('admin.access.sso.unlinkConfirmDesc')}
        confirmLabel={t('admin.access.sso.unlinkBtn')}
        tone="danger"
        loading={unlinking}
        onConfirm={() => runUnlink(undefined)}
      />

      <ConfirmDialog
        open={deleteProviderTarget !== null}
        onOpenChange={(open) => {
          if (!open) setDeleteProviderTarget(null);
        }}
        title={t('admin.access.common.delete')}
        description={deleteProviderTarget?.displayName ?? ''}
        confirmLabel={t('admin.access.common.delete')}
        tone="danger"
        loading={deletingProvider}
        onConfirm={() => removeProvider(undefined)}
      />
    </div>
  );
};

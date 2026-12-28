import React, { useMemo, useState } from 'react';
import { Bot, Eye, KeyRound, Plus, Power, ShieldCheck, ShieldOff } from 'lucide-react';
import { useAppMutation, useLiveQuery } from '@core/data';
import { useLocale } from '@core/i18n/index';
import { formatNumber } from '@core/lib/format';
import { CopyButton, RelativeTime } from '@core/ui/blocks';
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
  toast,
  Table,
  TableHeader,
  TableBody,
  TableRow,
  TableHead,
  TableCell,
} from '@core/ui/primitives';
import type { ApiClientItem, ServiceAccountItem } from '../../../auth/types/auth.types';
import { useAdminAuth } from '../../context/admin-auth-context';
import { adminAccessApi } from '../../services/admin-access.api';
import { ApiClientDetailDrawer } from './ApiClientDetailDrawer';
import { AccessStatusPill } from './access-badges';
import { parseCommaTokens } from './access-helpers';

const ALL_ACCOUNTS = '__all__';

export const MachineIdentitiesTab: React.FC = () => {
  const { t, locale } = useLocale();
  const { hasPermission } = useAdminAuth();
  const canRead = hasPermission('users.read');
  const canUpdate = hasPermission('users.update');

  const [accountFilter, setAccountFilter] = useState('');
  const [selectedClient, setSelectedClient] = useState<ApiClientItem | null>(null);
  const [issuedSecret, setIssuedSecret] = useState<string | null>(null);

  const [saModalOpen, setSaModalOpen] = useState(false);
  const [saCode, setSaCode] = useState('');
  const [saName, setSaName] = useState('');
  const [saScopes, setSaScopes] = useState('users.read');

  const [clientModalOpen, setClientModalOpen] = useState(false);
  const [clientSaId, setClientSaId] = useState('');
  const [clientName, setClientName] = useState('');
  const [clientScopes, setClientScopes] = useState('users.read');
  const [clientIps, setClientIps] = useState('');

  const { data: accounts, refetch: refetchAccounts } = useLiveQuery(
    ['admin', 'access', 'service-accounts'],
    () => adminAccessApi.listServiceAccounts(),
    { enabled: canRead },
  );

  const { data: clients, refetch: refetchClients } = useLiveQuery(
    ['admin', 'access', 'api-clients', accountFilter],
    () => adminAccessApi.listApiClients(accountFilter ? Number(accountFilter) : undefined),
    { enabled: canRead },
  );

  const { mutate: createSa, isPending: creatingSa } = useAppMutation({
    mutationFn: () =>
      adminAccessApi.createServiceAccount({
        code: saCode.trim(),
        name: saName.trim(),
        scopes: parseCommaTokens(saScopes),
        status: 'ACTIVE',
      }),
    success: false,
    onSuccess: () => {
      toast.success(t('admin.access.toast.saCreated'));
      setSaModalOpen(false);
      setSaCode('');
      setSaName('');
      void refetchAccounts();
    },
  });

  const { mutate: toggleSa } = useAppMutation({
    mutationFn: (sa: ServiceAccountItem) =>
      adminAccessApi.updateServiceAccount(sa.id, {
        status: sa.statusName === 'ACTIVE' ? 'DISABLED' : 'ACTIVE',
      }),
    success: false,
    onSuccess: () => {
      toast.success(t('admin.access.toast.saUpdated'));
      void refetchAccounts();
    },
  });

  const { mutate: createClient, isPending: creatingClient } = useAppMutation({
    mutationFn: () =>
      adminAccessApi.createApiClient({
        serviceAccountId: Number(clientSaId),
        name: clientName.trim(),
        scopes: parseCommaTokens(clientScopes),
        allowedIps: parseCommaTokens(clientIps),
      }),
    success: false,
    onSuccess: (res) => {
      setIssuedSecret(res.clientSecret);
      toast.success(t('admin.access.toast.clientCreated'));
      setClientModalOpen(false);
      setClientName('');
      setClientIps('');
      void refetchClients();
    },
  });

  const accountList = useMemo(() => accounts ?? [], [accounts]);
  const clientList = useMemo(() => clients ?? [], [clients]);
  const activeClients = clientList.filter((c) => c.statusName === 'ACTIVE').length;
  const revokedClients = clientList.filter((c) => c.statusName === 'REVOKED').length;

  return (
    <div className="space-y-4">
      {/* 4 Bento KPI Cards */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="rounded-2xl border border-border bg-panel p-4">
          <div className="flex items-center justify-between text-xs text-muted">
            <span>{t('admin.access.machine.kpiAccounts')}</span>
            <Bot className="size-4 text-primary" />
          </div>
          <div className="mt-1.5 text-2xl font-bold text-fg tabular-nums">
            {formatNumber(accountList.length, locale)}
          </div>
        </div>

        <div className="rounded-2xl border border-border bg-panel p-4">
          <div className="flex items-center justify-between text-xs text-muted">
            <span>{t('admin.access.machine.kpiClients')}</span>
            <KeyRound className="size-4 text-muted" />
          </div>
          <div className="mt-1.5 text-2xl font-bold text-fg tabular-nums">
            {formatNumber(clientList.length, locale)}
          </div>
        </div>

        <div className="rounded-2xl border border-border bg-panel p-4">
          <div className="flex items-center justify-between text-xs text-muted">
            <span>{t('admin.access.machine.kpiActiveClients')}</span>
            <ShieldCheck className="size-4 text-ok-fg" />
          </div>
          <div className="mt-1.5 text-2xl font-bold text-ok-fg tabular-nums">
            {formatNumber(activeClients, locale)}
          </div>
        </div>

        <div className="rounded-2xl border border-border bg-panel p-4">
          <div className="flex items-center justify-between text-xs text-muted">
            <span>{t('admin.access.machine.kpiRevokedClients')}</span>
            <ShieldOff className="size-4 text-crit-fg" />
          </div>
          <div className="mt-1.5 text-2xl font-bold text-fg tabular-nums">
            {formatNumber(revokedClients, locale)}
          </div>
        </div>
      </div>

      {issuedSecret && (
        <div className="space-y-1.5 rounded-2xl border border-warn-border bg-warn-bg p-4 text-xs text-warn-fg">
          <div className="font-semibold">{t('admin.access.machine.secretOnceTitle')}</div>
          <div className="flex items-center justify-between gap-2 rounded-lg bg-panel px-3 py-2 font-mono text-fg">
            <span className="truncate">{issuedSecret}</span>
            <CopyButton value={issuedSecret} />
          </div>
        </div>
      )}

      {/* Service Accounts Table */}
      <div className="overflow-hidden rounded-2xl border border-border bg-panel">
        <div className="flex items-center justify-between gap-3 border-b border-border px-4 py-3">
          <div className="flex items-center gap-2 text-sm font-semibold text-fg">
            <Bot className="size-4 text-primary" />
            <span>{t('admin.access.machine.saTitle')}</span>
          </div>
          {canUpdate && (
            <Button type="button" variant="default" size="sm" onClick={() => setSaModalOpen(true)}>
              <Plus />
              <span>{t('admin.access.machine.newSaBtn')}</span>
            </Button>
          )}
        </div>

        <div className="overflow-x-auto">
          <Table className="w-full border-collapse text-left text-xs">
            <TableHeader>
              <TableRow className="border-b border-border bg-bg text-muted">
                <TableHead className="px-3 py-2.5">{t('admin.access.machine.colCode')}</TableHead>
                <TableHead className="px-3 py-2.5">{t('admin.access.machine.colScopes')}</TableHead>
                <TableHead className="px-3 py-2.5">{t('admin.access.machine.colStatus')}</TableHead>
                <TableHead className="px-3 py-2.5">{t('admin.access.machine.colLastUsed')}</TableHead>
                <TableHead className="px-3 py-2.5 text-right" />
              </TableRow>
            </TableHeader>
            <TableBody className="divide-y divide-border">
              {accountList.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={5} className="py-8 text-center text-xs text-muted">
                    {t('admin.access.common.empty')}
                  </TableCell>
                </TableRow>
              ) : (
                accountList.map((sa) => (
                  <TableRow key={sa.id} className="hover:bg-panel-2">
                    <TableCell className="px-3 py-2.5">
                      <div className="font-semibold text-fg">{sa.name}</div>
                      <div className="font-mono text-2xs text-muted">{sa.code}</div>
                    </TableCell>
                    <TableCell className="px-3 py-2.5 font-mono text-2xs text-fg-2">
                      {sa.scopes.join(', ') || '—'}
                    </TableCell>
                    <TableCell className="px-3 py-2.5">
                      <AccessStatusPill statusName={sa.statusName} />
                    </TableCell>
                    <TableCell className="px-3 py-2.5 text-muted">
                      {sa.lastUsedAt ? <RelativeTime value={sa.lastUsedAt} /> : '—'}
                    </TableCell>
                    <TableCell className="px-3 py-2.5 text-right">
                      {canUpdate && (
                        <Hint content={t('admin.access.machine.toggleActive')}>
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon-xs"
                            onClick={() => toggleSa(sa)}
                            aria-label={t('admin.access.machine.toggleActive')}
                          >
                            <Power />
                          </Button>
                        </Hint>
                      )}
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </div>
      </div>

      {/* API Clients Table */}
      <div className="overflow-hidden rounded-2xl border border-border bg-panel">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border px-4 py-3">
          <div className="flex items-center gap-2 text-sm font-semibold text-fg">
            <KeyRound className="size-4 text-primary" />
            <span>{t('admin.access.machine.clientsTitle')}</span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Select
              value={accountFilter || ALL_ACCOUNTS}
              onValueChange={(v) => setAccountFilter(v === ALL_ACCOUNTS ? '' : v)}
            >
              <SelectTrigger
                size="sm"
                className="w-48 text-xs [&>span]:truncate"
                aria-label={t('admin.access.machine.allAccounts')}
              >
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={ALL_ACCOUNTS}>{t('admin.access.machine.allAccounts')}</SelectItem>
                {accountList.map((sa) => (
                  <SelectItem key={sa.id} value={String(sa.id)}>
                    {sa.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            {canUpdate && accountList.length > 0 && (
              <Button
                type="button"
                variant="default"
                size="sm"
                onClick={() => {
                  setClientSaId(String(accountList[0].id));
                  setClientModalOpen(true);
                }}
              >
                <Plus />
                <span>{t('admin.access.machine.newClientBtn')}</span>
              </Button>
            )}
          </div>
        </div>

        <div className="overflow-x-auto">
          <Table className="w-full border-collapse text-left text-xs">
            <TableHeader>
              <TableRow className="border-b border-border bg-bg text-muted">
                <TableHead className="px-3 py-2.5">{t('admin.access.machine.clientName')}</TableHead>
                <TableHead className="px-3 py-2.5">{t('admin.access.machine.colClientId')}</TableHead>
                <TableHead className="px-3 py-2.5">{t('admin.access.machine.colPrefix')}</TableHead>
                <TableHead className="px-3 py-2.5">{t('admin.access.machine.colStatus')}</TableHead>
                <TableHead className="px-3 py-2.5">{t('admin.access.machine.colLastUsed')}</TableHead>
                <TableHead className="px-3 py-2.5 text-right" />
              </TableRow>
            </TableHeader>
            <TableBody className="divide-y divide-border">
              {clientList.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={6} className="py-8 text-center text-xs text-muted">
                    {t('admin.access.common.empty')}
                  </TableCell>
                </TableRow>
              ) : (
                clientList.map((c) => (
                  <TableRow
                    key={c.id}
                    onClick={() => setSelectedClient(c)}
                    className="cursor-pointer hover:bg-panel-2"
                  >
                    <TableCell className="px-3 py-2.5">
                      <div className="font-semibold text-fg">{c.name}</div>
                      <div className="text-2xs text-muted">{c.serviceAccountName ?? ''}</div>
                    </TableCell>
                    <TableCell className="px-3 py-2.5 font-mono text-2xs text-fg-2">{c.clientId}</TableCell>
                    <TableCell className="px-3 py-2.5 font-mono text-2xs text-muted">{c.secretPrefix}</TableCell>
                    <TableCell className="px-3 py-2.5">
                      <AccessStatusPill statusName={c.statusName} />
                    </TableCell>
                    <TableCell className="px-3 py-2.5 text-muted">
                      {c.lastUsedAt ? <RelativeTime value={c.lastUsedAt} /> : '—'}
                    </TableCell>
                    <TableCell className="px-3 py-2.5 text-right">
                      <Hint content={t('admin.access.machine.drawerTitle')}>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon-xs"
                          onClick={(e) => {
                            e.stopPropagation();
                            setSelectedClient(c);
                          }}
                          aria-label={t('admin.access.machine.drawerTitle')}
                        >
                          <Eye />
                        </Button>
                      </Hint>
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </div>
      </div>

      {/* Create Service Account Modal */}
      <Dialog open={saModalOpen} onOpenChange={setSaModalOpen}>
        <DialogContent className="max-w-md bg-panel">
          <DialogHeader>
            <DialogTitle>{t('admin.access.machine.saModalTitle')}</DialogTitle>
            <DialogDescription>{t('admin.access.machine.saModalDesc')}</DialogDescription>
          </DialogHeader>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!saCode.trim() || !saName.trim()) return;
              createSa(undefined);
            }}
          >
            <DialogBody className="space-y-3">
              <div className="space-y-1">
                <label className="text-xs font-medium text-fg-2">
                  {t('admin.access.machine.saCode')}
                </label>
                <Input required value={saCode} onChange={(e) => setSaCode(e.target.value)} />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-medium text-fg-2">
                  {t('admin.access.machine.saName')}
                </label>
                <Input required value={saName} onChange={(e) => setSaName(e.target.value)} />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-medium text-fg-2">
                  {t('admin.access.common.scopesLabel')}
                </label>
                <Input value={saScopes} onChange={(e) => setSaScopes(e.target.value)} />
              </div>
            </DialogBody>
            <DialogFooter>
              <Button type="button" variant="ghost" onClick={() => setSaModalOpen(false)}>
                {t('admin.access.common.cancel')}
              </Button>
              <Button type="submit" variant="default" disabled={creatingSa}>
                {t('admin.access.common.create')}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Create API Client Modal */}
      <Dialog open={clientModalOpen} onOpenChange={setClientModalOpen}>
        <DialogContent className="max-w-md bg-panel">
          <DialogHeader>
            <DialogTitle>{t('admin.access.machine.clientModalTitle')}</DialogTitle>
            <DialogDescription>{t('admin.access.machine.clientModalDesc')}</DialogDescription>
          </DialogHeader>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!clientSaId || !clientName.trim()) return;
              createClient(undefined);
            }}
          >
            <DialogBody className="space-y-3">
              <div className="space-y-1">
                <label className="text-xs font-medium text-fg-2">
                  {t('admin.access.machine.selectSa')}
                </label>
                <Select value={clientSaId} onValueChange={setClientSaId}>
                  <SelectTrigger className="w-full text-xs">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {accountList.map((sa) => (
                      <SelectItem key={sa.id} value={String(sa.id)}>
                        {sa.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1">
                <label className="text-xs font-medium text-fg-2">
                  {t('admin.access.machine.clientName')}
                </label>
                <Input required value={clientName} onChange={(e) => setClientName(e.target.value)} />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-medium text-fg-2">
                  {t('admin.access.common.scopesLabel')}
                </label>
                <Input value={clientScopes} onChange={(e) => setClientScopes(e.target.value)} />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-medium text-fg-2">
                  {t('admin.access.machine.allowedIps')}
                </label>
                <Input value={clientIps} onChange={(e) => setClientIps(e.target.value)} />
              </div>
            </DialogBody>
            <DialogFooter>
              <Button type="button" variant="ghost" onClick={() => setClientModalOpen(false)}>
                {t('admin.access.common.cancel')}
              </Button>
              <Button type="submit" variant="default" disabled={creatingClient}>
                {t('admin.access.common.create')}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <ApiClientDetailDrawer
        client={selectedClient}
        open={selectedClient !== null}
        onOpenChange={(open) => {
          if (!open) setSelectedClient(null);
        }}
        canUpdate={canUpdate}
        onUpdated={() => void refetchClients()}
      />
    </div>
  );
};

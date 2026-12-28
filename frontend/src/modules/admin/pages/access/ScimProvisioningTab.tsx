import React, { useState } from 'react';
import { FolderGit2, History, Info, KeyRound, Link2, Plus, RotateCw, Server, Trash2, Users } from 'lucide-react';
import { useAppMutation, useLiveQuery } from '@core/data';
import { useLocale } from '@core/i18n/index';
import { cn } from '@core/lib/cn';
import { formatNumber } from '@core/lib/format';
import { ConfirmDialog, CopyButton, RelativeTime } from '@core/ui/blocks';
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
  toast,
  Table,
  TableHeader,
  TableBody,
  TableRow,
  TableHead,
  TableCell,
} from '@core/ui/primitives';
import type { ScimClientItem } from '../../../auth/types/scim-provisioning.types';
import { useAdminAuth } from '../../context/admin-auth-context';
import { adminAccessApi } from '../../services/admin-access.api';
import { AccessStatusPill } from './access-badges';

type ScimSubTabId = 'clients' | 'links' | 'groups' | 'logs';

export const ScimProvisioningTab: React.FC = () => {
  const { t, locale } = useLocale();
  const { hasPermission } = useAdminAuth();
  const canRead = hasPermission('identity-provisioning.read');
  const canManage = hasPermission('identity-provisioning.manage');

  const [subTab, setSubTab] = useState<ScimSubTabId>('clients');
  const [issuedToken, setIssuedToken] = useState<string | null>(null);
  const [createOpen, setCreateOpen] = useState(false);
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [deleteTarget, setDeleteTarget] = useState<ScimClientItem | null>(null);

  const { data: clients, refetch: refetchClients } = useLiveQuery(
    ['admin', 'access', 'scim-clients'],
    () => adminAccessApi.listScimClients(),
    { enabled: canRead },
  );

  const { data: links } = useLiveQuery(
    ['admin', 'access', 'scim-links'],
    () => adminAccessApi.listScimUserLinks(),
    { enabled: canRead && subTab === 'links' },
  );

  const { data: groups } = useLiveQuery(
    ['admin', 'access', 'scim-groups'],
    () => adminAccessApi.listScimGroups(),
    { enabled: canRead && subTab === 'groups' },
  );

  const { data: syncLogs } = useLiveQuery(
    ['admin', 'access', 'scim-logs'],
    () => adminAccessApi.listScimSyncLogs(),
    { enabled: canRead && subTab === 'logs' },
  );

  const { data: reconciliations } = useLiveQuery(
    ['admin', 'access', 'scim-reconciles'],
    () => adminAccessApi.listScimReconciliations(),
    { enabled: canRead && subTab === 'logs' },
  );

  const { mutate: createClient, isPending: creating } = useAppMutation({
    mutationFn: () =>
      adminAccessApi.createScimClient({
        code: code.trim(),
        name: name.trim(),
      }),
    success: false,
    onSuccess: (res) => {
      setIssuedToken(res.plainToken);
      toast.success(t('admin.access.toast.scimCreated'));
      setCreateOpen(false);
      setCode('');
      setName('');
      void refetchClients();
    },
  });

  const { mutate: rotateToken } = useAppMutation({
    mutationFn: (id: number) => adminAccessApi.rotateScimToken(id),
    success: false,
    onSuccess: (res) => {
      setIssuedToken(res.plainToken);
      toast.success(t('admin.access.toast.scimRotated'));
      void refetchClients();
    },
  });

  const { mutate: removeClient, isPending: deleting } = useAppMutation({
    mutationFn: () => adminAccessApi.deleteScimClient(deleteTarget!.id),
    success: false,
    onSuccess: () => {
      toast.success(t('admin.access.toast.scimDeleted'));
      setDeleteTarget(null);
      void refetchClients();
    },
  });

  if (!canRead) {
    return (
      <div className="space-y-4">
        <div className="flex items-start gap-2.5 rounded-2xl border border-info-border bg-info-bg px-4 py-3 text-xs text-info-fg">
          <Info className="mt-0.5 size-4 shrink-0" />
          <span>{t('admin.access.scim.lockedNotice')}</span>
        </div>

        <div className="rounded-2xl border border-border bg-panel p-5">
          <div className="flex items-center gap-2 text-sm font-semibold text-fg">
            <Server className="size-4 text-primary" />
            <span>{t('admin.access.scim.capabilityTitle')}</span>
          </div>
          <div className="mt-3 grid grid-cols-1 gap-2.5 text-xs sm:grid-cols-3">
            {(['/scim/v2/Users', '/scim/v2/Groups', '/scim/v2/ServiceProviderConfig'] as const).map(
              (endpoint) => (
                <div
                  key={endpoint}
                  className="rounded-xl border border-border bg-bg px-3.5 py-2.5 font-mono text-fg"
                >
                  {endpoint}
                </div>
              ),
            )}
          </div>
        </div>
      </div>
    );
  }

  const subTabs: ReadonlyArray<{
    id: ScimSubTabId;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
  }> = [
    { id: 'clients', label: t('admin.access.scim.subClients'), icon: KeyRound },
    { id: 'links', label: t('admin.access.scim.subLinks'), icon: Link2 },
    { id: 'groups', label: t('admin.access.scim.subGroups'), icon: Users },
    { id: 'logs', label: t('admin.access.scim.subLogs'), icon: History },
  ];

  const clientList = clients ?? [];
  const linkList = links ?? [];
  const groupList = groups ?? [];
  const logList = syncLogs ?? [];
  const recList = reconciliations ?? [];

  return (
    <div className="space-y-4">
      {issuedToken && (
        <div className="space-y-1.5 rounded-2xl border border-warn-border bg-warn-bg p-4 text-xs text-warn-fg">
          <div className="font-semibold">{t('admin.access.scim.tokenOnceTitle')}</div>
          <div className="flex items-center justify-between gap-2 rounded-lg bg-panel px-3 py-2 font-mono text-fg">
            <span className="truncate">{issuedToken}</span>
            <CopyButton value={issuedToken} />
          </div>
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-border bg-panel px-4 py-2.5">
        <div className="flex flex-wrap items-center gap-1 rounded-xl bg-bg p-1">
          {subTabs.map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setSubTab(item.id)}
                className={cn(
                  'inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors',
                  subTab === item.id ? 'bg-panel text-fg shadow-sm' : 'text-muted hover:text-fg',
                )}
              >
                <Icon className="size-3.5" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>

        {canManage && subTab === 'clients' && (
          <Button type="button" variant="default" size="sm" onClick={() => setCreateOpen(true)}>
            <Plus />
            <span>{t('admin.access.scim.newClientBtn')}</span>
          </Button>
        )}
      </div>

      {subTab === 'clients' && (
        <div className="overflow-x-auto rounded-2xl border border-border bg-panel">
          <Table className="w-full border-collapse text-left text-xs">
            <TableHeader>
              <TableRow className="border-b border-border bg-bg text-muted">
                <TableHead className="px-3 py-2.5">{t('admin.access.machine.colCode')}</TableHead>
                <TableHead className="px-3 py-2.5">{t('admin.access.machine.colPrefix')}</TableHead>
                <TableHead className="px-3 py-2.5">{t('admin.access.machine.colStatus')}</TableHead>
                <TableHead className="px-3 py-2.5">{t('admin.access.machine.colLastUsed')}</TableHead>
                <TableHead className="px-3 py-2.5 text-right" />
              </TableRow>
            </TableHeader>
            <TableBody className="divide-y divide-border">
              {clientList.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={5} className="py-10 text-center text-xs text-muted">
                    {t('admin.access.common.empty')}
                  </TableCell>
                </TableRow>
              ) : (
                clientList.map((c) => (
                  <TableRow key={c.id} className="hover:bg-panel-2">
                    <TableCell className="px-3 py-2.5">
                      <div className="font-semibold text-fg">{c.name}</div>
                      <div className="font-mono text-2xs text-muted">{c.code}</div>
                    </TableCell>
                    <TableCell className="px-3 py-2.5 font-mono text-2xs text-muted">{c.tokenPrefix}</TableCell>
                    <TableCell className="px-3 py-2.5">
                      <AccessStatusPill statusName={c.statusName} />
                    </TableCell>
                    <TableCell className="px-3 py-2.5 text-muted">
                      {c.lastUsedAt ? <RelativeTime value={c.lastUsedAt} /> : '—'}
                    </TableCell>
                    <TableCell className="px-3 py-2.5 text-right whitespace-nowrap">
                      {canManage && (
                        <div className="inline-flex items-center gap-1">
                          <Hint content={t('admin.access.scim.rotateToken')}>
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon-xs"
                              onClick={() => rotateToken(c.id)}
                              aria-label={t('admin.access.scim.rotateToken')}
                            >
                              <RotateCw />
                            </Button>
                          </Hint>
                          <Hint content={t('admin.access.common.delete')}>
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon-xs"
                              onClick={() => setDeleteTarget(c)}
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
      )}

      {subTab === 'links' && (
        <div className="overflow-x-auto rounded-2xl border border-border bg-panel">
          <Table className="w-full border-collapse text-left text-xs">
            <TableHeader>
              <TableRow className="border-b border-border bg-bg text-muted">
                <TableHead className="px-3 py-2.5">{t('admin.access.scim.colExternalId')}</TableHead>
                <TableHead className="px-3 py-2.5">{t('admin.access.scim.colUsername')}</TableHead>
                <TableHead className="px-3 py-2.5">{t('admin.access.machine.colStatus')}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody className="divide-y divide-border">
              {linkList.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={3} className="py-10 text-center text-xs text-muted">
                    {t('admin.access.common.empty')}
                  </TableCell>
                </TableRow>
              ) : (
                linkList.map((l) => (
                  <TableRow key={l.id} className="hover:bg-panel-2">
                    <TableCell className="px-3 py-2.5 font-mono text-2xs text-fg">{l.externalId}</TableCell>
                    <TableCell className="px-3 py-2.5">
                      <div className="font-medium text-fg">{l.userFullName || l.scimUsername}</div>
                      <div className="text-2xs text-muted">{l.userEmail ?? ''}</div>
                    </TableCell>
                    <TableCell className="px-3 py-2.5">
                      <AccessStatusPill statusName={l.active ? 'ACTIVE' : 'DISABLED'} />
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </div>
      )}

      {subTab === 'groups' && (
        <div className="overflow-x-auto rounded-2xl border border-border bg-panel">
          <Table className="w-full border-collapse text-left text-xs">
            <TableHeader>
              <TableRow className="border-b border-border bg-bg text-muted">
                <TableHead className="px-3 py-2.5">{t('admin.access.scim.colGroupName')}</TableHead>
                <TableHead className="px-3 py-2.5">{t('admin.access.scim.colMappedRole')}</TableHead>
                <TableHead className="px-3 py-2.5">{t('admin.access.machine.colStatus')}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody className="divide-y divide-border">
              {groupList.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={3} className="py-10 text-center text-xs text-muted">
                    {t('admin.access.common.empty')}
                  </TableCell>
                </TableRow>
              ) : (
                groupList.map((g) => (
                  <TableRow key={g.id} className="hover:bg-panel-2">
                    <TableCell className="px-3 py-2.5 font-semibold text-fg">{g.displayName}</TableCell>
                    <TableCell className="px-3 py-2.5 font-mono text-2xs text-fg-2">
                      {g.mappedRoleCode || '—'}
                    </TableCell>
                    <TableCell className="px-3 py-2.5">
                      <AccessStatusPill statusName={g.active ? 'ACTIVE' : 'DISABLED'} />
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </div>
      )}

      {subTab === 'logs' && (
        <div className="space-y-4">
          <div className="overflow-x-auto rounded-2xl border border-border bg-panel">
            <Table className="w-full border-collapse text-left text-xs">
              <TableHeader>
                <TableRow className="border-b border-border bg-bg text-muted">
                  <TableHead className="px-3 py-2.5">{t('admin.access.scim.colOperation')}</TableHead>
                  <TableHead className="px-3 py-2.5">{t('admin.access.scim.colOutcome')}</TableHead>
                  <TableHead className="px-3 py-2.5">{t('admin.access.scim.colDuration')}</TableHead>
                  <TableHead className="px-3 py-2.5">{t('admin.access.policy.colTime')}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody className="divide-y divide-border">
                {logList.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={4} className="py-8 text-center text-xs text-muted">
                      {t('admin.access.common.empty')}
                    </TableCell>
                  </TableRow>
                ) : (
                  logList.map((log) => (
                    <TableRow key={log.id} className="hover:bg-panel-2">
                      <TableCell className="px-3 py-2.5 font-mono text-2xs text-fg">
                        {`${log.httpMethod} ${log.resourceType}`}
                      </TableCell>
                      <TableCell className="px-3 py-2.5">
                        <AccessStatusPill statusName={log.outcome} />
                      </TableCell>
                      <TableCell className="px-3 py-2.5 font-mono text-2xs tabular-nums text-muted">
                        {`${formatNumber(log.durationMs, locale)} ms`}
                      </TableCell>
                      <TableCell className="px-3 py-2.5 text-muted">
                        <RelativeTime value={log.createdAt} />
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </div>

          <div className="rounded-2xl border border-border bg-panel p-4 text-xs">
            <div className="mb-2 flex items-center gap-2 font-semibold text-fg">
              <FolderGit2 className="size-4 text-primary" />
              <span>{t('admin.access.scim.reconcileTitle')}</span>
            </div>
            {recList.length === 0 ? (
              <div className="text-muted">{t('admin.access.common.empty')}</div>
            ) : (
              <div className="space-y-2">
                {recList.map((rec) => (
                  <div
                    key={rec.id}
                    className="flex items-center justify-between rounded-xl bg-bg px-3 py-2"
                  >
                    <span className="font-mono text-fg">{`#${rec.id} · ${rec.mode}`}</span>
                    <AccessStatusPill statusName={rec.status} />
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Create SCIM Client Modal */}
      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent className="max-w-md bg-panel">
          <DialogHeader>
            <DialogTitle>{t('admin.access.scim.clientModalTitle')}</DialogTitle>
            <DialogDescription>{t('admin.access.scim.clientModalDesc')}</DialogDescription>
          </DialogHeader>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!code.trim() || !name.trim()) return;
              createClient(undefined);
            }}
          >
            <DialogBody className="space-y-3">
              <div className="space-y-1">
                <label className="text-xs font-medium text-fg-2">
                  {t('admin.access.scim.clientCode')}
                </label>
                <Input required value={code} onChange={(e) => setCode(e.target.value)} />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-medium text-fg-2">
                  {t('admin.access.scim.clientName')}
                </label>
                <Input required value={name} onChange={(e) => setName(e.target.value)} />
              </div>
            </DialogBody>
            <DialogFooter>
              <Button type="button" variant="ghost" onClick={() => setCreateOpen(false)}>
                {t('admin.access.common.cancel')}
              </Button>
              <Button type="submit" variant="default" disabled={creating}>
                {t('admin.access.common.create')}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={deleteTarget !== null}
        onOpenChange={(open) => {
          if (!open) setDeleteTarget(null);
        }}
        title={t('admin.access.scim.deleteClientTitle', { name: deleteTarget?.name ?? '' })}
        description={t('admin.access.scim.deleteClientDesc')}
        confirmLabel={t('admin.access.common.delete')}
        tone="danger"
        loading={deleting}
        onConfirm={() => removeClient(undefined)}
      />
    </div>
  );
};

import React, { useEffect, useState } from 'react';
import { History, KeyRound, RotateCw, ShieldOff } from 'lucide-react';
import { toast } from 'sonner';
import { useAppMutation, useLiveQuery } from '@core/data';
import { useLocale } from '@core/i18n/index';
import { ConfirmDialog, CopyButton, RelativeTime } from '@core/ui/blocks';
import {
  Button,
  Input,
  Sheet,
  SheetContent,
  SheetDescription,
  SheetTitle,
} from '@core/ui/primitives';
import type { ApiClientItem } from '../../../auth/types/auth.types';
import { adminAccessApi } from '../../services/admin-access.api';
import { AccessStatusPill } from './access-badges';
import { parseCommaTokens } from './access-helpers';

interface ApiClientDetailDrawerProps {
  client: ApiClientItem | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  canUpdate: boolean;
  onUpdated: () => void;
}

export const ApiClientDetailDrawer: React.FC<ApiClientDetailDrawerProps> = ({
  client,
  open,
  onOpenChange,
  canUpdate,
  onUpdated,
}) => {
  const { t } = useLocale();
  const [scopesText, setScopesText] = useState('');
  const [ipsText, setIpsText] = useState('');
  const [rotatedSecret, setRotatedSecret] = useState<string | null>(null);
  const [confirmRevokeOpen, setConfirmRevokeOpen] = useState(false);

  useEffect(() => {
    if (!client) return;
    setScopesText(client.scopes.join(', '));
    setIpsText(client.allowedIps.join(', '));
    setRotatedSecret(null);
  }, [client]);

  const { data: usageData, refetch: refetchUsage } = useLiveQuery(
    ['admin', 'access', 'api-client-usage', client?.id ?? 0],
    () => adminAccessApi.getApiClientUsageLogs(client!.id),
    { enabled: open && client !== null, keepPrevious: false },
  );

  const { mutate: saveScopes, isPending: savingScopes } = useAppMutation({
    mutationFn: () =>
      adminAccessApi.updateApiClientScopes(client!.id, parseCommaTokens(scopesText)),
    success: false,
    onSuccess: () => {
      toast.success(t('admin.access.toast.scopesSaved'));
      onUpdated();
    },
  });

  const { mutate: saveIps, isPending: savingIps } = useAppMutation({
    mutationFn: () => adminAccessApi.updateApiClientAllowedIps(client!.id, parseCommaTokens(ipsText)),
    success: false,
    onSuccess: () => {
      toast.success(t('admin.access.toast.ipsSaved'));
      onUpdated();
    },
  });

  const { mutate: rotateSecret, isPending: rotating } = useAppMutation({
    mutationFn: () => adminAccessApi.rotateApiClientSecret(client!.id),
    success: false,
    onSuccess: (res) => {
      setRotatedSecret(res.clientSecret);
      toast.success(t('admin.access.toast.secretRotated'));
      onUpdated();
      void refetchUsage();
    },
  });

  const { mutate: revokeClient, isPending: revoking } = useAppMutation({
    mutationFn: () => adminAccessApi.revokeApiClient(client!.id),
    success: false,
    onSuccess: () => {
      toast.success(t('admin.access.toast.clientRevoked'));
      setConfirmRevokeOpen(false);
      onUpdated();
      onOpenChange(false);
    },
  });

  return (
    <>
      <Sheet open={open} onOpenChange={onOpenChange}>
        <SheetContent className="flex w-full flex-col gap-0 bg-panel p-0 sm:max-w-[680px]">
          <div className="border-b border-border px-6 py-4 pr-12">
            <div className="flex flex-wrap items-center gap-2">
              <SheetTitle className="text-base font-semibold text-fg">
                {client?.name ?? t('admin.access.machine.drawerTitle')}
              </SheetTitle>
              {client && <AccessStatusPill statusName={client.statusName} />}
            </div>
            <SheetDescription className="mt-1 flex items-center gap-2 font-mono text-xs text-muted">
              <span>{client?.clientId ?? ''}</span>
              {client && <CopyButton value={client.clientId} />}
            </SheetDescription>
          </div>

          <div className="flex-1 space-y-5 overflow-y-auto px-6 py-5 text-xs">
            {rotatedSecret && (
              <div className="space-y-1.5 rounded-xl border border-warn-border bg-warn-bg p-3.5 text-warn-fg">
                <div className="font-semibold">{t('admin.access.machine.secretOnceTitle')}</div>
                <div className="flex items-center justify-between gap-2 rounded-lg bg-panel px-3 py-2 font-mono text-fg">
                  <span className="truncate">{rotatedSecret}</span>
                  <CopyButton value={rotatedSecret} />
                </div>
              </div>
            )}

            <div className="space-y-2 rounded-xl border border-border bg-bg p-4">
              <label className="font-medium text-fg-2">
                {t('admin.access.common.scopesLabel')}
              </label>
              <div className="flex gap-2">
                <Input
                  disabled={!canUpdate}
                  value={scopesText}
                  onChange={(e) => setScopesText(e.target.value)}
                />
                {canUpdate && (
                  <Button
                    type="button"
                    variant="outline"
                    disabled={savingScopes}
                    onClick={() => saveScopes(undefined)}
                  >
                    {t('admin.access.machine.saveScopes')}
                  </Button>
                )}
              </div>
            </div>

            <div className="space-y-2 rounded-xl border border-border bg-bg p-4">
              <label className="font-medium text-fg-2">
                {t('admin.access.machine.allowedIps')}
              </label>
              <div className="flex gap-2">
                <Input
                  disabled={!canUpdate}
                  value={ipsText}
                  onChange={(e) => setIpsText(e.target.value)}
                />
                {canUpdate && (
                  <Button
                    type="button"
                    variant="outline"
                    disabled={savingIps}
                    onClick={() => saveIps(undefined)}
                  >
                    {t('admin.access.machine.saveIps')}
                  </Button>
                )}
              </div>
            </div>

            {canUpdate && client?.statusName !== 'REVOKED' && (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border bg-bg p-4">
                <Button
                  type="button"
                  variant="outline"
                  disabled={rotating}
                  onClick={() => rotateSecret(undefined)}
                >
                  <RotateCw />
                  <span>{t('admin.access.machine.rotateSecret')}</span>
                </Button>
                <Button
                  type="button"
                  variant="danger"
                  onClick={() => setConfirmRevokeOpen(true)}
                >
                  <ShieldOff />
                  <span>{t('admin.access.machine.revokeClient')}</span>
                </Button>
              </div>
            )}

            <div className="space-y-2 rounded-xl border border-border bg-bg p-4">
              <div className="flex items-center gap-2 font-semibold text-fg">
                <History className="size-4 text-primary" />
                <span>{t('admin.access.machine.usageLogsTitle')}</span>
              </div>
              {(usageData?.logs ?? []).length === 0 ? (
                <div className="py-4 text-center text-muted">
                  <KeyRound className="mx-auto mb-1 size-5 text-muted" />
                  <span>{t('admin.access.common.empty')}</span>
                </div>
              ) : (
                (usageData?.logs ?? []).slice(0, 10).map((log, idx) => (
                  <div
                    key={`${log.timestamp}-${idx}`}
                    className="flex items-center justify-between gap-2 rounded-lg bg-panel px-3 py-2"
                  >
                    <div className="min-w-0">
                      <div className="font-mono font-medium text-fg">{log.action}</div>
                      <div className="truncate text-2xs text-muted">
                        {`${log.ipAddress ?? '-'} · ${log.result}`}
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <AccessStatusPill statusName={log.status} />
                      <RelativeTime value={log.timestamp} className="text-2xs text-muted" />
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </SheetContent>
      </Sheet>

      <ConfirmDialog
        open={confirmRevokeOpen}
        onOpenChange={setConfirmRevokeOpen}
        title={t('admin.access.machine.revokeConfirmTitle', { name: client?.name ?? '' })}
        description={t('admin.access.machine.revokeConfirmDesc')}
        confirmLabel={t('admin.access.machine.revokeClient')}
        tone="danger"
        loading={revoking}
        onConfirm={() => revokeClient(undefined)}
      />
    </>
  );
};

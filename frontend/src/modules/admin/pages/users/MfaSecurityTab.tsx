import React, { useState } from 'react';
import {
  KeyRound,
  Laptop,
  Mail,
  RefreshCw,
  ShieldCheck,
  ShieldOff,
  Smartphone,
  Trash2,
} from 'lucide-react';
import { toast } from 'sonner';
import { useAppMutation, useLiveQuery } from '@core/data';
import { useLocale } from '@core/i18n/index';
import { cn } from '@core/lib/cn';
import { ConfirmDialog, CopyButton, RelativeTime } from '@core/ui/blocks';
import { Button, Hint, Input } from '@core/ui/primitives';
import { adminUsersApi, type MfaTotpSetupView } from '../../services/admin-users.api';

export const MfaSecurityTab: React.FC = () => {
  const { t } = useLocale();
  const [setupData, setSetupData] = useState<MfaTotpSetupView | null>(null);
  const [totpCode, setTotpCode] = useState('');
  const [recoveryCodes, setRecoveryCodes] = useState<string[] | null>(null);
  const [disableOpen, setDisableOpen] = useState(false);
  const [disablePassword, setDisablePassword] = useState('');

  const { data: status, refetch: refetchStatus } = useLiveQuery(
    ['admin', 'mfa', 'status'],
    adminUsersApi.getMyMfaStatus,
  );

  const { data: devices = [], refetch: refetchDevices } = useLiveQuery(
    ['admin', 'mfa', 'trusted-devices'],
    adminUsersApi.listMyTrustedDevices,
  );

  const { mutate: setupTotp, isPending: settingUp } = useAppMutation({
    mutationFn: adminUsersApi.setupMyTotp,
    success: false,
    onSuccess: (res) => setSetupData(res),
  });

  const { mutate: enableTotp, isPending: enabling } = useAppMutation({
    mutationFn: () => adminUsersApi.enableMyTotp(totpCode),
    success: false,
    onSuccess: (res) => {
      setSetupData(null);
      setTotpCode('');
      setRecoveryCodes([...res.recoveryCodes]);
      toast.success(t('admin.users.toast.totpEnabled'));
      void refetchStatus();
    },
  });

  const { mutate: regenCodes, isPending: regenerating } = useAppMutation({
    mutationFn: adminUsersApi.regenerateMyRecoveryCodes,
    success: false,
    onSuccess: (res) => {
      setRecoveryCodes(res.recoveryCodes);
      void refetchStatus();
    },
  });

  const { mutate: disableMfa, isPending: disabling } = useAppMutation({
    mutationFn: () => adminUsersApi.disableMyMfa(disablePassword || undefined),
    success: false,
    onSuccess: () => {
      setDisableOpen(false);
      setDisablePassword('');
      setRecoveryCodes(null);
      toast.success(t('admin.users.toast.mfaDisabled'));
      void refetchStatus();
    },
  });

  const { mutate: revokeDevice } = useAppMutation({
    mutationFn: (deviceId: string) => adminUsersApi.revokeMyTrustedDevice(deviceId),
    success: false,
    onSuccess: () => {
      toast.success(t('admin.users.toast.deviceRevoked'));
      void refetchDevices();
    },
  });

  const { mutate: revokeAllDevices, isPending: revokingAll } = useAppMutation({
    mutationFn: adminUsersApi.revokeAllMyTrustedDevices,
    success: false,
    onSuccess: () => {
      toast.success(t('admin.users.toast.devicesRevoked'));
      void refetchDevices();
    },
  });

  const statusCards = [
    {
      label: t('admin.users.mfa.totp'),
      on: Boolean(status?.totpEnabled),
      icon: Smartphone,
      badge: status?.totpEnabled ? t('admin.users.mfa.enabled') : t('admin.users.mfa.disabled'),
    },
    {
      label: t('admin.users.mfa.emailOtp'),
      on: Boolean(status?.emailOtpEnabled),
      icon: Mail,
      badge: status?.emailOtpEnabled ? t('admin.users.mfa.enabled') : t('admin.users.mfa.disabled'),
    },
    {
      label: t('admin.users.mfa.smsOtp'),
      on: Boolean(status?.smsOtpEnabled),
      icon: Smartphone,
      badge: status?.smsOtpEnabled ? t('admin.users.mfa.enabled') : t('admin.users.mfa.disabled'),
    },
    {
      label: t('admin.users.mfa.recoveryCodes'),
      on: (status?.remainingRecoveryCodesCount ?? 0) > 0,
      icon: KeyRound,
      badge: t('admin.users.mfa.remaining', { count: status?.remainingRecoveryCodesCount ?? 0 }),
    },
  ];

  return (
    <div className="space-y-4">
      {/* 4 Status Tiles */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {statusCards.map((card) => {
          const Icon = card.icon;
          return (
            <div
              key={card.label}
              className="flex items-center justify-between rounded-bento border border-border bg-panel p-4 shadow-sm"
            >
              <div className="flex items-center gap-2.5">
                <span
                  className={cn(
                    'flex size-8 items-center justify-center rounded-lg',
                    card.on
                      ? 'bg-pastel-mint-bg text-pastel-mint-fg'
                      : 'bg-panel-2 text-muted',
                  )}
                >
                  <Icon className="size-4" />
                </span>
                <span className="text-xs font-semibold text-fg">{card.label}</span>
              </div>
              <span
                className={cn(
                  'rounded-full px-2.5 py-0.5 text-2xs font-medium',
                  card.on
                    ? 'bg-pastel-mint-bg text-pastel-mint-fg'
                    : 'bg-panel-2 text-muted',
                )}
              >
                {card.badge}
              </span>
            </div>
          );
        })}
      </div>

      {/* TOTP Setup & Management */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <div className="space-y-4 rounded-bento border border-border bg-panel p-5 shadow-sm lg:col-span-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <div className="flex items-center gap-2 text-sm font-semibold text-fg">
                {status?.mfaEnabled ? (
                  <ShieldCheck className="size-4 text-pastel-mint-fg" />
                ) : (
                  <ShieldOff className="size-4 text-muted" />
                )}
                <span>{t('admin.users.mfa.setupTitle')}</span>
              </div>
              <p className="mt-0.5 text-xs text-muted">{t('admin.users.mfa.setupDesc')}</p>
            </div>

            <div className="flex items-center gap-2">
              {!status?.totpEnabled && (
                <Button
                  variant="primary"
                  size="sm"
                  disabled={settingUp}
                  onClick={() => setupTotp(undefined)}
                >
                  {t('admin.users.actions.setupTotp')}
                </Button>
              )}
              {status?.mfaEnabled && (
                <>
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={regenerating}
                    onClick={() => regenCodes(undefined)}
                  >
                    <RefreshCw className={cn(regenerating && 'animate-spin')} />
                    <span>{t('admin.users.actions.regenerateCodes')}</span>
                  </Button>
                  <Button
                    variant="danger-outline"
                    size="sm"
                    onClick={() => setDisableOpen(true)}
                  >
                    {t('admin.users.actions.disableMfa')}
                  </Button>
                </>
              )}
            </div>
          </div>

          {setupData && (
            <div className="space-y-3 rounded-xl border border-border bg-bg p-4 text-xs">
              <div>
                <div className="text-2xs font-medium text-muted">
                  {t('admin.users.mfa.secretLabel')}
                </div>
                <div className="mt-1 flex items-center justify-between gap-2 rounded-lg border border-border bg-panel px-3 py-2">
                  <code className="truncate font-mono text-xs font-semibold text-fg">
                    {setupData.secret}
                  </code>
                  <CopyButton value={setupData.secret} size="xs" />
                </div>
              </div>

              <div>
                <div className="text-2xs font-medium text-muted">
                  {t('admin.users.mfa.otpauthLabel')}
                </div>
                <div className="mt-1 flex items-center justify-between gap-2 rounded-lg border border-border bg-panel px-3 py-2">
                  <code className="truncate font-mono text-2xs text-muted">
                    {setupData.otpauthUrl || setupData.otpauthUri}
                  </code>
                  <CopyButton value={setupData.otpauthUrl || setupData.otpauthUri} size="xs" />
                </div>
              </div>

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  enableTotp(undefined);
                }}
                className="flex items-center gap-2 pt-1"
              >
                <Input
                  value={totpCode}
                  onChange={(e) => setTotpCode(e.target.value)}
                  placeholder={t('admin.users.mfa.otpCodeLabel')}
                  className="font-mono tracking-widest"
                />
                <Button
                  type="submit"
                  variant="primary"
                  size="sm"
                  disabled={enabling || totpCode.trim().length !== 6}
                >
                  {t('admin.users.actions.enableTotp')}
                </Button>
              </form>
            </div>
          )}

          {recoveryCodes && recoveryCodes.length > 0 && (
            <div className="space-y-2 rounded-xl border border-warn-border bg-warn-bg p-4 text-xs">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-warn-fg">
                  {t('admin.users.mfa.recoveryAlert')}
                </span>
                <CopyButton value={recoveryCodes.join('\n')} size="xs" />
              </div>
              <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4">
                {recoveryCodes.map((code) => (
                  <code
                    key={code}
                    className="rounded-md border border-border bg-panel px-2 py-1 text-center font-mono text-xs text-fg"
                  >
                    {code}
                  </code>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Trusted Devices */}
        <div className="space-y-3 rounded-bento border border-border bg-panel p-5 shadow-sm lg:col-span-6">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 text-sm font-semibold text-fg">
              <Laptop className="size-4 text-muted" />
              <span>{t('admin.users.mfa.trustedDevicesTitle')}</span>
            </div>
            {devices.length > 0 && (
              <Button
                variant="danger-outline"
                size="xs"
                disabled={revokingAll}
                onClick={() => revokeAllDevices(undefined)}
              >
                {t('admin.users.actions.revokeAllDevices')}
              </Button>
            )}
          </div>

          {devices.length === 0 ? (
            <div className="py-10 text-center text-xs text-muted">
              {t('admin.users.mfa.noDevices')}
            </div>
          ) : (
            <div className="divide-y divide-border rounded-xl border border-border bg-bg px-3.5">
              {devices.map((d) => (
                <div key={d.deviceId} className="flex items-center justify-between gap-2 py-2.5 text-xs">
                  <div className="min-w-0">
                    <div className="truncate font-semibold text-fg">
                      {d.deviceName || d.deviceId}
                    </div>
                    <div className="mt-0.5 flex items-center gap-2 text-2xs text-muted">
                      <span className="font-mono">{d.ipAddress ?? '-'}</span>
                      <RelativeTime value={d.lastUsedAt} />
                    </div>
                  </div>
                  <Hint content={t('admin.users.actions.revokeDevice')}>
                    <Button
                      variant="ghost"
                      size="icon-xs"
                      onClick={() => revokeDevice(d.deviceId)}
                      aria-label={t('admin.users.actions.revokeDevice')}
                    >
                      <Trash2 className="text-crit-fg" />
                    </Button>
                  </Hint>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      <ConfirmDialog
        open={disableOpen}
        onOpenChange={setDisableOpen}
        title={t('admin.users.mfa.confirmDisableTitle')}
        description={t('admin.users.mfa.confirmDisableDesc')}
        confirmLabel={t('admin.users.actions.disableMfa')}
        tone="danger"
        loading={disabling}
        onConfirm={() => disableMfa(undefined)}
      >
        <Input
          type="password"
          value={disablePassword}
          onChange={(e) => setDisablePassword(e.target.value)}
          placeholder={t('admin.users.mfa.currentPasswordRequired')}
        />
      </ConfirmDialog>
    </div>
  );
};

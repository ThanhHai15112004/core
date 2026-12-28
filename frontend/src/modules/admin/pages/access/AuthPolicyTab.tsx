import React, { useEffect, useState } from 'react';
import { Clock, History, Info, KeyRound, ShieldCheck } from 'lucide-react';
import { useAppMutation, useLiveQuery } from '@core/data';
import { useLocale } from '@core/i18n/index';
import { cn } from '@core/lib/cn';
import { formatNumber } from '@core/lib/format';
import { RelativeTime } from '@core/ui/blocks';
import {
  Button,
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
import type { MfaMethodType, MfaPolicyType } from '../../../auth/types/auth.types';
import { useAdminAuth } from '../../context/admin-auth-context';
import { adminAccessApi } from '../../services/admin-access.api';
import { AccessStatusPill } from './access-badges';
import { MFA_METHOD_OPTIONS, MFA_POLICY_OPTIONS } from './access-helpers';

export const AuthPolicyTab: React.FC = () => {
  const { t, locale } = useLocale();
  const { hasPermission } = useAdminAuth();
  const canReadSettings = hasPermission('auth.settings.read');
  const canWriteSettings = hasPermission('auth.settings.write');

  const [allowEmailReg, setAllowEmailReg] = useState(true);
  const [allowPhoneReg, setAllowPhoneReg] = useState(false);
  const [requireEmailVerify, setRequireEmailVerify] = useState(false);
  const [enableLoginAudit, setEnableLoginAudit] = useState(true);
  const [idleTimeout, setIdleTimeout] = useState('30');
  const [maxLifetime, setMaxLifetime] = useState('1440');
  const [mfaPolicy, setMfaPolicy] = useState<MfaPolicyType>('OPTIONAL');
  const [allowedMfaMethods, setAllowedMfaMethods] = useState<MfaMethodType[]>(['TOTP', 'EMAIL_OTP']);
  const [otpCooldown, setOtpCooldown] = useState('60');
  const [otpMaxAttempts, setOtpMaxAttempts] = useState('5');

  const { data: settings, refetch } = useLiveQuery(
    ['admin', 'access', 'security-settings'],
    () => adminAccessApi.getSecuritySettings(),
    { enabled: canReadSettings },
  );

  const { data: loginHistory } = useLiveQuery(
    ['admin', 'access', 'login-history'],
    () => adminAccessApi.listLoginHistory(20),
  );

  useEffect(() => {
    if (!settings) return;
    setAllowEmailReg(Boolean(settings.allowEmailRegistration));
    setAllowPhoneReg(Boolean(settings.allowPhoneRegistration));
    setRequireEmailVerify(Boolean(settings.requireEmailVerification));
    setEnableLoginAudit(settings.enableLoginAuditLog ?? true);
    setIdleTimeout(String(settings.sessionIdleTimeoutMinutes ?? 30));
    setMaxLifetime(String(settings.sessionMaxLifetimeMinutes ?? 1440));
    setMfaPolicy(settings.mfaPolicy ?? 'OPTIONAL');
    setAllowedMfaMethods([...(settings.allowedMfaMethods ?? ['TOTP', 'EMAIL_OTP'])]);
    setOtpCooldown(String(settings.otpCooldownSeconds ?? 60));
    setOtpMaxAttempts(String(settings.otpMaxAttempts ?? 5));
  }, [settings]);

  const { mutate: savePolicy, isPending: saving } = useAppMutation({
    mutationFn: () =>
      adminAccessApi.updateSecuritySettings({
        allowEmailRegistration: allowEmailReg,
        allowPhoneRegistration: allowPhoneReg,
        requireEmailVerification: requireEmailVerify,
        enableLoginAuditLog: enableLoginAudit,
        sessionIdleTimeoutMinutes: Math.max(5, Number(idleTimeout) || 30),
        sessionMaxLifetimeMinutes: Math.max(15, Number(maxLifetime) || 1440),
        mfaPolicy,
        allowedMfaMethods,
        otpCooldownSeconds: Math.max(10, Number(otpCooldown) || 60),
        otpMaxAttempts: Math.max(1, Number(otpMaxAttempts) || 5),
      }),
    success: false,
    onSuccess: () => {
      toast.success(t('admin.access.toast.policySaved'));
      void refetch();
    },
  });

  const toggleMfaMethod = (method: MfaMethodType) => {
    if (!canWriteSettings) return;
    setAllowedMfaMethods((prev) =>
      prev.includes(method) ? prev.filter((item) => item !== method) : [...prev, method],
    );
  };

  const historyRows = loginHistory ?? [];

  return (
    <div className="space-y-4">
      {!canReadSettings && (
        <div className="flex items-start gap-2.5 rounded-2xl border border-info-border bg-info-bg px-4 py-3 text-xs text-info-fg">
          <Info className="mt-0.5 size-4 shrink-0" />
          <span>{t('admin.access.policy.noReadNotice')}</span>
        </div>
      )}

      {/* 4 Bento KPI Cards */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="rounded-2xl border border-border bg-panel p-4">
          <div className="flex items-center justify-between text-xs text-muted">
            <span>{t('admin.access.policy.kpiMfaPolicy')}</span>
            <ShieldCheck className="size-4 text-primary" />
          </div>
          <div className="mt-1.5 truncate text-base font-bold text-fg">
            {settings?.mfaPolicy ?? mfaPolicy}
          </div>
        </div>

        <div className="rounded-2xl border border-border bg-panel p-4">
          <div className="flex items-center justify-between text-xs text-muted">
            <span>{t('admin.access.policy.kpiSessionLifetime')}</span>
            <Clock className="size-4 text-muted" />
          </div>
          <div className="mt-1.5 text-lg font-bold text-fg tabular-nums">
            {t('admin.access.policy.minutesValue', {
              count: settings?.sessionMaxLifetimeMinutes ?? (Number(maxLifetime) || 1440),
            })}
          </div>
        </div>

        <div className="rounded-2xl border border-border bg-panel p-4">
          <div className="flex items-center justify-between text-xs text-muted">
            <span>{t('admin.access.policy.kpiOtpLimit')}</span>
            <KeyRound className="size-4 text-muted" />
          </div>
          <div className="mt-1.5 text-lg font-bold text-fg tabular-nums">
            {t('admin.access.policy.attemptsValue', {
              count: settings?.otpMaxAttempts ?? (Number(otpMaxAttempts) || 5),
            })}
          </div>
        </div>

        <div className="rounded-2xl border border-border bg-panel p-4">
          <div className="flex items-center justify-between text-xs text-muted">
            <span>{t('admin.access.policy.kpiRecentLogins')}</span>
            <History className="size-4 text-primary" />
          </div>
          <div className="mt-1.5 text-lg font-bold text-fg tabular-nums">
            {t('admin.access.policy.eventsValue', { count: formatNumber(historyRows.length, locale) })}
          </div>
        </div>
      </div>

      {/* Policy Editor Cards */}
      {canReadSettings && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            savePolicy(undefined);
          }}
          className="space-y-4"
        >
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            {/* Registration & Sessions */}
            <div className="space-y-3 rounded-2xl border border-border bg-panel p-5">
              <div className="text-sm font-semibold text-fg">
                {t('admin.access.policy.regAndSessionTitle')}
              </div>

              <div className="divide-y divide-border rounded-xl border border-border bg-bg px-3.5 text-xs">
                <div className="flex items-center justify-between py-2.5">
                  <span className="text-fg-2">{t('admin.access.policy.allowEmailReg')}</span>
                  <Switch
                    checked={allowEmailReg}
                    disabled={!canWriteSettings}
                    onCheckedChange={setAllowEmailReg}
                  />
                </div>
                <div className="flex items-center justify-between py-2.5">
                  <span className="text-fg-2">{t('admin.access.policy.allowPhoneReg')}</span>
                  <Switch
                    checked={allowPhoneReg}
                    disabled={!canWriteSettings}
                    onCheckedChange={setAllowPhoneReg}
                  />
                </div>
                <div className="flex items-center justify-between py-2.5">
                  <span className="text-fg-2">{t('admin.access.policy.requireEmailVerify')}</span>
                  <Switch
                    checked={requireEmailVerify}
                    disabled={!canWriteSettings}
                    onCheckedChange={setRequireEmailVerify}
                  />
                </div>
                <div className="flex items-center justify-between py-2.5">
                  <span className="text-fg-2">{t('admin.access.policy.enableLoginAudit')}</span>
                  <Switch
                    checked={enableLoginAudit}
                    disabled={!canWriteSettings}
                    onCheckedChange={setEnableLoginAudit}
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3 pt-1">
                <div className="space-y-1">
                  <label className="text-xs font-medium text-fg-2">
                    {t('admin.access.policy.idleTimeout')}
                  </label>
                  <Input
                    type="number"
                    min={5}
                    disabled={!canWriteSettings}
                    value={idleTimeout}
                    onChange={(e) => setIdleTimeout(e.target.value)}
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-medium text-fg-2">
                    {t('admin.access.policy.maxLifetime')}
                  </label>
                  <Input
                    type="number"
                    min={15}
                    disabled={!canWriteSettings}
                    value={maxLifetime}
                    onChange={(e) => setMaxLifetime(e.target.value)}
                  />
                </div>
              </div>
            </div>

            {/* MFA & OTP */}
            <div className="space-y-3 rounded-2xl border border-border bg-panel p-5">
              <div className="text-sm font-semibold text-fg">
                {t('admin.access.policy.mfaAndOtpTitle')}
              </div>

              <div className="space-y-1">
                <label className="text-xs font-medium text-fg-2">
                  {t('admin.access.policy.mfaPolicyLabel')}
                </label>
                <Select
                  disabled={!canWriteSettings}
                  value={mfaPolicy}
                  onValueChange={(v) => setMfaPolicy(v as MfaPolicyType)}
                >
                  <SelectTrigger className="w-full text-xs">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {MFA_POLICY_OPTIONS.map((opt) => (
                      <SelectItem key={opt.value} value={opt.value}>
                        {t(`admin.access.policy.${opt.labelKey}`)}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-medium text-fg-2">
                  {t('admin.access.policy.mfaMethodsLabel')}
                </label>
                <div className="flex flex-wrap gap-2">
                  {MFA_METHOD_OPTIONS.map((method) => {
                    const active = allowedMfaMethods.includes(method);
                    return (
                      <button
                        key={method}
                        type="button"
                        disabled={!canWriteSettings}
                        onClick={() => toggleMfaMethod(method)}
                        className={cn(
                          'rounded-lg border px-3 py-1.5 font-mono text-xs transition-colors',
                          active
                            ? 'border-primary bg-accent-soft font-semibold text-fg'
                            : 'border-border bg-bg text-muted hover:border-border-strong',
                        )}
                      >
                        {method}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3 pt-1">
                <div className="space-y-1">
                  <label className="text-xs font-medium text-fg-2">
                    {t('admin.access.policy.otpCooldown')}
                  </label>
                  <Input
                    type="number"
                    min={10}
                    disabled={!canWriteSettings}
                    value={otpCooldown}
                    onChange={(e) => setOtpCooldown(e.target.value)}
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-medium text-fg-2">
                    {t('admin.access.policy.otpMaxAttempts')}
                  </label>
                  <Input
                    type="number"
                    min={1}
                    disabled={!canWriteSettings}
                    value={otpMaxAttempts}
                    onChange={(e) => setOtpMaxAttempts(e.target.value)}
                  />
                </div>
              </div>

              {canWriteSettings && (
                <div className="flex justify-end pt-3">
                  <Button type="submit" variant="default" disabled={saving}>
                    {t('admin.access.common.save')}
                  </Button>
                </div>
              )}
            </div>
          </div>
        </form>
      )}

      {/* Recent Login History */}
      <div className="overflow-hidden rounded-2xl border border-border bg-panel">
        <div className="flex items-center gap-2 border-b border-border px-4 py-3 text-sm font-semibold text-fg">
          <History className="size-4 text-primary" />
          <span>{t('admin.access.policy.loginHistoryTitle')}</span>
        </div>

        <div className="overflow-x-auto">
          <Table className="w-full border-collapse text-left text-xs">
            <TableHeader>
              <TableRow className="border-b border-border bg-bg text-muted">
                <TableHead className="px-3 py-2.5">{t('admin.access.policy.colIdentifier')}</TableHead>
                <TableHead className="px-3 py-2.5">{t('admin.access.policy.colEvent')}</TableHead>
                <TableHead className="px-3 py-2.5">{t('admin.access.policy.colStatus')}</TableHead>
                <TableHead className="px-3 py-2.5">{t('admin.access.policy.colIp')}</TableHead>
                <TableHead className="px-3 py-2.5">{t('admin.access.policy.colTime')}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody className="divide-y divide-border">
              {historyRows.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={5} className="py-10 text-center text-xs text-muted">
                    {t('admin.access.common.empty')}
                  </TableCell>
                </TableRow>
              ) : (
                historyRows.map((item) => (
                  <TableRow key={item.id} className="hover:bg-panel-2">
                    <TableCell className="px-3 py-2.5 font-medium text-fg">
                      {item.identifier || `#${item.userId ?? '-'}`}
                    </TableCell>
                    <TableCell className="px-3 py-2.5 font-mono text-2xs text-fg-2">
                      {item.eventTypeName}
                    </TableCell>
                    <TableCell className="px-3 py-2.5">
                      <AccessStatusPill statusName={item.statusName} />
                    </TableCell>
                    <TableCell className="px-3 py-2.5 text-2xs text-muted">
                      {`${item.ipAddress ?? '-'} · ${item.deviceName ?? '-'}`}
                    </TableCell>
                    <TableCell className="px-3 py-2.5 whitespace-nowrap text-muted">
                      <RelativeTime value={item.createdAt} />
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </div>
      </div>
    </div>
  );
};

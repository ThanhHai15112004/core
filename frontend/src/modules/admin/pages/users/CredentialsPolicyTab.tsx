import React, { useEffect, useState } from 'react';
import { KeyRound, Lock, ShieldCheck, Sparkles } from 'lucide-react';
import { toast } from 'sonner';
import { useAppMutation, useLiveQuery } from '@core/data';
import { useLocale } from '@core/i18n/index';
import { cn } from '@core/lib/cn';
import { Button, Hint, Input, Switch } from '@core/ui/primitives';
import type { MfaMethodType, MfaPolicyType } from '../../../auth/types/auth.types';
import { useAdminAuth } from '../../context/admin-auth-context';
import {
  type DbEncryptionAlgorithm,
  type PasswordHashAlgorithm,
  type SecuritySettingsView,
  adminUsersApi,
} from '../../services/admin-users.api';

const ALL_MFA_METHODS: readonly MfaMethodType[] = ['TOTP', 'EMAIL_OTP', 'SMS_OTP', 'RECOVERY_CODE'];

export const CredentialsPolicyTab: React.FC = () => {
  const { t } = useLocale();
  const { hasPermission, isSuperAdmin } = useAdminAuth();
  const canEdit =
    isSuperAdmin || hasPermission('auth.settings.write') || hasPermission('settings.manage');

  const { data: settings, refetch } = useLiveQuery(
    ['admin', 'credentials', 'security-settings'],
    adminUsersApi.getSecuritySettings,
    { tier: 'static' },
  );

  const [draft, setDraft] = useState<SecuritySettingsView | null>(null);
  const [dirty, setDirty] = useState(false);

  // Change own password form
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');

  useEffect(() => {
    if (settings) {
      setDraft(settings);
      setDirty(false);
    }
  }, [settings]);

  const patchDraft = <K extends keyof SecuritySettingsView>(
    key: K,
    value: SecuritySettingsView[K],
  ) => {
    setDraft((prev) => (prev ? { ...prev, [key]: value } : prev));
    setDirty(true);
  };

  const toggleMfaMethod = (method: MfaMethodType) => {
    if (!draft) return;
    const exists = draft.allowedMfaMethods.includes(method);
    const next = exists
      ? draft.allowedMfaMethods.filter((m) => m !== method)
      : [...draft.allowedMfaMethods, method];
    if (next.length === 0) return;
    patchDraft('allowedMfaMethods', next);
  };

  const { mutate: savePolicy, isPending: saving } = useAppMutation({
    mutationFn: () => {
      if (!draft) throw new Error('Missing draft');
      return adminUsersApi.updateSecuritySettings({
        passwordHashAlgorithm: draft.passwordHashAlgorithm,
        dbEncryptionAlgorithm: draft.dbEncryptionAlgorithm,
        encryptFieldsAtRest: draft.encryptFieldsAtRest,
        mfaPolicy: draft.mfaPolicy,
        allowedMfaMethods: [...draft.allowedMfaMethods],
        maxFailedLoginAttempts: draft.maxFailedLoginAttempts,
        lockoutDurationMinutes: draft.lockoutDurationMinutes,
        passwordMinLength: draft.passwordMinLength,
        requireUppercase: draft.requireUppercase,
        requireNumbers: draft.requireNumbers,
        requireSpecialChars: draft.requireSpecialChars,
        disallowUserInfoInPassword: draft.disallowUserInfoInPassword,
        preventPasswordReuse: draft.preventPasswordReuse,
        passwordHistoryLimit: draft.passwordHistoryLimit,
        revokeSessionsOnPasswordChange: draft.revokeSessionsOnPasswordChange,
      });
    },
    success: false,
    onSuccess: (updated) => {
      setDraft(updated);
      setDirty(false);
      toast.success(t('admin.users.credentials.savedPolicy'));
      void refetch();
    },
  });

  const { mutate: suggestPwd, isPending: suggesting } = useAppMutation({
    mutationFn: () => adminUsersApi.suggestPassword(1, 16),
    success: false,
    onSuccess: (res) => {
      setNewPassword(res.suggestedPassword || res.password);
    },
  });

  const { mutate: changePassword, isPending: changingPwd } = useAppMutation({
    mutationFn: () =>
      adminUsersApi.changeMyPassword({
        currentPassword,
        newPassword,
      }),
    success: false,
    onSuccess: () => {
      setCurrentPassword('');
      setNewPassword('');
      toast.success(t('admin.users.credentials.changedPassword'));
    },
  });

  return (
    <div className="space-y-4">
      {!canEdit && (
        <div className="rounded-xl border border-border bg-panel px-4 py-2.5 text-xs text-muted">
          {t('admin.users.credentials.readOnlyHint')}
        </div>
      )}

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        {/* Password Policy */}
        <div className="space-y-4 rounded-bento border border-border bg-panel p-5 shadow-sm lg:col-span-6">
          <div className="flex items-center gap-2 text-sm font-semibold text-fg">
            <KeyRound className="size-4 text-muted" />
            <span>{t('admin.users.credentials.passwordPolicyTitle')}</span>
          </div>

          {draft && (
            <div className="space-y-3 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="text-muted">{t('admin.users.credentials.minLength')}</label>
                  <Input
                    type="number"
                    min={6}
                    max={64}
                    disabled={!canEdit}
                    value={draft.passwordMinLength}
                    onChange={(e) => patchDraft('passwordMinLength', Number(e.target.value))}
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-muted">{t('admin.users.credentials.historyLimit')}</label>
                  <Input
                    type="number"
                    min={1}
                    max={20}
                    disabled={!canEdit}
                    value={draft.passwordHistoryLimit}
                    onChange={(e) => patchDraft('passwordHistoryLimit', Number(e.target.value))}
                  />
                </div>
              </div>

              <div className="space-y-1">
                <label className="text-muted">{t('admin.users.credentials.hashAlgorithm')}</label>
                <select
                  disabled={!canEdit}
                  value={draft.passwordHashAlgorithm}
                  onChange={(e) =>
                    patchDraft('passwordHashAlgorithm', e.target.value as PasswordHashAlgorithm)
                  }
                  className="h-9 w-full rounded-lg border border-border-strong bg-panel-2 px-3 text-xs text-fg outline-none"
                >
                  {draft.availablePasswordHashAlgorithms.map((alg) => (
                    <option key={alg} value={alg}>
                      {alg}
                    </option>
                  ))}
                </select>
              </div>

              <div className="divide-y divide-border rounded-xl border border-border bg-bg px-3.5">
                {(
                  [
                    ['requireUppercase', 'requireUppercase'],
                    ['requireNumbers', 'requireNumbers'],
                    ['requireSpecialChars', 'requireSpecial'],
                    ['disallowUserInfoInPassword', 'disallowUserInfo'],
                    ['preventPasswordReuse', 'preventReuse'],
                    ['revokeSessionsOnPasswordChange', 'revokeOnChange'],
                  ] as const
                ).map(([field, labelKey]) => (
                  <div key={field} className="flex items-center justify-between py-2.5">
                    <span className="text-fg-2">{t(`admin.users.credentials.${labelKey}`)}</span>
                    <Switch
                      disabled={!canEdit}
                      checked={Boolean(draft[field])}
                      onCheckedChange={(v) => patchDraft(field, v)}
                    />
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Security & Lockout Policy */}
        <div className="space-y-4 rounded-bento border border-border bg-panel p-5 shadow-sm lg:col-span-6">
          <div className="flex items-center gap-2 text-sm font-semibold text-fg">
            <ShieldCheck className="size-4 text-muted" />
            <span>{t('admin.users.credentials.securityPolicyTitle')}</span>
          </div>

          {draft && (
            <div className="space-y-3 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="text-muted">
                    {t('admin.users.credentials.maxFailedAttempts')}
                  </label>
                  <Input
                    type="number"
                    min={3}
                    max={20}
                    disabled={!canEdit}
                    value={draft.maxFailedLoginAttempts}
                    onChange={(e) => patchDraft('maxFailedLoginAttempts', Number(e.target.value))}
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-muted">
                    {t('admin.users.credentials.lockoutMinutes')}
                  </label>
                  <Input
                    type="number"
                    min={1}
                    max={1440}
                    disabled={!canEdit}
                    value={draft.lockoutDurationMinutes}
                    onChange={(e) => patchDraft('lockoutDurationMinutes', Number(e.target.value))}
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="space-y-1">
                  <label className="text-muted">{t('admin.users.credentials.mfaPolicy')}</label>
                  <select
                    disabled={!canEdit}
                    value={draft.mfaPolicy}
                    onChange={(e) => patchDraft('mfaPolicy', e.target.value as MfaPolicyType)}
                    className="h-9 w-full rounded-lg border border-border-strong bg-panel-2 px-3 text-xs text-fg outline-none"
                  >
                    {(['OPTIONAL', 'REQUIRED_FOR_ADMINS', 'REQUIRED_FOR_ALL'] as const).map((p) => (
                      <option key={p} value={p}>
                        {t(`admin.users.credentials.mfaPolicies.${p}`)}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1">
                  <label className="text-muted">
                    {t('admin.users.credentials.dbEncryptionAlg')}
                  </label>
                  <select
                    disabled={!canEdit}
                    value={draft.dbEncryptionAlgorithm}
                    onChange={(e) =>
                      patchDraft('dbEncryptionAlgorithm', e.target.value as DbEncryptionAlgorithm)
                    }
                    className="h-9 w-full rounded-lg border border-border-strong bg-panel-2 px-3 text-xs text-fg outline-none"
                  >
                    {draft.availableDbEncryptionAlgorithms.map((alg) => (
                      <option key={alg} value={alg}>
                        {alg}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="space-y-1.5">
                <span className="block text-muted">
                  {t('admin.users.credentials.allowedMfaMethods')}
                </span>
                <div className="flex flex-wrap gap-1.5">
                  {ALL_MFA_METHODS.map((method) => {
                    const active = draft.allowedMfaMethods.includes(method);
                    return (
                      <button
                        key={method}
                        type="button"
                        disabled={!canEdit}
                        onClick={() => toggleMfaMethod(method)}
                        className={cn(
                          'rounded-md border px-2.5 py-1 font-mono text-2xs font-medium transition-colors',
                          active
                            ? 'border-primary bg-primary text-primary-fg'
                            : 'border-border bg-bg text-muted hover:text-fg',
                        )}
                      >
                        {method}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="flex items-center justify-between rounded-xl border border-border bg-bg px-3.5 py-2.5">
                <span className="text-fg-2">{t('admin.users.credentials.encryptFields')}</span>
                <Switch
                  disabled={!canEdit}
                  checked={draft.encryptFieldsAtRest}
                  onCheckedChange={(v) => patchDraft('encryptFieldsAtRest', v)}
                />
              </div>
            </div>
          )}

          {canEdit && dirty && settings && (
            <div className="flex items-center justify-end gap-2 border-t border-border pt-3">
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  setDraft(settings);
                  setDirty(false);
                }}
              >
                {t('admin.users.actions.reset')}
              </Button>
              <Button
                variant="primary"
                size="sm"
                disabled={saving}
                onClick={() => savePolicy(undefined)}
              >
                {t('admin.users.actions.save')}
              </Button>
            </div>
          )}
        </div>
      </div>

      {/* Change Current User Password */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          changePassword(undefined);
        }}
        className="space-y-3 rounded-bento border border-border bg-panel p-5 shadow-sm"
      >
        <div className="flex items-center gap-2 text-sm font-semibold text-fg">
          <Lock className="size-4 text-muted" />
          <span>{t('admin.users.credentials.changeMyPasswordTitle')}</span>
        </div>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <Input
            type="password"
            required
            value={currentPassword}
            onChange={(e) => setCurrentPassword(e.target.value)}
            placeholder={t('admin.users.credentials.currentPassword')}
          />
          <div className="flex items-center gap-1.5">
            <Input
              type="text"
              required
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              placeholder={t('admin.users.credentials.newPassword')}
              className="font-mono"
            />
            <Hint content={t('admin.users.actions.suggestPassword')}>
              <Button
                type="button"
                variant="outline"
                size="icon"
                disabled={suggesting}
                onClick={() => suggestPwd(undefined)}
                aria-label={t('admin.users.actions.suggestPassword')}
              >
                <Sparkles className={cn(suggesting && 'animate-spin')} />
              </Button>
            </Hint>
          </div>
          <Button type="submit" variant="primary" disabled={changingPwd}>
            {t('admin.users.credentials.confirmChange')}
          </Button>
        </div>
      </form>
    </div>
  );
};

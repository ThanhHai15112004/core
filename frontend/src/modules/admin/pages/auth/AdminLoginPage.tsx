import React, { useState } from 'react';
import { ArrowLeft, Eye, EyeOff, KeyRound, LayoutGrid, Loader2, ShieldCheck } from 'lucide-react';
import { useLocale } from '@core/i18n/index';
import { Link, useNavigate } from '@core/router';
import { AccentPicker, LocaleToggle, ThemeToggle } from '@core/ui/layout';
import { Button, Input } from '@core/ui/primitives';
import type { MfaMethodType } from '../../../auth/types/auth.types';
import { frontendConfig } from '../../../../config/index';
import { ROUTES } from '../../../../routes/index';
import { ADMIN_BASE_PATH } from '../../constants/admin.constants';
import { useAdminAuth, type AdminMfaChallenge } from '../../context/admin-auth-context';

export const AdminLoginPage: React.FC<{ redirectTo?: string }> = ({ redirectTo }) => {
  const { t } = useLocale();
  const navigate = useNavigate();
  const { login, verifyMfa } = useAdminAuth();

  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [mfaChallenge, setMfaChallenge] = useState<AdminMfaChallenge | null>(null);
  const [mfaMethod, setMfaMethod] = useState<MfaMethodType>('TOTP');
  const [mfaCode, setMfaCode] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const destination = redirectTo || ADMIN_BASE_PATH;

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSubmitting(true);
    try {
      const outcome = await login(identifier, password);
      if (outcome.status === 'authenticated') {
        navigate(destination, { replace: true });
      } else {
        setMfaChallenge(outcome.challenge);
        setMfaMethod(outcome.challenge.availableMethods[0] ?? 'TOTP');
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : t('admin.auth.invalidCredentials'));
    } finally {
      setSubmitting(false);
    }
  };

  const handleVerifyMfa = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!mfaChallenge) return;
    setErrorMsg(null);
    setSubmitting(true);
    try {
      await verifyMfa(mfaChallenge.mfaChallengeToken, mfaMethod, mfaCode);
      navigate(destination, { replace: true });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : t('admin.auth.invalidCredentials'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="relative flex min-h-screen flex-col items-center justify-center bg-bg px-4 py-8 text-fg">
      <div className="fixed top-4 right-4 flex items-center gap-1.5">
        <AccentPicker />
        <LocaleToggle />
        <ThemeToggle />
      </div>

      <div className="w-full max-w-sm rounded-bento border border-border bg-panel p-6 shadow-md">
        <div className="mb-6 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <span className="flex size-9 items-center justify-center rounded-xl bg-primary text-primary-fg">
              {mfaChallenge ? <ShieldCheck className="size-4" /> : <LayoutGrid className="size-4" />}
            </span>
            <div>
              <h1 className="text-base font-semibold tracking-tight text-fg">
                {mfaChallenge ? t('admin.auth.mfaTitle') : t('admin.auth.title')}
              </h1>
              <p className="text-xs text-muted">{t('admin.auth.subtitle')}</p>
            </div>
          </div>
        </div>

        {errorMsg && (
          <div className="mb-4 rounded-lg border border-crit-border bg-crit-bg px-3 py-2 text-xs text-crit-fg">
            {errorMsg}
          </div>
        )}

        {!mfaChallenge ? (
          <form onSubmit={(e) => void handleLogin(e)} className="space-y-4">
            <div className="space-y-1.5">
              <label htmlFor="admin-identifier" className="block text-xs font-medium text-fg-2">
                {t('admin.auth.identifier')}
              </label>
              <Input
                id="admin-identifier"
                type="text"
                required
                autoComplete="username"
                value={identifier}
                onChange={(e) => setIdentifier(e.target.value)}
                placeholder={t('admin.auth.identifierPlaceholder')}
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="admin-password" className="block text-xs font-medium text-fg-2">
                {t('admin.auth.password')}
              </label>
              <div className="relative">
                <Input
                  id="admin-password"
                  type={showPassword ? 'text' : 'password'}
                  required
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder={t('admin.auth.passwordPlaceholder')}
                  className="pr-9"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  className="absolute inset-y-0 right-2.5 flex items-center text-muted hover:text-fg"
                  aria-label={t('admin.auth.password')}
                >
                  {showPassword ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                </button>
              </div>
            </div>

            <Button type="submit" variant="primary" className="w-full" disabled={submitting}>
              {submitting && <Loader2 className="size-4 animate-spin" />}
              <span>{submitting ? t('admin.auth.signingIn') : t('admin.auth.signIn')}</span>
            </Button>
          </form>
        ) : (
          <form onSubmit={(e) => void handleVerifyMfa(e)} className="space-y-4">
            <div className="space-y-1.5">
              <label htmlFor="admin-mfa-code" className="block text-xs font-medium text-fg-2">
                {t('admin.auth.mfaCode')}
              </label>
              <Input
                id="admin-mfa-code"
                type="text"
                inputMode="numeric"
                required
                value={mfaCode}
                onChange={(e) => setMfaCode(e.target.value)}
                placeholder={t('admin.auth.mfaPlaceholder')}
                className="font-mono tracking-widest"
              />
            </div>

            <div className="flex items-center gap-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => {
                  setMfaChallenge(null);
                  setMfaCode('');
                  setErrorMsg(null);
                }}
              >
                <ArrowLeft className="size-3.5" />
                <span>{t('admin.auth.backToLogin')}</span>
              </Button>
              <Button type="submit" variant="primary" className="flex-1" disabled={submitting}>
                <KeyRound className="size-3.5" />
                <span>{t('admin.auth.verifyMfa')}</span>
              </Button>
            </div>
          </form>
        )}

        {frontendConfig.enableMonitoring && (
          <div className="mt-5 border-t border-border pt-3.5 text-center">
            <Link
              to={ROUTES.MONITORING}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-muted hover:text-fg"
            >
              <ArrowLeft className="size-3.5" />
              <span>{t('admin.auth.openMonitoring')}</span>
            </Link>
          </div>
        )}
      </div>
    </div>
  );
};

import React, { useEffect, useState } from 'react';
import {
  Activity,
  AlertCircle,
  ArrowLeft,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  Lock,
  ShieldCheck,
} from 'lucide-react';
import { useLocale } from '@core/i18n/index';
import { ApiError } from '@core/services/api';
import { LocaleToggle, ThemeToggle } from '@core/ui/layout';
import { Badge, Button, Input } from '@core/ui/primitives';
import { useMonitoringAuth } from '../../context/monitoring-auth-context';
import type { MonitoringMfaChallenge, MonitoringMfaMethod } from '../../types/monitoring-auth.types';

export const MonitoringLoginPage: React.FC = () => {
  const { t } = useLocale();
  const { login, verifyMfa } = useMonitoringAuth();

  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  const [mfaChallenge, setMfaChallenge] = useState<MonitoringMfaChallenge | null>(null);
  const [mfaMethod, setMfaMethod] = useState<MonitoringMfaMethod>('TOTP');
  const [mfaCode, setMfaCode] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    document.title = `${t('mon.brand.title')} · ${t('mon.auth.subtitle')}`;
  }, [t]);

  const mfaMethodLabel = (method: MonitoringMfaMethod) => {
    const key = `mon.auth.mfaMethods.${method}`;
    const resolved = t(key);
    return resolved === key ? method : resolved;
  };

  const handleCredentialsSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (submitting) return;

    const trimmedId = identifier.trim();
    if (!trimmedId || !password) {
      setErrorMessage(t('mon.auth.error.requiredFields'));
      return;
    }

    setSubmitting(true);
    setErrorMessage(null);
    try {
      const outcome = await login(trimmedId, password);
      if (outcome.status === 'mfa_required') {
        setMfaChallenge(outcome.challenge);
        setMfaMethod(outcome.challenge.availableMethods[0] ?? 'TOTP');
        setMfaCode('');
      } else if (outcome.status === 'forbidden') {
        setErrorMessage(t('mon.auth.error.superAdminRequired'));
      }
    } catch (err) {
      const msg =
        err instanceof ApiError && err.message ? err.message : t('mon.auth.error.invalidCredentials');
      setErrorMessage(msg);
    } finally {
      setSubmitting(false);
    }
  };

  const handleMfaSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (submitting || !mfaChallenge) return;

    const trimmedCode = mfaCode.trim();
    if (!trimmedCode) {
      setErrorMessage(t('mon.auth.error.mfaCodeRequired'));
      return;
    }

    setSubmitting(true);
    setErrorMessage(null);
    try {
      const outcome = await verifyMfa({
        mfaChallengeToken: mfaChallenge.mfaChallengeToken,
        method: mfaMethod,
        code: trimmedCode,
      });
      if (outcome.status === 'forbidden') {
        setMfaChallenge(null);
        setMfaCode('');
        setErrorMessage(t('mon.auth.error.superAdminRequired'));
      }
    } catch (err) {
      const msg =
        err instanceof ApiError && err.message ? err.message : t('mon.auth.error.invalidCredentials');
      setErrorMessage(msg);
    } finally {
      setSubmitting(false);
    }
  };

  const handleBackFromMfa = () => {
    setMfaChallenge(null);
    setMfaCode('');
    setErrorMessage(null);
  };

  return (
    <div className="relative flex min-h-screen flex-col items-center justify-center bg-bg px-4 py-10 text-fg">
      <div className="absolute right-4 top-4 flex items-center gap-1">
        <LocaleToggle />
        <ThemeToggle />
      </div>

      <div className="w-full max-w-sm rounded-xl border border-border bg-panel p-7 shadow-md">
        <div className="mb-6 flex flex-col gap-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-primary text-primary-fg shadow-sm">
                <Activity className="size-5" />
              </span>
              <div className="min-w-0">
                <h1 className="text-base font-semibold text-fg">{t('mon.brand.title')}</h1>
                <p className="text-xs text-muted">{t('mon.auth.subtitle')}</p>
              </div>
            </div>
            <Badge tone="info" variant="soft" size="xs" className="shrink-0 font-mono">
              <ShieldCheck className="size-3" />
              <span>{t('mon.auth.roleBadge')}</span>
            </Badge>
          </div>
        </div>

        {errorMessage && (
          <div
            role="alert"
            className="mb-4 flex items-start gap-2 rounded-md border border-crit-border bg-crit-bg px-3 py-2.5 text-xs text-crit-fg"
          >
            <AlertCircle className="mt-0.5 size-4 shrink-0" />
            <span className="min-w-0 flex-1">{errorMessage}</span>
          </div>
        )}

        {!mfaChallenge ? (
          <form onSubmit={handleCredentialsSubmit} className="flex flex-col gap-4" noValidate>
            <div className="flex flex-col gap-1.5">
              <label htmlFor="mon-identifier" className="text-xs font-medium text-fg-2">
                {t('mon.auth.identifierLabel')}
              </label>
              <Input
                id="mon-identifier"
                name="identifier"
                type="text"
                autoComplete="username"
                autoFocus
                value={identifier}
                onChange={(e) => setIdentifier(e.target.value)}
                placeholder={t('mon.auth.identifierPlaceholder')}
                disabled={submitting}
              />
            </div>

            <div className="flex flex-col gap-1.5">
              <label htmlFor="mon-password" className="text-xs font-medium text-fg-2">
                {t('mon.auth.passwordLabel')}
              </label>
              <div className="relative">
                <Input
                  id="mon-password"
                  name="password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder={t('mon.auth.passwordPlaceholder')}
                  disabled={submitting}
                  className="pr-9"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? t('mon.auth.hidePassword') : t('mon.auth.showPassword')}
                  className="absolute inset-y-0 right-0 flex w-8 items-center justify-center text-muted hover:text-fg"
                >
                  {showPassword ? <EyeOff className="size-3.5" /> : <Eye className="size-3.5" />}
                </button>
              </div>
            </div>

            <Button type="submit" variant="primary" size="md" className="mt-1 w-full" disabled={submitting}>
              {submitting ? <Loader2 className="animate-spin" /> : <Lock />}
              <span>{submitting ? t('mon.auth.submitting') : t('mon.auth.submit')}</span>
            </Button>
          </form>
        ) : (
          <form onSubmit={handleMfaSubmit} className="flex flex-col gap-4" noValidate>
            <div className="rounded-md border border-border bg-panel-2 px-3 py-2.5 text-xs">
              <div className="flex items-center gap-1.5 font-medium text-fg">
                <KeyRound className="size-3.5 text-primary-hover" />
                <span>{t('mon.auth.mfaTitle')}</span>
              </div>
              <p className="mt-1 text-muted">{t('mon.auth.mfaDesc')}</p>
              {mfaChallenge.maskedEmail && (
                <p className="mt-1 font-mono text-fg-2">
                  {t('mon.auth.mfaTargetEmail', { target: mfaChallenge.maskedEmail })}
                </p>
              )}
              {mfaChallenge.maskedPhone && (
                <p className="mt-1 font-mono text-fg-2">
                  {t('mon.auth.mfaTargetPhone', { target: mfaChallenge.maskedPhone })}
                </p>
              )}
              {mfaChallenge.devOtpCode && (
                <p className="mt-1 font-mono text-info-fg">
                  {t('mon.auth.mfaDevCode', { code: mfaChallenge.devOtpCode })}
                </p>
              )}
            </div>

            {mfaChallenge.availableMethods.length > 1 && (
              <div className="flex flex-col gap-1.5">
                <span className="text-xs font-medium text-fg-2">{t('mon.auth.mfaMethodLabel')}</span>
                <div className="flex flex-wrap gap-1.5">
                  {mfaChallenge.availableMethods.map((method) => (
                    <Button
                      key={method}
                      type="button"
                      size="xs"
                      variant={mfaMethod === method ? 'primary' : 'outline'}
                      onClick={() => setMfaMethod(method)}
                    >
                      {mfaMethodLabel(method)}
                    </Button>
                  ))}
                </div>
              </div>
            )}

            <div className="flex flex-col gap-1.5">
              <label htmlFor="mon-mfa-code" className="text-xs font-medium text-fg-2">
                {t('mon.auth.mfaCodeLabel')}
              </label>
              <Input
                id="mon-mfa-code"
                name="mfaCode"
                type="text"
                autoFocus
                value={mfaCode}
                onChange={(e) => setMfaCode(e.target.value)}
                placeholder={t('mon.auth.mfaCodePlaceholder')}
                disabled={submitting}
                className="font-mono"
              />
            </div>

            <div className="flex items-center gap-2">
              <Button type="button" variant="outline" size="md" onClick={handleBackFromMfa} disabled={submitting}>
                <ArrowLeft />
                <span>{t('mon.auth.mfaBack')}</span>
              </Button>
              <Button type="submit" variant="primary" size="md" className="flex-1" disabled={submitting}>
                {submitting ? <Loader2 className="animate-spin" /> : <ShieldCheck />}
                <span>{t('mon.auth.mfaVerify')}</span>
              </Button>
            </div>
          </form>
        )}

        <p className="mt-5 border-t border-border pt-3 text-2xs leading-relaxed text-faint">
          {t('mon.auth.superAdminNotice')}
        </p>
      </div>
    </div>
  );
};

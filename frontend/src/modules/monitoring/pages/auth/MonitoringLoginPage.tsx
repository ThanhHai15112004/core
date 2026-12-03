import React, { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  Activity,
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  BellRing,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  Lock,
  Server,
  ShieldCheck,
  Terminal,
  User,
} from 'lucide-react';
import { useLocale } from '@core/i18n/index';
import { NO_VALUE, formatDuration, formatUptime } from '@core/lib/format';
import { ApiError } from '@core/services/api';
import { cn } from '@core/lib/cn';
import { TONE_CLASS, type Tone } from '@core/theme';
import { StatusDot } from '@core/ui/blocks';
import { LocaleToggle, ThemeToggle } from '@core/ui/layout';
import { Badge, Button, Input } from '@core/ui/primitives';
import { useMonitoringAuth } from '../../context/monitoring-auth-context';
import { monitoringApi } from '../../services/monitoring.api';
import type { MonitoringMfaChallenge, MonitoringMfaMethod } from '../../types/monitoring-auth.types';

const CAPABILITIES = [
  {
    id: 'observability',
    icon: Terminal,
    titleKey: 'mon.auth.capabilities.observabilityTitle',
    descKey: 'mon.auth.capabilities.observabilityDesc',
  },
  {
    id: 'incidents',
    icon: BellRing,
    titleKey: 'mon.auth.capabilities.incidentsTitle',
    descKey: 'mon.auth.capabilities.incidentsDesc',
  },
  {
    id: 'infra',
    icon: Server,
    titleKey: 'mon.auth.capabilities.infraTitle',
    descKey: 'mon.auth.capabilities.infraDesc',
  },
] as const;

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

  const healthQuery = useQuery({
    queryKey: ['monitoring', 'login-health'],
    queryFn: monitoringApi.pingHealth,
    retry: 0,
    staleTime: 30_000,
    refetchOnWindowFocus: false,
  });

  useEffect(() => {
    document.title = `${t('mon.brand.title')} · ${t('mon.auth.subtitle')}`;
  }, [t]);

  const gatewayTone: Tone = healthQuery.isPending
    ? 'unknown'
    : healthQuery.isError || healthQuery.data?.result.status === 'down'
      ? 'crit'
      : healthQuery.data?.result.status === 'degraded'
        ? 'warn'
        : 'ok';

  const gatewayStatusLabel = healthQuery.isPending
    ? t('mon.auth.gatewayChecking')
    : gatewayTone === 'crit'
      ? t('mon.auth.gatewayOffline')
      : gatewayTone === 'warn'
        ? t('mon.auth.gatewayDegraded')
        : t('mon.auth.gatewayOnline');

  const gatewayUptimeText = healthQuery.data ? formatUptime(healthQuery.data.result.uptime) : NO_VALUE;
  const gatewayLatencyText = healthQuery.data ? formatDuration(healthQuery.data.latencyMs) : NO_VALUE;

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
    <div className="grid min-h-screen grid-cols-1 bg-bg text-fg lg:grid-cols-12">
      {/* Bảng giới thiệu & trạng thái Gateway thực bên trái (màn hình desktop) */}
      <aside className="hidden border-r border-sidebar-border bg-sidebar p-10 text-sidebar-fg lg:col-span-6 lg:flex lg:flex-col lg:justify-between xl:col-span-7 xl:p-14">
        <div className="flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-primary text-primary-fg shadow-sm">
              <Activity className="size-5" />
            </span>
            <div className="min-w-0">
              <div className="text-base font-semibold tracking-tight text-sidebar-fg">
                {t('mon.brand.title')}
              </div>
              <div className="text-xs text-sidebar-muted">{t('mon.auth.subtitle')}</div>
            </div>
          </div>
          <Badge tone="info" variant="soft" size="xs" className="shrink-0 font-mono">
            <ShieldCheck className="size-3" />
            <span>{t('mon.auth.roleBadge')}</span>
          </Badge>
        </div>

        <div className="my-auto max-w-lg py-10">
          <h2 className="text-2xl font-semibold tracking-tight text-sidebar-fg xl:text-3xl">
            {t('mon.auth.heroTitle')}
          </h2>
          <p className="mt-3 text-sm leading-relaxed text-sidebar-muted">
            {t('mon.auth.heroDesc')}
          </p>

          <div className="mt-8 flex flex-col gap-3">
            {CAPABILITIES.map((cap) => {
              const Icon = cap.icon;
              return (
                <div
                  key={cap.id}
                  className="flex items-start gap-3.5 rounded-xl border border-sidebar-border bg-sidebar-surface p-4"
                >
                  <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-primary-subtle text-primary-hover">
                    <Icon className="size-4" />
                  </span>
                  <div className="min-w-0">
                    <div className="text-sm font-semibold text-sidebar-fg">{t(cap.titleKey)}</div>
                    <div className="mt-0.5 text-xs leading-relaxed text-sidebar-muted">
                      {t(cap.descKey)}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <div className="flex items-center justify-between gap-4 rounded-xl border border-sidebar-border bg-sidebar-surface px-4 py-3.5">
          <div className="flex min-w-0 items-center gap-2.5">
            <StatusDot tone={gatewayTone} size="sm" pulse={gatewayTone === 'ok'} />
            <div className="min-w-0">
              <div className="text-xs font-medium text-sidebar-muted">{t('mon.auth.gatewayTitle')}</div>
              <div className="truncate text-xs font-semibold text-sidebar-fg">{gatewayStatusLabel}</div>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-5 text-xs tabular-nums">
            <div className="text-right">
              <div className="text-2xs text-sidebar-faint">{t('mon.auth.gatewayUptime')}</div>
              <div className="font-mono font-medium text-sidebar-fg">{gatewayUptimeText}</div>
            </div>
            <div className="text-right">
              <div className="text-2xs text-sidebar-faint">{t('mon.auth.gatewayPing')}</div>
              <div className={cn('font-mono font-semibold', TONE_CLASS[gatewayTone].fg)}>
                {gatewayLatencyText}
              </div>
            </div>
          </div>
        </div>
      </aside>

      {/* Vùng xác thực chính bên phải */}
      <main className="flex min-h-screen flex-col justify-between bg-bg px-5 py-6 sm:px-10 lg:col-span-6 xl:col-span-5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 lg:invisible">
            <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-primary text-primary-fg shadow-sm">
              <Activity className="size-4" />
            </span>
            <div className="min-w-0">
              <div className="text-sm font-semibold text-fg">{t('mon.brand.title')}</div>
              <div className="text-2xs text-muted">{t('mon.auth.subtitle')}</div>
            </div>
          </div>
          <div className="flex items-center gap-1">
            <LocaleToggle />
            <ThemeToggle />
          </div>
        </div>

        <div className="mx-auto flex w-full max-w-100 flex-1 flex-col justify-center py-6">
          <div>
            <h1 className="text-xl font-semibold tracking-tight text-fg">{t('mon.auth.formTitle')}</h1>
            <p className="mt-1 text-sm text-muted">{t('mon.auth.formSubtitle')}</p>
            <div className="mt-3 lg:hidden">
              <Badge tone="info" variant="soft" size="xs" className="font-mono">
                <ShieldCheck className="size-3" />
                <span>{t('mon.auth.roleBadge')}</span>
              </Badge>
            </div>
          </div>

          <div className="mt-6 rounded-2xl border border-border bg-panel p-6 shadow-md sm:p-7">
            {errorMessage && (
              <div
                role="alert"
                className="mb-4 flex items-start gap-2.5 rounded-xl border border-crit-border bg-crit-bg px-3.5 py-2.5 text-xs text-crit-fg"
              >
                <AlertCircle className="mt-0.5 size-4 shrink-0" />
                <span className="min-w-0 flex-1 leading-relaxed">{errorMessage}</span>
              </div>
            )}

            {!mfaChallenge ? (
              <form onSubmit={handleCredentialsSubmit} className="flex flex-col gap-4" noValidate>
                <div className="flex flex-col gap-1.5">
                  <label htmlFor="mon-identifier" className="text-xs font-medium text-fg-2">
                    {t('mon.auth.identifierLabel')}
                  </label>
                  <div className="relative">
                    <User className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted" />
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
                      className="h-10 pl-9"
                    />
                  </div>
                </div>

                <div className="flex flex-col gap-1.5">
                  <label htmlFor="mon-password" className="text-xs font-medium text-fg-2">
                    {t('mon.auth.passwordLabel')}
                  </label>
                  <div className="relative">
                    <Lock className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted" />
                    <Input
                      id="mon-password"
                      name="password"
                      type={showPassword ? 'text' : 'password'}
                      autoComplete="current-password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder={t('mon.auth.passwordPlaceholder')}
                      disabled={submitting}
                      className="h-10 pl-9 pr-10"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((prev) => !prev)}
                      aria-label={showPassword ? t('mon.auth.hidePassword') : t('mon.auth.showPassword')}
                      className="absolute inset-y-0 right-0 flex w-9 items-center justify-center text-muted transition-colors hover:text-fg"
                    >
                      {showPassword ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                    </button>
                  </div>
                </div>

                <Button
                  type="submit"
                  variant="primary"
                  size="md"
                  className="mt-1 h-10 w-full text-sm font-semibold"
                  disabled={submitting}
                >
                  {submitting ? <Loader2 className="animate-spin" /> : <ArrowRight />}
                  <span>{submitting ? t('mon.auth.submitting') : t('mon.auth.submit')}</span>
                </Button>
              </form>
            ) : (
              <form onSubmit={handleMfaSubmit} className="flex flex-col gap-4" noValidate>
                <div className="flex items-center justify-between gap-2">
                  <Badge tone="info" variant="soft" size="xs">
                    <KeyRound className="size-3" />
                    <span>{t('mon.auth.mfaStepBadge')}</span>
                  </Badge>
                </div>

                <div className="rounded-xl border border-border bg-panel-2 p-3.5 text-xs">
                  <div className="font-semibold text-fg">{t('mon.auth.mfaTitle')}</div>
                  <p className="mt-1 text-muted">{t('mon.auth.mfaDesc')}</p>
                  {mfaChallenge.maskedEmail && (
                    <p className="mt-1.5 font-mono text-fg-2">
                      {t('mon.auth.mfaTargetEmail', { target: mfaChallenge.maskedEmail })}
                    </p>
                  )}
                  {mfaChallenge.maskedPhone && (
                    <p className="mt-1 font-mono text-fg-2">
                      {t('mon.auth.mfaTargetPhone', { target: mfaChallenge.maskedPhone })}
                    </p>
                  )}
                  {mfaChallenge.devOtpCode && (
                    <p className="mt-1.5 font-mono text-info-fg">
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
                    className="h-11 text-center font-mono text-base tracking-widest"
                  />
                </div>

                <div className="flex items-center gap-2 pt-1">
                  <Button
                    type="button"
                    variant="outline"
                    size="md"
                    className="h-10"
                    onClick={handleBackFromMfa}
                    disabled={submitting}
                  >
                    <ArrowLeft />
                    <span>{t('mon.auth.mfaBack')}</span>
                  </Button>
                  <Button
                    type="submit"
                    variant="primary"
                    size="md"
                    className="h-10 flex-1 text-sm font-semibold"
                    disabled={submitting}
                  >
                    {submitting ? <Loader2 className="animate-spin" /> : <ShieldCheck />}
                    <span>{t('mon.auth.mfaVerify')}</span>
                  </Button>
                </div>
              </form>
            )}
          </div>

          <div className="mt-5 flex items-start gap-2.5 rounded-xl border border-border bg-panel-2 px-3.5 py-3 text-xs leading-relaxed text-muted">
            <ShieldCheck className="mt-0.5 size-4 shrink-0 text-info-fg" />
            <span>{t('mon.auth.superAdminNotice')}</span>
          </div>
        </div>

        <div className="mx-auto flex w-full max-w-100 items-center justify-between gap-3 rounded-xl border border-border bg-panel px-3.5 py-2.5 text-xs lg:hidden">
          <div className="flex min-w-0 items-center gap-2">
            <StatusDot tone={gatewayTone} size="xs" pulse={gatewayTone === 'ok'} />
            <span className="truncate font-medium text-fg-2">{gatewayStatusLabel}</span>
          </div>
          <span className={cn('shrink-0 font-mono font-semibold tabular-nums', TONE_CLASS[gatewayTone].fg)}>
            {gatewayLatencyText}
          </span>
        </div>
      </main>
    </div>
  );
};

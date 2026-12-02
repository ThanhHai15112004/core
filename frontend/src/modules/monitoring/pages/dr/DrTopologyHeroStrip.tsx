import React from 'react';
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Clock,
  Lock,
  Pencil,
  Play,
  Server,
  ShieldCheck,
  Unlock,
} from 'lucide-react';
import { useLocale } from '@core/i18n/index';
import { NO_VALUE } from '@core/lib/format';
import { cn } from '@core/lib/cn';
import { TONE_CLASS } from '@core/theme';
import { Badge, Button, Skeleton } from '@core/ui/primitives';
import { RelativeTime, StatusDot } from '@core/ui/blocks';
import type { DrOverviewView } from '../../types/dr-ops.types';
import {
  drComplianceTone,
  drHealthTone,
  drOperationalStateTone,
  formatSecondsCompact,
} from './dr-format';

interface DrTopologyHeroStripProps {
  overview: DrOverviewView | undefined;
  loading: boolean;
  onRunSync: () => void;
  onEditProfile: () => void;
}

export const DrTopologyHeroStrip: React.FC<DrTopologyHeroStripProps> = ({
  overview,
  loading,
  onRunSync,
  onEditProfile,
}) => {
  const { t } = useLocale();

  if (loading && !overview) {
    return (
      <section className="rounded-2xl border border-border bg-panel p-4 shadow-sm">
        <div className="mb-4 flex items-center justify-between gap-3">
          <Skeleton className="h-6 w-72" />
          <div className="flex gap-2">
            <Skeleton className="h-8 w-28" />
            <Skeleton className="h-8 w-28" />
          </div>
        </div>
        <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
          <Skeleton className="h-32 rounded-xl xl:col-span-7" />
          <Skeleton className="h-32 rounded-xl xl:col-span-5" />
        </div>
      </section>
    );
  }

  if (!overview) return null;

  const { profile, latestSync, latestDrill, activeSwitch } = overview;
  const isPrimaryActive = profile.activeSite === 'PRIMARY';
  const isDrActive = profile.activeSite === 'DR';

  const healthTone = drHealthTone(overview.healthStatus);
  const opTone = drOperationalStateTone(profile.operationalState);
  const rpoTone = drComplianceTone(overview.rpoStatus);
  const rtoTone = drComplianceTone(overview.rtoStatus);

  const actualRpo = latestSync?.actualRpoSeconds ?? profile.lastRpoSeconds;
  const actualRto = latestDrill?.measuredRtoSeconds ?? profile.lastRtoSeconds;
  const lagSeconds = latestSync?.dbLagSeconds ?? actualRpo;

  const rpoCardClass =
    rpoTone === 'ok'
      ? 'border-ok-border bg-ok-bg/35'
      : rpoTone === 'crit'
        ? 'border-crit-border bg-crit-bg/35'
        : 'border-border bg-panel-2/60';

  const rtoCardClass =
    rtoTone === 'ok'
      ? 'border-ok-border bg-ok-bg/35'
      : rtoTone === 'crit'
        ? 'border-crit-border bg-crit-bg/35'
        : 'border-border bg-panel-2/60';

  return (
    <section className="rounded-2xl border border-border bg-panel p-4 shadow-sm">
      {/* Top Status & Quick Action Bar */}
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <Badge tone={healthTone}>
            <StatusDot tone={healthTone} size="xs" />
            <span>{t(`mon.dr.health.${overview.healthStatus}`)}</span>
          </Badge>
          <Badge tone={opTone}>
            <StatusDot tone={opTone} size="xs" />
            <span>{t(`mon.dr.operationalState.${profile.operationalState}`)}</span>
          </Badge>
          <Badge tone="info">
            <ShieldCheck className="size-3" />
            <span>{t(`mon.dr.topologyMode.${profile.topologyMode}`)}</span>
          </Badge>
          <Badge tone={overview.liveSwitchEnabled ? 'ok' : 'unknown'}>
            {overview.liveSwitchEnabled ? (
              <Unlock className="size-3" />
            ) : (
              <Lock className="size-3" />
            )}
            <span>
              {overview.liveSwitchEnabled
                ? t('mon.dr.badge.liveSwitchOn')
                : t('mon.dr.badge.liveSwitchOff')}
            </span>
          </Badge>
          {overview.drillOverdue && (
            <Badge tone="crit">
              <span>{t('mon.dr.badge.overdue')}</span>
            </Badge>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button size="sm" variant="secondary" onClick={onEditProfile}>
            <Pencil className="size-3.5" />
            <span>{t('mon.dr.hero.editProfileBtn')}</span>
          </Button>
          <Button size="sm" variant="primary" onClick={onRunSync}>
            <Play className="size-3.5" />
            <span>{t('mon.dr.hero.runSyncBtn')}</span>
          </Button>
        </div>
      </div>

      {/* Main Grid: 2-Site Topology + RPO/RTO Clocks */}
      <div className="grid grid-cols-1 items-stretch gap-4 xl:grid-cols-12">
        {/* 2-Site Visual Topology */}
        <div className="grid grid-cols-1 items-stretch gap-3 md:grid-cols-[1fr_auto_1fr] xl:col-span-7">
          {/* Primary Site Card */}
          <div
            className={cn(
              'flex min-w-0 flex-col justify-between gap-2 rounded-xl border p-3.5 transition-colors',
              isPrimaryActive
                ? 'border-ok-border bg-ok-bg/40 ring-1 ring-ok-border'
                : 'border-border bg-panel-2/50',
            )}
          >
            <div className="flex items-start justify-between gap-2">
              <div className="flex min-w-0 items-center gap-2">
                <span
                  className={cn(
                    'flex size-8 shrink-0 items-center justify-center rounded-lg',
                    isPrimaryActive ? TONE_CLASS.ok.soft : 'bg-panel-3 text-muted',
                  )}
                >
                  <Server className="size-4" />
                </span>
                <div className="min-w-0">
                  <div className="text-2xs font-medium text-muted">
                    {t('mon.dr.hero.primaryTitle')}
                  </div>
                  <div className="truncate font-mono text-sm font-bold text-fg">
                    {profile.primarySite.code}
                  </div>
                </div>
              </div>
              <Badge tone={isPrimaryActive ? 'ok' : 'unknown'} size="xs">
                {isPrimaryActive && <StatusDot tone="ok" size="xs" />}
                <span>
                  {isPrimaryActive
                    ? t('mon.dr.badge.activeBadge')
                    : t('mon.dr.badge.standbyBadge')}
                </span>
              </Badge>
            </div>

            <div className="min-w-0 space-y-0.5">
              <div className="truncate text-xs font-medium text-fg">
                {profile.primarySite.name}
              </div>
              <div className="flex flex-wrap items-center gap-1.5 text-2xs text-muted">
                <span className="font-mono">{profile.primarySite.region}</span>
                <span>{'·'}</span>
                <span className="truncate font-mono">
                  {profile.primarySite.endpoint ?? t('mon.dr.hero.noEndpoint')}
                </span>
              </div>
            </div>
          </div>

          {/* Sync Link Connector */}
          <div className="flex flex-col items-center justify-center gap-1.5 rounded-xl border border-dashed border-border-strong bg-panel-2/40 px-3 py-2.5 text-center md:min-w-40">
            <div className="text-2xs font-medium text-muted">
              {t('mon.dr.hero.syncLinkLabel')}
            </div>

            <div className="flex items-center gap-1.5">
              <StatusDot tone={activeSwitch ? 'warn' : rpoTone} size="sm" />
              <span className="hidden text-primary-hover md:inline-flex">
                {isDrActive ? (
                  <ArrowLeft className="size-4" />
                ) : (
                  <ArrowRight className="size-4" />
                )}
              </span>
              <span className="inline-flex text-primary-hover md:hidden">
                {isDrActive ? (
                  <ArrowUp className="size-4" />
                ) : (
                  <ArrowDown className="size-4" />
                )}
              </span>
              <span className="font-mono text-xs font-semibold text-fg tabular-nums">
                {t('mon.dr.hero.lagLabel', { value: formatSecondsCompact(lagSeconds) })}
              </span>
            </div>

            <div className="flex flex-wrap items-center justify-center gap-1 text-2xs text-muted">
              <span>{t('mon.dr.hero.lastSyncLabel')}</span>
              {profile.lastSyncAt ? (
                <RelativeTime value={profile.lastSyncAt} className="font-medium text-fg-2" />
              ) : (
                <span>{t('mon.dr.hero.neverSynced')}</span>
              )}
            </div>
          </div>

          {/* DR Site Card */}
          <div
            className={cn(
              'flex min-w-0 flex-col justify-between gap-2 rounded-xl border p-3.5 transition-colors',
              isDrActive
                ? 'border-warn-border bg-warn-bg/40 ring-1 ring-warn-border'
                : 'border-border bg-panel-2/50',
            )}
          >
            <div className="flex items-start justify-between gap-2">
              <div className="flex min-w-0 items-center gap-2">
                <span
                  className={cn(
                    'flex size-8 shrink-0 items-center justify-center rounded-lg',
                    isDrActive ? TONE_CLASS.warn.soft : 'bg-panel-3 text-muted',
                  )}
                >
                  <Server className="size-4" />
                </span>
                <div className="min-w-0">
                  <div className="text-2xs font-medium text-muted">
                    {t('mon.dr.hero.drTitle')}
                  </div>
                  <div className="truncate font-mono text-sm font-bold text-fg">
                    {profile.drSite.code}
                  </div>
                </div>
              </div>
              <Badge tone={isDrActive ? 'warn' : 'unknown'} size="xs">
                {isDrActive && <StatusDot tone="warn" size="xs" />}
                <span>
                  {isDrActive
                    ? t('mon.dr.badge.activeBadge')
                    : t('mon.dr.badge.standbyBadge')}
                </span>
              </Badge>
            </div>

            <div className="min-w-0 space-y-0.5">
              <div className="truncate text-xs font-medium text-fg">{profile.drSite.name}</div>
              <div className="flex flex-wrap items-center gap-1.5 text-2xs text-muted">
                <span className="font-mono">{profile.drSite.region}</span>
                <span>{'·'}</span>
                <span className="truncate font-mono">
                  {profile.drSite.endpoint ?? t('mon.dr.hero.noEndpoint')}
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* 2 Large RPO & RTO Clocks */}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:col-span-5">
          {/* RPO Clock */}
          <div
            className={cn(
              'flex flex-col justify-between gap-2 rounded-xl border p-3.5',
              rpoCardClass,
            )}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium text-muted">{t('mon.dr.hero.rpoTitle')}</span>
              <Badge tone={rpoTone} size="xs">
                {overview.rpoStatus === 'MET'
                  ? t('mon.dr.badge.rpoMet')
                  : overview.rpoStatus === 'BREACHED'
                    ? t('mon.dr.badge.rpoBreached')
                    : t('mon.dr.compliance.UNKNOWN')}
              </Badge>
            </div>

            <div className="flex items-baseline gap-1.5 tabular-nums">
              <span
                className={cn(
                  'text-2xl font-bold',
                  rpoTone === 'unknown' ? 'text-fg' : TONE_CLASS[rpoTone].fg,
                )}
              >
                {actualRpo !== null ? formatSecondsCompact(actualRpo) : NO_VALUE}
              </span>
              <span className="text-sm font-medium text-muted">
                {'/'} {formatSecondsCompact(profile.rpoTargetSeconds)}
              </span>
            </div>

            <div className="flex items-center gap-1 text-2xs text-muted">
              <Clock className="size-3 shrink-0" />
              <span>{t('mon.dr.hero.lastSyncLabel')}</span>
              {profile.lastSyncAt ? (
                <RelativeTime value={profile.lastSyncAt} className="text-fg-2" />
              ) : (
                <span>{t('mon.dr.hero.neverSynced')}</span>
              )}
            </div>
          </div>

          {/* RTO Clock */}
          <div
            className={cn(
              'flex flex-col justify-between gap-2 rounded-xl border p-3.5',
              rtoCardClass,
            )}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium text-muted">{t('mon.dr.hero.rtoTitle')}</span>
              <Badge tone={rtoTone} size="xs">
                {overview.rtoStatus === 'MET'
                  ? t('mon.dr.badge.rtoMet')
                  : overview.rtoStatus === 'BREACHED'
                    ? t('mon.dr.badge.rtoBreached')
                    : t('mon.dr.compliance.UNKNOWN')}
              </Badge>
            </div>

            <div className="flex items-baseline gap-1.5 tabular-nums">
              <span
                className={cn(
                  'text-2xl font-bold',
                  rtoTone === 'unknown' ? 'text-fg' : TONE_CLASS[rtoTone].fg,
                )}
              >
                {actualRto !== null ? formatSecondsCompact(actualRto) : NO_VALUE}
              </span>
              <span className="text-sm font-medium text-muted">
                {'/'} {formatSecondsCompact(profile.rtoTargetSeconds)}
              </span>
            </div>

            <div className="flex items-center gap-1 text-2xs text-muted">
              <Clock className="size-3 shrink-0" />
              <span>{t('mon.dr.hero.lastDrillLabel')}</span>
              {profile.lastDrillAt ? (
                <RelativeTime value={profile.lastDrillAt} className="text-fg-2" />
              ) : (
                <span>{t('mon.dr.hero.neverDrilled')}</span>
              )}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};

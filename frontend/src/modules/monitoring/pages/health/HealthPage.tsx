import React, { useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  ArrowUpRight,
  CheckCircle2,
  HeartPulse,
  RefreshCw,
  ShieldAlert,
  SlidersHorizontal,
} from 'lucide-react';
import { useLocale } from '@core/i18n/index';
import { useLiveQuery } from '@core/data';
import { cn } from '@core/lib/cn';
import { formatUptime, NO_VALUE } from '@core/lib/format';
import { ApiError } from '@core/services/api';
import { toneOf, type Tone } from '@core/theme';
import { Badge, Button } from '@core/ui/primitives';
import {
  Panel,
  PanelState,
  RelativeTime,
  StatGrid,
  StatTile,
  StatusDot,
} from '@core/ui/blocks';
import type { MonitoringPageId } from '../../constants/navigation';
import { useMonitoring } from '../../context/monitoring-context';
import { DEFAULT_PROBE_PATHS, HEALTH_KEYS, healthApi } from '../../services/health.api';
import type {
  HealthCheckResult,
  HealthIndicatorDetail,
  PublicHealthCheckResult,
} from '../../types/health.types';
import { HealthDependenciesGrid } from './HealthDependenciesGrid';
import { HealthDiagnosticsPanels } from './HealthDiagnosticsPanels';
import {
  HealthSidePanels,
  type ProbeEndpointSnapshot,
} from './HealthSidePanels';
import { HealthSettingsDrawer } from './HealthSettingsDrawer';

const PROBE_SETTINGS_COUNT = 16;

const DEP_TO_PAGE: Record<string, MonitoringPageId> = {
  process: 'runtimes',
  heap: 'runtimes',
  database: 'database',
  migration: 'database',
  redis: 'cache',
  queue: 'workers',
  storage: 'storage',
};

function resolveModuleTarget(message: string): MonitoringPageId | null {
  const idx = message.indexOf(':');
  if (idx <= 0) return null;
  const key = message.slice(0, idx).trim().toLowerCase();
  return DEP_TO_PAGE[key] ?? null;
}

function isFullHealthResult(
  res: HealthCheckResult | PublicHealthCheckResult | undefined,
): res is HealthCheckResult {
  return Boolean(res && 'checks' in res && !('redacted' in res && res.redacted));
}

/** Trang System Health Checks (/monitoring/health) — 0 tab, quét nhanh Liveness/Readiness & 6 nhóm dependency. */
export const HealthPage: React.FC = () => {
  const { t } = useLocale();
  const { navigate } = useMonitoring();
  const [settingsOpen, setSettingsOpen] = useState(false);

  const liveQuery = useLiveQuery(HEALTH_KEYS.live, healthApi.probeLive);
  const readyQuery = useLiveQuery(HEALTH_KEYS.ready, healthApi.probeReady);
  const detailsQuery = useLiveQuery(HEALTH_KEYS.details, healthApi.getDetails);
  const publicCheckQuery = useLiveQuery(HEALTH_KEYS.check, healthApi.probeCheck);

  const details = detailsQuery.data;
  const liveRes = liveQuery.data;
  const readyRes = readyQuery.data;
  const publicCheck = publicCheckQuery.data;

  const isDetailsForbidden =
    detailsQuery.error instanceof ApiError && detailsQuery.error.status === 403;
  const isFetchingAny =
    liveQuery.isFetching ||
    readyQuery.isFetching ||
    detailsQuery.isFetching ||
    publicCheckQuery.isFetching;

  const handleRecheck = () => {
    void Promise.all([
      liveQuery.refetch(),
      readyQuery.refetch(),
      detailsQuery.refetch(),
      publicCheckQuery.refetch(),
    ]);
  };

  // KPI 1: Liveness
  const isLiveOk = liveRes ? liveRes.data.live : details ? details.live : undefined;
  const liveTone: Tone = isLiveOk === undefined ? 'unknown' : isLiveOk ? 'ok' : 'crit';
  const liveValue =
    isLiveOk === undefined
      ? NO_VALUE
      : t(isLiveOk ? 'mon.health.status.live200' : 'mon.health.status.down503');
  const liveSub = details
    ? t('mon.health.kpi.livenessSub', {
        lag: Math.round(details.dependencies.process.eventLoopLagMs),
        heap: Math.round(details.dependencies.process.heapRatio * 100),
      })
    : t('mon.health.kpi.livenessFallbackSub');

  // KPI 2: Readiness
  const isReadyOk = readyRes ? readyRes.data.ready : details ? details.ready : undefined;
  const readyRawStatus = readyRes?.data.status ?? details?.status;
  const readyTone: Tone =
    isReadyOk === undefined
      ? 'unknown'
      : !isReadyOk
        ? 'crit'
        : readyRawStatus === 'degraded'
          ? 'warn'
          : 'ok';
  const readyValue =
    isReadyOk === undefined
      ? NO_VALUE
      : !isReadyOk
        ? t('mon.health.status.notReady503')
        : readyRawStatus === 'degraded'
          ? t('mon.health.status.readyDegraded')
          : t('mon.health.status.ready200');
  const readySub =
    isReadyOk === false
      ? t('mon.health.kpi.readinessSubFail')
      : readyRawStatus === 'degraded'
        ? t('mon.health.kpi.readinessSubWarn')
        : t('mon.health.kpi.readinessSubOk');

  // KPI 3: Dependencies
  const depStatuses = useMemo(() => {
    if (details) {
      return [
        details.dependencies.process.status,
        details.dependencies.database.status,
        details.dependencies.redis.status,
        details.dependencies.queue.status,
        details.dependencies.storage.status,
        details.dependencies.migration.status,
        details.dependencies.providers.status,
      ];
    }
    if (isFullHealthResult(publicCheck?.data)) {
      return Object.values(publicCheck.data.checks).map((c) => c.status);
    }
    return [];
  }, [details, publicCheck]);

  const healthyDepCount = depStatuses.filter((s) => s === 'up').length;
  const hasCritDep = depStatuses.some((s) => s === 'down');
  const hasWarnDep = depStatuses.some((s) => s === 'degraded');
  const depsTone: Tone =
    depStatuses.length === 0 ? 'unknown' : hasCritDep ? 'crit' : hasWarnDep ? 'warn' : 'ok';

  const uptimeSeconds =
    details?.uptime ?? readyRes?.data.uptime ?? liveRes?.data.uptime ?? publicCheck?.data.uptime;
  const lastTimestamp =
    details?.timestamp ??
    readyRes?.data.timestamp ??
    liveRes?.data.timestamp ??
    publicCheck?.data.timestamp;

  const probeSnapshots: ProbeEndpointSnapshot[] = useMemo(
    () => [
      {
        ...DEFAULT_PROBE_PATHS[0],
        httpStatus: publicCheck?.httpStatus,
        latencyMs: publicCheck?.latencyMs,
      },
      {
        ...DEFAULT_PROBE_PATHS[1],
        httpStatus: liveRes?.httpStatus,
        latencyMs: liveRes?.latencyMs,
      },
      {
        ...DEFAULT_PROBE_PATHS[2],
        httpStatus: readyRes?.httpStatus,
        latencyMs: readyRes?.latencyMs,
      },
    ],
    [publicCheck, liveRes, readyRes],
  );

  const tamperedCount = details?.dependencies.migration.tampered ?? 0;
  const tamperedNames = details?.dependencies.migration.tamperedNames ?? [];
  const criticalErrors = details?.criticalErrors ?? [];
  const warnings = details?.warnings ?? [];
  const hasAlerts = tamperedCount > 0 || criticalErrors.length > 0 || warnings.length > 0;

  return (
    <div className="mx-auto w-full max-w-[1600px]">
      {/* 1. Header KPI Cards */}
      <StatGrid
        columns={4}
        className="mb-4 grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-2 xl:grid-cols-4"
      >
        <StatTile
          icon={<HeartPulse className="size-5" />}
          iconTone={liveTone}
          tone={liveTone}
          label={t('mon.health.kpi.liveness')}
          value={liveValue}
          inlineNote={liveRes ? t('mon.health.common.msValue', { ms: liveRes.latencyMs }) : undefined}
          inlineNoteTone="unknown"
          sub={liveSub}
          loading={liveQuery.isPending && !liveRes && !details}
          className={liveTone === 'crit' ? 'border-crit-border/60' : undefined}
        />

        <StatTile
          icon={<CheckCircle2 className="size-5" />}
          iconTone={readyTone}
          tone={readyTone}
          label={t('mon.health.kpi.readiness')}
          value={readyValue}
          inlineNote={readyRes ? t('mon.health.common.msValue', { ms: readyRes.latencyMs }) : undefined}
          inlineNoteTone="unknown"
          sub={readySub}
          loading={readyQuery.isPending && !readyRes && !details}
          className={readyTone === 'crit' ? 'border-crit-border/60' : undefined}
        />

        <StatTile
          icon={<Activity className="size-5" />}
          iconTone={depsTone}
          tone={depsTone}
          label={t('mon.health.kpi.dependencies')}
          value={
            depStatuses.length > 0
              ? `${healthyDepCount} / ${depStatuses.length}`
              : publicCheck
                ? t(`mon.health.status.${publicCheck.data.status}`)
                : NO_VALUE
          }
          sub={
            uptimeSeconds !== undefined
              ? t('mon.health.kpi.dependenciesSub', { uptime: formatUptime(uptimeSeconds) })
              : NO_VALUE
          }
          loading={detailsQuery.isPending && !details && publicCheckQuery.isPending}
        />

        <StatTile
          icon={<SlidersHorizontal className="size-5" />}
          iconTone="info"
          tone="info"
          label={t('mon.health.kpi.settings')}
          value={String(PROBE_SETTINGS_COUNT)}
          inlineNote={
            details
              ? t(
                  details.settings.hidePublicDetails
                    ? 'mon.health.kpi.hideDetailsOn'
                    : 'mon.health.kpi.hideDetailsOff',
                )
              : undefined
          }
          inlineNoteTone={details?.settings.hidePublicDetails ? 'ok' : 'warn'}
          sub={t('mon.health.kpi.settingsSub', { count: PROBE_SETTINGS_COUNT })}
          onClick={() => setSettingsOpen(true)}
        />
      </StatGrid>

      {/* 2. Action Strip */}
      <div className="mb-4 flex min-h-[46px] flex-wrap items-center justify-between gap-2 rounded-xl border border-border bg-panel px-4 py-2.5 shadow-sm">
        <div className="flex flex-wrap items-center gap-2.5 text-xs">
          {details?.runtimeState && (
            <Badge tone={toneOf(details.status)} size="xs">
              <StatusDot tone={toneOf(details.status)} size="xs" />
              <span>{`${t('mon.health.common.runtimeLabel')}: ${details.runtimeState}`}</span>
            </Badge>
          )}
          {lastTimestamp && (
            <span className="flex items-center gap-1.5 text-muted">
              <span>{t('mon.health.common.lastChecked')}</span>
              <span className="font-medium tabular-nums text-fg-2">
                <RelativeTime value={lastTimestamp} />
              </span>
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            size="xs"
            variant="secondary"
            disabled={isFetchingAny}
            onClick={handleRecheck}
          >
            <RefreshCw className={cn(isFetchingAny && 'animate-spin')} />
            <span>{t('mon.health.common.recheck')}</span>
          </Button>
          <Button size="xs" variant="default" onClick={() => setSettingsOpen(true)}>
            <SlidersHorizontal />
            <span>{t('mon.health.common.probeSettings', { count: PROBE_SETTINGS_COUNT })}</span>
          </Button>
        </div>
      </div>

      {/* 3. Asymmetric 2-Column Content (68% / 32%) */}
      <div className="grid grid-cols-1 items-start gap-4 xl:grid-cols-12">
        {details ? (
          <div className="flex flex-col gap-4 xl:col-span-8">
            <HealthDependenciesGrid details={details} onNavigate={navigate} />
            <HealthDiagnosticsPanels details={details} onNavigate={navigate} />
          </div>
        ) : isDetailsForbidden ? (
          <div className="flex flex-col gap-4 xl:col-span-8">
            <div className="flex items-start gap-3 rounded-xl border border-warn-border/60 border-l-[3px] border-l-warn bg-warn-bg/60 p-4 shadow-sm">
              <AlertTriangle className="mt-0.5 size-4 shrink-0 text-warn-fg" />
              <div className="min-w-0">
                <div className="text-sm font-semibold text-warn-fg">
                  {t('mon.health.forbidden.noDetailsTitle')}
                </div>
                <p className="mt-1 text-xs leading-relaxed text-fg-2">
                  {t('mon.health.forbidden.noDetailsDesc')}
                </p>
              </div>
            </div>

            <Panel
              title={t('mon.health.forbidden.fallbackChecksTitle')}
              icon={<Activity className="size-4" />}
              actions={
                <Badge tone="unknown" size="xs">
                  {t('mon.health.common.readOnly')}
                </Badge>
              }
            >
              {isFullHealthResult(publicCheck?.data) ? (
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  {Object.entries(publicCheck.data.checks).map(([key, check]: [string, HealthIndicatorDetail]) => {
                    const cTone = toneOf(check.status);
                    return (
                      <div
                        key={key}
                        className="flex items-center justify-between gap-2 rounded-xl border border-border bg-panel-2/60 p-3 text-xs"
                      >
                        <div className="flex min-w-0 items-center gap-2">
                          <StatusDot tone={cTone} size="sm" />
                          <span className="truncate font-mono font-semibold text-fg">{key}</span>
                        </div>
                        <div className="flex shrink-0 items-center gap-2">
                          {typeof check.latencyMs === 'number' && (
                            <span className="font-mono text-2xs tabular-nums text-muted">
                              {`${Math.round(check.latencyMs)} ms`}
                            </span>
                          )}
                          <Badge tone={cTone} size="xs">
                            {t(`mon.health.status.${check.status}`)}
                          </Badge>
                        </div>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <p className="text-xs text-muted">{t('mon.health.forbidden.redactedNote')}</p>
              )}
            </Panel>
          </div>
        ) : detailsQuery.isPending ? (
          <div className="xl:col-span-8">
            <Panel title={t('mon.health.deps.title')} icon={<Activity className="size-4" />}>
              <PanelState status="loading" skeleton="block" />
            </Panel>
          </div>
        ) : (
          <div className="xl:col-span-8">
            <Panel title={t('mon.health.deps.title')} icon={<Activity className="size-4" />}>
              <PanelState
                status="error"
                error={detailsQuery.error}
                onRetry={() => void detailsQuery.refetch()}
              />
            </Panel>
          </div>
        )}

        <HealthSidePanels details={details} probeSnapshots={probeSnapshots} />
      </div>

      {/* Alert Banner (placed below main grid to prevent layout shift when details resolve) */}
      {hasAlerts && (
        <div className="mt-4 flex flex-col gap-2.5">
          {tamperedCount > 0 && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-crit-border/60 border-l-[3px] border-l-crit bg-crit-bg/60 p-3.5 shadow-sm">
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2 text-xs font-semibold text-crit-fg">
                  <ShieldAlert className="size-4 shrink-0" />
                  <span>{t('mon.health.alerts.tamperedBannerTitle', { count: tamperedCount })}</span>
                </div>
                <p className="mt-1 text-xs text-fg-2">{t('mon.health.alerts.tamperedBannerDesc')}</p>
                {tamperedNames.length > 0 && (
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {tamperedNames.map((name) => (
                      <Badge key={name} tone="crit" size="xs" className="font-mono">
                        {name}
                      </Badge>
                    ))}
                  </div>
                )}
              </div>
              <Button size="xs" variant="destructive" onClick={() => navigate('database')}>
                <span>{t('mon.health.alerts.tamperedOpenDb')}</span>
                <ArrowUpRight className="size-3.5" />
              </Button>
            </div>
          )}

          {criticalErrors.length > 0 && (
            <div className="rounded-xl border border-crit-border/60 border-l-[3px] border-l-crit bg-crit-bg/50 p-3.5 shadow-sm">
              <div className="mb-2 flex items-center gap-2 text-xs font-semibold text-crit-fg">
                <ShieldAlert className="size-4 shrink-0" />
                <span>{t('mon.health.alerts.criticalTitle', { count: criticalErrors.length })}</span>
              </div>
              <ul className="flex flex-col gap-1.5">
                {criticalErrors.map((msg, idx) => {
                  const targetPage = resolveModuleTarget(msg);
                  return (
                    <li key={idx} className="flex flex-wrap items-center justify-between gap-2 text-xs text-fg">
                      <span className="min-w-0 flex-1">{msg}</span>
                      {targetPage && (
                        <Button size="xs" variant="destructive-outline" onClick={() => navigate(targetPage)}>
                          <span>{t('mon.health.alerts.jumpToModule')}</span>
                          <ArrowUpRight className="size-3" />
                        </Button>
                      )}
                    </li>
                  );
                })}
              </ul>
            </div>
          )}

          {warnings.length > 0 && (
            <div className="rounded-xl border border-warn-border/60 border-l-[3px] border-l-warn bg-warn-bg/50 p-3.5 shadow-sm">
              <div className="mb-2 flex items-center gap-2 text-xs font-semibold text-warn-fg">
                <AlertTriangle className="size-4 shrink-0" />
                <span>{t('mon.health.alerts.warningTitle', { count: warnings.length })}</span>
              </div>
              <ul className="flex flex-col gap-1.5">
                {warnings.map((msg, idx) => {
                  const targetPage = resolveModuleTarget(msg);
                  return (
                    <li key={idx} className="flex flex-wrap items-center justify-between gap-2 text-xs text-fg-2">
                      <span className="min-w-0 flex-1">{msg}</span>
                      {targetPage && (
                        <Button size="xs" variant="secondary" onClick={() => navigate(targetPage)}>
                          <span>{t('mon.health.alerts.jumpToModule')}</span>
                          <ArrowUpRight className="size-3" />
                        </Button>
                      )}
                    </li>
                  );
                })}
              </ul>
            </div>
          )}
        </div>
      )}

      <HealthSettingsDrawer
        open={settingsOpen}
        onOpenChange={setSettingsOpen}
        runtimeConfig={details?.settings}
      />
    </div>
  );
};

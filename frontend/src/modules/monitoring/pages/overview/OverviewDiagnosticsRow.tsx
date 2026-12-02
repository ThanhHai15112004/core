import React, { useMemo } from 'react';
import { ArrowRight, BarChart3, Cpu, History, Server, Trophy } from 'lucide-react';
import { useLocale } from '@core/i18n/index';
import { useLiveQuery } from '@core/data';
import { useFormat } from '@core/hooks/useFormat';
import { NO_VALUE } from '@core/lib/format';
import { cn } from '@core/lib/cn';
import { TONE_CLASS, toneOf, type Tone } from '@core/theme';
import { Button } from '@core/ui/primitives';
import { ActivityFeed, Panel, PanelState, UsageBar, type ActivityItem } from '@core/ui/blocks';
import { DonutGauge, TimeSeriesChart, type TimeSeries } from '@core/ui/charts';
import { MONITORING_KEYS, useMonitoring } from '../../context/monitoring-context';
import { monitoringApi } from '../../services/monitoring.api';
import type {
  PerformanceOverviewDto,
  RecentActivityEventDto,
  SlowEndpointDto,
  TrafficSummaryDto,
} from '../../types/monitoring.types';

interface OverviewDiagnosticsRowProps {
  range: string;
  includeInternal: boolean;
  traffic?: TrafficSummaryDto;
  slowEndpoints?: SlowEndpointDto[];
  slowEndpointsLoading: boolean;
  slowEndpointsError?: unknown;
  onRetrySlowEndpoints: () => void;
  perf?: PerformanceOverviewDto;
}

const CAP_LABEL_KEY: Record<'cpu' | 'memory' | 'dbPool' | 'workerConcurrency', string> = {
  cpu: 'mon.overview.diag.capCpu',
  memory: 'mon.overview.diag.capMemory',
  dbPool: 'mon.overview.diag.capDbPool',
  workerConcurrency: 'mon.overview.diag.capWorker',
};

const CAP_TARGET: Record<'cpu' | 'memory' | 'dbPool' | 'workerConcurrency', string> = {
  cpu: 'runtimes',
  memory: 'runtimes',
  dbPool: 'database',
  workerConcurrency: 'workers',
};

const CAP_THRESHOLDS = { warn: 70, crit: 85 };

function endpointTone(ep: SlowEndpointDto): Tone {
  if (ep.status === 'failing' || ep.status === 'high_error') return 'crit';
  if (ep.status === 'slow') return 'warn';
  return 'info';
}

function activityLevelToTone(level: RecentActivityEventDto['level']): Tone {
  if (level === 'error') return 'crit';
  if (level === 'warn') return 'warn';
  if (level === 'success') return 'ok';
  return 'info';
}

/**
 * Hàng Bento dưới (12 cột -> 4 + 4 + 4) + Dải tín hiệu nền tảng 4 chip:
 *  1. Infrastructure (Donut Overall Health + 4 thanh tài nguyên CPU / RAM / DB Pool / Worker)
 *  2. Request Trends (Biểu đồ cột xu hướng lưu lượng + headline số lượng)
 *  3. Top Endpoints (Bảng xếp hạng endpoint kèm thanh tiến trình)
 */
export const OverviewDiagnosticsRow: React.FC<OverviewDiagnosticsRowProps> = ({
  range,
  includeInternal,
  traffic,
  slowEndpoints,
  slowEndpointsLoading,
  slowEndpointsError,
  onRetrySlowEndpoints,
  perf,
}) => {
  const { t } = useLocale();
  const f = useFormat();
  const { overview, runtimes, signals, navigate } = useMonitoring();

  const trafficQuery = useLiveQuery(
    MONITORING_KEYS.trafficSeries(range, 'requests', includeInternal),
    () => monitoringApi.getTrafficTimeseries(range, 'requests', includeInternal),
  );

  const trafficSeries: TimeSeries[] | undefined = useMemo(() => {
    const raw = trafficQuery.data?.series;
    if (!raw) return undefined;
    return raw.map((s) => ({
      id: s.id,
      label: s.id.toUpperCase(),
      color: 'series-1',
      points: s.points.map((p) => ({ t: p.t, v: p.value })),
    }));
  }, [trafficQuery.data]);

  const capacities = perf?.capacity ?? [];
  const totalServices = overview?.overallHealth.totalServices ?? 0;
  const healthyServices = overview?.overallHealth.healthyServices ?? 0;
  const overallHealthPct =
    totalServices > 0 ? Math.round((healthyServices / totalServices) * 100) : 0;
  const overallTone: Tone = toneOf(overview?.overallHealth.status);

  const rps = traffic?.stats.requestsPerSecond ?? perf?.kpis.throughputPerSec.value ?? null;
  const topActiveEndpoints = useMemo(
    () =>
      (slowEndpoints ?? [])
        .filter((e) => e.stats.p95LatencyMs !== null && e.stats.requests > 0)
        .slice(0, 4),
    [slowEndpoints],
  );
  const maxEndpointP95 = Math.max(
    1,
    ...topActiveEndpoints.map((e) => e.stats.p95LatencyMs ?? 0),
  );

  const mig = overview?.migrationStatus;
  const migTone: Tone = !mig
    ? 'unknown'
    : mig.tampered > 0 || mig.status === 'down'
      ? 'crit'
      : mig.pending > 0 || mig.status === 'degraded'
        ? 'warn'
        : 'ok';
  const migText = !mig
    ? NO_VALUE
    : mig.tampered > 0
      ? t('mon.overview.kpi.tampered', { count: mig.tampered })
      : mig.pending > 0
        ? t('mon.overview.kpi.pending', { pending: mig.pending })
        : t('mon.overview.kpi.synced', { count: mig.applied });

  const activityItems: ActivityItem[] = useMemo(
    () =>
      (overview?.recentActivities ?? []).slice(0, 10).map((e) => ({
        id: e.id,
        at: e.time,
        tone: activityLevelToTone(e.level),
        title: e.message,
        source: e.source,
      })),
    [overview?.recentActivities],
  );

  const bkp = overview?.backupStatus;
  const bkpTone: Tone =
    !bkp || bkp.status === 'unknown'
      ? 'unknown'
      : bkp.status === 'critical'
        ? 'crit'
        : bkp.stale || bkp.status === 'warning'
          ? 'warn'
          : 'ok';
  const bkpText =
    !bkp || bkp.status === 'unknown'
      ? t('mon.overview.kpi.backupNone')
      : bkp.stale
        ? t('mon.overview.kpi.backupStale')
        : bkp.status === 'critical'
          ? t('mon.status.critical')
          : t('mon.overview.kpi.backupOk');

  return (
    <>
      <div className="mb-4 grid grid-cols-1 gap-4 xl:grid-cols-12">
        {/* 1. Infrastructure (Circular Health Gauge + 4 Resource Bars) */}
        <Panel
          title={t('mon.overview.diag.infrastructureTitle')}
          icon={<Server className="size-4" />}
          hint={t('mon.overview.diag.capacityHint')}
          className="xl:col-span-4"
          actions={
            <Button size="xs" variant="ghost" onClick={() => navigate('runtimes')}>
              <span>{t('mon.overview.diag.viewDetails')}</span>
              <ArrowRight />
            </Button>
          }
        >
          <div className="flex flex-col items-center gap-4 sm:flex-row sm:items-center">
            <DonutGauge
              percent={totalServices > 0 ? overallHealthPct : null}
              label={t('mon.overview.diag.overallHealthLabel')}
              tone={overallTone}
            />

            <div className="flex min-w-0 flex-1 flex-col gap-2.5 self-stretch justify-center">
              {(['cpu', 'memory', 'dbPool', 'workerConcurrency'] as const).map((key) => {
                const item = capacities.find((c) => c.key === key);
                const pct = item?.percent ?? null;
                return (
                  <button
                    key={key}
                    type="button"
                    onClick={() => navigate(CAP_TARGET[key])}
                    className="flex flex-col gap-1 rounded-md px-1.5 py-1 text-left transition-colors hover:bg-panel-2"
                  >
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="flex min-w-0 items-center gap-1.5 text-fg-2">
                        <Cpu className="size-3 shrink-0 text-muted" />
                        <span className="truncate">{t(CAP_LABEL_KEY[key])}</span>
                      </span>
                      <span className="shrink-0 font-mono text-xs font-semibold tabular-nums text-fg">
                        {pct !== null ? `${Math.round(pct)}%` : NO_VALUE}
                      </span>
                    </div>
                    <UsageBar percent={pct} thresholds={CAP_THRESHOLDS} showValue={false} />
                  </button>
                );
              })}
            </div>
          </div>
        </Panel>

        {/* 2. Request Trends (Vertical Bar Chart) */}
        <Panel
          title={t('mon.overview.diag.requestTrendsTitle')}
          icon={<BarChart3 className="size-4" />}
          className="xl:col-span-4"
          actions={
            <Button size="xs" variant="ghost" onClick={() => navigate('traffic')}>
              <span>{t('mon.overview.diag.viewDetails')}</span>
              <ArrowRight />
            </Button>
          }
        >
          <div className="mb-2 flex items-baseline justify-between gap-2">
            <div>
              <span className="font-mono text-xl font-bold tabular-nums text-fg">
                {rps !== null ? f.rate(rps) : NO_VALUE}
              </span>
              <span className="ml-2 text-xs text-muted">
                {(() => {
                  const rangeKey = `ui.time.ranges.${range}`;
                  const rangeLabel = t(rangeKey);
                  return t('mon.overview.diag.requestTrendsSub', {
                    range: rangeLabel === rangeKey ? range : rangeLabel,
                  });
                })()}
              </span>
            </div>
          </div>
          {trafficSeries === undefined ? (
            <PanelState
              status={trafficQuery.error ? 'error' : 'loading'}
              error={trafficQuery.error}
              onRetry={() => void trafficQuery.refetch()}
              skeleton="chart"
            />
          ) : (
            <TimeSeriesChart
              series={trafficSeries}
              kind="bar"
              height={150}
              format={(v) => (v === null ? NO_VALUE : f.rate(v))}
              emptyMessage={t('mon.overview.charts.trafficEmpty')}
              ariaLabel={t('mon.overview.diag.requestTrendsTitle')}
            />
          )}
        </Panel>

        {/* 3. Top Endpoints */}
        <Panel
          title={t('mon.overview.diag.topEndpointsTitle')}
          icon={<Trophy className="size-4 text-warn-fg" />}
          hint={t('mon.overview.diag.slowHint')}
          className="xl:col-span-4"
          actions={
            <Button size="xs" variant="ghost" onClick={() => navigate('traffic')}>
              <span>{t('mon.overview.diag.viewAll')}</span>
              <ArrowRight />
            </Button>
          }
        >
          {slowEndpointsLoading && !slowEndpoints ? (
            <PanelState status="loading" skeleton="rows" />
          ) : slowEndpointsError && !slowEndpoints ? (
            <PanelState status="error" error={slowEndpointsError} onRetry={onRetrySlowEndpoints} />
          ) : topActiveEndpoints.length === 0 ? (
            <div className="flex h-44 items-center justify-center rounded-xl border border-dashed border-border px-4 text-center text-xs text-muted">
              {t('mon.overview.diag.slowEmpty')}
            </div>
          ) : (
            <ul className="flex flex-col gap-3">
              {topActiveEndpoints.map((ep, idx) => {
                const tone = endpointTone(ep);
                const p95 = ep.stats.p95LatencyMs ?? 0;
                const pct = Math.max(8, Math.round((p95 / maxEndpointP95) * 100));
                return (
                  <li key={ep.id}>
                    <button
                      type="button"
                      onClick={() => navigate('traffic')}
                      className="flex w-full flex-col gap-1.5 rounded-lg px-2 py-1 text-left transition-colors hover:bg-panel-2"
                    >
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="flex min-w-0 flex-1 items-center gap-2 font-mono">
                          <span className="w-4 shrink-0 text-faint">{`${idx + 1}`}</span>
                          <span className="shrink-0 font-semibold text-primary-hover">{ep.method}</span>
                          <span className="truncate text-fg-2">{ep.route}</span>
                        </span>
                        <span className="shrink-0 font-mono font-semibold tabular-nums text-fg">
                          {ep.stats.p95LatencyMs !== null ? f.duration(ep.stats.p95LatencyMs) : NO_VALUE}
                        </span>
                        <span className="shrink-0 font-mono text-2xs tabular-nums text-muted">
                          {f.rate(ep.stats.requestsPerSecond)}
                        </span>
                      </div>
                      <div className="h-1.5 w-full overflow-hidden rounded-full bg-panel-3">
                        <div
                          className={cn('h-full rounded-full', TONE_CLASS[tone].bg)}
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </Panel>
      </div>

      {/* Dải 4 tín hiệu vận hành thật: Lỗi HTTP · Tiến trình · Secrets · Releases (+ Migration/Backup khi có cảnh báo) */}
      {(() => {
        const stripItems: Array<{
          key: string;
          label: string;
          value: string;
          tone: Tone;
          target: string;
        }> = [];

        const serverErr = traffic?.stats.errorRatePercent ?? perf?.kpis.errorRatePercent.value ?? null;
        const clientErr = traffic?.stats.clientErrorRatePercent ?? null;
        const httpErrTone: Tone =
          serverErr === null ? 'unknown' : serverErr >= 5 ? 'crit' : serverErr >= 1 ? 'warn' : 'ok';
        const httpErrValue =
          serverErr === null
            ? NO_VALUE
            : clientErr !== null
              ? t('mon.overview.kpi.errorRatePair', {
                  server: f.percent(serverErr),
                  client: f.percent(clientErr),
                })
              : f.percent(serverErr);

        stripItems.push({
          key: 'httpErrors',
          label: t('mon.overview.kpi.errors'),
          value: httpErrValue,
          tone: httpErrTone,
          target: 'traffic',
        });

        const rt = runtimes?.summary;
        const rtTone: Tone = !rt
          ? 'unknown'
          : rt.down > 0
            ? 'crit'
            : rt.warnings > 0 || rt.restartsToday > 0
              ? 'warn'
              : 'ok';
        const rtValue = !rt
          ? NO_VALUE
          : rt.restartsToday > 0
            ? t('mon.overview.kpi.runtimesUpRestarts', {
                running: rt.running,
                total: rt.total,
                restarts: rt.restartsToday,
              })
            : t('mon.overview.kpi.runtimesUp', { running: rt.running, total: rt.total });

        stripItems.push({
          key: 'runtimes',
          label: t('mon.overview.kpi.runtimesLabel'),
          value: rtValue,
          tone: rtTone,
          target: 'runtimes',
        });

        if (mig && (migTone === 'warn' || migTone === 'crit')) {
          stripItems.push({
            key: 'migrations',
            label: t('mon.overview.kpi.migrations'),
            value: migText,
            tone: migTone,
            target: 'database',
          });
        }

        if (bkp && (bkpTone === 'warn' || bkpTone === 'crit')) {
          stripItems.push({
            key: 'backup',
            label: t('mon.overview.kpi.backup'),
            value: bkpText,
            tone: bkpTone,
            target: 'backups',
          });
        }

        const missingSecrets = signals.missingSecrets;
        const totalSecrets = signals.totalSecrets;
        stripItems.push({
          key: 'secrets',
          label: t('mon.signals.secrets'),
          value:
            missingSecrets === null || totalSecrets === null
              ? NO_VALUE
              : missingSecrets > 0
                ? t('mon.signals.secretsMissing', { count: missingSecrets })
                : t('mon.signals.secretsOk', { total: totalSecrets }),
          tone: missingSecrets === null ? 'unknown' : missingSecrets > 0 ? 'warn' : 'ok',
          target: 'security',
        });

        const secUpdates = signals.securityUpdateCount ?? 0;
        const updCount = signals.upgradableCount ?? 0;
        stripItems.push({
          key: 'releases',
          label: t('mon.signals.releases'),
          value:
            updCount > 0 || secUpdates > 0
              ? t('mon.signals.releasesUpdates', { count: updCount || secUpdates })
              : overview?.systemInfo
                ? t('mon.signals.releasesSynced', { count: overview.systemInfo.modules.enabled })
                : NO_VALUE,
          tone: secUpdates > 0 ? 'crit' : updCount > 0 ? 'info' : overview?.systemInfo ? 'ok' : 'unknown',
          target: 'releases',
        });

        return (
          <div className="mb-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {stripItems.map((item) => (
              <button
                key={item.key}
                type="button"
                onClick={() => navigate(item.target)}
                className={cn(
                  'flex items-center justify-between gap-2 rounded-xl border px-3.5 py-2.5 text-xs shadow-sm transition-colors hover:brightness-95',
                  TONE_CLASS[item.tone].soft,
                )}
              >
                <span className="font-medium text-fg-2">{item.label}</span>
                <span className={cn('truncate font-semibold tabular-nums', TONE_CLASS[item.tone].fg)}>
                  {item.value}
                </span>
              </button>
            ))}
          </div>
        );
      })()}

      {activityItems.length > 0 && (
        <Panel
          title={t('mon.overview.diag.recentActivity')}
          icon={<History className="size-4" />}
          actions={
            <Button size="xs" variant="ghost" onClick={() => navigate('audit')}>
              <span>{t('mon.overview.diag.viewAll')}</span>
              <ArrowRight />
            </Button>
          }
        >
          <ActivityFeed items={activityItems} maxHeight={220} />
        </Panel>
      )}
    </>
  );
};

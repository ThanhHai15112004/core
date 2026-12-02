import React, { useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  ArrowUpRight,
  CheckCircle2,
  Clock,
  FolderTree,
  HardDrive,
  KeyRound,
  Radio,
  Zap,
} from 'lucide-react';
import { useLiveQuery } from '@core/data';
import { useFormat } from '@core/hooks/useFormat';
import { useLocale } from '@core/i18n/index';
import { cn } from '@core/lib/cn';
import { NO_VALUE } from '@core/lib/format';
import { TONE_CLASS, toneOf, type Tone } from '@core/theme';
import { Badge, Button } from '@core/ui/primitives';
import {
  Panel,
  PanelState,
  RelativeTime,
  StatGrid,
  StatTile,
  StatusDot,
  UsageBar,
  type StatDelta,
} from '@core/ui/blocks';
import { MetricChart, type MetricOption, type TimeSeries } from '@core/ui/charts';
import { CACHE_OPS_KEYS, cacheOpsApi } from '../../services/cache-ops.api';
import {
  TTL_BUCKETS,
  type CacheMetric,
  type CacheOverviewDto,
} from '../../types/cache-ops.types';

export type CacheTabId = 'overview' | 'namespaces' | 'keys' | 'clients';

interface CacheOverviewTabProps {
  range: string;
  overview: CacheOverviewDto | undefined;
  loading: boolean;
  onSelectTab: (tab: CacheTabId) => void;
  onSelectNamespace: (name: string) => void;
}

function resolveCacheTab(raw: string | null | undefined): CacheTabId {
  switch (raw) {
    case 'namespaces':
    case 'keys':
    case 'clients':
      return raw;
    default:
      return 'overview';
  }
}

export const CacheOverviewTab: React.FC<CacheOverviewTabProps> = ({
  range,
  overview,
  loading,
  onSelectTab,
  onSelectNamespace,
}) => {
  const { t } = useLocale();
  const f = useFormat();

  const [chartMetric, setChartMetric] = useState<CacheMetric>('hitRate');

  const metricsQuery = useLiveQuery(
    CACHE_OPS_KEYS.metrics(range, chartMetric),
    () => cacheOpsApi.getMetrics(range, chartMetric),
    { tier: 'live' },
  );

  const metricOptions: MetricOption<CacheMetric>[] = useMemo(
    () => [
      { id: 'hitRate', label: t('mon.cache.overview.modeHitRate') },
      { id: 'reads', label: t('mon.cache.overview.modeReads') },
      { id: 'operations', label: t('mon.cache.overview.modeOperations') },
      { id: 'memory', label: t('mon.cache.overview.modeMemory') },
      { id: 'keys', label: t('mon.cache.overview.modeKeys') },
      { id: 'evictions', label: t('mon.cache.overview.modeEvictions') },
    ],
    [t],
  );

  const series: TimeSeries[] | undefined = useMemo(() => {
    const raw = metricsQuery.data?.series;
    if (!raw) return undefined;
    return raw.map((s, idx) => ({
      id: s.id,
      label: s.label,
      color:
        chartMetric === 'evictions'
          ? 'series-5'
          : idx === 0
            ? 'series-1'
            : 'series-3',
      area: idx === 0,
      points: s.points.map((p) => ({ t: p.t, v: p.value })),
    }));
  }, [metricsQuery.data, chartMetric]);

  const formatChartVal = (v: number | null): string => {
    if (v === null) return NO_VALUE;
    if (chartMetric === 'hitRate') return f.percent(v);
    if (chartMetric === 'memory') return f.mb(v);
    if (chartMetric === 'operations') return f.rate(v);
    return f.compact(v);
  };

  const kpis = overview?.kpis;
  const hitRate = overview?.hitRate;
  const hitTone: Tone =
    hitRate?.status === 'low'
      ? 'warn'
      : kpis?.hitRatePercent !== null && kpis?.hitRatePercent !== undefined
        ? 'ok'
        : 'unknown';

  const hitDelta: StatDelta | null = useMemo(() => {
    const chg = hitRate?.changePoints;
    if (chg === null || chg === undefined || chg === 0) return null;
    const rounded = Number(chg.toFixed(1));
    return {
      text: `${rounded > 0 ? '+' : ''}${rounded}pp`,
      direction: rounded > 0 ? 'up' : 'down',
      good: rounded > 0,
    };
  }, [hitRate?.changePoints]);

  const memPct = kpis?.memory.percent ?? null;
  const memTone: Tone =
    memPct === null ? 'unknown' : memPct >= 90 ? 'crit' : memPct >= 80 ? 'warn' : 'ok';

  const evictPerMin = kpis?.evictionsPerMin ?? null;
  const evictTone: Tone =
    evictPerMin !== null && evictPerMin > 0 ? 'crit' : 'ok';

  const serverMem = overview?.server.available ? overview.server.data : null;
  const keyspace = overview?.keyspace;
  const ttlTotal = keyspace
    ? Math.max(
        1,
        TTL_BUCKETS.reduce((sum, b) => sum + (keyspace.ttlDistribution[b] ?? 0), 0),
      )
    : 1;
  const ha = overview?.ha;
  const alerts = overview?.alerts ?? [];

  return (
    <div className="flex flex-col gap-4">
      {/* 1. 4 KPI Cards */}
      <StatGrid
        columns={4}
        className="mb-0 grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-2 xl:grid-cols-4"
      >
        {/* KPI 1: Hit Rate */}
        <StatTile
          icon={<Zap className="size-5" />}
          iconTone={hitTone === 'unknown' ? 'info' : hitTone}
          tone={hitTone}
          label={t('mon.cache.kpi.hitRateTitle')}
          value={f.percent(kpis?.hitRatePercent)}
          delta={hitDelta}
          sub={
            kpis
              ? t('mon.cache.kpi.hitRateSub', {
                  hits: f.compact(kpis.hits),
                  misses: f.compact(kpis.misses),
                  baseline: f.percent(hitRate?.baselinePercent),
                })
              : NO_VALUE
          }
          loading={loading && !overview}
        />

        {/* KPI 2: Memory */}
        <StatTile
          icon={<HardDrive className="size-5" />}
          iconTone={memTone === 'unknown' ? 'info' : memTone}
          tone={memTone}
          label={t('mon.cache.kpi.memoryTitle')}
          value={f.bytes(kpis?.memory.cacheBytes ?? serverMem?.usedBytes)}
          inlineNote={memPct !== null ? f.percent(memPct) : undefined}
          inlineNoteTone={memTone}
          sub={
            <div className="flex flex-col gap-1">
              <span>
                {t('mon.cache.kpi.memorySub', {
                  frag:
                    serverMem?.fragmentationRatio !== null &&
                    serverMem?.fragmentationRatio !== undefined
                      ? f.number(serverMem.fragmentationRatio, 2)
                      : NO_VALUE,
                  policy: serverMem?.policy ?? NO_VALUE,
                })}
              </span>
              {memPct !== null && (
                <UsageBar percent={memPct} thresholds={{ warn: 80, crit: 90 }} showValue={false} />
              )}
            </div>
          }
          loading={loading && !overview}
          onClick={() => onSelectTab('namespaces')}
        />

        {/* KPI 3: Keys & Expiring */}
        <StatTile
          icon={<KeyRound className="size-5" />}
          iconTone="info"
          tone="info"
          label={t('mon.cache.kpi.keysTitle')}
          value={f.compact(kpis?.keys ?? keyspace?.totalKeys)}
          sub={
            keyspace
              ? t('mon.cache.kpi.keysSub', {
                  expiring: f.compact(keyspace.expiringNext60s),
                  persistent: f.compact(keyspace.persistent),
                })
              : NO_VALUE
          }
          loading={loading && !overview}
          onClick={() => onSelectTab('keys')}
        />

        {/* KPI 4: Ops & Evictions */}
        <StatTile
          icon={<Activity className="size-5" />}
          iconTone={evictTone}
          tone={evictTone}
          label={t('mon.cache.kpi.opsTitle')}
          value={f.rate(kpis?.opsPerSec ?? kpis?.serverOpsPerSec)}
          inlineNote={
            evictPerMin !== null && evictPerMin > 0
              ? `${f.number(evictPerMin, 1)}/m`
              : undefined
          }
          inlineNoteTone="crit"
          sub={
            kpis
              ? t('mon.cache.kpi.opsSub', {
                  evictions: evictPerMin !== null ? f.number(evictPerMin, 1) : NO_VALUE,
                  conns: f.compact(kpis.connections),
                })
              : NO_VALUE
          }
          loading={loading && !overview}
          className={evictTone === 'crit' ? 'border-crit-border/60' : undefined}
          onClick={() => onSelectTab('clients')}
        />
      </StatGrid>

      {/* 2. 2-Column Bento (67% / 33%) */}
      <div className="grid grid-cols-1 items-start gap-4 xl:grid-cols-12">
        <div className="flex flex-col gap-4 xl:col-span-8">
          <MetricChart
            title={t('mon.cache.overview.chartTitle')}
            icon={<Activity className="size-4" />}
            hint={t('mon.cache.overview.chartHint')}
            metrics={metricOptions}
            value={chartMetric}
            onChange={setChartMetric}
            series={series}
            error={metricsQuery.error}
            onRetry={() => void metricsQuery.refetch()}
            format={formatChartVal}
            legend={(series?.length ?? 0) > 1}
            height="md"
            emptyMessage={t('mon.cache.overview.chartEmpty')}
            actions={
              metricsQuery.data && (
                <Badge
                  tone={metricsQuery.data.serverWide ? 'warn' : 'info'}
                  size="xs"
                >
                  {t(
                    metricsQuery.data.serverWide
                      ? 'mon.cache.overview.scopeServerWide'
                      : 'mon.cache.overview.scopeCorePrefix',
                  )}
                </Badge>
              )
            }
          />

          {/* TTL Distribution Bar */}
          <Panel
            title={t('mon.cache.overview.ttlTitle')}
            icon={<Clock className="size-4" />}
            hint={t('mon.cache.overview.ttlHint')}
            actions={
              keyspace &&
              keyspace.expiringNext60s > 0 && (
                <Badge tone="warn" size="xs" className="tabular-nums">
                  {t('mon.cache.overview.ttlExpiringNext', {
                    count: f.compact(keyspace.expiringNext60s),
                  })}
                </Badge>
              )
            }
          >
            {!keyspace ? (
              <PanelState status="empty" compact message={t('mon.cache.common.noData')} />
            ) : (
              <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
                {TTL_BUCKETS.map((bucket) => {
                  const count = keyspace.ttlDistribution[bucket] ?? 0;
                  const pct = Math.round((count / ttlTotal) * 100);
                  return (
                    <div
                      key={bucket}
                      className="rounded-xl border border-border/70 bg-panel-2/60 p-2.5 text-xs"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-muted">
                          {t(`mon.cache.overview.ttlBuckets.${bucket}`)}
                        </span>
                        <span className="font-mono font-semibold tabular-nums text-fg">
                          {f.compact(count)}
                        </span>
                      </div>
                      <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-panel-3">
                        <div className="h-full rounded-full bg-primary" style={{ width: `${pct}%` }} />
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </Panel>
        </div>

        {/* Right Column */}
        <div className="flex flex-col gap-4 xl:col-span-4">
          {/* Redis HA & Degraded Status */}
          <Panel
            title={t('mon.cache.overview.haTitle')}
            icon={<Radio className="size-4" />}
            hint={t('mon.cache.overview.haHint')}
            actions={
              ha && (
                <Badge tone={ha.degraded.degraded ? 'crit' : ha.ready ? 'ok' : 'warn'} size="xs">
                  <StatusDot tone={ha.degraded.degraded ? 'crit' : ha.ready ? 'ok' : 'warn'} size="xs" />
                  <span>{ha.mode.toUpperCase()}</span>
                </Badge>
              )
            }
          >
            {!ha ? (
              <PanelState status="empty" compact message={t('mon.cache.common.noData')} />
            ) : (
              <div className="flex flex-col gap-2 text-xs">
                <div className="flex items-center justify-between rounded-lg border border-border/60 bg-panel-2/60 px-3 py-2">
                  <span className="text-muted">{t('mon.cache.overview.haPrimary')}</span>
                  <span className="truncate font-mono font-semibold text-fg">
                    {ha.currentPrimary ?? ha.endpoints[0] ?? NO_VALUE}
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div className="rounded-lg border border-border/60 bg-panel-2/60 px-3 py-2">
                    <div className="text-2xs text-muted">{t('mon.cache.overview.haFailovers')}</div>
                    <div className="mt-0.5 font-mono font-semibold tabular-nums text-fg">
                      {f.compact(ha.failoverCount)}
                    </div>
                  </div>
                  <div className="rounded-lg border border-border/60 bg-panel-2/60 px-3 py-2">
                    <div className="text-2xs text-muted">{t('mon.cache.overview.haReconnects')}</div>
                    <div className="mt-0.5 font-mono font-semibold tabular-nums text-fg">
                      {f.compact(ha.reconnectCount)}
                    </div>
                  </div>
                </div>
                <div
                  className={cn(
                    'flex items-center justify-between rounded-lg border px-3 py-2',
                    ha.degraded.degraded
                      ? 'border-crit-border/70 bg-crit-bg/50 text-crit-fg'
                      : 'border-border/60 bg-panel-2/60 text-fg-2',
                  )}
                >
                  <span>{t('mon.cache.overview.haDegradedState')}</span>
                  <span className="font-semibold">
                    {ha.degraded.degraded
                      ? t('mon.cache.overview.haBypassing', {
                          count: ha.degraded.consecutiveFailures,
                        })
                      : t('mon.cache.overview.haNormal')}
                  </span>
                </div>
              </div>
            )}
          </Panel>

          {/* Active Alerts */}
          <Panel
            title={t('mon.cache.overview.alertsTitle')}
            icon={<AlertTriangle className="size-4 text-warn-fg" />}
            actions={
              <Badge
                tone={
                  alerts.some((a) => a.severity === 'critical')
                    ? 'crit'
                    : alerts.length > 0
                      ? 'warn'
                      : 'ok'
                }
                size="xs"
                className="tabular-nums"
              >
                {alerts.length}
              </Badge>
            }
          >
            {alerts.length === 0 ? (
              <div className="flex flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-border bg-panel-2/60 px-4 py-5 text-center">
                <CheckCircle2 className="size-5 text-ok-fg" />
                <p className="text-xs text-muted">{t('mon.cache.overview.alertsEmpty')}</p>
              </div>
            ) : (
              <div className="flex flex-col gap-2">
                {alerts.map((a) => {
                  const tone = toneOf(a.severity);
                  return (
                    <button
                      key={a.id}
                      type="button"
                      onClick={() => onSelectTab(resolveCacheTab(a.tab))}
                      className={cn(
                        'rounded-xl border border-border border-l-[3px] bg-panel-2 p-2.5 text-left transition-colors hover:border-border-strong',
                        tone === 'crit'
                          ? 'border-l-crit'
                          : tone === 'warn'
                            ? 'border-l-warn'
                            : 'border-l-info',
                      )}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className={cn('text-xs font-semibold', TONE_CLASS[tone].fg)}>
                          {a.title}
                        </span>
                        <RelativeTime value={a.since} className="text-2xs text-faint" />
                      </div>
                      <p className="mt-1 text-2xs text-fg-2">{a.message}</p>
                    </button>
                  );
                })}
              </div>
            )}
          </Panel>

          {/* Top Namespaces */}
          <Panel
            title={t('mon.cache.overview.topNamespacesTitle')}
            icon={<FolderTree className="size-4" />}
            actions={
              <Button size="xs" variant="ghost" onClick={() => onSelectTab('namespaces')}>
                <ArrowUpRight className="size-3.5" />
              </Button>
            }
          >
            {!overview?.topNamespaces.length ? (
              <PanelState
                status="empty"
                compact
                message={t('mon.cache.overview.topNamespacesEmpty')}
              />
            ) : (
              <div className="flex flex-col gap-2">
                {overview.topNamespaces.map((ns) => (
                  <button
                    key={ns.name}
                    type="button"
                    onClick={() => onSelectNamespace(ns.name)}
                    className="flex items-center justify-between gap-2 rounded-xl border border-border/70 bg-panel-2/60 px-3 py-2 text-left text-xs transition-colors hover:border-border-strong hover:bg-panel"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="truncate font-mono font-semibold text-fg">{ns.name}</span>
                        {ns.session && (
                          <Badge tone="warn" size="xs">
                            {t('mon.cache.common.sessionBadge')}
                          </Badge>
                        )}
                        {ns.sensitive && (
                          <Badge tone="crit" size="xs">
                            {t('mon.cache.common.sensitiveBadge')}
                          </Badge>
                        )}
                      </div>
                      <div className="mt-0.5 font-mono text-2xs text-muted">
                        {`${f.compact(ns.keys)} keys`}
                      </div>
                    </div>
                    <span className="shrink-0 font-mono font-semibold tabular-nums text-fg-2">
                      {f.bytes(ns.bytes)}
                    </span>
                  </button>
                ))}
              </div>
            )}
          </Panel>
        </div>
      </div>
    </div>
  );
};

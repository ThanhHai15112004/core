import React, { useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  ArchiveRestore,
  ArrowUpRight,
  CheckCircle2,
  Clock,
  Cpu,
  Database,
  FileText,
  GitBranch,
  HardDrive,
  Lock,
  Radio,
  ShieldCheck,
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
} from '@core/ui/blocks';
import { MetricChart, type MetricOption, type TimeSeries } from '@core/ui/charts';
import { DATABASE_OPS_KEYS, databaseOpsApi } from '../../services/database-ops.api';
import type { DbMetric, DbOverviewDto } from '../../types/database-ops.types';

export type DbTabId =
  | 'overview'
  | 'queries'
  | 'connections'
  | 'storage'
  | 'migrations'
  | 'errors';

interface DatabaseOverviewTabProps {
  range: string;
  overview: DbOverviewDto | undefined;
  loading: boolean;
  onSelectTab: (tab: DbTabId) => void;
  onPing: () => void;
  pingLoading: boolean;
  onOpenTrace: (traceId?: string | null, requestId?: string | null, sql?: string) => void;
  onOpenBackups: () => void;
}

function resolveTabId(raw: string | null | undefined): DbTabId {
  switch (raw) {
    case 'queries':
    case 'connections':
    case 'storage':
    case 'migrations':
    case 'errors':
      return raw;
    default:
      return 'overview';
  }
}

export const DatabaseOverviewTab: React.FC<DatabaseOverviewTabProps> = ({
  range,
  overview,
  loading,
  onSelectTab,
  onPing,
  pingLoading,
  onOpenTrace,
  onOpenBackups,
}) => {
  const { t } = useLocale();
  const f = useFormat();

  const [chartMetric, setChartMetric] = useState<DbMetric>('queries');

  const metricsQuery = useLiveQuery(
    DATABASE_OPS_KEYS.metrics(range, chartMetric),
    () => databaseOpsApi.getMetrics(range, chartMetric),
    { tier: 'live' },
  );

  const slowPreviewQuery = useLiveQuery(
    DATABASE_OPS_KEYS.slowQueries(range, 5),
    () => databaseOpsApi.getSlowQueries(range, 5),
    { tier: 'live' },
  );

  const storageQuery = useLiveQuery(
    DATABASE_OPS_KEYS.storage,
    databaseOpsApi.getStorage,
    { tier: 'slow' },
  );

  const metricOptions: MetricOption<DbMetric>[] = useMemo(
    () => [
      { id: 'queries', label: t('mon.database.overview.modeQueries') },
      { id: 'latency', label: t('mon.database.overview.modeLatency') },
      { id: 'connections', label: t('mon.database.overview.modeConnections') },
      { id: 'errors', label: t('mon.database.overview.modeErrors') },
    ],
    [t],
  );

  const series: TimeSeries[] | undefined = useMemo(() => {
    const raw = metricsQuery.data?.series;
    if (!raw) return undefined;
    return raw.map((s, idx) => ({
      id: s.id,
      label: s.label,
      color: chartMetric === 'errors' ? 'series-5' : idx === 0 ? 'series-1' : 'series-2',
      area: idx === 0,
      points: s.points.map((p) => ({ t: p.t, v: p.value })),
    }));
  }, [metricsQuery.data, chartMetric]);

  const formatChartVal = (v: number | null): string => {
    if (v === null) return NO_VALUE;
    if (chartMetric === 'latency') return f.duration(v);
    if (chartMetric === 'queries') return `${f.number(v, 1)} qps`;
    return f.compact(v);
  };

  const kpis = overview?.kpis;
  const pool = overview?.pool;
  const storage = storageQuery.data;
  const rep = overview?.replication;

  const poolUsed = pool?.used ?? 0;
  const poolIdle = pool?.idle ?? 0;
  const poolWaiting = pool?.waiting ?? 0;
  const poolTotal = Math.max(1, pool?.limit ?? poolUsed + poolIdle + poolWaiting);
  const usedPct = Math.min(100, (poolUsed / poolTotal) * 100);
  const idlePct = Math.min(100 - usedPct, (poolIdle / poolTotal) * 100);
  const waitPct = Math.min(100 - usedPct - idlePct, (poolWaiting / poolTotal) * 100);

  const poolTone: Tone =
    pool?.percent === null || pool?.percent === undefined
      ? 'unknown'
      : pool.percent >= 95 || (pool.waiting ?? 0) > 0
        ? 'crit'
        : pool.percent >= 80
          ? 'warn'
          : 'ok';

  const storageTone: Tone =
    storage?.percent === null || storage?.percent === undefined
      ? 'unknown'
      : storage.percent >= 90
        ? 'crit'
        : storage.percent >= 80
          ? 'warn'
          : 'ok';

  const repTone: Tone = rep ? toneOf(rep.status) : 'unknown';
  const locksTone: Tone =
    (kpis?.deadlocks24h ?? 0) > 0 || (kpis?.lockWaits ?? 0) > 0 ? 'warn' : 'ok';

  const repReadPct =
    rep && rep.routing.totalReads > 0
      ? Math.round((rep.routing.replicaReads / rep.routing.totalReads) * 100)
      : 0;

  const alerts = overview?.alerts ?? [];
  const slowPreview = slowPreviewQuery.data?.items ?? [];

  return (
    <div className="flex flex-col gap-4">
      {/* 1. 4 Telemetry KPI Cards */}
      <StatGrid
        columns={4}
        className="mb-0 grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-2 xl:grid-cols-4"
      >
        {/* KPI 1: Throughput & Latency */}
        <StatTile
          icon={<Activity className="size-5" />}
          iconTone="info"
          tone="info"
          label={t('mon.database.kpi.throughputTitle')}
          value={
            kpis?.queriesPerSec !== null && kpis?.queriesPerSec !== undefined
              ? `${f.number(kpis.queriesPerSec, 1)} qps`
              : NO_VALUE
          }
          sub={
            kpis
              ? t('mon.database.kpi.throughputSub', {
                  avg: f.duration(kpis.avgMs),
                  failed: f.compact(kpis.failedQueries),
                  rate: f.percent(kpis.errorRatePercent),
                })
              : NO_VALUE
          }
          trend={
            series?.[0]?.points.length && series[0].points.length >= 2
              ? series[0].points.map((p) => p.v)
              : undefined
          }
          trendArea
          loading={loading && !overview}
          onClick={() => onSelectTab('queries')}
        />

        {/* KPI 2: Connection Pool */}
        <StatTile
          icon={<Database className="size-5" />}
          iconTone={poolTone === 'unknown' ? 'info' : poolTone}
          tone={poolTone}
          label={t('mon.database.kpi.poolTitle')}
          value={
            pool ? `${pool.used ?? NO_VALUE} / ${pool.limit}` : NO_VALUE
          }
          inlineNote={pool?.percent !== null && pool?.percent !== undefined ? f.percent(pool.percent) : undefined}
          inlineNoteTone={poolTone}
          sub={
            pool ? (
              <div className="flex flex-col gap-1">
                <span>
                  {t('mon.database.kpi.poolSub', {
                    idle: pool.idle ?? NO_VALUE,
                    waiting: pool.waiting ?? 0,
                    peak: pool.peakToday ?? NO_VALUE,
                  })}
                </span>
                <div className="flex h-1.5 w-full overflow-hidden rounded-full bg-panel-3">
                  <div className="h-full bg-primary" style={{ width: `${usedPct}%` }} />
                  <div className="h-full bg-ok" style={{ width: `${idlePct}%` }} />
                  <div className="h-full bg-crit" style={{ width: `${waitPct}%` }} />
                </div>
              </div>
            ) : (
              NO_VALUE
            )
          }
          loading={loading && !overview}
          onClick={() => onSelectTab('connections')}
        />

        {/* KPI 3: Storage */}
        <StatTile
          icon={<HardDrive className="size-5" />}
          iconTone={storageTone === 'unknown' ? 'info' : storageTone}
          tone={storageTone}
          label={t('mon.database.kpi.storageTitle')}
          value={f.bytes(kpis?.sizeBytes)}
          inlineNote={
            storage?.percent !== null && storage?.percent !== undefined
              ? f.percent(storage.percent)
              : undefined
          }
          inlineNoteTone={storageTone}
          sub={
            storage?.limitBytes
              ? t('mon.database.kpi.storageSub', {
                  limit: f.bytes(storage.limitBytes),
                  growth: f.signedBytes(storage.growthTodayBytes),
                })
              : t('mon.database.kpi.storageNoLimit')
          }
          loading={loading && !overview}
          onClick={() => onSelectTab('storage')}
        />

        {/* KPI 4: Replication Lag (or Locks & Deadlocks when standalone) */}
        {rep?.configured ? (
          <StatTile
            icon={<Radio className="size-5" />}
            iconTone={repTone === 'unknown' ? 'info' : repTone}
            tone={repTone}
            label={t('mon.database.kpi.replicationTitle')}
            value={rep.lagMs !== null ? f.duration(rep.lagMs) : t(`mon.database.status.${rep.status}`)}
            inlineNote={t(`mon.database.status.${rep.status}`)}
            inlineNoteTone={repTone}
            sub={t('mon.database.kpi.replicationSub', {
              count: rep.replicas.length,
              pct: repReadPct,
            })}
            loading={loading && !overview}
          />
        ) : (
          <StatTile
            icon={<Lock className="size-5" />}
            iconTone={locksTone}
            tone={locksTone}
            label={t('mon.database.kpi.locksTitle')}
            value={
              kpis ? `${f.compact(kpis.lockWaits ?? 0)} / ${f.compact(kpis.deadlocks24h)}` : NO_VALUE
            }
            sub={
              kpis
                ? t('mon.database.kpi.locksSub', {
                    tx: f.compact(kpis.activeTransactions ?? 0),
                    waits: f.compact(kpis.lockWaits ?? 0),
                    deadlocks: f.compact(kpis.deadlocks24h),
                  })
                : NO_VALUE
            }
            loading={loading && !overview}
            onClick={() => onSelectTab('connections')}
          />
        )}
      </StatGrid>

      {/* 2. 2-Column Bento (67% / 33%) */}
      <div className="grid grid-cols-1 items-start gap-4 xl:grid-cols-12">
        {/* Left Column */}
        <div className="flex flex-col gap-4 xl:col-span-8">
          <MetricChart
            title={t('mon.database.overview.chartTitle')}
            icon={<Activity className="size-4" />}
            hint={t('mon.database.overview.chartHint')}
            metrics={metricOptions}
            value={chartMetric}
            onChange={setChartMetric}
            series={series}
            error={metricsQuery.error}
            onRetry={() => void metricsQuery.refetch()}
            format={formatChartVal}
            legend={(series?.length ?? 0) > 1}
            height="md"
            emptyMessage={t('mon.database.overview.chartEmpty')}
          />

          {/* Top Issues Requiring Attention */}
          <Panel
            title={t('mon.database.overview.alertsTitle')}
            icon={<AlertTriangle className="size-4 text-warn-fg" />}
            hint={t('mon.database.overview.alertsHint')}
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
              <div className="flex flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-border bg-panel-2/60 px-4 py-6 text-center">
                <CheckCircle2 className="size-6 text-ok-fg" />
                <p className="text-xs text-muted">{t('mon.database.overview.alertsEmpty')}</p>
              </div>
            ) : (
              <div className="flex flex-col gap-2">
                {alerts.map((a) => {
                  const isCrit = a.severity === 'critical';
                  const tone = isCrit ? 'crit' : 'warn';
                  return (
                    <div
                      key={a.id}
                      className={cn(
                        'flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border border-l-[3px] bg-panel-2 p-3',
                        isCrit ? 'border-l-crit' : 'border-l-warn',
                      )}
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className={cn('text-xs font-semibold', TONE_CLASS[tone].fg)}>
                            {a.title}
                          </span>
                          <Badge tone="unknown" size="xs" className="font-mono">
                            {a.rule}
                          </Badge>
                          {a.since && <RelativeTime value={a.since} className="text-2xs text-faint" />}
                        </div>
                        <p className="mt-0.5 text-xs text-fg-2">{a.message}</p>
                      </div>
                      <Button
                        size="xs"
                        variant={isCrit ? 'destructive-outline' : 'secondary'}
                        onClick={() => onSelectTab(resolveTabId(a.tab))}
                      >
                        <span>{t('mon.database.overview.openTabBtn')}</span>
                        <ArrowUpRight className="size-3.5" />
                      </Button>
                    </div>
                  );
                })}
              </div>
            )}
          </Panel>

          {/* Top Slow Queries Preview */}
          <Panel
            title={t('mon.database.overview.slowPreviewTitle')}
            icon={<Clock className="size-4" />}
            hint={t('mon.database.overview.slowPreviewHint')}
            actions={
              <Button size="xs" variant="ghost" onClick={() => onSelectTab('queries')}>
                <span>{t('mon.database.overview.viewSlowLogsBtn')}</span>
                <ArrowUpRight className="size-3.5" />
              </Button>
            }
          >
            {slowPreviewQuery.isPending && !slowPreviewQuery.data ? (
              <PanelState status="loading" skeleton="rows" />
            ) : slowPreview.length === 0 ? (
              <PanelState
                status="empty"
                compact
                message={t('mon.database.overview.slowPreviewEmpty')}
              />
            ) : (
              <div className="flex flex-col gap-2">
                {slowPreview.map((item, idx) => (
                  <div
                    key={`${item.at}-${idx}`}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border/70 bg-panel-2/60 px-3 py-2 text-xs"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <Badge tone="warn" size="xs" className="font-mono font-semibold tabular-nums">
                          {f.duration(item.durationMs)}
                        </Badge>
                        {item.runtime && (
                          <Badge tone="unknown" size="xs" className="font-mono">
                            {item.runtime}
                          </Badge>
                        )}
                        <RelativeTime value={item.at} className="text-2xs text-faint" />
                      </div>
                      <div className="mt-1 truncate font-mono text-2xs text-fg-2" title={item.sql}>
                        {item.sql}
                      </div>
                    </div>

                    {(item.traceId || item.requestId || item.correlationId) && (
                      <Button
                        size="xs"
                        variant="ghost"
                        onClick={() =>
                          onOpenTrace(item.traceId, item.requestId ?? item.correlationId, item.sql)
                        }
                      >
                        <GitBranch className="size-3.5" />
                        <span>{t('mon.database.common.openTrace')}</span>
                      </Button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </Panel>
        </div>

        {/* Right Column */}
        <div className="flex flex-col gap-4 xl:col-span-4">
          {/* Primary & Replicas Topology */}
          <Panel
            title={t('mon.database.overview.replicationTitle')}
            icon={<Radio className="size-4" />}
            hint={t('mon.database.overview.replicationHint')}
            actions={
              rep && (
                <Badge tone={repTone} size="xs">
                  <StatusDot tone={repTone} size="xs" />
                  <span>{t(`mon.database.status.${rep.status}`)}</span>
                </Badge>
              )
            }
          >
            {!rep?.configured ? (
              <div className="rounded-xl border border-dashed border-border bg-panel-2/60 p-3 text-xs text-muted">
                {t('mon.database.overview.replicationDisabled')}
              </div>
            ) : (
              <div className="flex flex-col gap-3 text-xs">
                <div className="rounded-xl border border-border bg-panel-2/70 p-2.5">
                  <div className="font-2xs text-muted">{t('mon.database.overview.primaryNode')}</div>
                  <div className="mt-0.5 font-mono font-semibold text-fg">
                    {`${rep.primary.host}:${rep.primary.port}/${rep.primary.database}`}
                  </div>
                </div>

                <div className="rounded-xl border border-border bg-panel-2/70 p-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-muted">
                      {t('mon.database.overview.replicaNodes', { count: rep.replicas.length })}
                    </span>
                    <span className="font-mono font-semibold tabular-nums text-fg">
                      {rep.lagMs !== null ? f.duration(rep.lagMs) : NO_VALUE}
                    </span>
                  </div>
                  <div className="mt-1.5 flex flex-col gap-1">
                    {rep.replicas.map((r, i) => (
                      <div key={i} className="truncate font-mono text-2xs text-fg-2">
                        {`${r.host}:${r.port}/${r.database}`}
                      </div>
                    ))}
                  </div>
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    <Badge tone={rep.ioRunning ? 'ok' : rep.ioRunning === false ? 'crit' : 'unknown'} size="xs">
                      {`${t('mon.database.overview.ioThread')}: ${rep.ioRunning === null ? NO_VALUE : rep.ioRunning ? t('mon.database.common.yes') : t('mon.database.common.no')}`}
                    </Badge>
                    <Badge tone={rep.sqlRunning ? 'ok' : rep.sqlRunning === false ? 'crit' : 'unknown'} size="xs">
                      {`${t('mon.database.overview.sqlThread')}: ${rep.sqlRunning === null ? NO_VALUE : rep.sqlRunning ? t('mon.database.common.yes') : t('mon.database.common.no')}`}
                    </Badge>
                    <Badge tone={rep.circuitState === 'open' ? 'crit' : 'ok'} size="xs">
                      {`${t('mon.database.overview.circuitState')}: ${t(`mon.database.status.${rep.circuitState}`)}`}
                    </Badge>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2 rounded-xl border border-border/70 bg-panel-2/50 p-2.5 text-2xs">
                  <div>
                    <span className="text-muted">{t('mon.database.overview.routingReplica')}</span>
                    <div className="mt-0.5 font-mono font-semibold tabular-nums text-fg">
                      {`${f.compact(rep.routing.replicaReads)} (${repReadPct}%)`}
                    </div>
                  </div>
                  <div>
                    <span className="text-muted">{t('mon.database.overview.routingPrimary')}</span>
                    <div className="mt-0.5 font-mono font-semibold tabular-nums text-fg">
                      {f.compact(rep.routing.primaryReads)}
                    </div>
                  </div>
                  <div>
                    <span className="text-muted">{t('mon.database.overview.routingRaw')}</span>
                    <div className="mt-0.5 font-mono font-semibold tabular-nums text-fg">
                      {f.compact(rep.routing.readAfterWritePrimaryReads)}
                    </div>
                  </div>
                  <div>
                    <span className="text-muted">{t('mon.database.overview.routingFallback')}</span>
                    <div className="mt-0.5 font-mono font-semibold tabular-nums text-warn-fg">
                      {f.compact(rep.routing.fallbackCount)}
                    </div>
                  </div>
                </div>
              </div>
            )}
          </Panel>

          {/* Runtime Connections */}
          <Panel
            title={t('mon.database.overview.runtimesTitle')}
            icon={<Cpu className="size-4" />}
            hint={t('mon.database.overview.runtimesHint')}
          >
            {!overview?.runtimes.length ? (
              <PanelState
                status="empty"
                compact
                message={t('mon.database.overview.runtimesEmpty')}
              />
            ) : (
              <div className="flex flex-col gap-2">
                {overview.runtimes.map((rt) => {
                  const rTone = toneOf(rt.state);
                  return (
                    <div
                      key={rt.instance}
                      className="flex items-center justify-between gap-2 rounded-xl border border-border/70 bg-panel-2/60 px-3 py-2 text-xs"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <StatusDot tone={rTone} size="xs" />
                          <span className="font-mono font-semibold text-fg">{rt.runtime}</span>
                        </div>
                        <div className="truncate font-mono text-2xs text-muted">{rt.instance}</div>
                      </div>
                      <div className="flex shrink-0 items-center gap-2">
                        {rt.lastPingMs !== null && (
                          <span className="font-mono text-2xs tabular-nums text-fg-2">
                            {f.duration(rt.lastPingMs)}
                          </span>
                        )}
                        <Badge tone={rTone} size="xs">
                          {t(`mon.database.status.${rt.state}`)}
                        </Badge>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </Panel>

          {/* Quick Ops (Real endpoints only) */}
          <Panel
            title={t('mon.database.overview.quickOpsTitle')}
            icon={<ShieldCheck className="size-4" />}
            hint={t('mon.database.overview.quickOpsHint')}
          >
            <div className="flex flex-col gap-2">
              <Button
                size="sm"
                variant="secondary"
                disabled={pingLoading}
                onClick={onPing}
                className="justify-between"
              >
                <span className="flex items-center gap-2">
                  <Activity className="size-3.5" />
                  <span>{t('mon.database.common.pingDb')}</span>
                </span>
                <ArrowUpRight className="size-3.5 text-muted" />
              </Button>
              <Button
                size="sm"
                variant="secondary"
                onClick={() => onSelectTab('migrations')}
                className="justify-between"
              >
                <span className="flex items-center gap-2">
                  <ShieldCheck className="size-3.5" />
                  <span>{t('mon.database.overview.runPreflightBtn')}</span>
                </span>
                <ArrowUpRight className="size-3.5 text-muted" />
              </Button>
              <Button
                size="sm"
                variant="secondary"
                onClick={() => onSelectTab('queries')}
                className="justify-between"
              >
                <span className="flex items-center gap-2">
                  <FileText className="size-3.5" />
                  <span>{t('mon.database.overview.viewSlowLogsBtn')}</span>
                </span>
                <ArrowUpRight className="size-3.5 text-muted" />
              </Button>
              <Button
                size="sm"
                variant="secondary"
                onClick={onOpenBackups}
                className="justify-between"
              >
                <span className="flex items-center gap-2">
                  <ArchiveRestore className="size-3.5" />
                  <span>{t('mon.database.overview.openBackupsBtn')}</span>
                </span>
                <ArrowUpRight className="size-3.5 text-muted" />
              </Button>
            </div>
          </Panel>
        </div>
      </div>
    </div>
  );
};

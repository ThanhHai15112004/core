import React, { useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  FileText,
  Globe,
  PieChart,
} from 'lucide-react';
import { useLiveQuery } from '@core/data';
import { useFormat } from '@core/hooks/useFormat';
import { useLocale } from '@core/i18n/index';
import { cn } from '@core/lib/cn';
import { NO_VALUE } from '@core/lib/format';
import { TONE_CLASS, toneOf, type Tone } from '@core/theme';
import {
  Badge,
  Button,
  Hint,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Switch,
} from '@core/ui/primitives';
import {
  DataTable,
  Panel,
  PanelState,
  RelativeTime,
  SearchInput,
  StatusDot,
  type ColumnDef,
} from '@core/ui/blocks';
import {
  MetricChart,
  type ChartColor,
  type ChartThreshold,
  type MetricOption,
  type TimeSeries,
} from '@core/ui/charts';
import { TRAFFIC_KEYS, trafficApi } from '../../services/traffic.api';
import type {
  EndpointRowDto,
  EndpointSort,
  StatusClass,
  TimeseriesMetric,
  TrafficInsightsDto,
  TrafficSummaryDto,
} from '../../types/traffic.types';

const METHOD_OPTIONS = ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'] as const;

const STATUS_CLASS_TONE: Record<StatusClass, Tone> = {
  '2xx': 'ok',
  '3xx': 'info',
  '4xx': 'warn',
  '5xx': 'crit',
};

const STATUS_CLASS_COLOR: Record<StatusClass, ChartColor> = {
  '2xx': 'series-3',
  '3xx': 'series-1',
  '4xx': 'series-4',
  '5xx': 'series-5',
};

const LATENCY_COLOR: Record<string, ChartColor> = {
  p95: 'series-1',
  p50: 'series-3',
  p99: 'series-2',
};

interface TrafficOverviewTabProps {
  range: string;
  includeInternal: boolean;
  onIncludeInternalChange: (next: boolean) => void;
  summary: TrafficSummaryDto | undefined;
  insights: TrafficInsightsDto | undefined;
  onSelectEndpoint: (routeId: string) => void;
  onOpenLogs: (route?: string, statusFilter?: string) => void;
}

export const TrafficOverviewTab: React.FC<TrafficOverviewTabProps> = ({
  range,
  includeInternal,
  onIncludeInternalChange,
  summary,
  insights,
  onSelectEndpoint,
  onOpenLogs,
}) => {
  const { t } = useLocale();
  const f = useFormat();

  const [chartMetric, setChartMetric] = useState<TimeseriesMetric>('requests');
  const [sort, setSort] = useState<EndpointSort>('p95');
  const [methodFilter, setMethodFilter] = useState<string>('all');
  const [search, setSearch] = useState('');

  const activeMethod = methodFilter === 'all' ? '' : methodFilter;

  const seriesQuery = useLiveQuery(
    TRAFFIC_KEYS.timeseries(range, chartMetric, includeInternal, activeMethod),
    () =>
      trafficApi.getTimeseries({
        range,
        metric: chartMetric,
        includeInternal,
        method: activeMethod || undefined,
      }),
    { tier: 'live' },
  );

  const endpointsQuery = useLiveQuery(
    TRAFFIC_KEYS.endpoints(range, sort, includeInternal, activeMethod),
    () =>
      trafficApi.getEndpoints({
        range,
        sort,
        includeInternal,
        method: activeMethod || undefined,
      }),
    { tier: 'live' },
  );

  const metricOptions: MetricOption<TimeseriesMetric>[] = useMemo(
    () => [
      { id: 'requests', label: t('mon.traffic.overview.modeRequests') },
      { id: 'latency', label: t('mon.traffic.overview.modeLatency') },
      { id: 'errors', label: t('mon.traffic.overview.modeErrors') },
      { id: 'status', label: t('mon.traffic.overview.modeStatus') },
    ],
    [t],
  );

  const formatChartVal = (v: number | null | undefined): string => {
    if (v === null || v === undefined) return NO_VALUE;
    if (chartMetric === 'latency') return f.duration(v);
    if (chartMetric === 'errors') return f.percent(v);
    return f.rate(v);
  };

  const chartSeries: TimeSeries[] | undefined = useMemo(() => {
    const raw = seriesQuery.data?.series;
    if (!raw) return undefined;
    if (chartMetric === 'status') {
      return raw.map((s) => ({
        id: s.id,
        label: s.id.toUpperCase(),
        color: STATUS_CLASS_COLOR[s.id as StatusClass] ?? 'series-1',
        area: true,
        points: s.points.map((p) => ({ t: p.t, v: p.value })),
      }));
    }
    if (chartMetric === 'latency') {
      return raw.map((s) => ({
        id: s.id,
        label: s.id.toUpperCase(),
        color: LATENCY_COLOR[s.id] ?? 'series-4',
        area: s.id === 'p95',
        points: s.points.map((p) => ({ t: p.t, v: p.value })),
      }));
    }
    return raw.map((s) => ({
      id: s.id,
      label:
        chartMetric === 'errors'
          ? t('mon.traffic.overview.seriesErrors')
          : t('mon.traffic.overview.seriesRps'),
      color: chartMetric === 'errors' ? 'series-5' : 'series-1',
      area: true,
      points: s.points.map((p) => ({ t: p.t, v: p.value })),
    }));
  }, [seriesQuery.data, chartMetric, t]);

  const chartStats = useMemo(() => {
    const ts = seriesQuery.data;
    if (!ts) return undefined;
    const fmt = (v: number | null) => {
      if (v === null) return NO_VALUE;
      if (chartMetric === 'latency') return f.duration(v);
      if (chartMetric === 'errors') return f.percent(v);
      return f.rate(v);
    };
    return [
      { label: t('mon.traffic.overview.statCurrent'), value: fmt(ts.current) },
      { label: t('mon.traffic.overview.statAverage'), value: fmt(ts.average) },
      { label: t('mon.traffic.overview.statPeak'), value: fmt(ts.peak) },
    ];
  }, [seriesQuery.data, chartMetric, t, f]);

  const thresholds: ChartThreshold[] = useMemo(() => {
    const cfg = summary?.settings;
    if (!cfg) return [];
    if (chartMetric === 'latency' && cfg.endpointP95WarnMs > 0) {
      return [
        {
          value: cfg.endpointP95WarnMs,
          label: t('mon.traffic.overview.warnThreshold', {
            value: f.duration(cfg.endpointP95WarnMs),
          }),
          tone: 'warn',
        },
      ];
    }
    if (chartMetric === 'errors') {
      const list: ChartThreshold[] = [];
      if (cfg.errorRateWarnPercent > 0) {
        list.push({
          value: cfg.errorRateWarnPercent,
          label: t('mon.traffic.overview.warnThreshold', { value: `${cfg.errorRateWarnPercent}%` }),
          tone: 'warn',
        });
      }
      if (cfg.errorRateCritPercent > 0) {
        list.push({
          value: cfg.errorRateCritPercent,
          label: t('mon.traffic.overview.critThreshold', { value: `${cfg.errorRateCritPercent}%` }),
          tone: 'crit',
        });
      }
      return list;
    }
    return [];
  }, [summary?.settings, chartMetric, t, f]);

  const endpointColumns = useMemo<ColumnDef<EndpointRowDto>[]>(
    () => [
      {
        id: 'method',
        header: t('mon.traffic.overview.colMethod'),
        accessorKey: 'method',
        meta: { width: '82px', mono: true },
        cell: ({ row }) => (
          <Badge tone="info" size="xs" className="font-mono font-semibold">
            {row.original.method}
          </Badge>
        ),
      },
      {
        id: 'route',
        header: t('mon.traffic.overview.colRoute'),
        accessorKey: 'route',
        meta: { truncate: true },
        cell: ({ row }) => {
          const ep = row.original;
          return (
            <div className="min-w-0">
              <div className="truncate font-mono text-xs font-medium text-fg" title={ep.route}>
                {ep.route}
              </div>
              <div className="mt-0.5 flex items-center gap-1.5 text-2xs text-muted">
                <span className="font-mono">{ep.module}</span>
                {ep.internal && (
                  <Badge size="xs">{t('mon.traffic.common.internalTag')}</Badge>
                )}
              </div>
            </div>
          );
        },
      },
      {
        id: 'status',
        header: t('mon.traffic.overview.colStatus'),
        accessorKey: 'status',
        meta: { width: '132px' },
        cell: ({ row }) => {
          const tone = toneOf(row.original.status);
          return (
            <Badge tone={tone} size="xs">
              <StatusDot tone={tone} size="xs" />
              <span>{t(`mon.traffic.status.${row.original.status}`)}</span>
            </Badge>
          );
        },
      },
      {
        id: 'rps',
        header: t('mon.traffic.overview.colRps'),
        accessorFn: (row) => row.stats.requestsPerSecond,
        meta: { align: 'right', mono: true, width: '92px' },
        cell: ({ row }) => f.rate(row.original.stats.requestsPerSecond),
      },
      {
        id: 'requests',
        header: t('mon.traffic.overview.colRequests'),
        accessorFn: (row) => row.stats.requests,
        meta: { align: 'right', mono: true, width: '92px' },
        cell: ({ row }) => f.compact(row.original.stats.requests),
      },
      {
        id: 'p95',
        header: t('mon.traffic.overview.colP95'),
        accessorFn: (row) => row.stats.p95LatencyMs ?? -1,
        meta: { align: 'right', mono: true, width: '92px' },
        cell: ({ row }) => f.duration(row.original.stats.p95LatencyMs),
      },
      {
        id: 'p99',
        header: t('mon.traffic.overview.colP99'),
        accessorFn: (row) => row.stats.p99LatencyMs ?? -1,
        meta: { align: 'right', mono: true, width: '92px' },
        cell: ({ row }) => f.duration(row.original.stats.p99LatencyMs),
      },
      {
        id: 'errorRate',
        header: t('mon.traffic.overview.col5xx'),
        accessorFn: (row) => row.stats.errorRatePercent,
        meta: { align: 'right', mono: true, width: '94px' },
        cell: ({ row }) => {
          const errPct = row.original.stats.errorRatePercent;
          return (
            <span className={cn('font-semibold', errPct > 0 ? 'text-crit-fg' : 'text-fg-2')}>
              {f.percent(errPct)}
            </span>
          );
        },
      },
      {
        id: 'clientErrors',
        header: t('mon.traffic.overview.col4xx'),
        accessorFn: (row) => row.stats.clientErrors,
        meta: { align: 'right', mono: true, width: '78px' },
        cell: ({ row }) => f.compact(row.original.stats.clientErrors),
      },
      {
        id: 'logs',
        header: t('mon.traffic.overview.colActions'),
        meta: { align: 'right', width: '104px' },
        cell: ({ row }) => {
          const ep = row.original;
          const has5xx = ep.stats.serverErrors > 0;
          return (
            <div onClick={(e) => e.stopPropagation()}>
              <Button
                size="xs"
                variant={has5xx ? 'destructive-outline' : 'ghost'}
                onClick={() => onOpenLogs(ep.route, has5xx ? '5xx' : undefined)}
              >
                <FileText />
                <span>{t('mon.traffic.common.openLogs')}</span>
              </Button>
            </div>
          );
        },
      },
    ],
    [t, f, onOpenLogs],
  );

  const sortOptions: Array<{ id: EndpointSort; label: string }> = useMemo(
    () => [
      { id: 'p95', label: t('mon.traffic.overview.sortP95') },
      { id: 'errors', label: t('mon.traffic.overview.sortErrors') },
      { id: 'traffic', label: t('mon.traffic.overview.sortTraffic') },
      { id: 'latency', label: t('mon.traffic.overview.sortLatency') },
    ],
    [t],
  );

  const problems = insights?.problems ?? [];
  const statusClasses = summary?.statusClasses ?? [];
  const last24h = insights?.last24h;
  const rows = endpointsQuery.data ?? [];

  return (
    <div className="flex flex-col gap-4">
      {/* Top 2-Column Bento (68% / 32%) */}
      <div className="grid grid-cols-1 items-start gap-4 xl:grid-cols-12">
        <MetricChart
          title={t('mon.traffic.overview.chartTitle')}
          icon={<Activity className="size-4" />}
          hint={t('mon.traffic.overview.chartHint')}
          className="xl:col-span-8"
          metrics={metricOptions}
          value={chartMetric}
          onChange={setChartMetric}
          series={chartSeries}
          stats={chartStats}
          thresholds={thresholds}
          error={seriesQuery.error}
          onRetry={() => void seriesQuery.refetch()}
          format={formatChartVal}
          legend={chartMetric === 'latency' || chartMetric === 'status'}
          height="lg"
          emptyMessage={t('mon.traffic.overview.chartEmpty')}
        />

        <div className="flex flex-col gap-4 xl:col-span-4">
          {/* Active Problems */}
          <Panel
            title={t('mon.traffic.overview.problemsTitle')}
            icon={<AlertTriangle className="size-4 text-warn-fg" />}
            hint={t('mon.traffic.overview.problemsHint')}
            actions={
              <Badge tone={problems.length > 0 ? 'crit' : 'ok'} size="xs" className="tabular-nums">
                {problems.length}
              </Badge>
            }
          >
            {problems.length === 0 ? (
              <div className="flex flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-border bg-panel-2 px-4 py-6 text-center">
                <CheckCircle2 className="size-6 text-ok-fg" />
                <p className="text-xs text-muted">{t('mon.traffic.overview.problemsEmpty')}</p>
              </div>
            ) : (
              <ul className="flex max-h-[210px] flex-col gap-2 overflow-y-auto pr-1">
                {problems.map((p, idx) => {
                  const tone: Tone = p.severity === 'critical' ? 'crit' : 'warn';
                  const content = (
                    <>
                      <div className="flex items-start justify-between gap-2">
                        <span className={cn('text-xs font-semibold', TONE_CLASS[tone].fg)}>
                          {p.title}
                        </span>
                        {p.since && (
                          <RelativeTime value={p.since} className="shrink-0 text-2xs text-faint" />
                        )}
                      </div>
                      <p className="mt-1 text-2xs leading-relaxed text-fg-2">{p.message}</p>
                    </>
                  );
                  const baseClass = cn(
                    'w-full rounded-xl border border-border border-l-[3px] bg-panel-2 p-2.5 text-left',
                    tone === 'crit' ? 'border-l-crit' : 'border-l-warn',
                    p.routeId && 'cursor-pointer transition-colors hover:border-border-strong hover:bg-panel',
                  );
                  return (
                    <li key={`${p.kind}-${p.routeId ?? idx}`}>
                      {p.routeId ? (
                        <button
                          type="button"
                          onClick={() => onSelectEndpoint(p.routeId!)}
                          className={baseClass}
                        >
                          {content}
                        </button>
                      ) : (
                        <div className={baseClass}>{content}</div>
                      )}
                    </li>
                  );
                })}
              </ul>
            )}
          </Panel>

          {/* Status Breakdown & 24h Peak */}
          <Panel
            title={t('mon.traffic.overview.statusBreakdownTitle')}
            icon={<PieChart className="size-4" />}
            hint={t('mon.traffic.overview.statusBreakdownHint')}
          >
            <div className="flex flex-col gap-3">
              {/* Stacked proportional bar */}
              <div className="flex h-2.5 w-full overflow-hidden rounded-full bg-panel-3">
                {statusClasses.map((sc) => {
                  if (sc.percent <= 0) return null;
                  return (
                    <div
                      key={sc.class}
                      className={cn('h-full', TONE_CLASS[STATUS_CLASS_TONE[sc.class]].bg)}
                      style={{ width: `${sc.percent}%` }}
                    />
                  );
                })}
              </div>

              <div className="grid grid-cols-2 gap-2">
                {statusClasses.map((sc) => {
                  const tone = STATUS_CLASS_TONE[sc.class];
                  return (
                    <div
                      key={sc.class}
                      className="flex items-center justify-between gap-2 rounded-lg border border-border/60 bg-panel-2/60 px-2.5 py-1.5 text-xs"
                    >
                      <span className="flex items-center gap-1.5">
                        <StatusDot tone={tone} size="xs" />
                        <span className="font-mono font-semibold text-fg">{sc.class}</span>
                      </span>
                      <span className="font-mono text-2xs tabular-nums text-muted">
                        {`${f.percent(sc.percent)} · ${f.compact(sc.count)}`}
                      </span>
                    </div>
                  );
                })}
              </div>

              {last24h && (
                <div className="flex flex-wrap items-center gap-1.5 border-t border-border/60 pt-2.5 text-2xs">
                  <Badge size="xs" className="tabular-nums">
                    {t('mon.traffic.overview.total24h', { total: f.compact(last24h.total) })}
                  </Badge>
                  {last24h.peak && (
                    <Badge tone="info" size="xs" className="tabular-nums">
                      {t('mon.traffic.overview.peak24h', {
                        rps: f.rate(last24h.peak.requestsPerSecond),
                      })}
                    </Badge>
                  )}
                  {last24h.slowest && (
                    <Badge tone="warn" size="xs" className="tabular-nums">
                      {t('mon.traffic.overview.slowest24h', {
                        p95: f.duration(last24h.slowest.p95LatencyMs),
                      })}
                    </Badge>
                  )}
                </div>
              )}
            </div>
          </Panel>
        </div>
      </div>

      {/* Bottom Panel: Endpoints Table */}
      <Panel
        title={t('mon.traffic.overview.endpointsTitle')}
        icon={<Globe className="size-4" />}
        hint={t('mon.traffic.overview.endpointsHint')}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Hint content={t('mon.traffic.common.hideInternalHint')}>
              <label
                htmlFor="traffic-hide-internal-switch"
                className="flex cursor-pointer items-center gap-2 rounded-lg border border-border bg-panel-2 px-2.5 py-1 text-xs font-medium text-fg"
              >
                <span>{t('mon.traffic.common.hideInternal')}</span>
                <Switch
                  id="traffic-hide-internal-switch"
                  checked={!includeInternal}
                  onCheckedChange={(checked) => onIncludeInternalChange(!checked)}
                />
              </label>
            </Hint>

            <Select value={methodFilter} onValueChange={setMethodFilter}>
              <SelectTrigger size="sm" className="w-32">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">{t('mon.traffic.common.allMethods')}</SelectItem>
                {METHOD_OPTIONS.map((m) => (
                  <SelectItem key={m} value={m}>
                    {m}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            <div className="flex flex-wrap items-center gap-1 rounded-lg border border-border bg-panel-2 p-0.5">
              {sortOptions.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setSort(opt.id)}
                  className={cn(
                    'rounded-md px-2.5 py-1 text-xs font-medium transition-colors',
                    sort === opt.id
                      ? 'bg-primary text-primary-fg shadow-sm'
                      : 'text-muted hover:text-fg',
                  )}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            <SearchInput
              value={search}
              onChange={setSearch}
              placeholder={t('mon.traffic.overview.searchPlaceholder')}
              className="w-56"
            />
          </div>
        }
      >
        {endpointsQuery.isPending && !endpointsQuery.data ? (
          <PanelState status="loading" skeleton="rows" />
        ) : endpointsQuery.error && !endpointsQuery.data ? (
          <PanelState
            status="error"
            error={endpointsQuery.error}
            onRetry={() => void endpointsQuery.refetch()}
          />
        ) : (
          <DataTable
            data={rows}
            columns={endpointColumns}
            getRowId={(row) => row.id}
            onRowClick={(row) => onSelectEndpoint(row.id)}
            globalFilter={search}
            rowTone={(row) => {
              const tone = toneOf(row.status);
              return tone === 'warn' || tone === 'crit' ? tone : undefined;
            }}
            maxHeight={460}
            virtual={rows.length > 40}
            emptyMessage={t('mon.traffic.overview.endpointsEmpty')}
          />
        )}
      </Panel>
    </div>
  );
};

import React, { useMemo, useState } from 'react';
import { Activity, AlertTriangle, ArrowUpRight, FileText } from 'lucide-react';
import { useLiveQuery } from '@core/data';
import { useFormat } from '@core/hooks/useFormat';
import { useLocale } from '@core/i18n/index';
import { cn } from '@core/lib/cn';
import { NO_VALUE } from '@core/lib/format';
import { TONE_CLASS, toneOf, type Tone } from '@core/theme';
import { Badge, Button } from '@core/ui/primitives';
import {
  DetailSection,
  DetailSheet,
  KeyValueGrid,
  PanelState,
  StatGrid,
  StatTile,
  type StatDelta,
} from '@core/ui/blocks';
import {
  MetricChart,
  type MetricOption,
  type TimeSeries,
} from '@core/ui/charts';
import { TRAFFIC_KEYS, trafficApi } from '../../services/traffic.api';
import type { TimeseriesMetric } from '../../types/traffic.types';

type EndpointChartMode = 'requests' | 'latency' | 'errors';

function buildDelta(
  value: number | null | undefined,
  lowerIsBetter: boolean,
  suffix = '%',
): StatDelta | null {
  if (value === null || value === undefined || !Number.isFinite(value) || value === 0) return null;
  const rounded = Math.abs(value) >= 10 ? Math.round(value) : Number(value.toFixed(1));
  const good = lowerIsBetter ? rounded < 0 : rounded > 0;
  return {
    text: `${rounded > 0 ? '+' : ''}${rounded}${suffix}`,
    direction: rounded > 0 ? 'up' : 'down',
    good,
  };
}

function statusBadgeTone(statusCode: number): Tone {
  if (statusCode >= 500) return 'crit';
  if (statusCode >= 400) return 'warn';
  if (statusCode >= 300) return 'info';
  return 'ok';
}

interface EndpointDetailDrawerProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  routeId: string | null;
  range: string;
  onOpenLogs: (route: string, statusFilter?: string) => void;
}

export const EndpointDetailDrawer: React.FC<EndpointDetailDrawerProps> = ({
  open,
  onOpenChange,
  routeId,
  range,
  onOpenLogs,
}) => {
  const { t } = useLocale();
  const f = useFormat();
  const [chartMode, setChartMode] = useState<EndpointChartMode>('requests');

  const detailQuery = useLiveQuery(
    TRAFFIC_KEYS.endpointDetail(routeId ?? '', range),
    () => trafficApi.getEndpointDetail(routeId!, range),
    { enabled: open && Boolean(routeId), tier: 'live' },
  );

  const seriesQuery = useLiveQuery(
    TRAFFIC_KEYS.timeseries(range, chartMode, true, '', routeId ?? ''),
    () =>
      trafficApi.getTimeseries({
        range,
        metric: chartMode,
        includeInternal: true,
        routeId: routeId!,
      }),
    { enabled: open && Boolean(routeId), tier: 'live' },
  );

  const detail = detailQuery.data;
  const statusTone: Tone = detail ? toneOf(detail.status) : 'unknown';

  const chartOptions: MetricOption<EndpointChartMode>[] = useMemo(
    () => [
      { id: 'requests', label: t('mon.traffic.overview.modeRequests') },
      { id: 'latency', label: t('mon.traffic.overview.modeLatency') },
      { id: 'errors', label: t('mon.traffic.overview.modeErrors') },
    ],
    [t],
  );

  const series: TimeSeries[] | undefined = useMemo(() => {
    const raw = seriesQuery.data?.series;
    if (!raw) return undefined;
    if (chartMode === 'latency') {
      const colors = { p95: 'series-1', p50: 'series-3', p99: 'series-2' } as const;
      return raw.map((s) => ({
        id: s.id,
        label: s.id.toUpperCase(),
        color: colors[s.id as keyof typeof colors] ?? 'series-4',
        area: s.id === 'p95',
        points: s.points.map((p) => ({ t: p.t, v: p.value })),
      }));
    }
    return raw.map((s) => ({
      id: s.id,
      label:
        chartMode === 'errors'
          ? t('mon.traffic.overview.seriesErrors')
          : t('mon.traffic.overview.seriesRps'),
      color: chartMode === 'errors' ? 'series-5' : 'series-1',
      area: true,
      points: s.points.map((p) => ({ t: p.t, v: p.value })),
    }));
  }, [seriesQuery.data, chartMode, t]);

  const formatChartVal = (v: number | null | undefined, metric: TimeseriesMetric): string => {
    if (v === null || v === undefined) return NO_VALUE;
    if (metric === 'latency') return f.duration(v);
    if (metric === 'errors') return f.percent(v);
    return f.rate(v);
  };

  const maxStatusCount = Math.max(1, ...(detail?.topStatuses.map((s) => s.count) ?? [1]));

  return (
    <DetailSheet
      open={open}
      onOpenChange={onOpenChange}
      width="xl"
      title={
        detail ? (
          <span className="flex items-center gap-2">
            <Badge tone="info" size="sm" className="font-mono font-semibold">
              {detail.method}
            </Badge>
            <span className="truncate font-mono text-sm">{detail.route}</span>
          </span>
        ) : (
          <span className="font-mono text-sm">{routeId ?? NO_VALUE}</span>
        )
      }
      subtitle={
        detail
          ? t('mon.traffic.drawer.subtitle', {
              module: detail.module,
              range: detail.range,
            })
          : undefined
      }
      status={
        detail ? { tone: statusTone, label: t(`mon.traffic.status.${detail.status}`) } : undefined
      }
      actions={
        detail && (
          <div className="flex flex-wrap items-center gap-2">
            {detail.internal && (
              <Badge size="xs">{t('mon.traffic.common.internalTag')}</Badge>
            )}
            <Button size="xs" variant="default" onClick={() => onOpenLogs(detail.route)}>
              <FileText />
              <span>{t('mon.traffic.common.openRouteLogs')}</span>
              <ArrowUpRight />
            </Button>
            {detail.stats.serverErrors > 0 && (
              <Button
                size="xs"
                variant="destructive-outline"
                onClick={() => onOpenLogs(detail.route, '5xx')}
              >
                <FileText />
                <span>{t('mon.traffic.common.open5xxLogs')}</span>
                <ArrowUpRight />
              </Button>
            )}
          </div>
        )
      }
    >
      {detailQuery.isPending && !detail ? (
        <PanelState status="loading" skeleton="block" />
      ) : detailQuery.error && !detail ? (
        <PanelState
          status="error"
          error={detailQuery.error}
          onRetry={() => void detailQuery.refetch()}
        />
      ) : detail ? (
        <div className="flex flex-col gap-5">
          {detail.reasons.length > 0 && (
            <DetailSection title={t('mon.traffic.drawer.reasonsTitle')}>
              <div className="flex flex-col gap-2">
                {detail.reasons.map((r) => (
                  <div
                    key={r.code}
                    className={cn(
                      'flex items-start gap-2 rounded-xl border border-border border-l-[3px] bg-panel-2 p-3 text-xs',
                      statusTone === 'crit'
                        ? 'border-l-crit text-crit-fg'
                        : statusTone === 'warn'
                          ? 'border-l-warn text-warn-fg'
                          : 'border-l-info text-fg-2',
                    )}
                  >
                    <AlertTriangle className="mt-0.5 size-3.5 shrink-0" />
                    <div className="min-w-0">
                      <div className="font-mono text-2xs text-muted">{r.code}</div>
                      <p className="mt-0.5 text-fg">{r.message}</p>
                    </div>
                  </div>
                ))}
              </div>
            </DetailSection>
          )}

          <StatGrid columns={4} className="mb-0 grid-cols-2 lg:grid-cols-4">
            <StatTile
              label={t('mon.traffic.drawer.kpiRps')}
              value={f.rate(detail.stats.requestsPerSecond)}
              delta={buildDelta(detail.comparison.requestsPercent, false)}
            />
            <StatTile
              label={t('mon.traffic.drawer.kpiP95')}
              value={f.duration(detail.stats.p95LatencyMs)}
              delta={buildDelta(detail.comparison.p95Percent, true)}
            />
            <StatTile
              label={t('mon.traffic.drawer.kpi5xx')}
              value={f.percent(detail.stats.errorRatePercent)}
              tone={detail.stats.serverErrors > 0 ? 'crit' : 'ok'}
              delta={buildDelta(detail.comparison.errorRateDelta, true, 'pp')}
            />
            <StatTile
              label={t('mon.traffic.drawer.kpiToday')}
              value={f.compact(detail.requestsToday)}
            />
          </StatGrid>

          <MetricChart
            title={t('mon.traffic.drawer.chartTitle')}
            icon={<Activity className="size-4" />}
            metrics={chartOptions}
            value={chartMode}
            onChange={setChartMode}
            series={series}
            error={seriesQuery.error}
            onRetry={() => void seriesQuery.refetch()}
            format={(v) => formatChartVal(v, chartMode)}
            legend={chartMode === 'latency'}
            height="sm"
            emptyMessage={t('mon.traffic.overview.chartEmpty')}
          />

          <DetailSection title={t('mon.traffic.drawer.metricsTitle')}>
            <KeyValueGrid
              columns={3}
              items={[
                {
                  label: t('mon.traffic.drawer.fields.avgLatency'),
                  value: f.duration(detail.stats.avgLatencyMs),
                  mono: true,
                },
                {
                  label: t('mon.traffic.drawer.fields.p50Latency'),
                  value: f.duration(detail.stats.p50LatencyMs),
                  mono: true,
                },
                {
                  label: t('mon.traffic.drawer.fields.p95Latency'),
                  value: f.duration(detail.stats.p95LatencyMs),
                  mono: true,
                },
                {
                  label: t('mon.traffic.drawer.fields.p99Latency'),
                  value: f.duration(detail.stats.p99LatencyMs),
                  mono: true,
                },
                {
                  label: t('mon.traffic.drawer.fields.totalRequests'),
                  value: f.compact(detail.stats.requests),
                  mono: true,
                },
                {
                  label: t('mon.traffic.drawer.fields.clientErrors'),
                  value: `${f.compact(detail.stats.clientErrors)} (${f.percent(detail.stats.clientErrorRatePercent)})`,
                  mono: true,
                },
                {
                  label: t('mon.traffic.drawer.fields.serverErrors'),
                  value: `${f.compact(detail.stats.serverErrors)} (${f.percent(detail.stats.errorRatePercent)})`,
                  mono: true,
                },
                {
                  label: t('mon.traffic.drawer.fields.module'),
                  value: detail.module,
                  mono: true,
                },
              ]}
            />
          </DetailSection>

          <DetailSection title={t('mon.traffic.drawer.topStatusesTitle')}>
            {detail.topStatuses.length === 0 ? (
              <PanelState status="empty" compact message={t('mon.traffic.drawer.topStatusesEmpty')} />
            ) : (
              <div className="flex flex-col gap-2">
                {detail.topStatuses.map((s) => {
                  const pct = Math.max(4, Math.round((s.count / maxStatusCount) * 100));
                  const tone = statusBadgeTone(s.status);
                  const isError = s.status >= 400;
                  return (
                    <div
                      key={s.status}
                      className="flex items-center gap-3 rounded-lg border border-border/60 bg-panel-2/60 px-3 py-2 text-xs"
                    >
                      <Badge tone={tone} size="xs" className="w-12 justify-center font-mono">
                        {s.status}
                      </Badge>
                      <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-panel-3">
                        <div
                          className={cn('h-full rounded-full', TONE_CLASS[tone].bg)}
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                      <span className="w-16 text-right font-mono font-semibold tabular-nums text-fg">
                        {f.compact(s.count)}
                      </span>
                      {isError && (
                        <Button
                          size="xs"
                          variant="ghost"
                          onClick={() => onOpenLogs(detail.route, String(s.status))}
                        >
                          <FileText />
                          <span>{t('mon.traffic.common.openLogs')}</span>
                        </Button>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </DetailSection>
        </div>
      ) : null}
    </DetailSheet>
  );
};

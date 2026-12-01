import React, { useCallback, useMemo, useState } from 'react';
import { useLocale } from '@core/i18n/index';
import { useLiveQuery } from '@core/data';
import { useFormat } from '@core/hooks/useFormat';
import { NO_VALUE } from '@core/lib/format';
import { MetricChart, type ChartColor, type ChartThreshold, type MetricOption, type TimeSeries } from '@core/ui/charts';
import { MONITORING_KEYS, useMonitoring } from '../../context/monitoring-context';
import { monitoringApi } from '../../services/monitoring.api';
import type { PerfChartMetric, PerformanceOverviewDto, RuntimeSeriesDto } from '../../types/monitoring.types';

const SYNC_GROUP = 'overview-telemetry';

type RuntimeMetricMode = 'cpu' | 'mem' | 'elp99';
type TrafficMetricMode = 'status' | 'requests';
type InfraMetricMode = Extract<PerfChartMetric, 'dbLatency' | 'queueDepth' | 'gc'>;

const RUNTIME_COLORS: Record<string, ChartColor> = {
  api: 'series-1',
  worker: 'series-3',
  scheduler: 'series-2',
};

const STATUS_COLORS: Record<string, ChartColor> = {
  '2xx': 'ok',
  '3xx': 'info',
  '4xx': 'warn',
  '5xx': 'crit',
};

const LATENCY_COLORS: Record<string, ChartColor> = {
  p50: 'series-1',
  p95: 'series-2',
  p99: 'warn',
};

interface OverviewChartsGridProps {
  range: string;
  includeInternal: boolean;
  runtimeMetrics?: RuntimeSeriesDto;
  runtimeMetricsError?: unknown;
  onRetryRuntimeMetrics: () => void;
  perf?: PerformanceOverviewDto;
}

function lastNonNull(values: Array<number | null>): number | null {
  for (let i = values.length - 1; i >= 0; i -= 1) {
    if (values[i] !== null) return values[i];
  }
  return null;
}

/**
 * Lưới 2×2 biểu đồ cốt lõi đồng bộ trục thời gian (`group="overview-telemetry"`):
 *   (1) Runtime Compute (CPU / RAM / EventLoop) — luôn có data trực tiếp từ Redis Heartbeat
 *   (2) HTTP Traffic & Status Breakdown (2xx/3xx/4xx/5xx stacked bar hoặc Total RPS)
 *   (3) API Latency Percentiles (P50 / P95 / P99) kèm đường ngưỡng SLO
 *   (4) Data & Queue Latency (DB Latency / Queue Depth / GC Pause) đối chiếu cùng trục thời gian
 */
export const OverviewChartsGrid: React.FC<OverviewChartsGridProps> = ({
  range,
  includeInternal,
  runtimeMetrics,
  runtimeMetricsError,
  onRetryRuntimeMetrics,
  perf,
}) => {
  const { t } = useLocale();
  const f = useFormat();
  const { runtimes } = useMonitoring();

  const [rtMode, setRtMode] = useState<RuntimeMetricMode>('cpu');
  const [trafficMode, setTrafficMode] = useState<TrafficMetricMode>('status');
  const [infraMode, setInfraMode] = useState<InfraMetricMode>('dbLatency');

  const trafficQuery = useLiveQuery(
    MONITORING_KEYS.trafficSeries(range, trafficMode, includeInternal),
    () => monitoringApi.getTrafficTimeseries(range, trafficMode, includeInternal),
  );

  const latencyQuery = useLiveQuery(
    MONITORING_KEYS.trafficSeries(range, 'latency', includeInternal),
    () => monitoringApi.getTrafficTimeseries(range, 'latency', includeInternal),
  );

  const infraQuery = useLiveQuery(
    MONITORING_KEYS.perfSeries(range, infraMode),
    () => monitoringApi.getPerformanceTimeseries(range, infraMode),
  );

  // --- 1. Runtime Compute Chart ---
  const rtOptions: MetricOption<RuntimeMetricMode>[] = useMemo(
    () => [
      { id: 'cpu', label: t('mon.overview.charts.cpu') },
      { id: 'mem', label: t('mon.overview.charts.memory') },
      { id: 'elp99', label: t('mon.overview.charts.eventLoop') },
    ],
    [t],
  );

  const formatRt = useCallback(
    (v: number | null | undefined): string => {
      if (v === null || v === undefined) return NO_VALUE;
      if (rtMode === 'cpu') return f.percent(v);
      if (rtMode === 'mem') return `${Math.round(v)} MB`;
      return f.duration(v);
    },
    [rtMode, f],
  );

  const rtSeries: TimeSeries[] | undefined = useMemo(() => {
    if (!runtimeMetrics) return undefined;
    return Object.entries(runtimeMetrics).map(([id, samples]) => ({
      id,
      label: id.toUpperCase(),
      color: RUNTIME_COLORS[id] ?? 'series-6',
      area: id === 'api',
      points: samples.map((s) => ({ t: s.t, v: s[rtMode] })),
    }));
  }, [runtimeMetrics, rtMode]);

  const rtStats = useMemo(() => {
    if (!runtimeMetrics) return undefined;
    const rtById = new Map((runtimes?.runtimes ?? []).map((r) => [r.id, r]));
    return Object.entries(runtimeMetrics).map(([id, samples]) => {
      const latest = formatRt(lastNonNull(samples.map((s) => s[rtMode])));
      const res = rtById.get(id)?.resources;
      const memInfo =
        rtMode === 'mem' && res?.memoryLimitMb
          ? `${latest}/${Math.round(res.memoryLimitMb)} MB`
          : rtMode === 'cpu' && res?.rssMb !== null && res?.rssMb !== undefined && res.memoryLimitMb
            ? `${latest} · ${Math.round(res.rssMb)}/${Math.round(res.memoryLimitMb)} MB`
            : latest;
      return {
        label: id.toUpperCase(),
        value: memInfo,
      };
    });
  }, [runtimeMetrics, runtimes?.runtimes, rtMode, formatRt]);

  const rtThresholds: ChartThreshold[] = useMemo(() => {
    const th = runtimes?.thresholds;
    if (!th) return [];
    if (rtMode === 'cpu' && th.cpuPercent > 0) {
      return [{ value: th.cpuPercent, label: t('mon.overview.charts.warnThreshold', { value: `${th.cpuPercent}%` }), tone: 'warn' }];
    }
    if (rtMode === 'elp99' && th.eventLoopMs > 0) {
      return [{ value: th.eventLoopMs, label: t('mon.overview.charts.warnThreshold', { value: f.duration(th.eventLoopMs) }), tone: 'warn' }];
    }
    return [];
  }, [runtimes?.thresholds, rtMode, t, f]);

  // --- 2. HTTP Traffic & Status Chart ---
  const trafficOptions: MetricOption<TrafficMetricMode>[] = useMemo(
    () => [
      { id: 'status', label: t('mon.overview.charts.statusMode') },
      { id: 'requests', label: t('mon.overview.charts.rpsMode') },
    ],
    [t],
  );

  const trafficSeries: TimeSeries[] | undefined = useMemo(() => {
    const raw = trafficQuery.data?.series;
    if (!raw) return undefined;
    return raw.map((s) => ({
      id: s.id,
      label: s.id.toUpperCase(),
      color: trafficMode === 'status' ? (STATUS_COLORS[s.id] ?? 'series-1') : 'series-1',
      area: trafficMode === 'requests',
      points: s.points.map((p) => ({ t: p.t, v: p.value })),
    }));
  }, [trafficQuery.data, trafficMode]);

  const trafficStats = trafficQuery.data
    ? [
        { label: t('mon.overview.charts.current'), value: trafficQuery.data.current !== null ? f.rate(trafficQuery.data.current) : NO_VALUE },
        { label: t('mon.overview.charts.avg'), value: trafficQuery.data.average !== null ? f.rate(trafficQuery.data.average) : NO_VALUE },
        { label: t('mon.overview.charts.peak'), value: trafficQuery.data.peak !== null ? f.rate(trafficQuery.data.peak) : NO_VALUE },
      ]
    : undefined;

  // --- 3. API Latency P50 / P95 / P99 + SLO ---
  const latencySeries: TimeSeries[] | undefined = useMemo(() => {
    const raw = latencyQuery.data?.series;
    if (!raw) return undefined;
    return raw.map((s) => ({
      id: s.id,
      label: s.id.toUpperCase(),
      color: LATENCY_COLORS[s.id] ?? 'series-1',
      area: s.id === 'p95',
      points: s.points.map((p) => ({ t: p.t, v: p.value })),
    }));
  }, [latencyQuery.data]);

  const latencyThresholds: ChartThreshold[] = useMemo(() => {
    const budget = perf?.budgets.find((b) => b.key === 'apiP95Ms');
    if (!budget) return [];
    return [{ value: budget.target, label: t('mon.overview.charts.sloTarget', { value: f.duration(budget.target) }), tone: 'warn' }];
  }, [perf?.budgets, t, f]);

  const latencyStats = latencyQuery.data
    ? [
        { label: t('mon.overview.charts.current'), value: latencyQuery.data.current !== null ? f.duration(latencyQuery.data.current) : NO_VALUE },
        { label: t('mon.overview.charts.avg'), value: latencyQuery.data.average !== null ? f.duration(latencyQuery.data.average) : NO_VALUE },
        { label: t('mon.overview.charts.peak'), value: latencyQuery.data.peak !== null ? f.duration(latencyQuery.data.peak) : NO_VALUE },
      ]
    : undefined;

  // --- 4. Data & Queue Latency ---
  const infraOptions: MetricOption<InfraMetricMode>[] = useMemo(
    () => [
      { id: 'dbLatency', label: t('mon.overview.charts.dbLatency') },
      { id: 'queueDepth', label: t('mon.overview.charts.queueDepth') },
      { id: 'gc', label: t('mon.overview.charts.gcPause') },
    ],
    [t],
  );

  const formatInfra = (v: number | null | undefined): string => {
    if (v === null || v === undefined) return NO_VALUE;
    if (infraMode === 'queueDepth') return f.compact(v);
    return f.duration(v);
  };

  const infraSeries: TimeSeries[] | undefined = useMemo(() => {
    const raw = infraQuery.data?.series;
    if (!raw) return undefined;
    const palette: readonly ChartColor[] = ['series-3', 'series-4', 'series-2'];
    return raw.map((s, idx) => ({
      id: s.id,
      label: s.label,
      color: palette[idx % palette.length],
      area: idx === 0,
      points: s.points.map((p) => ({ t: p.t, v: p.value })),
    }));
  }, [infraQuery.data]);

  const infraStats = infraQuery.data?.stats
    ? [
        { label: t('mon.overview.charts.current'), value: formatInfra(infraQuery.data.stats.current) },
        { label: t('mon.overview.charts.avg'), value: formatInfra(infraQuery.data.stats.avg) },
        { label: t('mon.overview.charts.peak'), value: formatInfra(infraQuery.data.stats.peak) },
      ]
    : undefined;

  return (
    <div className="mb-4 grid grid-cols-1 gap-4 xl:grid-cols-2">
      <MetricChart
        title={t('mon.overview.charts.runtimeTitle')}
        hint={t('mon.overview.charts.runtimeHint')}
        metrics={rtOptions}
        value={rtMode}
        onChange={setRtMode}
        series={rtSeries}
        stats={rtStats}
        thresholds={rtThresholds}
        error={runtimeMetricsError}
        onRetry={onRetryRuntimeMetrics}
        format={(v) => formatRt(v)}
        group={SYNC_GROUP}
        height="sm"
        emptyMessage={t('mon.overview.charts.runtimeEmpty')}
      />

      <MetricChart
        title={t('mon.overview.charts.trafficTitle')}
        hint={t('mon.overview.charts.trafficHint')}
        metrics={trafficOptions}
        value={trafficMode}
        onChange={setTrafficMode}
        kind={trafficMode === 'status' ? 'bar' : 'line'}
        stacked={trafficMode === 'status'}
        series={trafficSeries}
        stats={trafficStats}
        error={trafficQuery.error}
        onRetry={() => void trafficQuery.refetch()}
        format={(v) => (v === null ? NO_VALUE : f.rate(v))}
        group={SYNC_GROUP}
        height="sm"
        emptyMessage={t('mon.overview.charts.trafficEmpty')}
      />

      <MetricChart
        title={t('mon.overview.charts.latencyTitle')}
        hint={t('mon.overview.charts.latencyHint')}
        series={latencySeries}
        stats={latencyStats}
        thresholds={latencyThresholds}
        error={latencyQuery.error}
        onRetry={() => void latencyQuery.refetch()}
        format={(v) => (v === null ? NO_VALUE : f.duration(v))}
        group={SYNC_GROUP}
        height="sm"
        emptyMessage={t('mon.overview.charts.latencyEmpty')}
      />

      <MetricChart
        title={t('mon.overview.charts.infraTitle')}
        hint={t('mon.overview.charts.infraHint')}
        metrics={infraOptions}
        value={infraMode}
        onChange={setInfraMode}
        series={infraSeries}
        stats={infraStats}
        error={infraQuery.error}
        onRetry={() => void infraQuery.refetch()}
        format={(v) => formatInfra(v)}
        group={SYNC_GROUP}
        height="sm"
        emptyMessage={t('mon.overview.charts.infraEmpty')}
      />
    </div>
  );
};

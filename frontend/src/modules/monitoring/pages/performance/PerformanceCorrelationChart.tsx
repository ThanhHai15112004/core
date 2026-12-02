import React, { useMemo, useState } from 'react';
import { Activity, AlertTriangle, Sparkles } from 'lucide-react';
import { useLiveQuery } from '@core/data';
import { useFormat } from '@core/hooks/useFormat';
import { useLocale } from '@core/i18n/index';
import { cn } from '@core/lib/cn';
import { NO_VALUE } from '@core/lib/format';
import { toneOf } from '@core/theme';
import {
  Badge,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Switch,
} from '@core/ui/primitives';
import { Panel, PanelState } from '@core/ui/blocks';
import {
  TimeSeriesChart,
  type ChartMarker,
  type ChartThreshold,
  type TimeSeries,
} from '@core/ui/charts';
import { PERFORMANCE_KEYS, performanceApi } from '../../services/performance.api';
import type {
  BaselineMode,
  BudgetDto,
  TimeseriesMetric,
} from '../../types/performance.types';
import { formatMetricValue } from './performance-format';

const ALL_METRICS: readonly TimeseriesMetric[] = [
  'latency',
  'throughput',
  'errors',
  'cpu',
  'memory',
  'eventLoop',
  'gc',
  'dbLatency',
  'queueDepth',
];

const PRESETS: ReadonlyArray<{
  id: 'apiVsDb' | 'apiVsEventLoop' | 'ramVsGc';
  metric: TimeseriesMetric;
  compare: TimeseriesMetric;
}> = [
  { id: 'apiVsDb', metric: 'latency', compare: 'dbLatency' },
  { id: 'apiVsEventLoop', metric: 'latency', compare: 'eventLoop' },
  { id: 'ramVsGc', metric: 'memory', compare: 'gc' },
];

interface PerformanceCorrelationChartProps {
  range: string;
  metric: TimeseriesMetric;
  compare: TimeseriesMetric | null;
  baseline: BaselineMode | null;
  onMetricChange: (metric: TimeseriesMetric) => void;
  onCompareChange: (compare: TimeseriesMetric | null) => void;
  onBaselineChange: (baseline: BaselineMode | null) => void;
  budgets?: BudgetDto[];
}

export const PerformanceCorrelationChart: React.FC<PerformanceCorrelationChartProps> = ({
  range,
  metric,
  compare,
  baseline,
  onMetricChange,
  onCompareChange,
  onBaselineChange,
  budgets,
}) => {
  const { t } = useLocale();
  const f = useFormat();
  const [showMarkers, setShowMarkers] = useState(true);

  const tsQuery = useLiveQuery(
    PERFORMANCE_KEYS.timeseries(range, metric, compare, baseline),
    () =>
      performanceApi.getTimeseries({
        range,
        metric,
        compare,
        baseline,
      }),
    { tier: 'live' },
  );

  const data = tsQuery.data;

  const series: TimeSeries[] | undefined = useMemo(() => {
    if (!data?.series) return undefined;
    return data.series.map((s) => {
      const isCompare = s.kind === 'compare';
      const isBaseline = s.kind === 'baseline';
      return {
        id: s.id,
        label: `${s.label}${s.unit ? ` (${s.unit})` : ''}`,
        axis: s.axis,
        color: isCompare ? 'series-2' : isBaseline ? 'series-4' : 'series-1',
        dashed: isBaseline,
        area: s.kind === 'main',
        points: s.points.map((p) => ({ t: p.t, v: p.value })),
      };
    });
  }, [data]);

  const thresholds: ChartThreshold[] = useMemo(() => {
    if (!budgets?.length) return [];
    const budgetKey =
      metric === 'latency'
        ? 'apiP95Ms'
        : metric === 'errors'
          ? 'errorRatePercent'
          : metric === 'cpu'
            ? 'cpuPercent'
            : null;
    if (!budgetKey) return [];
    const b = budgets.find((item) => item.key === budgetKey);
    if (!b || b.target <= 0) return [];
    return [
      {
        value: b.target,
        label: t('mon.performance.chart.stats.sloTarget', {
          value: formatMetricValue(b.target, metric, f),
        }),
        tone: 'warn',
        axis: 'left',
      },
    ];
  }, [budgets, metric, t, f]);

  const markers: ChartMarker[] = useMemo(() => {
    if (!showMarkers || !data?.markers.length) return [];
    return data.markers.map((m) => ({
      t: m.t,
      label: m.label,
      tone: toneOf(m.severity),
    }));
  }, [showMarkers, data?.markers]);

  const handleLeftChange = (next: string) => {
    const nextMetric = next as TimeseriesMetric;
    onMetricChange(nextMetric);
    if (compare === nextMetric) {
      onCompareChange(null);
    }
  };

  const handleCompareChange = (next: string) => {
    onCompareChange(next === 'none' ? null : (next as TimeseriesMetric));
  };

  const handleBaselineChange = (next: string) => {
    onBaselineChange(next === 'off' ? null : (next as BaselineMode));
  };

  const markerCount = data?.markers.length ?? 0;

  return (
    <Panel
      title={t('mon.performance.chart.title')}
      icon={<Activity className="size-4" />}
      hint={t('mon.performance.chart.hint')}
      expandable
      actions={
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="hidden items-center gap-1 text-2xs text-muted sm:inline-flex">
            <Sparkles className="size-3 text-info-fg" />
            <span>{t('mon.performance.chart.presetsLabel')}</span>
          </span>
          <div className="flex flex-wrap items-center gap-1 rounded-lg border border-border bg-panel-2 p-0.5">
            {PRESETS.map((preset) => {
              const active = metric === preset.metric && compare === preset.compare;
              return (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => {
                    onMetricChange(preset.metric);
                    onCompareChange(preset.compare);
                  }}
                  className={cn(
                    'rounded-md px-2.5 py-1 text-xs font-medium transition-colors',
                    active
                      ? 'bg-primary text-primary-fg shadow-sm'
                      : 'text-muted hover:text-fg',
                  )}
                >
                  {t(`mon.performance.chart.presets.${preset.id}`)}
                </button>
              );
            })}
          </div>
        </div>
      }
    >
      {/* Controls Toolbar */}
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2.5 rounded-xl border border-border/70 bg-panel-2/60 p-2.5">
        <div className="flex flex-wrap items-center gap-2.5">
          {/* Left axis */}
          <div className="flex items-center gap-1.5">
            <span className="text-2xs font-medium text-muted">
              {t('mon.performance.chart.leftAxis')}
            </span>
            <Select value={metric} onValueChange={handleLeftChange}>
              <SelectTrigger size="sm" className="w-48">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {ALL_METRICS.map((m) => (
                  <SelectItem key={m} value={m}>
                    {t(`mon.performance.chart.metrics.${m}`)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {/* Right axis compare */}
          <div className="flex items-center gap-1.5">
            <span className="text-2xs font-medium text-muted">
              {t('mon.performance.chart.rightAxis')}
            </span>
            <Select value={compare ?? 'none'} onValueChange={handleCompareChange}>
              <SelectTrigger size="sm" className="w-52">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="none">{t('mon.performance.chart.compareNone')}</SelectItem>
                {ALL_METRICS.filter((m) => m !== metric).map((m) => (
                  <SelectItem key={m} value={m}>
                    {t(`mon.performance.chart.metrics.${m}`)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {/* Baseline overlay */}
          <div className="flex items-center gap-1.5">
            <span className="text-2xs font-medium text-muted">
              {t('mon.performance.chart.baselineLabel')}
            </span>
            <Select value={baseline ?? 'off'} onValueChange={handleBaselineChange}>
              <SelectTrigger size="sm" className="w-44">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="off">{t('mon.performance.chart.baselineOff')}</SelectItem>
                <SelectItem value="previous">{t('mon.performance.chart.baselinePrevious')}</SelectItem>
                <SelectItem value="yesterday">{t('mon.performance.chart.baselineYesterday')}</SelectItem>
                <SelectItem value="lastWeek">{t('mon.performance.chart.baselineLastWeek')}</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </div>

        {/* Event Markers toggle */}
        <label
          htmlFor="perf-markers-switch"
          className="flex cursor-pointer items-center gap-2 rounded-lg border border-border bg-panel px-2.5 py-1 text-xs font-medium text-fg"
        >
          <span>{t('mon.performance.chart.markersToggle')}</span>
          {markerCount > 0 && (
            <Badge tone="info" size="xs" className="tabular-nums">
              {t('mon.performance.chart.markersCount', { count: markerCount })}
            </Badge>
          )}
          <Switch
            id="perf-markers-switch"
            checked={showMarkers}
            onCheckedChange={setShowMarkers}
          />
        </label>
      </div>

      {/* Summary stats & Baseline unavailable notice */}
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        {data ? (
          <dl className="flex flex-wrap items-center gap-x-5 gap-y-1">
            <div className="flex items-baseline gap-1.5">
              <dt className="text-xs text-muted">{t('mon.performance.chart.stats.current')}</dt>
              <dd className="font-mono text-sm font-semibold tabular-nums text-fg">
                {formatMetricValue(data.stats.current, metric, f)}
              </dd>
            </div>
            <div className="flex items-baseline gap-1.5">
              <dt className="text-xs text-muted">{t('mon.performance.chart.stats.avg')}</dt>
              <dd className="font-mono text-sm font-medium tabular-nums text-fg-2">
                {formatMetricValue(data.stats.avg, metric, f)}
              </dd>
            </div>
            <div className="flex items-baseline gap-1.5">
              <dt className="text-xs text-muted">{t('mon.performance.chart.stats.peak')}</dt>
              <dd className="font-mono text-sm font-medium tabular-nums text-fg-2">
                {formatMetricValue(data.stats.peak, metric, f)}
              </dd>
              {data.stats.peakAt && (
                <span className="text-2xs text-faint">
                  {t('mon.performance.chart.stats.peakAt', {
                    time: f.dateTime(data.stats.peakAt, true),
                  })}
                </span>
              )}
            </div>
          </dl>
        ) : (
          <span className="text-xs text-muted">{NO_VALUE}</span>
        )}

        <div className="flex flex-wrap items-center gap-2">
          {data?.resolutionSec && (
            <Badge tone="unknown" size="xs" className="font-mono tabular-nums">
              {t('mon.performance.common.stepSec', { sec: data.resolutionSec })}
            </Badge>
          )}
          {data?.baselineUnavailable && (
            <Badge tone="warn" size="xs">
              <AlertTriangle className="size-3" />
              <span>{t('mon.performance.chart.baselineUnavailable')}</span>
            </Badge>
          )}
        </div>
      </div>

      {/* Chart */}
      {series === undefined ? (
        <PanelState
          status={tsQuery.error ? 'error' : 'loading'}
          error={tsQuery.error}
          onRetry={() => void tsQuery.refetch()}
          skeleton="chart"
        />
      ) : (
        <TimeSeriesChart
          series={series}
          format={(v) => formatMetricValue(v, metric, f)}
          formatRight={compare ? (v) => formatMetricValue(v, compare, f) : undefined}
          thresholds={thresholds}
          markers={markers}
          legend
          height="lg"
          emptyMessage={t('mon.performance.chart.empty')}
          ariaLabel={t('mon.performance.chart.title')}
        />
      )}
    </Panel>
  );
};

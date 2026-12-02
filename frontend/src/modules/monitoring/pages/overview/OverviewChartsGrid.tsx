import React, { useCallback, useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  Bell,
  Boxes,
  CheckCircle2,
  Info,
} from 'lucide-react';
import { useLocale } from '@core/i18n/index';
import { useFormat } from '@core/hooks/useFormat';
import { NO_VALUE } from '@core/lib/format';
import { cn } from '@core/lib/cn';
import { TONE_CLASS, toneOf, type Tone } from '@core/theme';
import { Badge, Button } from '@core/ui/primitives';
import { Panel, RelativeTime, StatusDot } from '@core/ui/blocks';
import {
  MetricChart,
  type ChartColor,
  type ChartThreshold,
  type MetricOption,
  type TimeSeries,
} from '@core/ui/charts';
import { useMonitoring } from '../../context/monitoring-context';
import type { PerformanceOverviewDto, RuntimeSeriesDto } from '../../types/monitoring.types';

const SYNC_GROUP = 'overview-telemetry';

type RuntimeMetricMode = 'cpu' | 'mem' | 'elp99';

const RUNTIME_COLORS: Record<string, ChartColor> = {
  api: 'series-1',
  worker: 'series-2',
  scheduler: 'series-3',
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

const ALERT_LEFT_BORDER: Record<Tone, string> = {
  crit: 'border-l-crit',
  warn: 'border-l-warn',
  info: 'border-l-info',
  ok: 'border-l-ok',
  unknown: 'border-l-unknown',
};

const HEALTH_PRIORITY: Record<string, number> = {
  down: 0,
  critical: 1,
  warning: 2,
  unknown: 3,
  healthy: 4,
};

/**
 * Hàng Bento giữa (12 cột -> 6 + 3 + 3):
 *  1. System Overview (Biểu đồ đường đa chuỗi mượt với gradient & tooltip tối)
 *  2. Services Status (Danh sách trạng thái dịch vụ kèm pill mềm & mini sparkline)
 *  3. Recent Alerts (Danh sách cảnh báo với thanh nhấn màu bên trái)
 */
export const OverviewChartsGrid: React.FC<OverviewChartsGridProps> = ({
  runtimeMetrics,
  runtimeMetricsError,
  onRetryRuntimeMetrics,
}) => {
  const { t } = useLocale();
  const f = useFormat();
  const { overview, runtimes, navigate } = useMonitoring();

  const [rtMode, setRtMode] = useState<RuntimeMetricMode>('cpu');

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
      area: true,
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

  const sortedHealthMap = useMemo(
    () =>
      [...(overview?.healthMap ?? [])].sort(
        (a, b) => (HEALTH_PRIORITY[a.status] ?? 9) - (HEALTH_PRIORITY[b.status] ?? 9),
      ),
    [overview?.healthMap],
  );
  const incidents = overview?.incidents ?? [];

  return (
    <div className="mb-5 grid grid-cols-1 gap-4 xl:grid-cols-12">
      {/* 1. System Overview Multi-series Area Chart */}
      <MetricChart
        title={t('mon.overview.diag.systemOverview')}
        icon={<Activity className="size-4" />}
        hint={t('mon.overview.charts.runtimeHint')}
        className="xl:col-span-6"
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
        legend
        height="md"
        emptyMessage={t('mon.overview.charts.runtimeEmpty')}
      />

      {/* 2. Services Status */}
      <Panel
        title={t('mon.overview.diag.servicesStatus')}
        icon={<Boxes className="size-4" />}
        className="xl:col-span-3"
        actions={
          <Button size="xs" variant="ghost" onClick={() => navigate('health')}>
            <span>{t('mon.overview.diag.viewAll')}</span>
            <ArrowRight />
          </Button>
        }
      >
        {sortedHealthMap.length === 0 ? (
          <div className="flex h-48 items-center justify-center text-xs text-muted">
            {t('mon.overview.diag.healthEmpty')}
          </div>
        ) : (
          <ul className="flex max-h-[268px] flex-col divide-y divide-border/60 overflow-y-auto pr-1">
            {sortedHealthMap.map((node) => {
              const tone = toneOf(node.status);
              const detailText = node.metric || node.subtext;
              return (
                <li key={node.id}>
                  <button
                    type="button"
                    onClick={() => navigate(node.targetSection)}
                    className="flex w-full items-center justify-between gap-2.5 overflow-hidden rounded-lg px-2 py-2 text-left transition-colors hover:bg-panel-2"
                  >
                    <span className="flex min-w-0 flex-1 items-center gap-2">
                      <StatusDot tone={tone} size="xs" className="shrink-0" />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-medium text-fg" title={node.name}>
                          {node.name}
                        </span>
                        {detailText && (
                          <span className="block truncate text-2xs tabular-nums text-muted" title={detailText}>
                            {detailText}
                          </span>
                        )}
                      </span>
                    </span>
                    <Badge tone={tone} variant="soft" size="sm" className="shrink-0 font-medium">
                      {t(`mon.status.${node.status}`)}
                    </Badge>
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </Panel>

      {/* 3. Recent Alerts */}
      <Panel
        title={t('mon.overview.diag.recentAlerts')}
        icon={<Bell className="size-4 text-crit-fg" />}
        className="xl:col-span-3"
        actions={
          <Button size="xs" variant="ghost" onClick={() => navigate('incidents')}>
            <span>{t('mon.overview.diag.viewAll')}</span>
            <ArrowRight />
          </Button>
        }
      >
        {incidents.length === 0 ? (
          <div className="flex h-48 flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-border bg-panel-2 px-4 text-center">
            <CheckCircle2 className="size-6 text-ok-fg" />
            <p className="text-xs leading-relaxed text-muted">{t('mon.overview.diag.noRecentAlerts')}</p>
          </div>
        ) : (
          <div className="flex flex-col gap-2">
            <ul className="flex flex-col gap-2.5">
              {incidents.slice(0, 4).map((item) => {
                const tone = toneOf(item.severity);
                const AlertIcon = tone === 'info' ? Info : AlertTriangle;
                return (
                  <li key={item.id}>
                    <button
                      type="button"
                      onClick={() => navigate(item.targetSection)}
                      className={cn(
                        'flex w-full items-start gap-2.5 rounded-xl border border-border border-l-[3px] bg-panel-2 p-3 text-left transition-colors hover:border-border-strong hover:bg-panel',
                        ALERT_LEFT_BORDER[tone],
                      )}
                    >
                      <span className={cn('mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-full', TONE_CLASS[tone].soft)}>
                        <AlertIcon className="size-3.5" />
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-baseline justify-between gap-2">
                          <span className="min-w-0 flex-1 truncate text-xs font-semibold text-fg">{item.title}</span>
                          {item.startedAt && (
                            <RelativeTime value={item.startedAt} className="shrink-0 text-2xs text-faint" />
                          )}
                        </div>
                        {item.description && (
                          <div className="mt-0.5 line-clamp-2 text-2xs text-muted" title={item.description}>
                            {item.description}
                          </div>
                        )}
                      </div>
                      <span className={cn('shrink-0 text-2xs font-semibold', TONE_CLASS[tone].fg)}>
                        {t('mon.overview.diag.inspect')}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
            {incidents.length > 4 && (
              <button
                type="button"
                onClick={() => navigate('incidents')}
                className="self-start px-1 text-xs font-medium text-info-fg transition-colors hover:text-primary-hover"
              >
                {t('mon.overview.diag.moreAlerts', { count: incidents.length - 4 })}
              </button>
            )}
          </div>
        )}
      </Panel>
    </div>
  );
};

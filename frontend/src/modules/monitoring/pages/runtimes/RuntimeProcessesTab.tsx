import React, { useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  Boxes,
  Clock,
  Eye,
  FileText,
  Globe,
  Play,
  Square,
  Terminal,
} from 'lucide-react';
import { useLiveQuery } from '@core/data';
import { useFormat } from '@core/hooks/useFormat';
import { useLocale } from '@core/i18n/index';
import { cn } from '@core/lib/cn';
import { formatDuration, formatUptime, NO_VALUE } from '@core/lib/format';
import { TONE_CLASS, toneOf, type Tone } from '@core/theme';
import { Badge, Button, Hint } from '@core/ui/primitives';
import {
  DataTable,
  Panel,
  PanelState,
  RelativeTime,
  StatusDot,
  UsageBar,
  type ColumnDef,
} from '@core/ui/blocks';
import {
  MetricChart,
  type ChartColor,
  type ChartThreshold,
  type MetricOption,
  type TimeSeries,
} from '@core/ui/charts';
import { RUNTIMES_KEYS, runtimesApi } from '../../services/runtimes.api';
import type {
  CliExecutionDto,
  RuntimeEventDto,
  RuntimeSeriesDto,
  RuntimeSummaryDto,
  RuntimesOverviewDto,
} from '../../types/runtimes.types';
import type { RuntimeDrawerTab } from './RuntimeDetailDrawer';

type ChartMetricMode = 'cpu' | 'mem' | 'elp99';
type EventFilterId = '' | 'api' | 'worker' | 'scheduler';

const RUNTIME_COLORS: Record<string, ChartColor> = {
  api: 'series-1',
  worker: 'series-2',
  scheduler: 'series-3',
};

const EVENT_LEFT_BORDER: Record<Tone, string> = {
  crit: 'border-l-crit',
  warn: 'border-l-warn',
  info: 'border-l-info',
  ok: 'border-l-ok',
  unknown: 'border-l-unknown',
};

function runtimeIcon(id: string) {
  if (id === 'api') return Globe;
  if (id === 'worker') return Boxes;
  return Clock;
}

function lastNonNull(values: Array<number | null>): number | null {
  for (let i = values.length - 1; i >= 0; i -= 1) {
    if (values[i] !== null) return values[i];
  }
  return null;
}

interface RuntimeProcessesTabProps {
  overview: RuntimesOverviewDto | undefined;
  overviewLoading: boolean;
  overviewError: unknown;
  onRetryOverview: () => void;
  range: string;
  metrics: RuntimeSeriesDto | undefined;
  metricsError: unknown;
  onRetryMetrics: () => void;
  activeCommandRuntimeId: string | null;
  isBusy: boolean;
  onOpenDrawer: (runtimeId: string, tab?: RuntimeDrawerTab) => void;
  onStartRuntime: (runtime: RuntimeSummaryDto) => void;
  onRequestStopRuntime: (runtime: RuntimeSummaryDto) => void;
}

export const RuntimeProcessesTab: React.FC<RuntimeProcessesTabProps> = ({
  overview,
  overviewLoading,
  overviewError,
  onRetryOverview,
  metrics,
  metricsError,
  onRetryMetrics,
  activeCommandRuntimeId,
  isBusy,
  onOpenDrawer,
  onStartRuntime,
  onRequestStopRuntime,
}) => {
  const { t } = useLocale();
  const f = useFormat();
  const [chartMode, setChartMode] = useState<ChartMetricMode>('cpu');
  const [eventFilter, setEventFilter] = useState<EventFilterId>('');

  const eventsQuery = useLiveQuery(
    RUNTIMES_KEYS.events(eventFilter, 50),
    () => runtimesApi.getEvents({ runtime: eventFilter || undefined, limit: 50 }),
    { tier: 'live' },
  );

  const chartOptions: MetricOption<ChartMetricMode>[] = useMemo(
    () => [
      { id: 'cpu', label: t('mon.runtimes.processes.metricCpu') },
      { id: 'mem', label: t('mon.runtimes.processes.metricMem') },
      { id: 'elp99', label: t('mon.runtimes.processes.metricElp99') },
    ],
    [t],
  );

  const formatChartVal = useMemo(() => {
    return (v: number | null | undefined): string => {
      if (v === null || v === undefined) return NO_VALUE;
      if (chartMode === 'cpu') return f.percent(v);
      if (chartMode === 'mem') return `${Math.round(v)} MB`;
      return f.duration(v);
    };
  }, [chartMode, f]);

  const series: TimeSeries[] | undefined = useMemo(() => {
    if (!metrics) return undefined;
    return Object.entries(metrics).map(([id, samples]) => ({
      id,
      label: id.toUpperCase(),
      color: RUNTIME_COLORS[id] ?? 'series-4',
      area: true,
      points: samples.map((s) => ({ t: s.t, v: s[chartMode] })),
    }));
  }, [metrics, chartMode]);

  const stats = useMemo(() => {
    if (!metrics) return undefined;
    return Object.entries(metrics).map(([id, samples]) => ({
      label: id.toUpperCase(),
      value: formatChartVal(lastNonNull(samples.map((s) => s[chartMode]))),
    }));
  }, [metrics, chartMode, formatChartVal]);

  const thresholds: ChartThreshold[] = useMemo(() => {
    const th = overview?.thresholds;
    if (!th) return [];
    if (chartMode === 'cpu' && th.cpuPercent > 0) {
      return [
        {
          value: th.cpuPercent,
          label: t('mon.runtimes.processes.warnThreshold', { value: `${th.cpuPercent}%` }),
          tone: 'warn',
        },
      ];
    }
    if (chartMode === 'elp99' && th.eventLoopMs > 0) {
      return [
        {
          value: th.eventLoopMs,
          label: t('mon.runtimes.processes.warnThreshold', { value: f.duration(th.eventLoopMs) }),
          tone: 'warn',
        },
      ];
    }
    return [];
  }, [overview?.thresholds, chartMode, t, f]);

  const cliColumns = useMemo<ColumnDef<CliExecutionDto>[]>(
    () => [
      {
        id: 'command',
        header: t('mon.runtimes.cli.colCommand'),
        accessorFn: (row) => `${row.command} ${row.args.join(' ')}`.trim(),
        meta: { mono: true, truncate: true },
        cell: ({ row }) => {
          const item = row.original;
          const cmdText = [item.command, ...item.args].join(' ');
          return (
            <div className="min-w-0">
              <div className="truncate font-mono text-xs font-medium text-fg" title={cmdText}>
                {cmdText}
              </div>
              {item.error && (
                <div className="mt-0.5 truncate text-2xs text-crit-fg" title={item.error}>
                  {item.error}
                </div>
              )}
            </div>
          );
        },
      },
      {
        id: 'result',
        header: t('mon.runtimes.cli.colResult'),
        accessorKey: 'result',
        meta: { width: '110px' },
        cell: ({ row }) => {
          const ok = row.original.result === 'success';
          return (
            <Badge tone={ok ? 'ok' : 'crit'} size="xs">
              <StatusDot tone={ok ? 'ok' : 'crit'} size="xs" />
              <span>{t(ok ? 'mon.runtimes.cli.resultSuccess' : 'mon.runtimes.cli.resultFailure')}</span>
            </Badge>
          );
        },
      },
      {
        id: 'exitCode',
        header: t('mon.runtimes.cli.colExitCode'),
        accessorKey: 'exitCode',
        meta: { align: 'right', mono: true, width: '84px' },
      },
      {
        id: 'durationMs',
        header: t('mon.runtimes.cli.colDuration'),
        accessorKey: 'durationMs',
        meta: { align: 'right', mono: true, width: '96px' },
        cell: ({ row }) => formatDuration(row.original.durationMs),
      },
      {
        id: 'startedAt',
        header: t('mon.runtimes.cli.colStartedAt'),
        accessorKey: 'startedAt',
        meta: { align: 'right', width: '116px' },
        cell: ({ row }) => <RelativeTime value={row.original.startedAt} className="text-xs text-muted" />,
      },
    ],
    [t],
  );

  const eventFilterItems: Array<{ id: EventFilterId; label: string }> = useMemo(
    () => [
      { id: '', label: t('mon.runtimes.common.allRuntimes') },
      { id: 'api', label: t('mon.runtimes.common.apiTarget') },
      { id: 'worker', label: t('mon.runtimes.common.workerTarget') },
      { id: 'scheduler', label: t('mon.runtimes.common.schedulerTarget') },
    ],
    [t],
  );

  const runtimes = overview?.runtimes ?? [];
  const cli = overview?.cli;

  return (
    <div className="flex flex-col gap-4">
      {/* Telemetry Unavailable Banner */}
      {overview && !overview.telemetry.available && (
        <div className="flex items-start gap-3 rounded-xl border border-warn-border/60 border-l-[3px] border-l-warn bg-warn-bg/50 p-3.5 shadow-sm">
          <AlertTriangle className="mt-0.5 size-4 shrink-0 text-warn-fg" />
          <div className="min-w-0">
            <div className="text-xs font-semibold text-warn-fg">
              {t('mon.runtimes.processes.telemetryUnavailableTitle')}
            </div>
            {overview.telemetry.reason && (
              <p className="mt-0.5 text-xs text-fg-2">{overview.telemetry.reason}</p>
            )}
          </div>
        </div>
      )}

      {/* 3 Horizontal Process Cards */}
      {overviewLoading && !overview ? (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
          {[0, 1, 2].map((i) => (
            <Panel key={i} title={NO_VALUE}>
              <PanelState status="loading" skeleton="rows" />
            </Panel>
          ))}
        </div>
      ) : overviewError && !overview ? (
        <Panel title={t('mon.runtimes.tabs.processes')} icon={<Activity className="size-4" />}>
          <PanelState status="error" error={overviewError} onRetry={onRetryOverview} />
        </Panel>
      ) : (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
          {runtimes.map((rt) => {
            const Icon = runtimeIcon(rt.id);
            const tone = toneOf(rt.status);
            const res = rt.resources;
            const cpuPct = res?.cpuPercent ?? null;
            const memPct = res?.memoryPercent ?? null;
            const ramMeta = res
              ? res.memoryLimitMb
                ? `${Math.round(res.rssMb)} ${t('mon.runtimes.processes.memLimitSuffix', {
                    limit: Math.round(res.memoryLimitMb),
                    source: res.memoryLimitSource,
                  })}`
                : t('mon.runtimes.common.mbValue', { mb: Math.round(res.rssMb) })
              : NO_VALUE;
            const commandBusy = isBusy || activeCommandRuntimeId === rt.id;
            const startReason = rt.actions.start.reason || t('mon.runtimes.processes.actionBlockedFallback');
            const stopReason = rt.actions.stop.reason || t('mon.runtimes.processes.actionBlockedFallback');

            return (
              <div
                key={rt.id}
                onClick={() => onOpenDrawer(rt.id, 'overview')}
                className={cn(
                  'group flex cursor-pointer flex-col justify-between gap-3.5 rounded-xl border border-border bg-panel p-4 shadow-sm transition-all hover:border-border-strong hover:shadow-md',
                  tone === 'crit' && 'border-crit-border/60',
                )}
              >
                <div>
                  {/* Card Header */}
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex min-w-0 items-center gap-2.5">
                      <span
                        className={cn(
                          'flex size-9 shrink-0 items-center justify-center rounded-xl',
                          TONE_CLASS[tone].soft,
                        )}
                      >
                        <Icon className="size-4" />
                      </span>
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="truncate text-sm font-semibold text-fg">{rt.name}</span>
                          {rt.supervisor && (
                            <span className="rounded-md bg-panel-2 px-1.5 py-0.5 font-mono text-2xs text-muted">
                              {rt.supervisor}
                            </span>
                          )}
                        </div>
                        <div className="mt-0.5 flex flex-wrap items-center gap-x-2 text-2xs tabular-nums text-muted">
                          <span>{`${t('mon.runtimes.processes.pidLabel')}: ${rt.pid ?? NO_VALUE}`}</span>
                          <span>·</span>
                          <span>{`${t('mon.runtimes.processes.uptimeLabel')}: ${formatUptime(rt.uptimeSec)}`}</span>
                        </div>
                      </div>
                    </div>

                    <Badge tone={tone} size="xs" className="shrink-0">
                      <StatusDot tone={tone} size="xs" />
                      <span>{t(`mon.runtimes.status.${rt.status}`)}</span>
                    </Badge>
                  </div>

                  {/* Key Metrics Mini Row */}
                  <div className="mt-3 grid grid-cols-2 gap-2 rounded-lg border border-border/60 bg-panel-2/60 px-3 py-2 text-xs">
                    <div className="flex items-center justify-between gap-1">
                      <span className="text-muted">{t('mon.runtimes.processes.restartsLabel')}</span>
                      <span
                        className={cn(
                          'font-mono font-semibold tabular-nums',
                          rt.restartCount > 0 ? 'text-warn-fg' : 'text-fg',
                        )}
                      >
                        {rt.restartCount}
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-1">
                      <span className="text-muted">{t('mon.runtimes.processes.eventLoopLabel')}</span>
                      <span className="font-mono font-semibold tabular-nums text-fg">
                        {formatDuration(res?.eventLoopP99Ms)}
                      </span>
                    </div>
                  </div>

                  {/* Resource Progress Bars */}
                  <div className="mt-3 flex flex-col gap-2">
                    <div>
                      <div className="mb-1 flex items-center justify-between text-2xs">
                        <span className="text-muted">{t('mon.runtimes.processes.cpuLabel')}</span>
                        <span className="font-mono tabular-nums text-fg-2">
                          {cpuPct !== null ? f.percent(cpuPct) : NO_VALUE}
                        </span>
                      </div>
                      <UsageBar
                        percent={cpuPct}
                        showValue={false}
                        thresholds={
                          overview?.thresholds
                            ? {
                                warn: overview.thresholds.cpuPercent * 0.8,
                                crit: overview.thresholds.cpuPercent,
                              }
                            : undefined
                        }
                      />
                    </div>
                    <div>
                      <div className="mb-1 flex items-center justify-between text-2xs">
                        <span className="text-muted">{t('mon.runtimes.processes.ramLabel')}</span>
                        <span className="truncate font-mono tabular-nums text-fg-2" title={ramMeta}>
                          {ramMeta}
                        </span>
                      </div>
                      <UsageBar
                        percent={memPct}
                        showValue={false}
                        thresholds={
                          overview?.thresholds
                            ? {
                                warn: overview.thresholds.memoryPercent * 0.85,
                                crit: overview.thresholds.memoryPercent,
                              }
                            : undefined
                        }
                      />
                    </div>
                  </div>

                  {/* Alerts / Reasons */}
                  {(rt.alerts.length > 0 || rt.reasons.length > 0) && (
                    <div className="mt-3 flex flex-col gap-1">
                      {rt.alerts.slice(0, 2).map((al) => (
                        <div
                          key={al.key}
                          className="flex items-center gap-1.5 rounded-md border border-warn-border/60 bg-warn-bg/50 px-2 py-1 text-2xs text-warn-fg"
                        >
                          <AlertTriangle className="size-3 shrink-0" />
                          <span className="truncate">{al.message}</span>
                        </div>
                      ))}
                      {rt.alerts.length === 0 &&
                        rt.reasons.slice(0, 1).map((rs) => (
                          <div
                            key={rs.code}
                            className="truncate rounded-md bg-panel-2 px-2 py-1 text-2xs text-fg-2"
                            title={rs.message}
                          >
                            {rs.message}
                          </div>
                        ))}
                    </div>
                  )}
                </div>

                {/* Card Footer Actions */}
                <div
                  className="flex flex-wrap items-center justify-between gap-2 border-t border-border/60 pt-2.5"
                  onClick={(e) => e.stopPropagation()}
                >
                  <div className="flex items-center gap-1.5">
                    <Button
                      size="xs"
                      variant="ghost"
                      onClick={() => onOpenDrawer(rt.id, 'overview')}
                    >
                      <Eye />
                      <span>{t('mon.runtimes.processes.inspect')}</span>
                    </Button>
                    <Button
                      size="xs"
                      variant="ghost"
                      onClick={() => onOpenDrawer(rt.id, 'logs')}
                    >
                      <FileText />
                      <span>{t('mon.runtimes.processes.logs')}</span>
                    </Button>
                  </div>

                  <div className="flex items-center gap-1.5">
                    <Hint content={rt.actions.start.allowed ? undefined : startReason}>
                      <span className="inline-flex">
                        <Button
                          size="xs"
                          variant="secondary"
                          disabled={!rt.actions.start.allowed || commandBusy}
                          onClick={() => onStartRuntime(rt)}
                        >
                          <Play />
                          <span>{t('mon.runtimes.processes.start')}</span>
                        </Button>
                      </span>
                    </Hint>

                    <Hint content={rt.actions.stop.allowed ? undefined : stopReason}>
                      <span className="inline-flex">
                        <Button
                          size="xs"
                          variant="destructive-outline"
                          disabled={!rt.actions.stop.allowed || commandBusy}
                          onClick={() => onRequestStopRuntime(rt)}
                        >
                          <Square />
                          <span>{t('mon.runtimes.processes.stop')}</span>
                        </Button>
                      </span>
                    </Hint>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Multi-Runtime Performance Time Series */}
      <MetricChart
        title={t('mon.runtimes.processes.chartTitle')}
        icon={<Activity className="size-4" />}
        hint={t('mon.runtimes.processes.chartHint')}
        metrics={chartOptions}
        value={chartMode}
        onChange={setChartMode}
        series={series}
        stats={stats}
        thresholds={thresholds}
        error={metricsError}
        onRetry={onRetryMetrics}
        format={(v) => formatChartVal(v)}
        legend
        height="md"
        emptyMessage={t('mon.runtimes.processes.chartEmpty')}
      />

      {/* Bottom Bento Row: CLI Executions (7) + Runtime Events (5) */}
      <div className="grid grid-cols-1 items-start gap-4 xl:grid-cols-12">
        <Panel
          title={t('mon.runtimes.cli.title')}
          icon={<Terminal className="size-4" />}
          hint={t('mon.runtimes.cli.hint')}
          className="xl:col-span-7"
          actions={
            cli && (
              <div className="flex flex-wrap items-center gap-1.5">
                <Badge size="xs" className="tabular-nums">
                  {t('mon.runtimes.cli.executionsToday', { count: cli.executionsToday })}
                </Badge>
                <Badge tone={cli.failuresToday > 0 ? 'crit' : 'ok'} size="xs" className="tabular-nums">
                  {t('mon.runtimes.cli.failuresToday', { count: cli.failuresToday })}
                </Badge>
              </div>
            )
          }
        >
          <DataTable
            data={cli?.recent ?? []}
            columns={cliColumns}
            getRowId={(row) => row.id}
            rowTone={(row) => (row.result === 'failure' ? 'crit' : undefined)}
            maxHeight={340}
            emptyMessage={t('mon.runtimes.cli.empty')}
          />
        </Panel>

        <Panel
          title={t('mon.runtimes.events.title')}
          icon={<AlertTriangle className="size-4" />}
          hint={t('mon.runtimes.events.hint')}
          className="xl:col-span-5"
          actions={
            <div className="flex flex-wrap items-center gap-1">
              {eventFilterItems.map((item) => {
                const active = eventFilter === item.id;
                return (
                  <button
                    key={item.id || 'all'}
                    type="button"
                    onClick={() => setEventFilter(item.id)}
                    className={cn(
                      'rounded-md px-2 py-1 text-2xs font-medium transition-colors',
                      active
                        ? 'bg-primary text-primary-fg'
                        : 'bg-panel-2 text-muted hover:bg-panel-3 hover:text-fg',
                    )}
                  >
                    {item.label}
                  </button>
                );
              })}
            </div>
          }
        >
          {eventsQuery.isPending && !eventsQuery.data ? (
            <PanelState status="loading" skeleton="rows" />
          ) : eventsQuery.error ? (
            <PanelState
              status="error"
              error={eventsQuery.error}
              onRetry={() => void eventsQuery.refetch()}
            />
          ) : (eventsQuery.data?.length ?? 0) === 0 ? (
            <PanelState status="empty" message={t('mon.runtimes.events.empty')} />
          ) : (
            <ul className="flex max-h-[340px] flex-col gap-2 overflow-y-auto pr-1">
              {(eventsQuery.data ?? []).map((ev: RuntimeEventDto) => {
                const tone = toneOf(ev.level);
                return (
                  <li key={ev.id}>
                    <button
                      type="button"
                      onClick={() => onOpenDrawer(ev.runtime, 'overview')}
                      className={cn(
                        'flex w-full items-start justify-between gap-2.5 rounded-xl border border-border border-l-[3px] bg-panel-2 p-2.5 text-left transition-colors hover:border-border-strong hover:bg-panel',
                        EVENT_LEFT_BORDER[tone],
                      )}
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <StatusDot tone={tone} size="xs" />
                          <Badge size="xs" className="font-mono">
                            {ev.runtimeName}
                          </Badge>
                          <span className="font-mono text-2xs text-muted">{ev.type}</span>
                        </div>
                        <p className="mt-1 text-xs leading-snug text-fg">{ev.message}</p>
                      </div>
                      <RelativeTime value={ev.at} className="shrink-0 text-2xs text-faint" />
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </Panel>
      </div>
    </div>
  );
};

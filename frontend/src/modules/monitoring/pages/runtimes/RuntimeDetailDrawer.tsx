import React, { useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  ArrowUpRight,
  Play,
  RefreshCw,
  Square,
} from 'lucide-react';
import { useLiveQuery } from '@core/data';
import { useFormat } from '@core/hooks/useFormat';
import { useLocale } from '@core/i18n/index';
import { cn } from '@core/lib/cn';
import { formatDateTime, formatDuration, formatUptime, NO_VALUE } from '@core/lib/format';
import { toneOf } from '@core/theme';
import {
  Badge,
  Button,
  Hint,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@core/ui/primitives';
import {
  DataTable,
  DetailSection,
  DetailSheet,
  KeyValueGrid,
  LevelBadge,
  PanelState,
  RelativeTime,
  type ColumnDef,
  type DetailTab,
  type LogLevel,
} from '@core/ui/blocks';
import {
  MetricChart,
  type ChartThreshold,
  type MetricOption,
  type TimeSeries,
} from '@core/ui/charts';
import { OVERVIEW_RANGES } from '../../constants/navigation';
import { RUNTIMES_KEYS, runtimesApi } from '../../services/runtimes.api';
import type {
  RestartHistoryItemDto,
  RuntimeLogLevel,
  RuntimeSummaryDto,
} from '../../types/runtimes.types';

export type RuntimeDrawerTab = 'overview' | 'metrics' | 'logs';
type DrawerMetricMode = 'cpu' | 'mem' | 'elp99';

const LOG_LEVEL_OPTIONS: readonly RuntimeLogLevel[] = [
  'fatal',
  'error',
  'warn',
  'info',
  'debug',
  'verbose',
];

function normalizeLogLevel(raw: string): LogLevel {
  const lower = raw.toLowerCase();
  if (
    lower === 'fatal' ||
    lower === 'error' ||
    lower === 'warn' ||
    lower === 'info' ||
    lower === 'debug' ||
    lower === 'verbose'
  ) {
    return lower;
  }
  return 'info';
}

interface RuntimeDetailDrawerProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  runtimeId: string | null;
  summaryFallback: RuntimeSummaryDto | undefined;
  activeTab: RuntimeDrawerTab;
  onTabChange: (tab: RuntimeDrawerTab) => void;
  isBusy: boolean;
  onStartRuntime: (runtime: RuntimeSummaryDto) => void;
  onRequestStopRuntime: (runtime: RuntimeSummaryDto) => void;
  onOpenFullLogs: () => void;
}

export const RuntimeDetailDrawer: React.FC<RuntimeDetailDrawerProps> = ({
  open,
  onOpenChange,
  runtimeId,
  summaryFallback,
  activeTab,
  onTabChange,
  isBusy,
  onStartRuntime,
  onRequestStopRuntime,
  onOpenFullLogs,
}) => {
  const { t, locale } = useLocale();
  const f = useFormat();
  const [metricsRange, setMetricsRange] = useState<string>('15m');
  const [metricMode, setMetricMode] = useState<DrawerMetricMode>('cpu');
  const [logLevel, setLogLevel] = useState<'all' | RuntimeLogLevel>('all');

  const detailQuery = useLiveQuery(
    RUNTIMES_KEYS.detail(runtimeId ?? ''),
    () => runtimesApi.getDetail(runtimeId!),
    { enabled: open && Boolean(runtimeId), tier: 'live' },
  );

  const metricsQuery = useLiveQuery(
    RUNTIMES_KEYS.metrics(runtimeId ?? '', metricsRange),
    () => runtimesApi.getMetrics(runtimeId!, metricsRange),
    { enabled: open && Boolean(runtimeId) && activeTab === 'metrics', tier: 'live' },
  );

  const logsQuery = useLiveQuery(
    RUNTIMES_KEYS.logs(runtimeId ?? '', logLevel === 'all' ? '' : logLevel, 100),
    () =>
      runtimesApi.getLogs(runtimeId!, {
        limit: 100,
        level: logLevel === 'all' ? undefined : logLevel,
      }),
    { enabled: open && Boolean(runtimeId) && activeTab === 'logs', tier: 'live' },
  );

  const detail = detailQuery.data;
  const activeRuntime = detail ?? summaryFallback;
  const status = activeRuntime?.status ?? 'unknown';
  const statusTone = toneOf(status);

  const restartColumns = useMemo<ColumnDef<RestartHistoryItemDto>[]>(
    () => [
      {
        id: 'at',
        header: t('mon.runtimes.drawer.restartCols.at'),
        accessorKey: 'at',
        cell: ({ row }) => <RelativeTime value={row.original.at} />,
      },
      {
        id: 'reason',
        header: t('mon.runtimes.drawer.restartCols.reason'),
        accessorKey: 'reason',
        cell: ({ row }) => (
          <div className="min-w-0">
            <div className="text-xs font-medium text-fg">{row.original.reason}</div>
            <div className="font-mono text-2xs text-muted">{row.original.reasonCode}</div>
          </div>
        ),
      },
      {
        id: 'downtimeMs',
        header: t('mon.runtimes.drawer.restartCols.downtime'),
        accessorKey: 'downtimeMs',
        meta: { align: 'right', mono: true },
        cell: ({ row }) => formatDuration(row.original.downtimeMs),
      },
      {
        id: 'exitCode',
        header: t('mon.runtimes.drawer.restartCols.exitCode'),
        accessorKey: 'exitCode',
        meta: { align: 'right', mono: true },
        cell: ({ row }) => (row.original.exitCode === null ? NO_VALUE : row.original.exitCode),
      },
    ],
    [t],
  );

  const metricOptions: MetricOption<DrawerMetricMode>[] = useMemo(
    () => [
      { id: 'cpu', label: t('mon.runtimes.processes.metricCpu') },
      { id: 'mem', label: t('mon.runtimes.processes.metricMem') },
      { id: 'elp99', label: t('mon.runtimes.processes.metricElp99') },
    ],
    [t],
  );

  const drawerSeries: TimeSeries[] | undefined = useMemo(() => {
    if (!metricsQuery.data || !runtimeId) return undefined;
    const samples = metricsQuery.data[runtimeId] ?? Object.values(metricsQuery.data)[0] ?? [];
    if (metricMode === 'mem') {
      return [
        {
          id: 'rss',
          label: 'RSS (MB)',
          color: 'series-1',
          area: true,
          points: samples.map((s) => ({ t: s.t, v: s.mem })),
        },
        {
          id: 'heap',
          label: 'Heap (MB)',
          color: 'series-2',
          points: samples.map((s) => ({ t: s.t, v: s.heap })),
        },
      ];
    }
    return [
      {
        id: runtimeId,
        label: runtimeId.toUpperCase(),
        color: 'series-1',
        area: true,
        points: samples.map((s) => ({ t: s.t, v: s[metricMode] })),
      },
    ];
  }, [metricsQuery.data, runtimeId, metricMode]);

  const drawerThresholds: ChartThreshold[] = useMemo(() => {
    const th = detail?.thresholds;
    if (!th) return [];
    if (metricMode === 'cpu' && th.cpuPercent > 0) {
      return [
        {
          value: th.cpuPercent,
          label: t('mon.runtimes.processes.warnThreshold', { value: `${th.cpuPercent}%` }),
          tone: 'warn',
        },
      ];
    }
    if (metricMode === 'elp99' && th.eventLoopMs > 0) {
      return [
        {
          value: th.eventLoopMs,
          label: t('mon.runtimes.processes.warnThreshold', { value: f.duration(th.eventLoopMs) }),
          tone: 'warn',
        },
      ];
    }
    return [];
  }, [detail?.thresholds, metricMode, t, f]);

  const tabs: DetailTab[] = [
    {
      id: 'overview',
      label: t('mon.runtimes.drawer.tabs.overview'),
      content: detailQuery.isPending && !detail ? (
        <PanelState status="loading" skeleton="rows" />
      ) : detailQuery.error && !detail ? (
        <PanelState status="error" error={detailQuery.error} onRetry={() => void detailQuery.refetch()} />
      ) : detail ? (
        <div>
          {(detail.alerts.length > 0 || detail.reasons.length > 0) && (
            <DetailSection title={t('mon.runtimes.drawer.alertsSection')}>
              <div className="flex flex-col gap-2">
                {detail.alerts.map((al) => (
                  <div
                    key={al.key}
                    className="flex items-start gap-2 rounded-lg border border-warn-border/60 bg-warn-bg/50 p-2.5 text-xs text-warn-fg"
                  >
                    <AlertTriangle className="mt-0.5 size-3.5 shrink-0" />
                    <span className="flex-1">{al.message}</span>
                    <RelativeTime value={al.since} className="shrink-0 text-2xs" />
                  </div>
                ))}
                {detail.reasons.map((rs) => (
                  <div
                    key={rs.code}
                    className="rounded-lg border border-border bg-panel-2 p-2.5 text-xs text-fg-2"
                  >
                    <span className="font-mono text-2xs text-muted">{rs.code}</span>
                    <p className="mt-0.5 text-fg">{rs.message}</p>
                  </div>
                ))}
              </div>
            </DetailSection>
          )}

          <DetailSection title={t('mon.runtimes.drawer.processSection')}>
            <KeyValueGrid
              columns={2}
              items={[
                { label: t('mon.runtimes.drawer.fields.pid'), value: detail.process?.pid ?? detail.pid, mono: true },
                { label: t('mon.runtimes.drawer.fields.ppid'), value: detail.process?.ppid, mono: true },
                { label: t('mon.runtimes.drawer.fields.hostname'), value: detail.process?.hostname, mono: true },
                { label: t('mon.runtimes.drawer.fields.user'), value: detail.process?.user, mono: true },
                { label: t('mon.runtimes.drawer.fields.nodeVersion'), value: detail.process?.nodeVersion, mono: true },
                {
                  label: t('mon.runtimes.drawer.fields.platformArch'),
                  value: detail.process ? `${detail.process.platform} / ${detail.process.arch}` : null,
                  mono: true,
                },
                { label: t('mon.runtimes.drawer.fields.environment'), value: detail.environment, mono: true },
                { label: t('mon.runtimes.drawer.fields.lastExitCode'), value: detail.lastExitCode, mono: true },
              ]}
            />
          </DetailSection>

          <DetailSection title={t('mon.runtimes.drawer.descriptorSection')}>
            <KeyValueGrid
              columns={2}
              items={[
                { label: t('mon.runtimes.drawer.fields.type'), value: detail.descriptor?.type, mono: true },
                { label: t('mon.runtimes.drawer.fields.framework'), value: detail.descriptor?.framework },
                { label: t('mon.runtimes.drawer.fields.adapter'), value: detail.descriptor?.adapter },
                { label: t('mon.runtimes.drawer.fields.port'), value: detail.descriptor?.port, mono: true },
                { label: t('mon.runtimes.drawer.fields.entrypoint'), value: detail.descriptor?.entrypoint, mono: true },
                { label: t('mon.runtimes.drawer.fields.sourcePath'), value: detail.descriptor?.sourcePath, mono: true },
              ]}
            />
          </DetailSection>

          <DetailSection title={t('mon.runtimes.drawer.resourcesSection')}>
            <KeyValueGrid
              columns={2}
              items={[
                {
                  label: t('mon.runtimes.drawer.fields.cpuPercent'),
                  value: detail.resources ? f.percent(detail.resources.cpuPercent) : null,
                  mono: true,
                },
                {
                  label: t('mon.runtimes.drawer.fields.rssMb'),
                  value: detail.resources ? `${Math.round(detail.resources.rssMb)} MB` : null,
                  mono: true,
                },
                {
                  label: t('mon.runtimes.drawer.fields.heapUsedTotal'),
                  value: detail.resources
                    ? `${Math.round(detail.resources.heapUsedMb)} / ${Math.round(detail.resources.heapTotalMb)} MB`
                    : null,
                  mono: true,
                },
                {
                  label: t('mon.runtimes.drawer.fields.externalMb'),
                  value: detail.resources ? `${Math.round(detail.resources.externalMb)} MB` : null,
                  mono: true,
                },
                {
                  label: t('mon.runtimes.drawer.fields.memoryLimit'),
                  value: detail.resources?.memoryLimitMb
                    ? `${Math.round(detail.resources.memoryLimitMb)} MB (${detail.resources.memoryLimitSource})`
                    : null,
                  mono: true,
                },
                {
                  label: t('mon.runtimes.drawer.fields.eventLoopMeanP99'),
                  value: detail.resources
                    ? `${formatDuration(detail.resources.eventLoopMeanMs)} / ${formatDuration(detail.resources.eventLoopP99Ms)}`
                    : null,
                  mono: true,
                },
                {
                  label: t('mon.runtimes.drawer.fields.gcStats'),
                  value: detail.resources
                    ? `${detail.resources.gcCount} · ${formatDuration(detail.resources.gcPauseMs)} · max ${formatDuration(detail.resources.gcMaxPauseMs)}`
                    : null,
                  mono: true,
                },
                {
                  label: t('mon.runtimes.drawer.fields.activeHandles'),
                  value: detail.resources?.activeHandles,
                  mono: true,
                },
              ]}
            />
          </DetailSection>

          <DetailSection
            title={t('mon.runtimes.drawer.restartsSection', { count: detail.restartHistory.length })}
          >
            <DataTable
              data={detail.restartHistory}
              columns={restartColumns}
              getRowId={(row) => `${row.at}-${row.reasonCode}`}
              maxHeight={260}
              emptyMessage={t('mon.runtimes.drawer.restartsEmpty')}
            />
          </DetailSection>
        </div>
      ) : null,
    },
    {
      id: 'metrics',
      label: t('mon.runtimes.drawer.tabs.metrics'),
      content: (
        <div className="flex flex-col gap-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-medium text-muted">
              {t('mon.runtimes.drawer.metricsRangeLabel')}
            </span>
            <div className="flex items-center gap-1">
              {OVERVIEW_RANGES.map((r) => (
                <button
                  key={r}
                  type="button"
                  onClick={() => setMetricsRange(r)}
                  className={cn(
                    'rounded-md px-2.5 py-1 font-mono text-2xs font-medium transition-colors',
                    metricsRange === r
                      ? 'bg-primary text-primary-fg'
                      : 'bg-panel-2 text-muted hover:bg-panel-3 hover:text-fg',
                  )}
                >
                  {r}
                </button>
              ))}
            </div>
          </div>

          <MetricChart
            title={activeRuntime?.name ?? runtimeId ?? NO_VALUE}
            icon={<Activity className="size-4" />}
            metrics={metricOptions}
            value={metricMode}
            onChange={setMetricMode}
            series={drawerSeries}
            thresholds={drawerThresholds}
            error={metricsQuery.error}
            onRetry={() => void metricsQuery.refetch()}
            format={(v) => {
              if (v === null || v === undefined) return NO_VALUE;
              if (metricMode === 'cpu') return f.percent(v);
              if (metricMode === 'mem') return `${Math.round(v)} MB`;
              return f.duration(v);
            }}
            legend={metricMode === 'mem'}
            height="md"
            emptyMessage={t('mon.runtimes.processes.chartEmpty')}
          />
        </div>
      ),
    },
    {
      id: 'logs',
      label: t('mon.runtimes.drawer.tabs.logs'),
      content: (
        <div className="flex flex-col gap-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Select
                value={logLevel}
                onValueChange={(v) => setLogLevel(v as 'all' | RuntimeLogLevel)}
              >
                <SelectTrigger size="sm" className="w-40">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">{t('mon.runtimes.drawer.logsLevelAll')}</SelectItem>
                  {LOG_LEVEL_OPTIONS.map((lvl) => (
                    <SelectItem key={lvl} value={lvl}>
                      {lvl.toUpperCase()}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>

              <Button
                size="xs"
                variant="secondary"
                disabled={logsQuery.isFetching}
                onClick={() => void logsQuery.refetch()}
              >
                <RefreshCw className={cn(logsQuery.isFetching && 'animate-spin')} />
                <span>{t('mon.runtimes.drawer.logsRefresh')}</span>
              </Button>
            </div>

            <Button size="xs" variant="ghost" onClick={onOpenFullLogs}>
              <span>{t('mon.runtimes.drawer.openFullLogs')}</span>
              <ArrowUpRight />
            </Button>
          </div>

          {logsQuery.isPending && !logsQuery.data ? (
            <PanelState status="loading" skeleton="rows" />
          ) : logsQuery.error ? (
            <PanelState
              status="error"
              error={logsQuery.error}
              onRetry={() => void logsQuery.refetch()}
            />
          ) : (logsQuery.data?.length ?? 0) === 0 ? (
            <PanelState status="empty" message={t('mon.runtimes.drawer.logsEmpty')} />
          ) : (
            <div className="flex max-h-[560px] flex-col divide-y divide-border/60 overflow-y-auto rounded-xl border border-border bg-code-bg">
              {(logsQuery.data ?? []).map((entry, idx) => (
                <div key={`${entry.t}-${idx}`} className="flex flex-col gap-1 px-3 py-2 text-xs">
                  <div className="flex flex-wrap items-center gap-2">
                    <LevelBadge level={normalizeLogLevel(entry.level)} />
                    <span className="font-mono text-2xs tabular-nums text-muted">
                      {formatDateTime(entry.t, locale, undefined, true)}
                    </span>
                    {entry.context && (
                      <Badge size="xs" className="font-mono">
                        {entry.context}
                      </Badge>
                    )}
                  </div>
                  <pre className="whitespace-pre-wrap break-words font-mono text-xs leading-relaxed text-code">
                    {entry.message}
                  </pre>
                </div>
              ))}
            </div>
          )}
        </div>
      ),
    },
  ];

  const startBlockedReason =
    activeRuntime?.actions.start.reason || t('mon.runtimes.processes.actionBlockedFallback');
  const stopBlockedReason =
    activeRuntime?.actions.stop.reason || t('mon.runtimes.processes.actionBlockedFallback');

  return (
    <DetailSheet
      open={open}
      onOpenChange={onOpenChange}
      width="xl"
      title={activeRuntime?.name ?? runtimeId ?? NO_VALUE}
      subtitle={t('mon.runtimes.drawer.subtitle', {
        pid: activeRuntime?.pid ?? NO_VALUE,
        uptime: formatUptime(activeRuntime?.uptimeSec),
        supervisor: activeRuntime?.supervisor ?? t('mon.runtimes.drawer.noSupervisor'),
      })}
      status={{ tone: statusTone, label: t(`mon.runtimes.status.${status}`) }}
      activeTab={activeTab}
      onTabChange={(next) => onTabChange(next as RuntimeDrawerTab)}
      tabs={tabs}
      actions={
        activeRuntime && (
          <>
            <Hint content={activeRuntime.actions.start.allowed ? undefined : startBlockedReason}>
              <span className="inline-flex">
                <Button
                  size="xs"
                  variant="secondary"
                  disabled={!activeRuntime.actions.start.allowed || isBusy}
                  onClick={() => onStartRuntime(activeRuntime)}
                >
                  <Play />
                  <span>{t('mon.runtimes.processes.start')}</span>
                </Button>
              </span>
            </Hint>

            <Hint content={activeRuntime.actions.stop.allowed ? undefined : stopBlockedReason}>
              <span className="inline-flex">
                <Button
                  size="xs"
                  variant="destructive-outline"
                  disabled={!activeRuntime.actions.stop.allowed || isBusy}
                  onClick={() => onRequestStopRuntime(activeRuntime)}
                >
                  <Square />
                  <span>{t('mon.runtimes.processes.stop')}</span>
                </Button>
              </span>
            </Hint>

            <Button size="xs" variant="ghost" onClick={onOpenFullLogs}>
              <span>{t('mon.runtimes.drawer.openFullLogs')}</span>
              <ArrowUpRight />
            </Button>
          </>
        )
      }
    />
  );
};

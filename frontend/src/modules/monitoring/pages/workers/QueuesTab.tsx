import React, { useMemo, useState } from 'react';
import {
  Activity,
  AlertOctagon,
  Boxes,
  Clock,
  Cpu,
  ExternalLink,
  Pause,
  Play,
  RotateCcw,
  Trash2,
} from 'lucide-react';
import { useLiveQuery } from '@core/data';
import { useFormat } from '@core/hooks/useFormat';
import { useLocale } from '@core/i18n/index';
import { cn } from '@core/lib/cn';
import { NO_VALUE } from '@core/lib/format';
import {
  Badge,
  Button,
  Hint,
  ToggleGroup,
  ToggleGroupItem,
} from '@core/ui/primitives';
import {
  AlertList,
  AvailableView,
  DataTable,
  FilterBar,
  Panel,
  SearchInput,
  StatGrid,
  StatTile,
  StatusBanner,
  StatusDot,
  UsageBar,
  type AlertItem,
  type ColumnDef,
} from '@core/ui/blocks';
import { MetricChart, type MetricOption } from '@core/ui/charts';
import { useMonitoring } from '../../context/monitoring-context';
import { WORKER_OPS_KEYS, workerOpsApi } from '../../services/worker-ops.api';
import type {
  QueueRowDto,
  WorkerMetric,
  WorkerOverviewDto,
  WorkerRange,
  WorkersListDto,
} from '../../types/worker-ops.types';
import {
  formatWaitAgeSec,
  queueStatusTone,
  rateStateTone,
  sortQueuesByRisk,
  toWorkerTimeSeries,
} from './worker-format';

type QueueFilterMode = 'all' | 'issues' | 'paused' | 'idle';

interface QueuesTabProps {
  range: WorkerRange;
  overview: WorkerOverviewDto | undefined;
  workersList: WorkersListDto | undefined;
  loading: boolean;
  selectedQueueName: string | null;
  pausingQueue: string | null;
  onSelectQueue: (queueName: string) => void;
  onJumpToTab: (tab: 'workers' | 'failures') => void;
  onPauseToggle: (queue: QueueRowDto) => void;
  onRequestRetryFailed: (queue: QueueRowDto) => void;
  onRequestDrain: (queue: QueueRowDto) => void;
}

export const QueuesTab: React.FC<QueuesTabProps> = ({
  range,
  overview,
  workersList,
  loading,
  selectedQueueName,
  pausingQueue,
  onSelectQueue,
  onJumpToTab,
  onPauseToggle,
  onRequestRetryFailed,
  onRequestDrain,
}) => {
  const { t } = useLocale();
  const f = useFormat();
  const { navigate } = useMonitoring();

  const [chartMetric, setChartMetric] = useState<WorkerMetric>('throughput');
  const [search, setSearch] = useState('');
  const [filterMode, setFilterMode] = useState<QueueFilterMode>('all');

  const metricsQuery = useLiveQuery(
    WORKER_OPS_KEYS.metrics(range, chartMetric),
    () => workerOpsApi.getMetrics(range, chartMetric),
    { tier: 'live' },
  );

  const queuesListQuery = useLiveQuery(
    WORKER_OPS_KEYS.queues(range),
    () => workerOpsApi.getQueues(range),
    { tier: 'live' },
  );

  const queuesSection = queuesListQuery.data?.queues ?? overview?.queues;
  const rawQueues = useMemo(
    () => (queuesSection?.available ? sortQueuesByRisk(queuesSection.data) : []),
    [queuesSection],
  );

  const unconsumedQueues = useMemo(() => {
    const map = new Map<string, number>();
    for (const q of rawQueues) {
      if (q.status === 'no_consumer' || (q.waiting > 0 && q.workers === 0)) {
        map.set(q.name, q.waiting);
      }
    }
    for (const name of workersList?.unconsumed ?? []) {
      if (!map.has(name)) {
        const match = rawQueues.find((q) => q.name === name);
        map.set(name, match?.waiting ?? 0);
      }
    }
    return Array.from(map.entries()).map(([name, waiting]) => ({ name, waiting }));
  }, [rawQueues, workersList?.unconsumed]);

  const counts = useMemo(() => {
    let issues = 0;
    let paused = 0;
    let idle = 0;
    for (const q of rawQueues) {
      if (
        q.status === 'no_consumer' ||
        q.status === 'high_failure' ||
        q.status === 'backlog' ||
        q.status === 'slow' ||
        q.failed > 0
      ) {
        issues += 1;
      }
      if (q.paused || q.status === 'paused') paused += 1;
      if (q.status === 'idle') idle += 1;
    }
    return { all: rawQueues.length, issues, paused, idle };
  }, [rawQueues]);

  const filteredQueues = useMemo(() => {
    const qLower = search.trim().toLowerCase();
    return rawQueues.filter((row) => {
      if (filterMode === 'issues') {
        const hasIssue =
          row.status === 'no_consumer' ||
          row.status === 'high_failure' ||
          row.status === 'backlog' ||
          row.status === 'slow' ||
          row.failed > 0;
        if (!hasIssue) return false;
      } else if (filterMode === 'paused') {
        if (!row.paused && row.status !== 'paused') return false;
      } else if (filterMode === 'idle') {
        if (row.status !== 'idle') return false;
      }
      if (!qLower) return true;
      return row.name.toLowerCase().includes(qLower);
    });
  }, [rawQueues, filterMode, search]);

  const metricOptions: MetricOption<WorkerMetric>[] = useMemo(
    () => [
      { id: 'throughput', label: t('mon.workers.metrics.throughput') },
      { id: 'waiting', label: t('mon.workers.metrics.waiting') },
      { id: 'duration', label: t('mon.workers.metrics.duration') },
      { id: 'failures', label: t('mon.workers.metrics.failures') },
      { id: 'retries', label: t('mon.workers.metrics.retries') },
    ],
    [t],
  );

  const chartSeries = useMemo(() => {
    const raw = metricsQuery.data?.series;
    if (!raw) return undefined;
    const palette =
      chartMetric === 'failures' || chartMetric === 'retries'
        ? (['series-5', 'series-4'] as const)
        : (['series-1', 'series-3', 'series-2', 'series-4'] as const);
    return toWorkerTimeSeries(raw, palette);
  }, [metricsQuery.data, chartMetric]);

  const chartFormat = (v: number | null) => {
    if (chartMetric === 'duration') return f.duration(v);
    if (chartMetric === 'waiting') return f.number(v);
    return f.rate(v, 'min');
  };

  const alertItems = useMemo<AlertItem[]>(() => {
    if (!overview?.alerts.length) return [];
    return overview.alerts.map((a) => ({
      id: a.id,
      tone: a.severity === 'critical' ? 'crit' : a.severity === 'warning' ? 'warn' : 'info',
      title: a.title,
      detail: a.message,
      since: a.since,
      onInspect: () => {
        if (a.queue) {
          onSelectQueue(a.queue);
        } else if (a.tab === 'workers') {
          onJumpToTab('workers');
        } else if (a.tab === 'failures') {
          onJumpToTab('failures');
        }
      },
    }));
  }, [overview?.alerts, onSelectQueue, onJumpToTab]);

  const capabilities = overview?.capabilities ?? [];
  const canCapPause = capabilities.includes('pause');
  const canCapRetryFailed = capabilities.includes('retryFailed');
  const canCapDrain = capabilities.includes('drain');
  const opsPauseEnabled = Boolean(overview?.settings.pause) && canCapPause;
  const opsRetryEnabled = Boolean(overview?.settings.retryFailed) && canCapRetryFailed;
  const opsDrainEnabled = Boolean(overview?.settings.drain) && canCapDrain;

  const queueColumns = useMemo<ColumnDef<QueueRowDto, unknown>[]>(
    () => [
      {
        id: 'queue',
        header: t('mon.workers.queuesTab.cols.queue'),
        accessorFn: (row) => row.name,
        cell: ({ row }) => (
          <div className="min-w-0">
            <div className="truncate font-mono text-xs font-semibold text-fg">
              {row.original.name}
            </div>
            {row.original.oldestWaitingSec !== null && row.original.waiting > 0 && (
              <div className="font-mono text-2xs text-muted tabular-nums">
                {t('mon.workers.queuesTab.waitAgeShort', {
                  age: formatWaitAgeSec(row.original.oldestWaitingSec),
                })}
              </div>
            )}
          </div>
        ),
      },
      {
        id: 'status',
        header: t('mon.workers.queuesTab.cols.status'),
        accessorFn: (row) => row.status,
        cell: ({ row }) => {
          const tone = queueStatusTone(row.original.status);
          return (
            <div className="flex flex-wrap items-center gap-1">
              <Badge tone={tone} size="xs">
                <StatusDot tone={tone} size="xs" />
                <span>{t(`mon.workers.queueStatus.${row.original.status}`)}</span>
              </Badge>
              {row.original.paused && row.original.status !== 'paused' && (
                <Badge tone="warn" size="xs">
                  {t('mon.workers.common.pausedTag')}
                </Badge>
              )}
            </div>
          );
        },
      },
      {
        id: 'counts',
        header: t('mon.workers.queuesTab.cols.counts'),
        accessorFn: (row) => row.waiting + row.failed * 1000,
        meta: { align: 'right', mono: true },
        cell: ({ row }) => {
          const q = row.original;
          return (
            <div className="inline-flex items-center gap-1 font-mono text-xs tabular-nums">
              <span className={q.waiting > 0 ? 'font-semibold text-fg' : 'text-muted'}>
                {f.compact(q.waiting)}
              </span>
              <span className="text-faint">/</span>
              <span className={q.active > 0 ? 'font-semibold text-info-fg' : 'text-muted'}>
                {f.compact(q.active)}
              </span>
              <span className="text-faint">/</span>
              <span className={q.delayed > 0 ? 'text-warn-fg' : 'text-muted'}>
                {f.compact(q.delayed)}
              </span>
              <span className="text-faint">/</span>
              <span className={q.failed > 0 ? 'font-semibold text-crit-fg' : 'text-muted'}>
                {f.compact(q.failed)}
              </span>
            </div>
          );
        },
      },
      {
        id: 'workers',
        header: t('mon.workers.queuesTab.cols.workers'),
        accessorFn: (row) => row.workers ?? -1,
        meta: { align: 'right', mono: true },
        cell: ({ row }) => {
          const q = row.original;
          const zeroWorkersWithWaiting = q.workers === 0 && q.waiting > 0;
          return (
            <span
              className={cn(
                'font-mono text-xs tabular-nums',
                zeroWorkersWithWaiting ? 'font-semibold text-crit-fg' : 'text-fg-2',
              )}
            >
              {t('mon.workers.queuesTab.workersConcShort', {
                workers: q.workers !== null ? String(q.workers) : NO_VALUE,
                conc: q.concurrency,
              })}
            </span>
          );
        },
      },
      {
        id: 'growth',
        header: t('mon.workers.queuesTab.cols.growth'),
        accessorFn: (row) => row.growthPerMin ?? 0,
        meta: { align: 'right', mono: true },
        cell: ({ row }) => {
          const g = row.original.growthPerMin;
          if (g === null) return <span className="font-mono text-xs text-faint">{NO_VALUE}</span>;
          const formatted = `${g > 0 ? '+' : ''}${f.number(g, 1)}/m`;
          return (
            <span
              className={cn(
                'font-mono text-xs tabular-nums',
                g > 0.5 ? 'font-semibold text-warn-fg' : g < -0.5 ? 'text-info-fg' : 'text-muted',
              )}
            >
              {formatted}
            </span>
          );
        },
      },
      {
        id: 'p95',
        header: t('mon.workers.queuesTab.cols.p95'),
        accessorFn: (row) => row.p95Ms ?? -1,
        meta: { align: 'right', mono: true },
        cell: ({ row }) => {
          const q = row.original;
          return (
            <div>
              <div className="font-mono text-xs text-fg tabular-nums">
                {f.duration(q.p95Ms)}
              </div>
              {q.failureRatePercent !== null && q.failureRatePercent > 0 && (
                <div className="font-mono text-2xs text-crit-fg tabular-nums">
                  {f.percent(q.failureRatePercent)}
                </div>
              )}
            </div>
          );
        },
      },
      {
        id: 'actions',
        header: t('mon.workers.queuesTab.cols.actions'),
        enableSorting: false,
        meta: { align: 'right' },
        cell: ({ row }) => {
          const q = row.original;
          const pauseBusy = pausingQueue === q.name;

          const pauseBtn = (
            <Button
              size="xs"
              variant="secondary"
              disabled={!opsPauseEnabled || pauseBusy}
              onClick={(e) => {
                e.stopPropagation();
                onPauseToggle(q);
              }}
            >
              {q.paused ? <Play className="size-3" /> : <Pause className="size-3" />}
              <span>
                {t(
                  q.paused
                    ? 'mon.workers.queuesTab.resumeBtn'
                    : 'mon.workers.queuesTab.pauseBtn',
                )}
              </span>
            </Button>
          );

          const retryBtn = q.failed > 0 && (
            <Button
              size="xs"
              variant="secondary"
              disabled={!opsRetryEnabled}
              onClick={(e) => {
                e.stopPropagation();
                onRequestRetryFailed(q);
              }}
            >
              <RotateCcw className="size-3" />
              <span>{t('mon.workers.queuesTab.retryFailedBtn', { count: q.failed })}</span>
            </Button>
          );

          const drainBtn = (
            <Button
              size="xs"
              variant="destructive-outline"
              disabled={!opsDrainEnabled}
              onClick={(e) => {
                e.stopPropagation();
                onRequestDrain(q);
              }}
            >
              <Trash2 className="size-3" />
              <span>{t('mon.workers.queuesTab.drainBtn')}</span>
            </Button>
          );

          return (
            <div className="flex flex-wrap items-center justify-end gap-1.5">
              {opsPauseEnabled ? (
                pauseBtn
              ) : (
                <Hint content={t('mon.workers.queuesTab.pauseDisabledHint')}>
                  <span className="inline-flex">{pauseBtn}</span>
                </Hint>
              )}

              {retryBtn &&
                (opsRetryEnabled ? (
                  retryBtn
                ) : (
                  <Hint content={t('mon.workers.queuesTab.retryDisabledHint')}>
                    <span className="inline-flex">{retryBtn}</span>
                  </Hint>
                ))}

              {opsDrainEnabled ? (
                drainBtn
              ) : (
                <Hint content={t('mon.workers.queuesTab.drainDisabledHint')}>
                  <span className="inline-flex">{drainBtn}</span>
                </Hint>
              )}

              <Button
                size="xs"
                variant="ghost"
                onClick={(e) => {
                  e.stopPropagation();
                  navigate('jobs', { queue: q.name });
                }}
              >
                <ExternalLink className="size-3" />
                <span>{t('mon.workers.queuesTab.jobsBtn')}</span>
              </Button>
            </div>
          );
        },
      },
    ],
    [
      t,
      f,
      pausingQueue,
      opsPauseEnabled,
      opsRetryEnabled,
      opsDrainEnabled,
      onPauseToggle,
      onRequestRetryFailed,
      onRequestDrain,
      navigate,
    ],
  );

  const kpis = overview?.kpis;
  const conc = overview?.concurrency;
  const stalledCount = overview?.failures.stalled ?? 0;
  const failedCount = kpis?.failed ?? 0;
  const rateTone = rateStateTone(overview?.rates.state);

  const diffStr =
    overview?.rates.diffPerMin !== null && overview?.rates.diffPerMin !== undefined
      ? `${overview.rates.diffPerMin > 0 ? '+' : ''}${f.number(overview.rates.diffPerMin, 1)}`
      : NO_VALUE;
  const rateShort =
    overview?.rates.state === 'growing' || overview?.rates.state === 'draining'
      ? t(`mon.workers.rateState.${overview.rates.state}`, { diff: diffStr })
      : t(`mon.workers.rateState.${overview?.rates.state ?? 'unknown'}`);

  const failedTone = stalledCount > 0 || failedCount > 0 ? 'crit' : 'ok';
  const concTone =
    (conc?.utilizationPercent ?? 0) >= 90
      ? 'crit'
      : (conc?.utilizationPercent ?? 0) >= 75
        ? 'warn'
        : 'ok';

  return (
    <div className="flex flex-col gap-4">
      {/* 4 KPI Cards */}
      <StatGrid columns={4} className="mb-0">
        <StatTile
          loading={loading && !overview}
          icon={<Clock className="size-5" />}
          iconTone={rateTone}
          tone={(kpis?.waiting ?? 0) > 0 && overview?.rates.state === 'growing' ? 'warn' : undefined}
          label={t('mon.workers.kpi.backlog')}
          hint={t('mon.workers.kpi.backlogHint')}
          value={f.compact(kpis?.waiting)}
          inlineNote={
            overview?.wait.oldestSec !== null && overview?.wait.oldestSec !== undefined
              ? t('mon.workers.kpi.oldestWait', {
                  age: formatWaitAgeSec(overview.wait.oldestSec),
                })
              : undefined
          }
          inlineNoteTone={(overview?.wait.oldestSec ?? 0) >= 60 ? 'warn' : 'unknown'}
          sub={
            overview
              ? t('mon.workers.kpi.backlogSub', {
                  delayed: f.compact(kpis?.delayed),
                  rate: rateShort,
                })
              : undefined
          }
        />

        <StatTile
          loading={loading && !overview}
          icon={<Cpu className="size-5" />}
          iconTone={concTone}
          tone={concTone}
          label={t('mon.workers.kpi.concurrency')}
          hint={t('mon.workers.kpi.concurrencyHint')}
          value={
            conc
              ? t('mon.workers.kpi.concurrencyValue', {
                  active: conc.active,
                  configured: conc.configured,
                })
              : NO_VALUE
          }
          inlineNote={conc ? f.percent(conc.utilizationPercent) : undefined}
          inlineNoteTone={concTone}
          sub={
            overview
              ? t('mon.workers.kpi.concurrencySub', {
                  workers: f.number(kpis?.workers),
                  available: f.number(conc?.available),
                })
              : undefined
          }
          onClick={() => onJumpToTab('workers')}
        />

        <StatTile
          loading={loading && !overview}
          icon={<Activity className="size-5" />}
          iconTone="info"
          label={t('mon.workers.kpi.throughput')}
          hint={t('mon.workers.kpi.throughputHint')}
          value={f.rate(kpis?.throughputPerMin, 'min')}
          inlineNote={
            overview
              ? t('mon.workers.kpi.latencyP95', {
                  value: f.duration(overview.processing.p95Ms),
                })
              : undefined
          }
          sub={
            overview
              ? t('mon.workers.kpi.throughputSub', {
                  avg: f.duration(overview.processing.avgMs),
                  p99: f.duration(overview.processing.p99Ms),
                })
              : undefined
          }
        />

        <StatTile
          loading={loading && !overview}
          icon={<AlertOctagon className="size-5" />}
          iconTone={failedTone}
          tone={failedTone}
          label={t('mon.workers.kpi.failedStalled')}
          hint={t('mon.workers.kpi.failedHint')}
          value={f.compact(kpis?.failed)}
          inlineNote={
            stalledCount > 0
              ? t('mon.workers.kpi.stalledInline', { count: stalledCount })
              : undefined
          }
          inlineNoteTone="crit"
          sub={
            overview
              ? t('mon.workers.kpi.failedSub', {
                  retrying: f.compact(kpis?.retrying),
                  delayed: f.compact(kpis?.delayed),
                })
              : undefined
          }
          onClick={() => onJumpToTab('failures')}
        />
      </StatGrid>

      {/* 5-Metric Time Series Chart */}
      <MetricChart
        title={t('mon.workers.metrics.chartTitle')}
        hint={t('mon.workers.metrics.chartHint')}
        icon={<Activity className="size-4" />}
        metrics={metricOptions}
        value={chartMetric}
        onChange={setChartMetric}
        series={chartSeries}
        error={metricsQuery.error}
        onRetry={() => void metricsQuery.refetch()}
        format={chartFormat}
        height="md"
        legend
      />

      {/* Queues Table */}
      <Panel
        title={t('mon.workers.queuesTab.panelTitle')}
        hint={t('mon.workers.queuesTab.panelHint')}
        icon={<Boxes className="size-4" />}
        flush
        expandable
      >
        <div className="border-b border-border/60 px-4 py-3">
          <FilterBar
            className="mb-0"
            active={Boolean(search) || filterMode !== 'all'}
            onClear={() => {
              setSearch('');
              setFilterMode('all');
            }}
          >
            <SearchInput
              value={search}
              onChange={setSearch}
              placeholder={t('mon.workers.queuesTab.searchPlaceholder')}
              className="w-60"
            />
            <ToggleGroup
              type="single"
              value={filterMode}
              onValueChange={(v) => {
                if (v) setFilterMode(v as QueueFilterMode);
              }}
            >
              <ToggleGroupItem value="all">
                {t('mon.workers.queuesTab.filters.all', { count: counts.all })}
              </ToggleGroupItem>
              <ToggleGroupItem value="issues">
                {t('mon.workers.queuesTab.filters.issues', { count: counts.issues })}
              </ToggleGroupItem>
              <ToggleGroupItem value="paused">
                {t('mon.workers.queuesTab.filters.paused', { count: counts.paused })}
              </ToggleGroupItem>
              <ToggleGroupItem value="idle">
                {t('mon.workers.queuesTab.filters.idle', { count: counts.idle })}
              </ToggleGroupItem>
            </ToggleGroup>
          </FilterBar>
        </div>

        <AvailableView
          source={queuesSection}
          product={overview?.provider.product}
          onRetry={() => void queuesListQuery.refetch()}
          skeleton="rows"
        >
          {() => (
            <DataTable
              data={filteredQueues}
              columns={queueColumns}
              getRowId={(row) => row.name}
              activeRowId={selectedQueueName}
              onRowClick={(row) => onSelectQueue(row.name)}
              rowTone={(row) => {
                if (row.status === 'no_consumer' || row.status === 'high_failure') return 'crit';
                if (row.status === 'backlog' || row.status === 'slow' || row.paused) return 'warn';
                return undefined;
              }}
              emptyMessage={t('mon.workers.queuesTab.empty')}
            />
          )}
        </AvailableView>
      </Panel>

      {conc && conc.utilizationPercent !== null && (
        <div className="rounded-xl border border-border bg-panel px-4 py-2.5 shadow-sm">
          <UsageBar
            label={t('mon.workers.kpi.concurrency')}
            percent={conc.utilizationPercent}
            thresholds={{ warn: 75, crit: 90 }}
          />
        </div>
      )}

      {/* Unconsumed Queues Red Banner */}
      {unconsumedQueues.length > 0 && (
        <StatusBanner
          tone="crit"
          className="mb-0"
          title={t('mon.workers.queuesTab.unconsumedTitle', {
            count: unconsumedQueues.length,
          })}
          description={t('mon.workers.queuesTab.unconsumedDesc')}
          reasons={unconsumedQueues.map((q) => ({
            id: q.name,
            text: t('mon.workers.queuesTab.unconsumedItem', {
              queue: q.name,
              waiting: q.waiting,
            }),
            onClick: () => onSelectQueue(q.name),
          }))}
        />
      )}

      {/* Stalled Jobs Red Banner */}
      {stalledCount > 0 && (
        <StatusBanner
          tone="crit"
          className="mb-0"
          title={t('mon.workers.queuesTab.stalledBannerTitle', { count: stalledCount })}
          description={t('mon.workers.queuesTab.stalledBannerDesc')}
          actions={
            <Button size="sm" variant="destructive" onClick={() => onJumpToTab('failures')}>
              <span>{t('mon.workers.queuesTab.stalledBannerAction')}</span>
            </Button>
          }
        />
      )}

      {/* Active Alerts */}
      {alertItems.length > 0 && (
        <Panel title={t('mon.workers.queuesTab.alertsTitle')}>
          <AlertList items={alertItems} />
        </Panel>
      )}
    </div>
  );
};

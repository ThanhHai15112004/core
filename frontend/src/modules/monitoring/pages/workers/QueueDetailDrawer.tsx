import React, { useMemo, useState } from 'react';
import {
  Activity,
  ExternalLink,
  Pause,
  Play,
  RotateCcw,
  Trash2,
} from 'lucide-react';
import { useLiveQuery } from '@core/data';
import { useFormat } from '@core/hooks/useFormat';
import { useLocale } from '@core/i18n/index';
import { NO_VALUE } from '@core/lib/format';
import {
  Badge,
  Button,
  Hint,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Table,
  TableHeader,
  TableBody,
  TableRow,
  TableHead,
  TableCell,
} from '@core/ui/primitives';
import {
  AlertList,
  AvailableView,
  DataTable,
  DetailSection,
  DetailSheet,
  KeyValueGrid,
  PanelState,
  RelativeTime,
  Truncate,
  UsageBar,
  type AlertItem,
  type ColumnDef,
  type DetailTab,
} from '@core/ui/blocks';
import { MetricChart, type MetricOption } from '@core/ui/charts';
import { useMonitoring } from '../../context/monitoring-context';
import { WORKER_OPS_KEYS, workerOpsApi } from '../../services/worker-ops.api';
import type {
  FailureReasonDto,
  JobRowDto,
  JobState,
  QueueCapability,
  QueueRowDto,
  WorkerMetric,
  WorkerRange,
} from '../../types/worker-ops.types';
import {
  formatWaitAgeSec,
  jobStateTone,
  queueStatusTone,
  toWorkerTimeSeries,
} from './worker-format';

const ALL_JOB_STATES: readonly JobState[] = [
  'waiting',
  'prioritized',
  'active',
  'delayed',
  'retrying',
  'completed',
  'failed',
];

interface QueueDetailDrawerProps {
  queueName: string | null;
  range: WorkerRange;
  capabilities: readonly QueueCapability[];
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onPauseToggle: (queue: QueueRowDto) => void;
  onRequestRetryFailed: (queue: QueueRowDto) => void;
  onRequestDrain: (queue: QueueRowDto) => void;
  onSelectWorker: (workerId: string) => void;
}

export const QueueDetailDrawer: React.FC<QueueDetailDrawerProps> = ({
  queueName,
  range,
  capabilities,
  open,
  onOpenChange,
  onPauseToggle,
  onRequestRetryFailed,
  onRequestDrain,
  onSelectWorker,
}) => {
  const { t } = useLocale();
  const f = useFormat();
  const { navigate } = useMonitoring();

  const [drawerTab, setDrawerTab] = useState<'overview' | 'jobs' | 'failures'>('overview');
  const [chartMetric, setChartMetric] = useState<WorkerMetric>('throughput');
  const [jobStateFilter, setJobStateFilter] = useState<'all' | JobState>('all');

  const detailQuery = useLiveQuery(
    WORKER_OPS_KEYS.queueDetail(queueName ?? '', range),
    () => workerOpsApi.getQueueDetail(queueName!, range),
    { tier: 'live', enabled: open && Boolean(queueName) },
  );

  const metricsQuery = useLiveQuery(
    WORKER_OPS_KEYS.queueMetrics(queueName ?? '', range, chartMetric),
    () => workerOpsApi.getQueueMetrics(queueName!, range, chartMetric),
    { tier: 'live', enabled: open && Boolean(queueName) && drawerTab === 'overview' },
  );

  const selectedStates = useMemo<readonly JobState[]>(
    () => (jobStateFilter === 'all' ? ALL_JOB_STATES : [jobStateFilter]),
    [jobStateFilter],
  );

  const jobsQuery = useLiveQuery(
    WORKER_OPS_KEYS.queueJobs(queueName ?? '', selectedStates, 50),
    () => workerOpsApi.getQueueJobs(queueName!, selectedStates, 50),
    { tier: 'live', enabled: open && Boolean(queueName) && drawerTab === 'jobs' },
  );

  const failuresQuery = useLiveQuery(
    WORKER_OPS_KEYS.queueFailures(queueName ?? '', range),
    () => workerOpsApi.getQueueFailures(queueName!, range),
    { tier: 'live', enabled: open && Boolean(queueName) && drawerTab === 'failures' },
  );

  const detail = detailQuery.data;
  const queue = detail?.queue;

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
    return toWorkerTimeSeries(raw);
  }, [metricsQuery.data]);

  const chartFormat = (v: number | null) => {
    if (chartMetric === 'duration') return f.duration(v);
    if (chartMetric === 'waiting') return f.number(v);
    return f.rate(v, 'min');
  };

  const alertItems = useMemo<AlertItem[]>(() => {
    if (!detail?.alerts.length) return [];
    return detail.alerts.map((a) => ({
      id: a.id,
      tone: a.severity === 'critical' ? 'crit' : a.severity === 'warning' ? 'warn' : 'info',
      title: a.title,
      detail: a.message,
      since: a.since,
    }));
  }, [detail?.alerts]);

  const jobColumns = useMemo<ColumnDef<JobRowDto, unknown>[]>(
    () => [
      {
        id: 'job',
        header: t('mon.workers.failuresTab.failedCols.job'),
        accessorFn: (row) => row.id,
        cell: ({ row }) => (
          <div className="min-w-0">
            <div className="truncate font-mono text-xs font-semibold text-fg">
              {row.original.name}
            </div>
            <div className="truncate font-mono text-2xs text-muted">{row.original.id}</div>
          </div>
        ),
      },
      {
        id: 'state',
        header: t('mon.workers.queuesTab.cols.status'),
        accessorFn: (row) => row.state,
        cell: ({ row }) => (
          <Badge tone={jobStateTone(row.original.state)} size="xs">
            {t(`mon.workers.jobState.${row.original.state}`)}
          </Badge>
        ),
      },
      {
        id: 'attempts',
        header: t('mon.workers.failuresTab.failedCols.attempts'),
        accessorFn: (row) => row.attempts,
        meta: { align: 'right', mono: true },
        cell: ({ row }) => (
          <span className="font-mono text-xs tabular-nums">
            {`${row.original.attempts}/${row.original.maxAttempts}`}
          </span>
        ),
      },
      {
        id: 'duration',
        header: t('mon.workers.metrics.duration'),
        accessorFn: (row) => row.durationMs ?? row.runningMs ?? -1,
        meta: { align: 'right', mono: true },
        cell: ({ row }) => (
          <span className="font-mono text-xs tabular-nums">
            {f.duration(row.original.durationMs ?? row.original.runningMs)}
          </span>
        ),
      },
      {
        id: 'createdAt',
        header: t('mon.workers.failuresTab.failedCols.finishedAt'),
        accessorFn: (row) => row.finishedAt ?? row.createdAt,
        meta: { align: 'right' },
        cell: ({ row }) => (
          <RelativeTime
            value={row.original.finishedAt ?? row.original.processedAt ?? row.original.createdAt}
            className="font-mono text-xs text-muted"
          />
        ),
      },
      {
        id: 'open',
        header: t('mon.workers.common.openInJobs'),
        enableSorting: false,
        meta: { align: 'right', width: '90px' },
        cell: ({ row }) => (
          <Button
            size="xs"
            variant="ghost"
            onClick={() =>
              navigate('jobs', { queue: row.original.queue, search: row.original.id })
            }
          >
            <ExternalLink className="size-3" />
            <span>{t('mon.workers.common.openInJobs')}</span>
          </Button>
        ),
      },
    ],
    [t, f, navigate],
  );

  const reasonColumns = useMemo<ColumnDef<FailureReasonDto, unknown>[]>(
    () => [
      {
        id: 'reason',
        header: t('mon.workers.failuresTab.reasonCols.reason'),
        accessorFn: (row) => row.reason,
        cell: ({ row }) => <Truncate text={row.original.reason} lines={2} mono />,
      },
      {
        id: 'count',
        header: t('mon.workers.failuresTab.reasonCols.count'),
        accessorFn: (row) => row.count,
        meta: { align: 'right', mono: true },
        cell: ({ row }) => (
          <Badge tone="crit" size="xs" className="font-mono tabular-nums">
            {f.number(row.original.count)}
          </Badge>
        ),
      },
      {
        id: 'lastAt',
        header: t('mon.workers.failuresTab.reasonCols.lastAt'),
        accessorFn: (row) => row.lastAt ?? '',
        meta: { align: 'right' },
        cell: ({ row }) => (
          <RelativeTime value={row.original.lastAt} className="font-mono text-xs text-muted" />
        ),
      },
    ],
    [t, f],
  );

  if (!queueName) {
    return (
      <DetailSheet open={open} onOpenChange={onOpenChange} title={NO_VALUE} width="xl">
        {null}
      </DetailSheet>
    );
  }

  const opsPauseEnabled = Boolean(detail?.settings.pause) && capabilities.includes('pause');
  const opsRetryEnabled =
    Boolean(detail?.settings.retryFailed) && capabilities.includes('retryFailed');
  const opsDrainEnabled = Boolean(detail?.settings.drain) && capabilities.includes('drain');

  const headerActions = queue ? (
    <div className="flex flex-wrap items-center gap-2">
      {opsPauseEnabled ? (
        <Button size="xs" variant="secondary" onClick={() => onPauseToggle(queue)}>
          {queue.paused ? <Play className="size-3" /> : <Pause className="size-3" />}
          <span>
            {t(
              queue.paused
                ? 'mon.workers.queuesTab.resumeBtn'
                : 'mon.workers.queuesTab.pauseBtn',
            )}
          </span>
        </Button>
      ) : (
        <Hint content={t('mon.workers.queuesTab.pauseDisabledHint')}>
          <span className="inline-flex">
            <Button size="xs" variant="secondary" disabled>
              {queue.paused ? <Play className="size-3" /> : <Pause className="size-3" />}
              <span>
                {t(
                  queue.paused
                    ? 'mon.workers.queuesTab.resumeBtn'
                    : 'mon.workers.queuesTab.pauseBtn',
                )}
              </span>
            </Button>
          </span>
        </Hint>
      )}

      {queue.failed > 0 &&
        (opsRetryEnabled ? (
          <Button size="xs" variant="secondary" onClick={() => onRequestRetryFailed(queue)}>
            <RotateCcw className="size-3" />
            <span>{t('mon.workers.queuesTab.retryFailedBtn', { count: queue.failed })}</span>
          </Button>
        ) : (
          <Hint content={t('mon.workers.queuesTab.retryDisabledHint')}>
            <span className="inline-flex">
              <Button size="xs" variant="secondary" disabled>
                <RotateCcw className="size-3" />
                <span>{t('mon.workers.queuesTab.retryFailedBtn', { count: queue.failed })}</span>
              </Button>
            </span>
          </Hint>
        ))}

      {opsDrainEnabled ? (
        <Button size="xs" variant="destructive-outline" onClick={() => onRequestDrain(queue)}>
          <Trash2 className="size-3" />
          <span>{t('mon.workers.queuesTab.drainBtn')}</span>
        </Button>
      ) : (
        <Hint content={t('mon.workers.queuesTab.drainDisabledHint')}>
          <span className="inline-flex">
            <Button size="xs" variant="destructive-outline" disabled>
              <Trash2 className="size-3" />
              <span>{t('mon.workers.queuesTab.drainBtn')}</span>
            </Button>
          </span>
        </Hint>
      )}

      <Button
        size="xs"
        variant="ghost"
        onClick={() => navigate('jobs', { queue: queueName })}
      >
        <ExternalLink className="size-3" />
        <span>{t('mon.workers.queuesTab.jobsBtn')}</span>
      </Button>
    </div>
  ) : null;

  const tabs: DetailTab[] = [
    {
      id: 'overview',
      label: t('mon.workers.queueDrawer.tabs.overview'),
      content: detailQuery.isPending && !detail ? (
        <PanelState status="loading" skeleton="rows" />
      ) : detailQuery.isError && !detail ? (
        <PanelState
          status="error"
          error={detailQuery.error}
          onRetry={() => void detailQuery.refetch()}
        />
      ) : detail ? (
        <div className="flex flex-col gap-5">
          {alertItems.length > 0 && <AlertList items={alertItems} />}

          <DetailSection title={t('mon.workers.queueDrawer.sections.capacityLatency')}>
            <div className="mb-3 rounded-lg border border-border bg-panel-2/50 p-3">
              <UsageBar
                label={`${detail.capacity.waiting} / ${detail.capacity.warn}`}
                percent={detail.capacity.percentOfWarn}
                thresholds={{ warn: 80, crit: 100 }}
              />
            </div>
            <KeyValueGrid
              columns={2}
              items={[
                {
                  label: t('mon.workers.queueDrawer.fields.waitingWarnCrit'),
                  value: `${detail.capacity.waiting} / ${detail.capacity.warn} / ${detail.capacity.crit}`,
                  mono: true,
                },
                {
                  label: t('mon.workers.queueDrawer.fields.oldestWait'),
                  value: formatWaitAgeSec(detail.wait.oldestSec),
                  mono: true,
                },
                {
                  label: t('mon.workers.queueDrawer.fields.rateInOut'),
                  value: `${f.number(detail.rates.incomingPerMin, 1)} / ${f.number(detail.rates.processingPerMin, 1)} / ${f.number(detail.rates.diffPerMin, 1)}`,
                  mono: true,
                },
                {
                  label: t('mon.workers.queueDrawer.fields.durationAvgP95P99'),
                  value: `${f.duration(detail.processing.avgMs)} / ${f.duration(detail.processing.p95Ms)} / ${f.duration(detail.processing.p99Ms)}`,
                  mono: true,
                },
                {
                  label: t('mon.workers.queueDrawer.fields.concurrency'),
                  value: detail.concurrency
                    ? `${detail.concurrency.active} / ${detail.concurrency.configured} (${f.percent(detail.concurrency.utilizationPercent)})`
                    : NO_VALUE,
                  mono: true,
                },
                {
                  label: t('mon.workers.queueDrawer.fields.failureRate'),
                  value: f.percent(detail.queue.failureRatePercent),
                  mono: true,
                },
              ]}
            />
          </DetailSection>

          <DetailSection title={t('mon.workers.queueDrawer.sections.defaults')}>
            <KeyValueGrid
              columns={3}
              items={[
                {
                  label: t('mon.workers.queueDrawer.fields.defaultAttempts'),
                  value: f.number(detail.defaults.attempts),
                  mono: true,
                },
                {
                  label: t('mon.workers.queueDrawer.fields.defaultBackoff'),
                  value: detail.defaults.backoff
                    ? `${detail.defaults.backoff.type} (${f.duration(detail.defaults.backoff.delayMs)})`
                    : NO_VALUE,
                  mono: true,
                },
                {
                  label: t('mon.workers.queueDrawer.fields.retention'),
                  value: `${detail.defaults.removeOnComplete ?? NO_VALUE} / ${detail.defaults.removeOnFail ?? NO_VALUE}`,
                  mono: true,
                },
              ]}
            />
          </DetailSection>

          <MetricChart
            title={t('mon.workers.queueDrawer.sections.metricsChart')}
            icon={<Activity className="size-4" />}
            metrics={metricOptions}
            value={chartMetric}
            onChange={setChartMetric}
            series={chartSeries}
            error={metricsQuery.error}
            onRetry={() => void metricsQuery.refetch()}
            format={chartFormat}
            height="sm"
          />

          <DetailSection title={t('mon.workers.queueDrawer.sections.workers')}>
            {detail.workers.length === 0 ? (
              <div className="rounded-lg border border-border bg-panel-2/40 px-3 py-2 text-xs text-muted">
                {t('mon.workers.queueDrawer.workersEmpty')}
              </div>
            ) : (
              <div className="flex flex-wrap gap-2">
                {detail.workers.map((w) => (
                  <Button
                    key={w.id}
                    size="xs"
                    variant="secondary"
                    onClick={() => onSelectWorker(w.id)}
                  >
                    <span className="font-mono">{w.id}</span>
                    <Badge tone="unknown" size="xs" className="font-mono">
                      {`${w.active ?? NO_VALUE}/${w.concurrency}`}
                    </Badge>
                  </Button>
                ))}
              </div>
            )}
          </DetailSection>

          {detail.brokerWorkers && (
            <DetailSection title={t('mon.workers.queueDrawer.sections.brokerWorkers')}>
              {detail.brokerWorkers.length === 0 ? (
                <div className="rounded-lg border border-border bg-panel-2/40 px-3 py-2 text-xs text-muted">
                  {t('mon.workers.queueDrawer.brokerWorkersEmpty')}
                </div>
              ) : (
                <div className="overflow-hidden rounded-lg border border-border bg-panel-2/40">
                  <Table className="w-full text-left text-xs">
                    <TableHeader className="border-b border-border bg-panel text-2xs uppercase text-muted">
                      <TableRow>
                        <TableHead className="px-3 py-1.5 font-semibold">
                          {t('mon.workers.queueDrawer.brokerCols.name')}
                        </TableHead>
                        <TableHead className="px-3 py-1.5 font-semibold">
                          {t('mon.workers.queueDrawer.brokerCols.addr')}
                        </TableHead>
                        <TableHead className="px-3 py-1.5 text-right font-semibold">
                          {t('mon.workers.queueDrawer.brokerCols.age')}
                        </TableHead>
                        <TableHead className="px-3 py-1.5 text-right font-semibold">
                          {t('mon.workers.queueDrawer.brokerCols.idle')}
                        </TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody className="divide-y divide-border/60 font-mono">
                      {detail.brokerWorkers.map((bw, idx) => (
                        <TableRow key={`${bw.addr ?? 'bw'}-${idx}`}>
                          <TableCell className="px-3 py-1.5 text-fg">{bw.name ?? NO_VALUE}</TableCell>
                          <TableCell className="px-3 py-1.5 text-fg-2">{bw.addr ?? NO_VALUE}</TableCell>
                          <TableCell className="px-3 py-1.5 text-right text-muted">
                            {formatWaitAgeSec(bw.ageSec)}
                          </TableCell>
                          <TableCell className="px-3 py-1.5 text-right text-muted">
                            {formatWaitAgeSec(bw.idleSec)}
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              )}
            </DetailSection>
          )}
        </div>
      ) : null,
    },
    {
      id: 'jobs',
      label: t('mon.workers.queueDrawer.tabs.jobs'),
      content: (
        <div className="flex flex-col gap-3">
          <div className="flex items-center justify-between gap-2">
            <Select
              value={jobStateFilter}
              onValueChange={(v) => setJobStateFilter(v as 'all' | JobState)}
            >
              <SelectTrigger size="sm" className="w-48">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">
                  {t('mon.workers.queueDrawer.jobsFilterAll')}
                </SelectItem>
                {ALL_JOB_STATES.map((st) => (
                  <SelectItem key={st} value={st}>
                    {t(`mon.workers.jobState.${st}`)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <AvailableView
            source={jobsQuery.data?.jobs}
            onRetry={() => void jobsQuery.refetch()}
            skeleton="rows"
          >
            {(jobs) => (
              <DataTable
                data={jobs}
                columns={jobColumns}
                getRowId={(row) => `${row.queue}-${row.id}`}
                maxHeight={460}
                emptyMessage={t('mon.workers.queueDrawer.jobsEmpty')}
              />
            )}
          </AvailableView>
        </div>
      ),
    },
    {
      id: 'failures',
      label: t('mon.workers.queueDrawer.tabs.failures'),
      content: failuresQuery.isPending && !failuresQuery.data ? (
        <PanelState status="loading" skeleton="rows" />
      ) : failuresQuery.isError && !failuresQuery.data ? (
        <PanelState
          status="error"
          error={failuresQuery.error}
          onRetry={() => void failuresQuery.refetch()}
        />
      ) : failuresQuery.data ? (
        <div className="flex flex-col gap-5">
          <DetailSection title={t('mon.workers.failuresTab.reasonsTitle')}>
            <DataTable
              data={failuresQuery.data.reasons}
              columns={reasonColumns}
              getRowId={(row) => row.reason}
              emptyMessage={t('mon.workers.failuresTab.reasonsEmpty')}
            />
          </DetailSection>

          <DetailSection title={t('mon.workers.failuresTab.failedJobsTitle')}>
            <AvailableView
              source={failuresQuery.data.failedJobs}
              onRetry={() => void failuresQuery.refetch()}
              skeleton="rows"
            >
              {(jobs) => (
                <DataTable
                  data={jobs}
                  columns={jobColumns}
                  getRowId={(row) => `${row.queue}-${row.id}`}
                  rowTone={() => 'crit'}
                  maxHeight={320}
                  emptyMessage={t('mon.workers.failuresTab.failedEmpty')}
                />
              )}
            </AvailableView>
          </DetailSection>
        </div>
      ) : null,
    },
  ];

  return (
    <DetailSheet
      open={open}
      onOpenChange={onOpenChange}
      width="xl"
      title={queueName}
      subtitle={
        queue
          ? `W ${queue.waiting} · A ${queue.active} · D ${queue.delayed} · F ${queue.failed}`
          : undefined
      }
      status={
        queue
          ? {
              tone: queueStatusTone(queue.status),
              label: t(`mon.workers.queueStatus.${queue.status}`),
            }
          : undefined
      }
      actions={headerActions}
      tabs={tabs}
      activeTab={drawerTab}
      onTabChange={(id) => setDrawerTab(id as 'overview' | 'jobs' | 'failures')}
    />
  );
};

import React, { useMemo, useState } from 'react';
import {
  AlertOctagon,
  AlertTriangle,
  Clock,
  ExternalLink,
  Flame,
  RefreshCw,
  RotateCcw,
} from 'lucide-react';
import { useLiveQuery } from '@core/data';
import { useFormat } from '@core/hooks/useFormat';
import { useLocale } from '@core/i18n/index';
import { NO_VALUE } from '@core/lib/format';
import {
  Badge,
  Button,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@core/ui/primitives';
import {
  AvailableView,
  DataTable,
  Panel,
  PanelState,
  RelativeTime,
  StatGrid,
  StatTile,
  StatusBanner,
  Truncate,
  type ColumnDef,
} from '@core/ui/blocks';
import { useMonitoring } from '../../context/monitoring-context';
import { WORKER_OPS_KEYS, workerOpsApi } from '../../services/worker-ops.api';
import type {
  FailureReasonDto,
  JobRowDto,
  WorkerRange,
} from '../../types/worker-ops.types';
import { formatWaitAgeSec } from './worker-format';

interface FailuresDelayedTabProps {
  range: WorkerRange;
  onRequestRetryQueue: (queueName: string, availableFailed: number, retryMax: number) => void;
}

export const FailuresDelayedTab: React.FC<FailuresDelayedTabProps> = ({
  range,
  onRequestRetryQueue,
}) => {
  const { t } = useLocale();
  const f = useFormat();
  const { navigate } = useMonitoring();

  const [queueFilter, setQueueFilter] = useState<string>('__all__');

  const failuresQuery = useLiveQuery(
    WORKER_OPS_KEYS.failures(range),
    () => workerOpsApi.getFailures(range),
    { tier: 'live' },
  );

  const delayedQuery = useLiveQuery(
    WORKER_OPS_KEYS.delayed,
    workerOpsApi.getDelayed,
    { tier: 'live' },
  );

  const failures = failuresQuery.data;
  const delayed = delayedQuery.data;

  const stalledJobs = useMemo(
    () => (failures?.stalled.available ? failures.stalled.data : []),
    [failures?.stalled],
  );

  const failedJobs = useMemo(() => {
    const raw = failures?.failedJobs.available ? failures.failedJobs.data : [];
    if (queueFilter === '__all__') return raw;
    return raw.filter((j) => j.queue === queueFilter);
  }, [failures?.failedJobs, queueFilter]);

  const delayedJobs = useMemo(
    () => (delayed?.jobs.available ? delayed.jobs.data : []),
    [delayed?.jobs],
  );

  const failedQueueNames = useMemo(() => {
    const names = new Set<string>();
    for (const q of failures?.byQueue ?? []) names.add(q.queue);
    for (const j of failures?.failedJobs.available ? failures.failedJobs.data : []) {
      names.add(j.queue);
    }
    return Array.from(names).sort();
  }, [failures]);

  const reasonColumns = useMemo<ColumnDef<FailureReasonDto, unknown>[]>(
    () => [
      {
        id: 'reason',
        header: t('mon.workers.failuresTab.reasonCols.reason'),
        accessorFn: (row) => row.reason,
        cell: ({ row }) => (
          <Truncate text={row.original.reason} lines={2} mono className="text-xs text-fg" />
        ),
      },
      {
        id: 'count',
        header: t('mon.workers.failuresTab.reasonCols.count'),
        accessorFn: (row) => row.count,
        meta: { align: 'right', mono: true, width: '95px' },
        cell: ({ row }) => (
          <Badge tone="crit" size="xs" className="font-mono tabular-nums">
            {f.number(row.original.count)}
          </Badge>
        ),
      },
      {
        id: 'queues',
        header: t('mon.workers.failuresTab.reasonCols.queues'),
        enableSorting: false,
        cell: ({ row }) => (
          <div className="flex flex-wrap gap-1">
            {row.original.queues.map((q) => (
              <Badge key={q} tone="unknown" size="xs" className="font-mono">
                {q}
              </Badge>
            ))}
          </div>
        ),
      },
      {
        id: 'lastAt',
        header: t('mon.workers.failuresTab.reasonCols.lastAt'),
        accessorFn: (row) => row.lastAt ?? '',
        meta: { align: 'right', width: '115px' },
        cell: ({ row }) => (
          <RelativeTime value={row.original.lastAt} className="font-mono text-xs text-muted" />
        ),
      },
      {
        id: 'action',
        header: t('mon.workers.failuresTab.reasonCols.action'),
        enableSorting: false,
        meta: { align: 'right', width: '100px' },
        cell: ({ row }) => (
          <Button
            size="xs"
            variant="ghost"
            onClick={() =>
              navigate('jobs', {
                queue: row.original.queues[0] ?? null,
                status: 'failed',
                search: row.original.sampleJobId ?? null,
              })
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

  const stalledColumns = useMemo<ColumnDef<JobRowDto, unknown>[]>(
    () => [
      {
        id: 'job',
        header: t('mon.workers.failuresTab.stalledCols.job'),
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
        id: 'queue',
        header: t('mon.workers.failuresTab.stalledCols.queue'),
        accessorFn: (row) => row.queue,
        meta: { mono: true },
        cell: ({ row }) => <span className="font-mono text-xs">{row.original.queue}</span>,
      },
      {
        id: 'runningMs',
        header: t('mon.workers.failuresTab.stalledCols.runningMs'),
        accessorFn: (row) => row.runningMs ?? -1,
        meta: { align: 'right', mono: true },
        cell: ({ row }) => (
          <span className="font-mono text-xs font-semibold text-crit-fg tabular-nums">
            {f.duration(row.original.runningMs)}
          </span>
        ),
      },
      {
        id: 'worker',
        header: t('mon.workers.failuresTab.stalledCols.worker'),
        accessorFn: (row) => row.worker ?? '',
        meta: { mono: true },
        cell: ({ row }) => (
          <span className="font-mono text-xs text-fg-2">
            {row.original.worker ?? NO_VALUE}
          </span>
        ),
      },
      {
        id: 'attempts',
        header: t('mon.workers.failuresTab.stalledCols.attempts'),
        accessorFn: (row) => row.attempts,
        meta: { align: 'right', mono: true },
        cell: ({ row }) => (
          <span className="font-mono text-xs tabular-nums">
            {`${row.original.attempts}/${row.original.maxAttempts}`}
          </span>
        ),
      },
      {
        id: 'action',
        header: t('mon.workers.failuresTab.stalledCols.action'),
        enableSorting: false,
        meta: { align: 'right', width: '95px' },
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

  const failedJobColumns = useMemo<ColumnDef<JobRowDto, unknown>[]>(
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
        id: 'queue',
        header: t('mon.workers.failuresTab.failedCols.queue'),
        accessorFn: (row) => row.queue,
        meta: { mono: true, width: '150px' },
        cell: ({ row }) => <span className="font-mono text-xs">{row.original.queue}</span>,
      },
      {
        id: 'attempts',
        header: t('mon.workers.failuresTab.failedCols.attempts'),
        accessorFn: (row) => row.attempts,
        meta: { align: 'right', mono: true, width: '90px' },
        cell: ({ row }) => (
          <span className="font-mono text-xs tabular-nums">
            {`${row.original.attempts}/${row.original.maxAttempts}`}
          </span>
        ),
      },
      {
        id: 'error',
        header: t('mon.workers.failuresTab.failedCols.error'),
        accessorFn: (row) => row.error ?? '',
        cell: ({ row }) => (
          <Truncate text={row.original.error ?? NO_VALUE} lines={1} mono className="text-crit-fg" />
        ),
      },
      {
        id: 'finishedAt',
        header: t('mon.workers.failuresTab.failedCols.finishedAt'),
        accessorFn: (row) => row.finishedAt ?? row.createdAt,
        meta: { align: 'right', width: '115px' },
        cell: ({ row }) => (
          <RelativeTime
            value={row.original.finishedAt ?? row.original.createdAt}
            className="font-mono text-xs text-muted"
          />
        ),
      },
      {
        id: 'action',
        header: t('mon.workers.failuresTab.failedCols.action'),
        enableSorting: false,
        meta: { align: 'right', width: '95px' },
        cell: ({ row }) => (
          <Button
            size="xs"
            variant="ghost"
            onClick={() =>
              navigate('jobs', {
                queue: row.original.queue,
                status: 'failed',
                search: row.original.id,
              })
            }
          >
            <ExternalLink className="size-3" />
            <span>{t('mon.workers.common.openInJobs')}</span>
          </Button>
        ),
      },
    ],
    [t, navigate],
  );

  const delayedColumns = useMemo<ColumnDef<JobRowDto, unknown>[]>(
    () => [
      {
        id: 'job',
        header: t('mon.workers.failuresTab.delayedCols.job'),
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
        id: 'queue',
        header: t('mon.workers.failuresTab.delayedCols.queue'),
        accessorFn: (row) => row.queue,
        meta: { mono: true },
        cell: ({ row }) => <span className="font-mono text-xs">{row.original.queue}</span>,
      },
      {
        id: 'reason',
        header: t('mon.workers.failuresTab.delayedCols.reason'),
        accessorFn: (row) => row.delayReason ?? 'delay',
        cell: ({ row }) => (
          <Badge tone={row.original.delayReason === 'retry' ? 'warn' : 'info'} size="xs">
            {t(`mon.workers.delayReason.${row.original.delayReason ?? 'delay'}`)}
          </Badge>
        ),
      },
      {
        id: 'runAt',
        header: t('mon.workers.failuresTab.delayedCols.runAt'),
        accessorFn: (row) => row.runAt ?? '',
        meta: { align: 'right', mono: true },
        cell: ({ row }) => (
          <RelativeTime value={row.original.runAt} className="font-mono text-xs text-fg-2" />
        ),
      },
      {
        id: 'attempts',
        header: t('mon.workers.failuresTab.delayedCols.attempts'),
        accessorFn: (row) => row.attempts,
        meta: { align: 'right', mono: true },
        cell: ({ row }) => (
          <span className="font-mono text-xs tabular-nums">
            {`${row.original.attempts}/${row.original.maxAttempts}`}
          </span>
        ),
      },
      {
        id: 'action',
        header: t('mon.workers.failuresTab.delayedCols.action'),
        enableSorting: false,
        meta: { align: 'right', width: '95px' },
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
    [t, navigate],
  );

  if (failuresQuery.isPending && !failures) {
    return <PanelState status="loading" skeleton="rows" />;
  }

  if (failuresQuery.isError && !failures) {
    return (
      <PanelState
        status="error"
        error={failuresQuery.error}
        onRetry={() => void failuresQuery.refetch()}
      />
    );
  }

  const stats = failures?.stats;
  const selectedQueueFailedCount =
    queueFilter !== '__all__'
      ? (failures?.byQueue.find((q) => q.queue === queueFilter)?.failed ?? failedJobs.length)
      : 0;
  const canQuickRetry =
    Boolean(failures?.settings.retryFailed) &&
    queueFilter !== '__all__' &&
    selectedQueueFailedCount > 0;

  return (
    <div className="flex flex-col gap-4">
      {failures?.spike && (
        <StatusBanner
          tone="crit"
          className="mb-0"
          title={t('mon.workers.failuresTab.spikeTitle')}
          description={t('mon.workers.failuresTab.spikeDesc', {
            recent: f.number(failures.spike.recentRatePercent, 1),
            baseline:
              failures.spike.baselineRatePercent !== null
                ? f.number(failures.spike.baselineRatePercent, 1)
                : NO_VALUE,
            since: failures.spike.sinceMin,
          })}
        />
      )}

      {/* 4 Failure KPI Cards */}
      <StatGrid columns={4} className="mb-0">
        <StatTile
          icon={<AlertOctagon className="size-5" />}
          iconTone={(stats?.failed ?? 0) > 0 ? 'crit' : 'ok'}
          tone={(stats?.failed ?? 0) > 0 ? 'crit' : 'ok'}
          label={t('mon.workers.failuresTab.kpiFailed')}
          value={f.compact(stats?.failed)}
          sub={t('mon.workers.failuresTab.kpiFailedSub', {
            today: f.compact(stats?.failedToday),
            dlq: stats?.deadLetter !== null && stats?.deadLetter !== undefined ? f.compact(stats.deadLetter) : NO_VALUE,
          })}
        />

        <StatTile
          icon={<Flame className="size-5" />}
          iconTone={(stats?.failureRatePercent ?? 0) >= 5 ? 'crit' : 'info'}
          label={t('mon.workers.failuresTab.kpiRate')}
          value={f.percent(stats?.failureRatePercent)}
          sub={t('mon.workers.failuresTab.kpiRateSub', {
            sampled: f.number(failures?.sampled),
          })}
        />

        <StatTile
          icon={<RefreshCw className="size-5" />}
          iconTone={(stats?.retryingNow ?? 0) > 0 ? 'warn' : 'ok'}
          label={t('mon.workers.failuresTab.kpiRetrying')}
          value={f.compact(stats?.retryingNow)}
          sub={t('mon.workers.failuresTab.kpiRetryingSub', {
            recovered: f.compact(stats?.recoveredToday),
          })}
        />

        <StatTile
          icon={<AlertTriangle className="size-5" />}
          iconTone={stalledJobs.length > 0 || (stats?.exhausted ?? 0) > 0 ? 'crit' : 'ok'}
          tone={stalledJobs.length > 0 ? 'crit' : undefined}
          label={t('mon.workers.failuresTab.kpiExhausted')}
          value={f.compact(stats?.exhausted)}
          sub={t('mon.workers.failuresTab.kpiExhaustedSub', {
            stalled: f.number(stalledJobs.length),
          })}
        />
      </StatGrid>

      {/* Grouped Failure Reasons */}
      <Panel
        title={t('mon.workers.failuresTab.reasonsTitle')}
        icon={<AlertTriangle className="size-4" />}
        flush
      >
        <DataTable
          data={failures?.reasons ?? []}
          columns={reasonColumns}
          getRowId={(row) => row.reason}
          maxHeight={260}
          emptyMessage={t('mon.workers.failuresTab.reasonsEmpty')}
        />
      </Panel>

      {/* Stalled Jobs */}
      <Panel
        title={t('mon.workers.failuresTab.stalledTitle')}
        icon={<AlertOctagon className="size-4" />}
        flush
      >
        <AvailableView source={failures?.stalled} onRetry={() => void failuresQuery.refetch()} skeleton="rows">
          {() => (
            <DataTable
              data={stalledJobs}
              columns={stalledColumns}
              getRowId={(row) => `${row.queue}-${row.id}`}
              rowTone={() => 'crit'}
              maxHeight={260}
              emptyMessage={t('mon.workers.failuresTab.stalledEmpty')}
            />
          )}
        </AvailableView>
      </Panel>

      {/* Failed Jobs */}
      <Panel
        title={t('mon.workers.failuresTab.failedJobsTitle')}
        icon={<AlertOctagon className="size-4" />}
        flush
        expandable
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Select value={queueFilter} onValueChange={setQueueFilter}>
              <SelectTrigger size="sm" className="w-44">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="__all__">{t('mon.workers.common.allQueues')}</SelectItem>
                {failedQueueNames.map((q) => (
                  <SelectItem key={q} value={q}>
                    {q}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            {canQuickRetry && failures && (
              <Button
                size="sm"
                variant="secondary"
                onClick={() =>
                  onRequestRetryQueue(
                    queueFilter,
                    selectedQueueFailedCount,
                    failures.settings.retryFailedMax,
                  )
                }
              >
                <RotateCcw className="size-3.5" />
                <span>
                  {t('mon.workers.queuesTab.retryFailedBtn', {
                    count: selectedQueueFailedCount,
                  })}
                </span>
              </Button>
            )}
          </div>
        }
      >
        <AvailableView source={failures?.failedJobs} onRetry={() => void failuresQuery.refetch()} skeleton="rows">
          {() => (
            <DataTable
              data={failedJobs}
              columns={failedJobColumns}
              getRowId={(row) => `${row.queue}-${row.id}`}
              maxHeight={320}
              rowTone={() => 'crit'}
              emptyMessage={t('mon.workers.failuresTab.failedEmpty')}
            />
          )}
        </AvailableView>
      </Panel>

      {/* Delayed Jobs */}
      <Panel
        title={t('mon.workers.failuresTab.delayedTitle')}
        hint={
          delayed
            ? t('mon.workers.failuresTab.delayedMeta', {
                total: f.number(delayed.total),
                nextDue: delayed.nextDueAt ? f.dateTime(delayed.nextDueAt) : NO_VALUE,
                oldest: formatWaitAgeSec(delayed.oldestSec),
              })
            : undefined
        }
        icon={<Clock className="size-4" />}
        flush
        actions={
          delayed && (
            <div className="flex flex-wrap items-center gap-1.5">
              {(['retry', 'repeat', 'delay'] as const).map((reason) => (
                <Badge key={reason} tone="unknown" size="xs" className="font-mono tabular-nums">
                  {`${t(`mon.workers.delayReason.${reason}`)}: ${delayed.byReason[reason] ?? 0}`}
                </Badge>
              ))}
            </div>
          )
        }
      >
        {delayedQuery.isPending && !delayed ? (
          <div className="p-4">
            <PanelState status="loading" skeleton="rows" />
          </div>
        ) : delayedQuery.isError && !delayed ? (
          <div className="p-4">
            <PanelState
              status="error"
              error={delayedQuery.error}
              onRetry={() => void delayedQuery.refetch()}
            />
          </div>
        ) : (
          <AvailableView source={delayed?.jobs} onRetry={() => void delayedQuery.refetch()} skeleton="rows">
            {() => (
              <DataTable
                data={delayedJobs}
                columns={delayedColumns}
                getRowId={(row) => `${row.queue}-${row.id}`}
                maxHeight={300}
                emptyMessage={t('mon.workers.failuresTab.delayedEmpty')}
              />
            )}
          </AvailableView>
        )}
      </Panel>
    </div>
  );
};

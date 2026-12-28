import React, { useMemo, useState } from 'react';
import { AlertOctagon, Filter, RotateCw } from 'lucide-react';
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
  type ColumnDef,
} from '@core/ui/blocks';
import { JOBS_OPS_KEYS, jobsOpsApi } from '../../services/jobs-ops.api';
import type {
  FailureGroupDto,
  JobProblemFilter,
  JobsRange,
} from '../../types/jobs-ops.types';

interface JobsFailureGroupsTabProps {
  range: JobsRange;
  queues: readonly string[];
  onFilterInExplorer: (filter: JobProblemFilter) => void;
}

export const JobsFailureGroupsTab: React.FC<JobsFailureGroupsTabProps> = ({
  range,
  queues,
  onFilterInExplorer,
}) => {
  const { t } = useLocale();
  const f = useFormat();
  const [queueFilter, setQueueFilter] = useState<string>('__all__');

  const selectedQueue = queueFilter === '__all__' ? null : queueFilter;

  const failuresQuery = useLiveQuery(
    JOBS_OPS_KEYS.failures(range, selectedQueue),
    () => jobsOpsApi.getFailures(range, selectedQueue),
  );

  const columns = useMemo<ColumnDef<FailureGroupDto>[]>(
    () => [
      {
        accessorKey: 'errorType',
        header: t('mon.jobs.failures.columns.errorType'),
        meta: { mono: true, truncate: true },
      },
      {
        accessorKey: 'count',
        header: t('mon.jobs.failures.columns.count'),
        meta: { align: 'right', mono: true },
        cell: ({ row }) => (
          <Badge tone="crit" size="xs">
            <span className="font-mono tabular-nums">{f.number(row.original.count)}</span>
          </Badge>
        ),
      },
      {
        accessorKey: 'retryable',
        header: t('mon.jobs.failures.columns.retryability'),
        cell: ({ row }) => {
          const r = row.original.retryable;
          if (r === true) {
            return (
              <Badge tone="ok" size="xs">
                <span>{t('mon.jobs.failures.retryableYes')}</span>
              </Badge>
            );
          }
          if (r === false) {
            return (
              <Badge tone="crit" size="xs">
                <span>{t('mon.jobs.failures.retryableNo')}</span>
              </Badge>
            );
          }
          return (
            <Badge tone="warn" size="xs">
              <span>{t('mon.jobs.failures.retryableMixed')}</span>
            </Badge>
          );
        },
      },
      {
        accessorKey: 'dependency',
        header: t('mon.jobs.failures.columns.dependency'),
        meta: { mono: true },
        cell: ({ row }) => row.original.dependency ?? NO_VALUE,
      },
      {
        id: 'types',
        header: t('mon.jobs.failures.columns.jobTypes'),
        cell: ({ row }) => (
          <div className="flex flex-wrap gap-1">
            {row.original.types.map((type) => (
              <Badge key={type} size="xs">
                <span className="font-mono">{type}</span>
              </Badge>
            ))}
          </div>
        ),
      },
      {
        accessorKey: 'lastAt',
        header: t('mon.jobs.failures.columns.lastAt'),
        meta: { align: 'right' },
        cell: ({ row }) => <RelativeTime value={row.original.lastAt} />,
      },
      {
        id: 'action',
        header: t('mon.jobs.failures.columns.action'),
        meta: { align: 'right' },
        cell: ({ row }) => (
          <Button
            size="xs"
            variant="secondary"
            onClick={(e) => {
              e.stopPropagation();
              onFilterInExplorer({
                status: 'failed',
                errorType: row.original.errorType,
                ...(selectedQueue ? { queue: selectedQueue } : {}),
              });
            }}
          >
            <Filter className="size-3" />
            <span>{t('mon.jobs.failures.filterGroupBtn')}</span>
          </Button>
        ),
      },
    ],
    [f, onFilterInExplorer, selectedQueue, t],
  );

  if (failuresQuery.isError && !failuresQuery.data) {
    return (
      <PanelState
        status="error"
        error={failuresQuery.error}
        onRetry={() => void failuresQuery.refetch()}
      />
    );
  }

  const data = failuresQuery.data;
  const stats = data?.stats;

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="w-56">
          <Select value={queueFilter} onValueChange={setQueueFilter}>
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="__all__">{t('mon.jobs.failures.allQueues')}</SelectItem>
              {queues.map((q) => (
                <SelectItem key={q} value={q}>
                  {q}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>

      {data?.retryStorm && (
        <StatusBanner
          tone="crit"
          className="mb-0"
          title={t('mon.jobs.failures.retryStormTitle', {
            count: data.retryStorm.retriesPerMin,
          })}
          description={t('mon.jobs.failures.retryStormDesc', {
            type: data.retryStorm.primaryType ?? NO_VALUE,
            error: data.retryStorm.primaryError ?? NO_VALUE,
          })}
          actions={
            <Button
              size="sm"
              variant="destructive"
              onClick={() => onFilterInExplorer({ status: 'retrying' })}
            >
              <RotateCw className="size-3.5" />
              <span>{t('mon.jobs.failures.viewRetryingBtn')}</span>
            </Button>
          }
        />
      )}

      <StatGrid columns={4} className="mb-0">
        <StatTile
          loading={failuresQuery.isPending && !data}
          icon={<AlertOctagon className="size-5" />}
          iconTone={(stats?.failedNow ?? 0) > 0 ? 'crit' : 'ok'}
          tone={(stats?.failedNow ?? 0) > 0 ? 'crit' : 'ok'}
          label={t('mon.jobs.failures.kpi.failedNow')}
          value={f.number(stats?.failedNow)}
          sub={
            data
              ? t('mon.jobs.failures.kpi.sampled', { count: data.sampled })
              : undefined
          }
        />
        <StatTile
          loading={failuresQuery.isPending && !data}
          iconTone={(stats?.failedToday ?? 0) > 0 ? 'warn' : 'ok'}
          label={t('mon.jobs.failures.kpi.failedToday')}
          value={f.number(stats?.failedToday)}
          inlineNote={
            stats?.failureRatePercent !== null && stats?.failureRatePercent !== undefined
              ? t('mon.jobs.failures.kpi.failureRateNote', {
                  rate: f.percent(stats.failureRatePercent),
                })
              : undefined
          }
          inlineNoteTone="warn"
        />
        <StatTile
          loading={failuresQuery.isPending && !data}
          label={t('mon.jobs.failures.kpi.retryability')}
          value={
            stats
              ? `${f.number(stats.retryable)} / ${f.number(stats.nonRetryable)}`
              : NO_VALUE
          }
          sub={
            stats
              ? t('mon.jobs.failures.kpi.retryabilitySub', {
                  retryable: f.number(stats.retryable),
                  nonRetryable: f.number(stats.nonRetryable),
                })
              : undefined
          }
        />
        <StatTile
          loading={failuresQuery.isPending && !data}
          icon={<RotateCw className="size-5" />}
          iconTone={(stats?.retryingNow ?? 0) > 0 ? 'warn' : 'info'}
          label={t('mon.jobs.failures.kpi.retryingNow')}
          value={f.number(stats?.retryingNow)}
          sub={
            stats
              ? t('mon.jobs.failures.kpi.retryingSub', {
                  count: f.number(stats.retriedToday),
                })
              : undefined
          }
        />
      </StatGrid>

      <Panel
        title={t('mon.jobs.failures.tableTitle')}
        actions={
          data?.groups.available ? (
            <Badge size="xs">
              <span className="font-mono tabular-nums">
                {f.number(data.groups.data.length)}
              </span>
            </Badge>
          ) : undefined
        }
      >
        <AvailableView source={data?.groups} skeleton="rows">
          {(groups) => (
            <DataTable
              data={groups}
              columns={columns}
              getRowId={(g) => g.errorType}
              emptyMessage={t('mon.jobs.failures.empty')}
              onRowClick={(g) =>
                onFilterInExplorer({
                  status: 'failed',
                  errorType: g.errorType,
                  ...(selectedQueue ? { queue: selectedQueue } : {}),
                })
              }
            />
          )}
        </AvailableView>
      </Panel>
    </div>
  );
};

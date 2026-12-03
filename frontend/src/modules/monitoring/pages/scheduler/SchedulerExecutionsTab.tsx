import React, { useMemo, useState } from 'react';
import { AlertOctagon, BellRing, ExternalLink, History } from 'lucide-react';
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
  Switch,
} from '@core/ui/primitives';
import {
  DataTable,
  FilterBar,
  Panel,
  PanelState,
  RelativeTime,
  Truncate,
  type ColumnDef,
} from '@core/ui/blocks';
import { SCHEDULER_OPS_KEYS, schedulerOpsApi } from '../../services/scheduler-ops.api';
import type {
  ExecutionDto,
  ExecutionStatus,
  ExecutionTrigger,
  MissedExecutionRecordDto,
  SchedulerFailureAlertRecordDto,
  SchedulerRange,
  TaskRowDto,
} from '../../types/scheduler-ops.types';
import { executionStatusTone } from './scheduler-format';

interface SchedulerExecutionsTabProps {
  range: SchedulerRange;
  tasks: readonly TaskRowDto[];
  missed: readonly MissedExecutionRecordDto[];
  failureAlerts: readonly SchedulerFailureAlertRecordDto[];
  selectedExecutionId: string | null;
  onSelectExecution: (executionId: string) => void;
}

export const SchedulerExecutionsTab: React.FC<SchedulerExecutionsTabProps> = ({
  range,
  tasks,
  missed,
  failureAlerts,
  selectedExecutionId,
  onSelectExecution,
}) => {
  const { t } = useLocale();
  const f = useFormat();

  const [taskFilter, setTaskFilter] = useState<string>('__all__');
  const [statusFilter, setStatusFilter] = useState<'__all__' | ExecutionStatus>('__all__');
  const [triggerFilter, setTriggerFilter] = useState<'__all__' | ExecutionTrigger>('__all__');
  const [slowOnly, setSlowOnly] = useState(false);

  const queryParams = useMemo(
    () => ({
      range,
      task: taskFilter === '__all__' ? null : taskFilter,
      status: statusFilter === '__all__' ? null : [statusFilter],
      trigger: triggerFilter === '__all__' ? null : [triggerFilter],
      slowOnly,
      limit: 100,
    }),
    [range, taskFilter, statusFilter, triggerFilter, slowOnly],
  );

  const executionsQuery = useLiveQuery(
    SCHEDULER_OPS_KEYS.executions(queryParams),
    () => schedulerOpsApi.getExecutions(queryParams),
    { tier: 'live' },
  );

  const missedColumns = useMemo<ColumnDef<MissedExecutionRecordDto, unknown>[]>(
    () => [
      {
        id: 'task',
        header: t('mon.scheduler.executionsTab.missedCols.task'),
        accessorFn: (row) => row.taskName,
        cell: ({ row }) => (
          <div className="min-w-0">
            <div className="truncate font-mono text-xs font-semibold text-fg">
              {row.original.taskName}
            </div>
            <div className="truncate font-mono text-2xs text-muted">{row.original.queue}</div>
          </div>
        ),
      },
      {
        id: 'pattern',
        header: t('mon.scheduler.executionsTab.missedCols.pattern'),
        accessorFn: (row) => row.pattern,
        meta: { mono: true },
        cell: ({ row }) => (
          <span className="font-mono text-xs text-fg-2">
            {`${row.original.pattern} (${row.original.timezone})`}
          </span>
        ),
      },
      {
        id: 'scheduledAt',
        header: t('mon.scheduler.executionsTab.missedCols.scheduledAt'),
        accessorFn: (row) => row.scheduledAt,
        meta: { mono: true },
        cell: ({ row }) => (
          <span className="font-mono text-xs tabular-nums">
            {f.dateTime(row.original.scheduledAt, true)}
          </span>
        ),
      },
      {
        id: 'detectedAt',
        header: t('mon.scheduler.executionsTab.missedCols.detectedAt'),
        accessorFn: (row) => row.detectedAt,
        cell: ({ row }) => (
          <RelativeTime value={row.original.detectedAt} className="font-mono text-xs text-muted" />
        ),
      },
      {
        id: 'policy',
        header: t('mon.scheduler.executionsTab.missedCols.policy'),
        accessorFn: (row) => row.policy,
        cell: ({ row }) => (
          <Badge tone={row.original.policy === 'run_once' ? 'info' : 'unknown'} size="xs">
            {t(`mon.scheduler.misfirePolicy.${row.original.policy}`)}
          </Badge>
        ),
      },
      {
        id: 'compensated',
        header: t('mon.scheduler.executionsTab.missedCols.compensated'),
        enableSorting: false,
        meta: { align: 'right' },
        cell: ({ row }) => {
          const compId = row.original.compensatedExecutionId;
          if (!compId) return <span className="font-mono text-xs text-faint">{NO_VALUE}</span>;
          return (
            <Button
              size="xs"
              variant="ghost"
              onClick={() => onSelectExecution(compId)}
            >
              <ExternalLink className="size-3" />
              <span className="font-mono">{f.shortId(compId)}</span>
            </Button>
          );
        },
      },
    ],
    [t, f, onSelectExecution],
  );

  const alertColumns = useMemo<ColumnDef<SchedulerFailureAlertRecordDto, unknown>[]>(
    () => [
      {
        id: 'task',
        header: t('mon.scheduler.executionsTab.alertCols.task'),
        accessorFn: (row) => row.taskName,
        cell: ({ row }) => (
          <span className="font-mono text-xs font-semibold text-fg">
            {row.original.taskName}
          </span>
        ),
      },
      {
        id: 'failedAt',
        header: t('mon.scheduler.executionsTab.alertCols.failedAt'),
        accessorFn: (row) => row.failedAt,
        cell: ({ row }) => (
          <RelativeTime value={row.original.failedAt} className="font-mono text-xs text-muted" />
        ),
      },
      {
        id: 'attempts',
        header: t('mon.scheduler.executionsTab.alertCols.attempts'),
        accessorFn: (row) => row.attemptsMade,
        meta: { align: 'right', mono: true },
        cell: ({ row }) => (
          <span className="font-mono text-xs tabular-nums">
            {f.number(row.original.attemptsMade)}
          </span>
        ),
      },
      {
        id: 'recipients',
        header: t('mon.scheduler.executionsTab.alertCols.recipients'),
        enableSorting: false,
        cell: ({ row }) => (
          <span className="font-mono text-xs text-fg-2">
            {row.original.recipients.length > 0 ? row.original.recipients.join(', ') : NO_VALUE}
          </span>
        ),
      },
      {
        id: 'error',
        header: t('mon.scheduler.executionsTab.alertCols.error'),
        accessorFn: (row) => row.error,
        cell: ({ row }) => <Truncate text={row.original.error} lines={1} mono className="text-crit-fg" />,
      },
      {
        id: 'action',
        header: t('mon.scheduler.executionsTab.alertCols.action'),
        enableSorting: false,
        meta: { align: 'right', width: '90px' },
        cell: ({ row }) => (
          <Button
            size="xs"
            variant="ghost"
            onClick={() => onSelectExecution(row.original.executionId)}
          >
            <ExternalLink className="size-3" />
          </Button>
        ),
      },
    ],
    [t, f, onSelectExecution],
  );

  const executionColumns = useMemo<ColumnDef<ExecutionDto, unknown>[]>(
    () => [
      {
        id: 'task',
        header: t('mon.scheduler.executionsTab.cols.task'),
        accessorFn: (row) => row.taskName,
        cell: ({ row }) => (
          <div className="min-w-0">
            <div className="truncate font-mono text-xs font-semibold text-fg">
              {row.original.taskName}
            </div>
            <div className="truncate font-mono text-2xs text-muted">{row.original.id}</div>
          </div>
        ),
      },
      {
        id: 'status',
        header: t('mon.scheduler.executionsTab.cols.status'),
        accessorFn: (row) => row.status,
        cell: ({ row }) => {
          const ex = row.original;
          return (
            <div className="flex flex-wrap items-center gap-1">
              <Badge tone={executionStatusTone(ex.status)} size="xs">
                {t(`mon.scheduler.executionStatus.${ex.status}`)}
              </Badge>
              {ex.slow && (
                <Badge tone="warn" size="xs">
                  {t('mon.scheduler.common.slowTag')}
                </Badge>
              )}
            </div>
          );
        },
      },
      {
        id: 'trigger',
        header: t('mon.scheduler.executionsTab.cols.trigger'),
        accessorFn: (row) => row.trigger,
        cell: ({ row }) => (
          <Badge tone={row.original.trigger === 'manual' ? 'info' : 'unknown'} size="xs">
            {t(`mon.scheduler.trigger.${row.original.trigger}`)}
          </Badge>
        ),
      },
      {
        id: 'startedAt',
        header: t('mon.scheduler.executionsTab.cols.startedAt'),
        accessorFn: (row) => row.startedAt ?? row.scheduledAt ?? '',
        meta: { mono: true },
        cell: ({ row }) => (
          <RelativeTime
            value={row.original.startedAt ?? row.original.scheduledAt}
            className="font-mono text-xs text-muted"
          />
        ),
      },
      {
        id: 'duration',
        header: t('mon.scheduler.executionsTab.cols.duration'),
        accessorFn: (row) => row.durationMs ?? row.runningMs ?? -1,
        meta: { align: 'right', mono: true },
        cell: ({ row }) => (
          <span className="font-mono text-xs tabular-nums">
            {f.duration(row.original.durationMs ?? row.original.runningMs)}
          </span>
        ),
      },
      {
        id: 'jobs',
        header: t('mon.scheduler.executionsTab.cols.jobs'),
        accessorFn: (row) => row.jobs.length,
        meta: { align: 'right', mono: true },
        cell: ({ row }) =>
          row.original.jobs.length > 0 ? (
            <Badge tone="unknown" size="xs" className="font-mono tabular-nums">
              {t('mon.scheduler.executionsTab.jobsCount', { count: row.original.jobs.length })}
            </Badge>
          ) : (
            <span className="font-mono text-xs text-faint">{NO_VALUE}</span>
          ),
      },
      {
        id: 'error',
        header: t('mon.scheduler.executionsTab.cols.error'),
        accessorFn: (row) => row.error?.message ?? '',
        cell: ({ row }) =>
          row.original.error ? (
            <Truncate text={row.original.error.message} lines={1} mono className="text-crit-fg" />
          ) : (
            <span className="font-mono text-xs text-faint">{NO_VALUE}</span>
          ),
      },
    ],
    [t, f],
  );

  const hasFilterActive =
    taskFilter !== '__all__' ||
    statusFilter !== '__all__' ||
    triggerFilter !== '__all__' ||
    slowOnly;

  return (
    <div className="flex flex-col gap-4">
      {missed.length > 0 && (
        <Panel
          title={t('mon.scheduler.executionsTab.missedTitle')}
          icon={<AlertOctagon className="size-4" />}
          flush
        >
          <DataTable
            data={[...missed]}
            columns={missedColumns}
            getRowId={(row) => row.id}
            rowTone={() => 'crit'}
            maxHeight={240}
            emptyMessage={t('mon.scheduler.executionsTab.missedEmpty')}
          />
        </Panel>
      )}

      {failureAlerts.length > 0 && (
        <Panel
          title={t('mon.scheduler.executionsTab.failureAlertsTitle')}
          icon={<BellRing className="size-4" />}
          flush
        >
          <DataTable
            data={[...failureAlerts]}
            columns={alertColumns}
            getRowId={(row) => row.id}
            rowTone={() => 'warn'}
            maxHeight={220}
            emptyMessage={t('mon.scheduler.executionsTab.alertsEmpty')}
          />
        </Panel>
      )}

      <Panel
        title={t('mon.scheduler.executionsTab.executionsTitle')}
        icon={<History className="size-4" />}
        flush
        expandable
        actions={
          executionsQuery.data?.truncated && (
            <Badge tone="warn" size="xs">
              {t('mon.scheduler.executionsTab.truncatedNotice')}
            </Badge>
          )
        }
      >
        <div className="border-b border-border/60 px-4 py-3">
          <FilterBar
            className="mb-0"
            active={hasFilterActive}
            onClear={() => {
              setTaskFilter('__all__');
              setStatusFilter('__all__');
              setTriggerFilter('__all__');
              setSlowOnly(false);
            }}
          >
            <Select value={taskFilter} onValueChange={setTaskFilter}>
              <SelectTrigger size="sm" className="w-48">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="__all__">{t('mon.scheduler.common.allTasks')}</SelectItem>
                {tasks.map((task) => (
                  <SelectItem key={task.id} value={task.id}>
                    {task.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            <Select
              value={statusFilter}
              onValueChange={(v) => setStatusFilter(v as '__all__' | ExecutionStatus)}
            >
              <SelectTrigger size="sm" className="w-40">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="__all__">{t('mon.scheduler.common.allStatuses')}</SelectItem>
                {(['scheduled', 'running', 'success', 'failed'] as const).map((st) => (
                  <SelectItem key={st} value={st}>
                    {t(`mon.scheduler.executionStatus.${st}`)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            <Select
              value={triggerFilter}
              onValueChange={(v) => setTriggerFilter(v as '__all__' | ExecutionTrigger)}
            >
              <SelectTrigger size="sm" className="w-40">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="__all__">{t('mon.scheduler.common.allTriggers')}</SelectItem>
                {(['scheduled', 'manual'] as const).map((tr) => (
                  <SelectItem key={tr} value={tr}>
                    {t(`mon.scheduler.trigger.${tr}`)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            <label
              htmlFor="scheduler-slow-only"
              className="inline-flex h-8 cursor-pointer items-center gap-2 rounded-lg border border-border bg-panel-2 px-2.5 text-xs font-medium text-fg-2"
            >
              <Switch
                id="scheduler-slow-only"
                checked={slowOnly}
                onCheckedChange={setSlowOnly}
              />
              <span>{t('mon.scheduler.executionsTab.slowOnlyLabel')}</span>
            </label>
          </FilterBar>
        </div>

        {executionsQuery.isPending && !executionsQuery.data ? (
          <div className="p-4">
            <PanelState status="loading" skeleton="rows" />
          </div>
        ) : executionsQuery.isError && !executionsQuery.data ? (
          <div className="p-4">
            <PanelState
              status="error"
              error={executionsQuery.error}
              onRetry={() => void executionsQuery.refetch()}
            />
          </div>
        ) : (
          <DataTable
            data={executionsQuery.data?.items ?? []}
            columns={executionColumns}
            getRowId={(row) => row.id}
            activeRowId={selectedExecutionId}
            onRowClick={(row) => onSelectExecution(row.id)}
            rowTone={(row) => executionStatusTone(row.status)}
            maxHeight={460}
            emptyMessage={t('mon.scheduler.executionsTab.empty')}
          />
        )}
      </Panel>
    </div>
  );
};

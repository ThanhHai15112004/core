import React, { useMemo } from 'react';
import { AlertTriangle, ExternalLink, Play } from 'lucide-react';
import { useLiveQuery } from '@core/data';
import { useFormat } from '@core/hooks/useFormat';
import { useLocale } from '@core/i18n/index';
import { NO_VALUE } from '@core/lib/format';
import { Badge, Button, Hint, Switch } from '@core/ui/primitives';
import {
  DataTable,
  DetailSection,
  DetailSheet,
  KeyValueGrid,
  PanelState,
  RelativeTime,
  type ColumnDef,
} from '@core/ui/blocks';
import { TimeSeriesChart } from '@core/ui/charts';
import { useMonitoring } from '../../context/monitoring-context';
import { SCHEDULER_OPS_KEYS, schedulerOpsApi } from '../../services/scheduler-ops.api';
import type {
  ExecutionDto,
  SchedulerRange,
  TaskRowDto,
} from '../../types/scheduler-ops.types';
import {
  executionStatusTone,
  taskStatusTone,
  toDurationSeries,
} from './scheduler-format';

interface TaskDetailDrawerProps {
  taskId: string | null;
  range: SchedulerRange;
  open: boolean;
  runningTaskId: string | null;
  togglingTaskId: string | null;
  onOpenChange: (open: boolean) => void;
  onToggleTask: (task: TaskRowDto) => void;
  onRunTask: (task: TaskRowDto) => void;
  onSelectExecution: (executionId: string) => void;
}

export const TaskDetailDrawer: React.FC<TaskDetailDrawerProps> = ({
  taskId,
  range,
  open,
  runningTaskId,
  togglingTaskId,
  onOpenChange,
  onToggleTask,
  onRunTask,
  onSelectExecution,
}) => {
  const { t } = useLocale();
  const f = useFormat();
  const { navigate } = useMonitoring();

  const detailQuery = useLiveQuery(
    SCHEDULER_OPS_KEYS.taskDetail(taskId ?? '', range),
    () => schedulerOpsApi.getTaskDetail(taskId!, range),
    { tier: 'live', enabled: open && Boolean(taskId) },
  );

  const detail = detailQuery.data;
  const task = detail?.task;

  const durationSeries = useMemo(() => {
    if (!detail) return [];
    return toDurationSeries(detail.durations, t('mon.scheduler.executionDrawer.fields.duration'));
  }, [detail, t]);

  const recentColumns = useMemo<ColumnDef<ExecutionDto, unknown>[]>(
    () => [
      {
        id: 'status',
        header: t('mon.scheduler.executionsTab.cols.status'),
        accessorFn: (row) => row.status,
        cell: ({ row }) => (
          <div className="flex items-center gap-1">
            <Badge tone={executionStatusTone(row.original.status)} size="xs">
              {t(`mon.scheduler.executionStatus.${row.original.status}`)}
            </Badge>
            {row.original.slow && (
              <Badge tone="warn" size="xs">
                {t('mon.scheduler.common.slowTag')}
              </Badge>
            )}
          </div>
        ),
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
    ],
    [t, f],
  );

  if (!taskId) {
    return (
      <DetailSheet open={open} onOpenChange={onOpenChange} title={NO_VALUE} width="xl">
        {null}
      </DetailSheet>
    );
  }

  const canRun = Boolean(detail?.settings.run);
  const canToggle = Boolean(detail?.settings.toggle);
  const runBusy = runningTaskId === task?.id;
  const toggleBusy = togglingTaskId === task?.id;

  const downstream = detail?.downstream;
  const dsState = downstream?.state;
  const dsPaused = Boolean(dsState?.paused);
  const dsNoWorker = dsState ? dsState.workers === 0 && dsState.waiting > 0 : false;
  const dsTone = !dsState
    ? 'unknown'
    : dsNoWorker
      ? 'crit'
      : dsPaused || dsState.failed > 0
        ? 'warn'
        : 'ok';

  return (
    <DetailSheet
      open={open}
      onOpenChange={onOpenChange}
      width="xl"
      title={task?.name ?? taskId}
      subtitle={
        task
          ? `${task.schedule.expression ?? task.id} · ${task.schedule.description} (${task.schedule.timezone})`
          : undefined
      }
      status={
        task
          ? {
              tone: taskStatusTone(task.status),
              label: t(`mon.scheduler.taskStatus.${task.status}`),
            }
          : undefined
      }
      actions={
        task && (
          <div className="flex flex-wrap items-center gap-2">
            {canToggle ? (
              <div className="inline-flex items-center gap-2 rounded-lg border border-border bg-panel-2 px-2.5 py-1">
                <span className="text-xs text-fg-2">
                  {t('mon.scheduler.tasksTab.cols.toggle')}
                </span>
                <Switch
                  aria-label={task.name}
                  checked={task.enabled}
                  disabled={toggleBusy}
                  onCheckedChange={() => onToggleTask(task)}
                />
              </div>
            ) : (
              <Hint content={t('mon.scheduler.actions.toggleDisabledHint')}>
                <div className="inline-flex items-center gap-2 rounded-lg border border-border bg-panel-2 px-2.5 py-1 opacity-60">
                  <span className="text-xs text-fg-2">
                    {t('mon.scheduler.tasksTab.cols.toggle')}
                  </span>
                  <Switch aria-label={task.name} checked={task.enabled} disabled />
                </div>
              </Hint>
            )}

            {canRun ? (
              <Button
                size="xs"
                variant="primary"
                disabled={runBusy}
                onClick={() => onRunTask(task)}
              >
                <Play className="size-3" />
                <span>
                  {t(runBusy ? 'mon.scheduler.actions.runningBtn' : 'mon.scheduler.actions.runNow')}
                </span>
              </Button>
            ) : (
              <Hint content={t('mon.scheduler.actions.runDisabledHint')}>
                <span className="inline-flex">
                  <Button size="xs" variant="primary" disabled>
                    <Play className="size-3" />
                    <span>{t('mon.scheduler.actions.runNow')}</span>
                  </Button>
                </span>
              </Hint>
            )}

            {task.downstreamQueue && (
              <Button
                size="xs"
                variant="ghost"
                onClick={() => navigate('jobs', { queue: task.downstreamQueue! })}
              >
                <ExternalLink className="size-3" />
                <span>{`${t('mon.scheduler.common.openInJobs')}: ${task.downstreamQueue}`}</span>
              </Button>
            )}
          </div>
        )
      }
    >
      {detailQuery.isPending && !detail ? (
        <PanelState status="loading" skeleton="rows" />
      ) : detailQuery.isError && !detail ? (
        <PanelState
          status="error"
          error={detailQuery.error}
          onRetry={() => void detailQuery.refetch()}
        />
      ) : detail && task ? (
        <div className="flex flex-col gap-5">
          {/* 1. KPIs & Consecutive Failures */}
          <DetailSection title={t('mon.scheduler.taskDrawer.sections.kpis')}>
            <KeyValueGrid
              columns={2}
              items={[
                {
                  label: t('mon.scheduler.taskDrawer.fields.executions'),
                  value: `${detail.kpis.executions} (${detail.kpis.successful} ok / ${detail.kpis.failed} fail)`,
                  mono: true,
                },
                {
                  label: t('mon.scheduler.taskDrawer.fields.successRate'),
                  value: f.percent(detail.kpis.successRatePercent),
                  mono: true,
                },
                {
                  label: t('mon.scheduler.taskDrawer.fields.avgP95'),
                  value: `${f.duration(detail.kpis.avgDurationMs)} / ${f.duration(detail.kpis.p95DurationMs)}`,
                  mono: true,
                },
                {
                  label: t('mon.scheduler.taskDrawer.fields.failuresToday'),
                  value: f.number(detail.kpis.failuresToday),
                  mono: true,
                },
              ]}
            />

            {detail.consecutive && detail.consecutive.count > 0 && (
              <div className="mt-3 flex items-start gap-2 rounded-lg border border-crit-border/60 bg-crit-bg/50 px-3 py-2 text-xs text-crit-fg">
                <AlertTriangle className="mt-0.5 size-3.5 shrink-0" />
                <div className="min-w-0 flex-1">
                  <div className="font-semibold">
                    {t('mon.scheduler.tasksTab.consecutiveBadge', {
                      count: detail.consecutive.count,
                    })}
                  </div>
                  <div className="mt-0.5 flex flex-wrap gap-3 font-mono text-2xs text-fg-2">
                    <span>
                      {`${t('mon.scheduler.taskDrawer.fields.firstFailedAt')}: ${detail.consecutive.firstFailedAt ? f.dateTime(detail.consecutive.firstFailedAt) : NO_VALUE}`}
                    </span>
                    <span>
                      {`${t('mon.scheduler.taskDrawer.fields.lastSuccessAt')}: ${detail.consecutive.lastSuccessAt ? f.dateTime(detail.consecutive.lastSuccessAt) : NO_VALUE}`}
                    </span>
                  </div>
                </div>
              </div>
            )}
          </DetailSection>

          {/* 2. Downstream Queue Health */}
          {downstream && (
            <DetailSection
              title={t('mon.scheduler.taskDrawer.sections.downstream')}
              actions={
                <Button
                  size="xs"
                  variant="ghost"
                  onClick={() => navigate('jobs', { queue: downstream.queue })}
                >
                  <ExternalLink className="size-3" />
                  <span>{t('mon.scheduler.common.openInJobs')}</span>
                </Button>
              }
            >
              {!dsState ? (
                <div className="rounded-lg border border-border bg-panel-2/40 px-3 py-2 text-xs text-muted">
                  {t('mon.scheduler.taskDrawer.downstreamUnavailable', {
                    reason: downstream.reason ?? NO_VALUE,
                  })}
                </div>
              ) : (
                <KeyValueGrid
                  columns={2}
                  items={[
                    {
                      label: t('mon.scheduler.taskDrawer.fields.queueName'),
                      value: downstream.queue,
                      mono: true,
                    },
                    {
                      label: t('mon.scheduler.taskDrawer.fields.queueState'),
                      value: (
                        <Badge tone={dsTone} size="xs">
                          {t(
                            dsNoWorker
                              ? 'mon.scheduler.taskDrawer.downstreamNoWorker'
                              : dsPaused
                                ? 'mon.scheduler.taskDrawer.downstreamPaused'
                                : 'mon.scheduler.taskDrawer.downstreamOk',
                          )}
                        </Badge>
                      ),
                    },
                    {
                      label: t('mon.scheduler.taskDrawer.fields.waitingActive'),
                      value: `${f.number(dsState.waiting)} / ${f.number(dsState.active)}`,
                      mono: true,
                    },
                    {
                      label: t('mon.scheduler.taskDrawer.fields.delayedFailed'),
                      value: `${f.number(dsState.delayed)} / ${f.number(dsState.failed)}`,
                      mono: true,
                    },
                    {
                      label: t('mon.scheduler.taskDrawer.fields.workers'),
                      value:
                        dsState.workers !== null ? f.number(dsState.workers) : NO_VALUE,
                      mono: true,
                    },
                  ]}
                />
              )}
            </DetailSection>
          )}

          {/* 3. Next 5 Scheduled Runs */}
          <DetailSection title={t('mon.scheduler.taskDrawer.sections.nextRuns')}>
            {detail.next.length === 0 ? (
              <div className="rounded-lg border border-border bg-panel-2/40 px-3 py-2 text-xs text-muted">
                {t('mon.scheduler.taskDrawer.noNextRuns')}
              </div>
            ) : (
              <ul className="divide-y divide-border/60 overflow-hidden rounded-lg border border-border bg-panel-2/40">
                {detail.next.slice(0, 5).map((iso, idx) => (
                  <li
                    key={`${iso}-${idx}`}
                    className="flex items-center justify-between gap-2 px-3 py-2 font-mono text-xs tabular-nums"
                  >
                    <span className="text-fg">
                      {f.dateTime(iso, true, task.schedule.timezone)}
                    </span>
                    <RelativeTime value={iso} className="text-muted" />
                  </li>
                ))}
              </ul>
            )}
          </DetailSection>

          {/* 4. Duration Trend */}
          <DetailSection title={t('mon.scheduler.taskDrawer.sections.durations')}>
            {durationSeries.length === 0 ? (
              <div className="rounded-lg border border-border bg-panel-2/40 px-3 py-2 text-xs text-muted">
                {t('mon.scheduler.taskDrawer.noDurations')}
              </div>
            ) : (
              <TimeSeriesChart
                series={durationSeries}
                format={(v) => f.duration(v)}
                height="sm"
                ariaLabel={t('mon.scheduler.taskDrawer.sections.durations')}
              />
            )}
          </DetailSection>

          {/* 5. Recent Executions */}
          <DetailSection title={t('mon.scheduler.taskDrawer.sections.recent')}>
            <DataTable
              data={detail.recent}
              columns={recentColumns}
              getRowId={(row) => row.id}
              onRowClick={(row) => onSelectExecution(row.id)}
              rowTone={(row) => executionStatusTone(row.status)}
              maxHeight={260}
              emptyMessage={t('mon.scheduler.taskDrawer.recentEmpty')}
            />
          </DetailSection>
        </div>
      ) : null}
    </DetailSheet>
  );
};

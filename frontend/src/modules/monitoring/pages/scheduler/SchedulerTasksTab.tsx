import React, { useMemo, useState } from 'react';
import { Clock, ExternalLink, Play } from 'lucide-react';
import { useFormat } from '@core/hooks/useFormat';
import { useLocale } from '@core/i18n/index';
import { NO_VALUE } from '@core/lib/format';
import {
  Badge,
  Button,
  Hint,
  Switch,
  ToggleGroup,
  ToggleGroupItem,
} from '@core/ui/primitives';
import {
  DataTable,
  FilterBar,
  Panel,
  PanelState,
  RelativeTime,
  SearchInput,
  StatusDot,
  type ColumnDef,
} from '@core/ui/blocks';
import { useMonitoring } from '../../context/monitoring-context';
import type {
  SchedulerSettingsDto,
  TaskRowDto,
} from '../../types/scheduler-ops.types';
import {
  executionStatusTone,
  sortTasksByRisk,
  taskStatusTone,
} from './scheduler-format';

type TaskFilterMode = 'all' | 'failing' | 'running' | 'enabled' | 'disabled';

interface SchedulerTasksTabProps {
  tasks: readonly TaskRowDto[];
  settings: SchedulerSettingsDto | undefined;
  loading: boolean;
  selectedTaskId: string | null;
  runningTaskId: string | null;
  togglingTaskId: string | null;
  onSelectTask: (taskId: string) => void;
  onToggleTask: (task: TaskRowDto) => void;
  onRunTask: (task: TaskRowDto) => void;
}

export const SchedulerTasksTab: React.FC<SchedulerTasksTabProps> = ({
  tasks,
  settings,
  loading,
  selectedTaskId,
  runningTaskId,
  togglingTaskId,
  onSelectTask,
  onToggleTask,
  onRunTask,
}) => {
  const { t } = useLocale();
  const f = useFormat();
  const { navigate } = useMonitoring();

  const [search, setSearch] = useState('');
  const [filterMode, setFilterMode] = useState<TaskFilterMode>('all');

  const sortedTasks = useMemo(() => sortTasksByRisk(tasks), [tasks]);

  const counts = useMemo(() => {
    let failing = 0;
    let running = 0;
    let enabled = 0;
    let disabled = 0;
    for (const task of sortedTasks) {
      if (task.status === 'failing' || task.consecutiveFailures > 0) failing += 1;
      if (task.running > 0 || task.status === 'running') running += 1;
      if (task.enabled) enabled += 1;
      else disabled += 1;
    }
    return { all: sortedTasks.length, failing, running, enabled, disabled };
  }, [sortedTasks]);

  const filteredTasks = useMemo(() => {
    const q = search.trim().toLowerCase();
    return sortedTasks.filter((task) => {
      if (filterMode === 'failing') {
        if (task.status !== 'failing' && task.consecutiveFailures === 0) return false;
      } else if (filterMode === 'running') {
        if (task.running <= 0 && task.status !== 'running') return false;
      } else if (filterMode === 'enabled') {
        if (!task.enabled) return false;
      } else if (filterMode === 'disabled') {
        if (task.enabled) return false;
      }
      if (!q) return true;
      return (
        task.name.toLowerCase().includes(q) ||
        task.id.toLowerCase().includes(q) ||
        (task.schedule.expression ?? '').toLowerCase().includes(q) ||
        task.schedule.description.toLowerCase().includes(q) ||
        (task.downstreamQueue ?? '').toLowerCase().includes(q)
      );
    });
  }, [sortedTasks, filterMode, search]);

  const canRun = Boolean(settings?.run);
  const canToggle = Boolean(settings?.toggle);

  const columns = useMemo<ColumnDef<TaskRowDto, unknown>[]>(
    () => [
      {
        id: 'toggle',
        header: t('mon.scheduler.tasksTab.cols.toggle'),
        enableSorting: false,
        meta: { width: '76px' },
        cell: ({ row }) => {
          const task = row.original;
          const busy = togglingTaskId === task.id;
          const sw = (
            <div
              onClick={(e) => e.stopPropagation()}
              className="inline-flex items-center"
            >
              <Switch
                aria-label={task.name}
                checked={task.enabled}
                disabled={!canToggle || busy}
                onCheckedChange={() => onToggleTask(task)}
              />
            </div>
          );
          if (!canToggle) {
            return (
              <Hint content={t('mon.scheduler.actions.toggleDisabledHint')}>
                <span className="inline-flex">{sw}</span>
              </Hint>
            );
          }
          return sw;
        },
      },
      {
        id: 'task',
        header: t('mon.scheduler.tasksTab.cols.task'),
        accessorFn: (row) => row.name,
        cell: ({ row }) => {
          const task = row.original;
          const stTone = taskStatusTone(task.status);
          return (
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="truncate font-mono text-xs font-semibold text-fg">
                  {task.name}
                </span>
                <Badge tone={stTone} size="xs">
                  <StatusDot tone={stTone} size="xs" />
                  <span>{t(`mon.scheduler.taskStatus.${task.status}`)}</span>
                </Badge>
              </div>
              <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-2xs text-muted">
                {task.schedule.expression && (
                  <span className="rounded bg-panel-2 px-1 py-px font-mono text-fg-2">
                    {task.schedule.expression}
                  </span>
                )}
                <span className="truncate">{task.schedule.description}</span>
              </div>
            </div>
          );
        },
      },
      {
        id: 'lastRun',
        header: t('mon.scheduler.tasksTab.cols.lastRun'),
        accessorFn: (row) => row.lastRunAt ?? '',
        cell: ({ row }) => {
          const task = row.original;
          if (!task.lastRunAt && !task.lastStatus) {
            return <span className="font-mono text-xs text-faint">{NO_VALUE}</span>;
          }
          return (
            <div className="flex flex-col gap-0.5">
              <div className="flex items-center gap-1.5">
                {task.lastStatus && (
                  <Badge tone={executionStatusTone(task.lastStatus)} size="xs">
                    {t(`mon.scheduler.executionStatus.${task.lastStatus}`)}
                  </Badge>
                )}
                {task.lastDurationMs !== null && (
                  <span className="font-mono text-xs text-fg-2 tabular-nums">
                    {f.duration(task.lastDurationMs)}
                  </span>
                )}
              </div>
              <RelativeTime value={task.lastRunAt} className="font-mono text-2xs text-muted" />
            </div>
          );
        },
      },
      {
        id: 'consecutive',
        header: t('mon.scheduler.tasksTab.cols.consecutive'),
        accessorFn: (row) => row.consecutiveFailures,
        meta: { align: 'right', mono: true },
        cell: ({ row }) => {
          const task = row.original;
          return (
            <div className="flex flex-col items-end gap-0.5">
              {task.consecutiveFailures > 0 ? (
                <Badge tone="crit" size="xs" className="font-mono tabular-nums">
                  {t('mon.scheduler.tasksTab.consecutiveBadge', {
                    count: task.consecutiveFailures,
                  })}
                </Badge>
              ) : (
                <span className="font-mono text-xs text-muted tabular-nums">
                  {f.number(0)}
                </span>
              )}
              {task.successRatePercent !== null && (
                <span className="font-mono text-2xs text-muted tabular-nums">
                  {t('mon.scheduler.tasksTab.successRateShort', {
                    rate: f.percent(task.successRatePercent),
                  })}
                </span>
              )}
            </div>
          );
        },
      },
      {
        id: 'nextRun',
        header: t('mon.scheduler.tasksTab.cols.nextRun'),
        accessorFn: (row) => row.nextRunAt ?? '',
        meta: { align: 'right', mono: true },
        cell: ({ row }) => {
          const task = row.original;
          if (!task.enabled) {
            return (
              <span className="text-xs text-faint">
                {t('mon.scheduler.tasksTab.disabledState')}
              </span>
            );
          }
          if (!task.nextRunAt) {
            return <span className="font-mono text-xs text-faint">{NO_VALUE}</span>;
          }
          return (
            <div>
              <RelativeTime
                value={task.nextRunAt}
                className="font-mono text-xs font-medium text-fg tabular-nums"
              />
              <div className="font-mono text-2xs text-muted tabular-nums">
                {f.dateTime(task.nextRunAt, false, task.schedule.timezone)}
              </div>
            </div>
          );
        },
      },
      {
        id: 'downstream',
        header: t('mon.scheduler.tasksTab.cols.downstream'),
        accessorFn: (row) => row.downstreamQueue ?? '',
        cell: ({ row }) => {
          const q = row.original.downstreamQueue;
          if (!q) return <span className="font-mono text-xs text-faint">{NO_VALUE}</span>;
          return (
            <Button
              size="xs"
              variant="ghost"
              className="h-6 px-1.5 font-mono text-xs"
              onClick={(e) => {
                e.stopPropagation();
                navigate('jobs', { queue: q });
              }}
            >
              <span>{q}</span>
              <ExternalLink className="size-3 text-muted" />
            </Button>
          );
        },
      },
      {
        id: 'action',
        header: t('mon.scheduler.tasksTab.cols.action'),
        enableSorting: false,
        meta: { align: 'right', width: '115px' },
        cell: ({ row }) => {
          const task = row.original;
          const busy = runningTaskId === task.id;
          const btn = (
            <Button
              size="xs"
              variant="secondary"
              disabled={!canRun || busy}
              onClick={(e) => {
                e.stopPropagation();
                onRunTask(task);
              }}
            >
              <Play className="size-3" />
              <span>
                {t(busy ? 'mon.scheduler.actions.runningBtn' : 'mon.scheduler.actions.runNow')}
              </span>
            </Button>
          );
          if (!canRun) {
            return (
              <Hint content={t('mon.scheduler.actions.runDisabledHint')}>
                <span className="inline-flex">{btn}</span>
              </Hint>
            );
          }
          return btn;
        },
      },
    ],
    [t, f, canToggle, canRun, togglingTaskId, runningTaskId, onToggleTask, onRunTask, navigate],
  );

  return (
    <Panel
      title={t('mon.scheduler.tasksTab.panelTitle')}
      hint={t('mon.scheduler.tasksTab.panelHint')}
      icon={<Clock className="size-4" />}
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
            placeholder={t('mon.scheduler.tasksTab.searchPlaceholder')}
            className="w-64"
          />
          <ToggleGroup
            type="single"
            value={filterMode}
            onValueChange={(v) => {
              if (v) setFilterMode(v as TaskFilterMode);
            }}
          >
            <ToggleGroupItem value="all">
              {t('mon.scheduler.tasksTab.filters.all', { count: counts.all })}
            </ToggleGroupItem>
            <ToggleGroupItem value="failing">
              {t('mon.scheduler.tasksTab.filters.failing', { count: counts.failing })}
            </ToggleGroupItem>
            <ToggleGroupItem value="running">
              {t('mon.scheduler.tasksTab.filters.running', { count: counts.running })}
            </ToggleGroupItem>
            <ToggleGroupItem value="enabled">
              {t('mon.scheduler.tasksTab.filters.enabled', { count: counts.enabled })}
            </ToggleGroupItem>
            <ToggleGroupItem value="disabled">
              {t('mon.scheduler.tasksTab.filters.disabled', { count: counts.disabled })}
            </ToggleGroupItem>
          </ToggleGroup>
        </FilterBar>
      </div>

      {loading && tasks.length === 0 ? (
        <div className="p-4">
          <PanelState status="loading" skeleton="rows" />
        </div>
      ) : (
        <DataTable
          data={filteredTasks}
          columns={columns}
          getRowId={(row) => row.id}
          activeRowId={selectedTaskId}
          onRowClick={(row) => onSelectTask(row.id)}
          rowTone={(row) => {
            if (row.status === 'failing' || row.consecutiveFailures > 0) return 'crit';
            if (row.status === 'running') return 'info';
            return undefined;
          }}
          emptyMessage={t('mon.scheduler.tasksTab.empty')}
        />
      )}
    </Panel>
  );
};

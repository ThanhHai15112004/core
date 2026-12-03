import React, { useMemo, useState } from 'react';
import { Calendar, CalendarRange } from 'lucide-react';
import { useLiveQuery } from '@core/data';
import { useFormat } from '@core/hooks/useFormat';
import { useLocale } from '@core/i18n/index';
import { NO_VALUE } from '@core/lib/format';
import {
  Badge,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@core/ui/primitives';
import {
  DataTable,
  Panel,
  PanelState,
  RelativeTime,
  StatusBanner,
  type ColumnDef,
} from '@core/ui/blocks';
import { Gantt } from '@core/ui/charts';
import { SCHEDULER_OPS_KEYS, schedulerOpsApi } from '../../services/scheduler-ops.api';
import type { SchedulerRange, UpcomingDto } from '../../types/scheduler-ops.types';
import { buildGanttData, findConcentrationForTime } from './scheduler-format';

interface SchedulerTimelineTabProps {
  range: SchedulerRange;
  timezone: string;
  onSelectTask: (taskId: string) => void;
  onSelectExecution: (executionId: string) => void;
}

const UPCOMING_HOURS = ['6', '24', '72', '168'] as const;

export const SchedulerTimelineTab: React.FC<SchedulerTimelineTabProps> = ({
  range,
  timezone,
  onSelectTask,
  onSelectExecution,
}) => {
  const { t } = useLocale();
  const f = useFormat();

  const [hours, setHours] = useState<(typeof UPCOMING_HOURS)[number]>('24');

  const timelineQuery = useLiveQuery(
    SCHEDULER_OPS_KEYS.timeline(range),
    () => schedulerOpsApi.getTimeline(range),
    { tier: 'live' },
  );

  const upcomingQuery = useLiveQuery(
    SCHEDULER_OPS_KEYS.upcoming(Number(hours)),
    () => schedulerOpsApi.getUpcoming(Number(hours)),
    { tier: 'live' },
  );

  const ganttData = useMemo(() => {
    if (!timelineQuery.data) return null;
    return buildGanttData(timelineQuery.data, t('mon.scheduler.timelineTab.nowMarker'));
  }, [timelineQuery.data, t]);

  const concentrations = useMemo(
    () => upcomingQuery.data?.concentration ?? [],
    [upcomingQuery.data?.concentration],
  );

  const upcomingColumns = useMemo<ColumnDef<UpcomingDto, unknown>[]>(
    () => [
      {
        id: 'at',
        header: t('mon.scheduler.timelineTab.upcomingCols.at'),
        accessorFn: (row) => row.at,
        meta: { mono: true, width: '210px' },
        cell: ({ row }) => (
          <div>
            <div className="font-mono text-xs font-medium text-fg tabular-nums">
              {f.dateTime(row.original.at, true, timezone)}
            </div>
            <RelativeTime value={row.original.at} className="font-mono text-2xs text-muted" />
          </div>
        ),
      },
      {
        id: 'task',
        header: t('mon.scheduler.timelineTab.upcomingCols.task'),
        accessorFn: (row) => row.taskName,
        cell: ({ row }) => (
          <div className="min-w-0">
            <div className="truncate font-mono text-xs font-semibold text-fg">
              {row.original.taskName}
            </div>
            <div className="truncate font-mono text-2xs text-muted">{row.original.taskId}</div>
          </div>
        ),
      },
      {
        id: 'schedule',
        header: t('mon.scheduler.timelineTab.upcomingCols.schedule'),
        accessorFn: (row) => row.description,
        cell: ({ row }) => (
          <div className="flex flex-wrap items-center gap-1.5 text-xs">
            {row.original.expression && (
              <span className="rounded bg-panel-2 px-1.5 py-0.5 font-mono text-2xs text-fg-2">
                {row.original.expression}
              </span>
            )}
            <span className="text-fg-2">{row.original.description}</span>
          </div>
        ),
      },
      {
        id: 'cluster',
        header: t('mon.scheduler.timelineTab.upcomingCols.cluster'),
        enableSorting: false,
        meta: { align: 'right', width: '130px' },
        cell: ({ row }) => {
          const hit = findConcentrationForTime(row.original.at, concentrations);
          if (!hit) return <span className="font-mono text-xs text-faint">{NO_VALUE}</span>;
          return (
            <Badge tone="warn" size="xs" className="font-mono tabular-nums">
              {t('mon.scheduler.timelineTab.clusterBadge', { count: hit.count })}
            </Badge>
          );
        },
      },
    ],
    [t, f, timezone, concentrations],
  );

  return (
    <div className="flex flex-col gap-4">
      <Panel
        title={t('mon.scheduler.timelineTab.ganttTitle')}
        hint={t('mon.scheduler.timelineTab.ganttHint')}
        icon={<CalendarRange className="size-4" />}
        expandable
      >
        {timelineQuery.isPending && !ganttData ? (
          <PanelState status="loading" skeleton="chart" />
        ) : timelineQuery.isError && !ganttData ? (
          <PanelState
            status="error"
            error={timelineQuery.error}
            onRetry={() => void timelineQuery.refetch()}
          />
        ) : ganttData ? (
          <Gantt
            rows={ganttData.rows}
            items={ganttData.items}
            xRange={ganttData.xRange}
            markers={ganttData.markers}
            ariaLabel={t('mon.scheduler.timelineTab.ganttAria')}
            legend={[
              { tone: 'ok', label: t('mon.scheduler.timelineTab.legend.success') },
              { tone: 'crit', label: t('mon.scheduler.timelineTab.legend.failed') },
              { tone: 'info', label: t('mon.scheduler.timelineTab.legend.running') },
              { tone: 'warn', label: t('mon.scheduler.timelineTab.legend.upcoming') },
            ]}
            onItemClick={(item) => {
              if (item.id.startsWith('upcoming:')) {
                onSelectTask(item.rowId);
              } else {
                onSelectExecution(item.id);
              }
            }}
          />
        ) : null}
      </Panel>

      {concentrations.length > 0 && (
        <StatusBanner
          tone="warn"
          className="mb-0"
          title={t('mon.scheduler.timelineTab.concentrationBannerTitle', {
            count: concentrations.length,
          })}
          reasons={concentrations.map((c, idx) => ({
            id: `${c.from}-${idx}`,
            text: t('mon.scheduler.banner.concentrationItem', {
              from: f.dateTime(c.from, false, timezone),
              to: f.dateTime(c.to, false, timezone),
              count: c.count,
              tasks: c.tasks.join(', '),
            }),
          }))}
        />
      )}

      <Panel
        title={t('mon.scheduler.timelineTab.upcomingTitle')}
        icon={<Calendar className="size-4" />}
        flush
        actions={
          <Select
            value={hours}
            onValueChange={(v) => setHours(v as (typeof UPCOMING_HOURS)[number])}
          >
            <SelectTrigger size="sm" className="w-36">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {UPCOMING_HOURS.map((h) => (
                <SelectItem key={h} value={h}>
                  {t('mon.scheduler.timelineTab.hoursOption', { hours: h })}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        }
      >
        {upcomingQuery.isPending && !upcomingQuery.data ? (
          <div className="p-4">
            <PanelState status="loading" skeleton="rows" />
          </div>
        ) : upcomingQuery.isError && !upcomingQuery.data ? (
          <div className="p-4">
            <PanelState
              status="error"
              error={upcomingQuery.error}
              onRetry={() => void upcomingQuery.refetch()}
            />
          </div>
        ) : (
          <DataTable
            data={upcomingQuery.data?.items ?? []}
            columns={upcomingColumns}
            getRowId={(row) => `${row.taskId}-${row.at}`}
            onRowClick={(row) => onSelectTask(row.taskId)}
            rowTone={(row) =>
              findConcentrationForTime(row.at, concentrations) ? 'warn' : undefined
            }
            maxHeight={360}
            emptyMessage={t('mon.scheduler.timelineTab.upcomingEmpty')}
          />
        )}
      </Panel>
    </div>
  );
};

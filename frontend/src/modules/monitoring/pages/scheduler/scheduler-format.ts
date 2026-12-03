import type { Tone } from '@core/theme';
import type { GanttItem, GanttMarker, GanttRow, TimeSeries } from '@core/ui/charts';
import type {
  ConcentrationDto,
  ExecutionStatus,
  SchedulerStatus,
  TaskDetailDto,
  TaskDisplayStatus,
  TaskRowDto,
  TimelineDto,
  TimezoneDto,
} from '../../types/scheduler-ops.types';

const TASK_STATUS_RANK: Record<TaskDisplayStatus, number> = {
  failing: 0,
  running: 1,
  enabled: 2,
  disabled: 3,
};

const MIN_EXECUTION_SPAN_MS = 10_000;
const UPCOMING_MARKER_SPAN_MS = 60_000;

export function schedulerStatusTone(status?: SchedulerStatus): Tone {
  switch (status) {
    case 'healthy':
      return 'ok';
    case 'degraded':
    case 'paused':
      return 'warn';
    case 'down':
      return 'crit';
    case 'unknown':
    default:
      return 'unknown';
  }
}

export function taskStatusTone(status: TaskDisplayStatus): Tone {
  switch (status) {
    case 'enabled':
      return 'ok';
    case 'running':
      return 'info';
    case 'failing':
      return 'crit';
    case 'disabled':
      return 'unknown';
  }
}

export function executionStatusTone(status: ExecutionStatus): Tone {
  switch (status) {
    case 'success':
      return 'ok';
    case 'running':
      return 'info';
    case 'scheduled':
      return 'warn';
    case 'failed':
      return 'crit';
  }
}

export function hasTimezoneMismatch(tz?: TimezoneDto | null): boolean {
  if (!tz || !tz.runtime) return false;
  return tz.schedule.trim() !== tz.runtime.trim();
}

export function sortTasksByRisk(tasks: readonly TaskRowDto[]): TaskRowDto[] {
  return [...tasks].sort((a, b) => {
    const rankDiff = TASK_STATUS_RANK[a.status] - TASK_STATUS_RANK[b.status];
    if (rankDiff !== 0) return rankDiff;

    if (a.consecutiveFailures !== b.consecutiveFailures) {
      return b.consecutiveFailures - a.consecutiveFailures;
    }

    const aNext = a.nextRunAt ? Date.parse(a.nextRunAt) : Number.POSITIVE_INFINITY;
    const bNext = b.nextRunAt ? Date.parse(b.nextRunAt) : Number.POSITIVE_INFINITY;
    if (aNext !== bNext) return aNext - bNext;

    return a.name.localeCompare(b.name);
  });
}

export function toDurationSeries(
  durations: TaskDetailDto['durations'],
  label: string,
): TimeSeries[] {
  if (durations.length === 0) return [];
  return [
    {
      id: 'duration',
      label,
      color: 'series-1',
      area: true,
      points: durations.map((d) => ({ t: d.t, v: d.durationMs })),
    },
  ];
}

export function findConcentrationForTime(
  isoTime: string,
  concentrations: readonly ConcentrationDto[],
): ConcentrationDto | null {
  const ts = Date.parse(isoTime);
  if (Number.isNaN(ts)) return null;
  for (const c of concentrations) {
    const from = Date.parse(c.from);
    const to = Date.parse(c.to);
    if (!Number.isNaN(from) && !Number.isNaN(to) && ts >= from && ts <= to) {
      return c;
    }
  }
  return null;
}

export interface BuiltGanttData {
  rows: GanttRow[];
  items: GanttItem[];
  xRange: { from: number; to: number };
  markers: GanttMarker[];
}

export function buildGanttData(
  timeline: TimelineDto,
  nowLabel: string,
  nowMs = Date.now(),
): BuiltGanttData {
  const laneRows = timeline.lanes.map((l) => ({ id: l.taskId, label: l.taskName }));
  const rowIds = new Set(laneRows.map((r) => r.id));

  for (const up of timeline.upcoming) {
    if (!rowIds.has(up.taskId)) {
      rowIds.add(up.taskId);
      laneRows.push({ id: up.taskId, label: up.taskName });
    }
  }

  let from = Date.parse(timeline.from);
  let to = Date.parse(timeline.to);
  if (Number.isNaN(from)) from = nowMs - 3600_000;
  if (Number.isNaN(to)) to = nowMs;

  const items: GanttItem[] = [];

  for (const lane of timeline.lanes) {
    for (const ex of lane.executions) {
      const start = Date.parse(ex.startedAt ?? ex.scheduledAt ?? '');
      if (Number.isNaN(start)) continue;
      const rawEnd = ex.finishedAt
        ? Date.parse(ex.finishedAt)
        : start + (ex.durationMs ?? ex.runningMs ?? MIN_EXECUTION_SPAN_MS);
      const end = Number.isNaN(rawEnd)
        ? start + MIN_EXECUTION_SPAN_MS
        : Math.max(start + MIN_EXECUTION_SPAN_MS, rawEnd);

      items.push({
        id: ex.id,
        rowId: lane.taskId,
        start,
        end,
        tone: executionStatusTone(ex.status),
        label: `${ex.taskName} · ${ex.status}`,
      });
    }
  }

  for (const up of timeline.upcoming) {
    const start = Date.parse(up.at);
    if (Number.isNaN(start)) continue;
    const end = start + UPCOMING_MARKER_SPAN_MS;
    if (end > to) to = end;
    items.push({
      id: `upcoming:${up.taskId}:${up.at}`,
      rowId: up.taskId,
      start,
      end,
      tone: 'warn',
      label: `${up.taskName} (${up.description})`,
    });
  }

  const markers: GanttMarker[] =
    nowMs >= from && nowMs <= to
      ? [{ t: nowMs, label: nowLabel, tone: 'info' }]
      : [];

  return {
    rows: laneRows,
    items,
    xRange: { from, to: Math.max(from + 60_000, to) },
    markers,
  };
}

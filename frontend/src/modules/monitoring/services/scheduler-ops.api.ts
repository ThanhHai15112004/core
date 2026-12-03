import { MONITORING_API_PATHS } from '../constants/monitoring.constants';
import { monitoringFetchApi } from './monitoring-http';
import type {
  CronInspectDto,
  ExecutionDetailDto,
  ExecutionsListDto,
  FailuresDto,
  ListExecutionsParams,
  MissedExecutionRecordDto,
  RunNowDto,
  SchedulerConfigDto,
  SchedulerFailureAlertRecordDto,
  SchedulerMetric,
  SchedulerMetricsDto,
  SchedulerOperationDto,
  SchedulerOverviewDto,
  SchedulerRange,
  TaskDetailDto,
  TasksListDto,
  TimelineDto,
  UpcomingListDto,
} from '../types/scheduler-ops.types';

export const SCHEDULER_OPS_KEYS = {
  all: ['monitoring', 'scheduler'] as const,
  overview: (range: SchedulerRange) => ['monitoring', 'scheduler', 'overview', range] as const,
  metrics: (range: SchedulerRange, metric: SchedulerMetric, task?: string | null) =>
    ['monitoring', 'scheduler', 'metrics', range, metric, task ?? ''] as const,
  tasks: ['monitoring', 'scheduler', 'tasks'] as const,
  taskDetail: (id: string, range: SchedulerRange) =>
    ['monitoring', 'scheduler', 'task', id, range] as const,
  executions: (params: ListExecutionsParams) =>
    ['monitoring', 'scheduler', 'executions', params] as const,
  executionDetail: (id: string) => ['monitoring', 'scheduler', 'execution', id] as const,
  upcoming: (hours: number) => ['monitoring', 'scheduler', 'upcoming', hours] as const,
  timeline: (range: SchedulerRange) => ['monitoring', 'scheduler', 'timeline', range] as const,
  failures: (range: SchedulerRange) => ['monitoring', 'scheduler', 'failures', range] as const,
  missed: ['monitoring', 'scheduler', 'missed'] as const,
  failureAlerts: ['monitoring', 'scheduler', 'failureAlerts'] as const,
  operations: ['monitoring', 'scheduler', 'operations'] as const,
  config: ['monitoring', 'scheduler', 'config'] as const,
  cron: (expression: string, timezone?: string | null) =>
    ['monitoring', 'scheduler', 'cron', expression, timezone ?? ''] as const,
};

export const schedulerOpsApi = {
  getOverview: (range: SchedulerRange) =>
    monitoringFetchApi<SchedulerOverviewDto>(
      MONITORING_API_PATHS.OPS.SCHEDULER.OVERVIEW(`range=${encodeURIComponent(range)}`),
    ),

  getMetrics: (range: SchedulerRange, metric: SchedulerMetric, task?: string | null) => {
    const qs = new URLSearchParams({ range, metric });
    if (task) qs.set('task', task);
    return monitoringFetchApi<SchedulerMetricsDto>(
      MONITORING_API_PATHS.OPS.SCHEDULER.METRICS(qs.toString()),
    );
  },

  getTasks: () =>
    monitoringFetchApi<TasksListDto>(MONITORING_API_PATHS.OPS.SCHEDULER.TASKS),

  getTaskDetail: (id: string, range: SchedulerRange) =>
    monitoringFetchApi<TaskDetailDto>(
      MONITORING_API_PATHS.OPS.SCHEDULER.TASK_DETAIL(id, `range=${encodeURIComponent(range)}`),
    ),

  getExecutions: (params: ListExecutionsParams = {}) => {
    const qs = new URLSearchParams();
    if (params.range) qs.set('range', params.range);
    if (params.task) qs.set('task', params.task);
    if (params.status?.length) qs.set('status', params.status.join(','));
    if (params.trigger?.length) qs.set('trigger', params.trigger.join(','));
    if (params.slowOnly) qs.set('slowOnly', 'true');
    if (params.limit) qs.set('limit', String(params.limit));
    return monitoringFetchApi<ExecutionsListDto>(
      MONITORING_API_PATHS.OPS.SCHEDULER.EXECUTIONS(qs.toString()),
    );
  },

  getExecutionDetail: (id: string) =>
    monitoringFetchApi<ExecutionDetailDto>(
      MONITORING_API_PATHS.OPS.SCHEDULER.EXECUTION_DETAIL(id),
    ),

  getUpcoming: (hours = 24) =>
    monitoringFetchApi<UpcomingListDto>(
      MONITORING_API_PATHS.OPS.SCHEDULER.UPCOMING(`hours=${encodeURIComponent(String(hours))}`),
    ),

  getTimeline: (range: SchedulerRange) =>
    monitoringFetchApi<TimelineDto>(
      MONITORING_API_PATHS.OPS.SCHEDULER.TIMELINE(`range=${encodeURIComponent(range)}`),
    ),

  getFailures: (range: SchedulerRange) =>
    monitoringFetchApi<FailuresDto>(
      MONITORING_API_PATHS.OPS.SCHEDULER.FAILURES(`range=${encodeURIComponent(range)}`),
    ),

  getMissed: () =>
    monitoringFetchApi<MissedExecutionRecordDto[]>(MONITORING_API_PATHS.OPS.SCHEDULER.MISSED),

  getFailureAlerts: () =>
    monitoringFetchApi<SchedulerFailureAlertRecordDto[]>(
      MONITORING_API_PATHS.OPS.SCHEDULER.FAILURE_ALERTS,
    ),

  getOperations: () =>
    monitoringFetchApi<SchedulerOperationDto[]>(MONITORING_API_PATHS.OPS.SCHEDULER.OPERATIONS),

  getConfig: () =>
    monitoringFetchApi<SchedulerConfigDto>(MONITORING_API_PATHS.OPS.SCHEDULER.CONFIG),

  inspectCron: (expression: string, timezone?: string | null) => {
    const qs = new URLSearchParams({ expression });
    if (timezone) qs.set('timezone', timezone);
    return monitoringFetchApi<CronInspectDto>(
      MONITORING_API_PATHS.OPS.SCHEDULER.CRON(qs.toString()),
    );
  },

  runTask: (id: string) =>
    monitoringFetchApi<RunNowDto>(MONITORING_API_PATHS.OPS.SCHEDULER.TASK_RUN(id), {
      method: 'POST',
    }),

  enableTask: (id: string) =>
    monitoringFetchApi<SchedulerOperationDto>(
      MONITORING_API_PATHS.OPS.SCHEDULER.TASK_ENABLE(id),
      { method: 'POST' },
    ),

  disableTask: (id: string) =>
    monitoringFetchApi<SchedulerOperationDto>(
      MONITORING_API_PATHS.OPS.SCHEDULER.TASK_DISABLE(id),
      { method: 'POST' },
    ),
};

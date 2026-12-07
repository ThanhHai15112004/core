import React, { useMemo, useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import {
  Activity,
  AlertOctagon,
  CalendarRange,
  CheckCircle2,
  Clock,
  Play,
} from 'lucide-react';
import { toast } from 'sonner';
import { errorMessage, errorStatus, useAppMutation, useLiveQuery, useTimeRange } from '@core/data';
import { useFormat } from '@core/hooks/useFormat';
import { useLocale } from '@core/i18n/index';
import { NO_VALUE } from '@core/lib/format';
import { Button } from '@core/ui/primitives';
import {
  PageHeader,
  PageTabs,
  PanelState,
  StatGrid,
  StatTile,
  StatusBanner,
  type PageTab,
} from '@core/ui/blocks';
import { SCHEDULER_RANGES } from '../../constants/navigation';
import { MONITORING_KEYS } from '../../context/monitoring-context';
import { SCHEDULER_OPS_KEYS, schedulerOpsApi } from '../../services/scheduler-ops.api';
import type { SchedulerRange, TaskRowDto } from '../../types/scheduler-ops.types';
import { ExecutionDetailDrawer } from './ExecutionDetailDrawer';
import { SchedulerConfigDrawer } from './SchedulerConfigDrawer';
import { SchedulerExecutionsTab } from './SchedulerExecutionsTab';
import { SchedulerHeaderStrip } from './SchedulerHeaderStrip';
import { SchedulerTasksTab } from './SchedulerTasksTab';
import { SchedulerTimelineTab } from './SchedulerTimelineTab';
import { TaskDetailDrawer } from './TaskDetailDrawer';

type SchedulerTabId = 'tasks' | 'executions' | 'timeline';

export const SchedulerPage: React.FC = () => {
  const { t } = useLocale();
  const f = useFormat();
  const queryClient = useQueryClient();
  const range = useTimeRange(SCHEDULER_RANGES) as SchedulerRange;

  const [activeTab, setActiveTab] = useState<SchedulerTabId>('tasks');
  const [selectedTaskId, setSelectedTaskId] = useState<string | null>(null);
  const [selectedExecutionId, setSelectedExecutionId] = useState<string | null>(null);
  const [configOpen, setConfigOpen] = useState(false);

  const overviewQuery = useLiveQuery(
    SCHEDULER_OPS_KEYS.overview(range),
    () => schedulerOpsApi.getOverview(range),
  );

  const missedQuery = useLiveQuery(
    SCHEDULER_OPS_KEYS.missed,
    schedulerOpsApi.getMissed,
    { tier: 'slow' },
  );

  const failureAlertsQuery = useLiveQuery(
    SCHEDULER_OPS_KEYS.failureAlerts,
    schedulerOpsApi.getFailureAlerts,
    { tier: 'slow' },
  );

  const runNowMut = useMutation({
    mutationFn: (task: TaskRowDto) => schedulerOpsApi.runTask(task.id),
    onSuccess: (res, task) => {
      toast.success(
        t('mon.scheduler.actions.runSuccess', {
          task: task.name,
          executionId: res.executionId,
        }),
      );
      void queryClient.invalidateQueries({ queryKey: SCHEDULER_OPS_KEYS.all });
      void queryClient.invalidateQueries({ queryKey: MONITORING_KEYS.overview });
    },
    onError: (err, task) => {
      if (errorStatus(err) === 409) {
        toast.warning(t('mon.scheduler.actions.runConflictTitle', { task: task.name }), {
          description: t('mon.scheduler.actions.runConflictDesc'),
        });
        return;
      }
      toast.error(t('mon.scheduler.actions.runError'), {
        description: errorMessage(err),
      });
    },
  });

  const toggleMut = useAppMutation({
    mutationFn: (task: TaskRowDto) =>
      task.enabled ? schedulerOpsApi.disableTask(task.id) : schedulerOpsApi.enableTask(task.id),
    invalidate: [SCHEDULER_OPS_KEYS.all, MONITORING_KEYS.overview],
    success: (_res, task) =>
      t(
        task.enabled
          ? 'mon.scheduler.actions.disableSuccess'
          : 'mon.scheduler.actions.enableSuccess',
        { task: task.name },
      ),
    error: t('mon.scheduler.actions.toggleError'),
  });

  const overview = overviewQuery.data;
  const missed = missedQuery.data ?? [];
  const failureAlerts = failureAlertsQuery.data ?? [];

  const failedToday = overview?.kpis.failedToday ?? 0;
  const failMissedCount = failedToday + missed.length;

  const tabs = useMemo<PageTab<SchedulerTabId>[]>(
    () => [
      {
        id: 'tasks',
        label: t('mon.scheduler.tabs.tasks'),
        icon: Clock,
      },
      {
        id: 'executions',
        label: t('mon.scheduler.tabs.executions'),
        icon: AlertOctagon,
        count: failMissedCount > 0 ? failMissedCount : undefined,
        countTone: 'crit',
      },
      {
        id: 'timeline',
        label: t('mon.scheduler.tabs.timeline'),
        icon: CalendarRange,
        count:
          (overview?.concentration.length ?? 0) > 0
            ? overview?.concentration.length
            : undefined,
        countTone: 'warn',
      },
    ],
    [t, failMissedCount, overview?.concentration.length],
  );

  if (overviewQuery.isError && !overview) {
    return (
      <div className="flex flex-col gap-4">
        <PageHeader title={t('mon.scheduler.title')} icon={Clock} />
        <PanelState
          status="error"
          error={overviewQuery.error}
          onRetry={() => void overviewQuery.refetch()}
        />
      </div>
    );
  }

  const kpis = overview?.kpis;
  const concentrations = overview?.concentration ?? [];
  const isDown = overview?.health.status === 'down';
  const scheduleTz = overview?.timezone.schedule ?? 'UTC';
  const failedTone = failMissedCount > 0 ? 'crit' : 'ok';

  return (
    <div className="flex flex-col gap-4">
      <SchedulerHeaderStrip
        overview={overview}
        loading={overviewQuery.isPending}
        onOpenConfig={() => setConfigOpen(true)}
      />

      {/* 4 KPI Strip */}
      <StatGrid columns={4} className="mb-0">
        <StatTile
          loading={overviewQuery.isPending && !overview}
          icon={<CheckCircle2 className="size-5" />}
          iconTone="info"
          label={t('mon.scheduler.kpi.tasks')}
          hint={t('mon.scheduler.kpi.tasksHint')}
          value={
            kpis
              ? `${f.number(kpis.enabled)} / ${f.number(kpis.registered)}`
              : NO_VALUE
          }
          sub={
            kpis
              ? t('mon.scheduler.kpi.tasksSub', {
                  registered: kpis.registered,
                  disabled: kpis.disabled,
                })
              : undefined
          }
        />

        <StatTile
          loading={overviewQuery.isPending && !overview}
          icon={<Play className="size-5" />}
          iconTone={(kpis?.running ?? 0) > 0 ? 'info' : 'ok'}
          label={t('mon.scheduler.kpi.running')}
          hint={t('mon.scheduler.kpi.runningHint')}
          value={f.number(kpis?.running)}
          sub={t('mon.scheduler.kpi.runningSub')}
        />

        <StatTile
          loading={overviewQuery.isPending && !overview}
          icon={<Activity className="size-5" />}
          iconTone="ok"
          label={t('mon.scheduler.kpi.executionsToday')}
          hint={t('mon.scheduler.kpi.executionsTodayHint')}
          value={f.compact(kpis?.executionsToday)}
          inlineNote={
            kpis?.successRatePercent !== null && kpis?.successRatePercent !== undefined
              ? t('mon.scheduler.kpi.successRateNote', {
                  rate: f.percent(kpis.successRatePercent),
                })
              : undefined
          }
          inlineNoteTone={(kpis?.successRatePercent ?? 100) < 95 ? 'warn' : 'ok'}
          sub={
            kpis
              ? t('mon.scheduler.kpi.executionsTodaySub', {
                  avg: f.duration(kpis.avgDurationMs),
                  p95: f.duration(kpis.p95DurationMs),
                })
              : undefined
          }
        />

        <StatTile
          loading={overviewQuery.isPending && !overview}
          icon={<AlertOctagon className="size-5" />}
          iconTone={failedTone}
          tone={failedTone}
          label={t('mon.scheduler.kpi.failedMissed')}
          hint={t('mon.scheduler.kpi.failedMissedHint')}
          value={f.number(kpis?.failedToday)}
          inlineNote={
            missed.length > 0
              ? t('mon.scheduler.kpi.missedInline', { count: missed.length })
              : undefined
          }
          inlineNoteTone="crit"
          sub={t('mon.scheduler.kpi.failedMissedSub')}
          onClick={() => setActiveTab('executions')}
        />
      </StatGrid>

      <PageTabs tabs={tabs} value={activeTab} onChange={setActiveTab} className="mb-0" />

      {activeTab === 'tasks' && (
        <SchedulerTasksTab
          tasks={overview?.tasks ?? []}
          settings={overview?.settings}
          loading={overviewQuery.isPending}
          selectedTaskId={selectedTaskId}
          runningTaskId={runNowMut.isPending ? (runNowMut.variables?.id ?? null) : null}
          togglingTaskId={toggleMut.isPending ? (toggleMut.variables?.id ?? null) : null}
          onSelectTask={setSelectedTaskId}
          onToggleTask={(task) => toggleMut.mutate(task)}
          onRunTask={(task) => runNowMut.mutate(task)}
        />
      )}

      {activeTab === 'executions' && (
        <SchedulerExecutionsTab
          range={range}
          tasks={overview?.tasks ?? []}
          missed={missed}
          failureAlerts={failureAlerts}
          selectedExecutionId={selectedExecutionId}
          onSelectExecution={setSelectedExecutionId}
        />
      )}

      {activeTab === 'timeline' && (
        <SchedulerTimelineTab
          range={range}
          timezone={scheduleTz}
          onSelectTask={setSelectedTaskId}
          onSelectExecution={setSelectedExecutionId}
        />
      )}

      {/* Alert Banners (placed below primary tabs/table to prevent layout shift) */}
      {isDown && (
        <StatusBanner
          tone="crit"
          className="mb-0"
          title={t('mon.scheduler.banner.downTitle')}
          reasons={overview?.health.reasons.map((r, i) => ({
            id: `${r.code}-${i}`,
            text: r.message,
          }))}
        />
      )}

      {missed.length > 0 && (
        <StatusBanner
          tone="crit"
          className="mb-0"
          title={t('mon.scheduler.banner.missedTitle', { count: missed.length })}
          description={t('mon.scheduler.banner.missedDesc')}
          actions={
            <Button size="sm" variant="danger" onClick={() => setActiveTab('executions')}>
              <span>{t('mon.scheduler.banner.missedAction')}</span>
            </Button>
          }
        />
      )}

      {concentrations.length > 0 && (
        <StatusBanner
          tone="warn"
          className="mb-0"
          title={t('mon.scheduler.banner.concentrationTitle', {
            count: concentrations.length,
          })}
          reasons={concentrations.slice(0, 3).map((c, idx) => ({
            id: `${c.from}-${idx}`,
            text: t('mon.scheduler.banner.concentrationItem', {
              from: f.dateTime(c.from, false, scheduleTz),
              to: f.dateTime(c.to, false, scheduleTz),
              count: c.count,
              tasks: c.tasks.join(', '),
            }),
          }))}
          actions={
            <Button size="sm" variant="secondary" onClick={() => setActiveTab('timeline')}>
              <span>{t('mon.scheduler.banner.timelineAction')}</span>
            </Button>
          }
        />
      )}

      {/* Drawers */}
      <TaskDetailDrawer
        taskId={selectedTaskId}
        range={range}
        open={Boolean(selectedTaskId)}
        runningTaskId={runNowMut.isPending ? (runNowMut.variables?.id ?? null) : null}
        togglingTaskId={toggleMut.isPending ? (toggleMut.variables?.id ?? null) : null}
        onOpenChange={(o) => {
          if (!o) setSelectedTaskId(null);
        }}
        onToggleTask={(task) => toggleMut.mutate(task)}
        onRunTask={(task) => runNowMut.mutate(task)}
        onSelectExecution={setSelectedExecutionId}
      />

      <ExecutionDetailDrawer
        executionId={selectedExecutionId}
        open={Boolean(selectedExecutionId)}
        onOpenChange={(o) => {
          if (!o) setSelectedExecutionId(null);
        }}
      />

      <SchedulerConfigDrawer open={configOpen} onOpenChange={setConfigOpen} />
    </div>
  );
};

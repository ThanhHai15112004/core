import React, { useMemo, useState } from 'react';
import { AlertOctagon, Boxes, Cpu } from 'lucide-react';
import { useAppMutation, useLiveQuery, useTimeRange } from '@core/data';
import { useLocale } from '@core/i18n/index';
import { NO_VALUE } from '@core/lib/format';
import {
  ConfirmDialog,
  PageHeader,
  PageTabs,
  PanelState,
  type PageTab,
} from '@core/ui/blocks';
import { OVERVIEW_RANGES } from '../../constants/navigation';
import { MONITORING_KEYS } from '../../context/monitoring-context';
import { WORKER_OPS_KEYS, workerOpsApi } from '../../services/worker-ops.api';
import type { QueueRowDto, WorkerRange } from '../../types/worker-ops.types';
import { FailuresDelayedTab } from './FailuresDelayedTab';
import { DrainQueueDialog, RetryFailedDialog } from './QueueActionDialogs';
import { QueueDetailDrawer } from './QueueDetailDrawer';
import { QueuesTab } from './QueuesTab';
import { WorkerDetailDrawer } from './WorkerDetailDrawer';
import { WorkerSettingsDrawer, type WorkerSettingsTabId } from './WorkerSettingsDrawer';
import { WorkersHeaderStrip } from './WorkersHeaderStrip';
import { WorkersTab } from './WorkersTab';

type WorkersPageTabId = 'queues' | 'workers' | 'failures';

export const WorkersPage: React.FC = () => {
  const { t } = useLocale();
  const range = useTimeRange(OVERVIEW_RANGES) as WorkerRange;

  const [activeTab, setActiveTab] = useState<WorkersPageTabId>('queues');
  const [selectedQueueName, setSelectedQueueName] = useState<string | null>(null);
  const [selectedWorkerId, setSelectedWorkerId] = useState<string | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [settingsTab, setSettingsTab] = useState<WorkerSettingsTabId>('runtime');

  const [pauseTarget, setPauseTarget] = useState<QueueRowDto | null>(null);
  const [retryTarget, setRetryTarget] = useState<{
    queue: string;
    availableFailed: number;
    retryMax: number;
  } | null>(null);
  const [drainTarget, setDrainTarget] = useState<string | null>(null);

  const overviewQuery = useLiveQuery(
    WORKER_OPS_KEYS.overview(range),
    () => workerOpsApi.getOverview(range),
  );

  const workersListQuery = useLiveQuery(
    WORKER_OPS_KEYS.workers,
    workerOpsApi.getWorkers,
    { tier: 'slow' },
  );

  const pauseMut = useAppMutation({
    mutationFn: ({ queue, paused }: { queue: string; paused: boolean }) =>
      paused ? workerOpsApi.resumeQueue(queue) : workerOpsApi.pauseQueue(queue),
    invalidate: [WORKER_OPS_KEYS.all, MONITORING_KEYS.overview],
    success: (_res, vars) =>
      t(
        vars.paused ? 'mon.workers.dialogs.resume.success' : 'mon.workers.dialogs.pause.success',
        { queue: vars.queue },
      ),
    error: t(
      pauseTarget?.paused
        ? 'mon.workers.dialogs.resume.error'
        : 'mon.workers.dialogs.pause.error',
    ),
    onSuccess: () => {
      setPauseTarget(null);
    },
  });

  const retryFailedMut = useAppMutation({
    mutationFn: ({ queue, count }: { queue: string; count: number }) =>
      workerOpsApi.retryFailedJobs(queue, count),
    invalidate: [WORKER_OPS_KEYS.all, MONITORING_KEYS.overview],
    success: (res, vars) =>
      t('mon.workers.dialogs.retryFailed.success', {
        queue: vars.queue,
        retried: res.retried,
        requested: res.requested,
      }),
    error: t('mon.workers.dialogs.retryFailed.error'),
    onSuccess: () => {
      setRetryTarget(null);
    },
  });

  const drainMut = useAppMutation({
    mutationFn: ({ queue, includeDelayed }: { queue: string; includeDelayed: boolean }) =>
      workerOpsApi.drainQueue(queue, includeDelayed),
    invalidate: [WORKER_OPS_KEYS.all, MONITORING_KEYS.overview],
    success: (_res, vars) =>
      t('mon.workers.dialogs.drain.success', { queue: vars.queue }),
    error: t('mon.workers.dialogs.drain.error'),
    onSuccess: () => {
      setDrainTarget(null);
    },
  });

  const overview = overviewQuery.data;
  const workersList = workersListQuery.data;
  const crashesToday = workersList?.stability.crashesToday ?? 0;
  const failedCount = overview?.kpis.failed ?? 0;
  const stalledCount = overview?.failures.stalled ?? 0;
  const failureBadgeCount = failedCount + stalledCount;

  const tabs = useMemo<PageTab<WorkersPageTabId>[]>(
    () => [
      {
        id: 'queues',
        label: t('mon.workers.tabs.queues'),
        icon: Boxes,
      },
      {
        id: 'workers',
        label: t('mon.workers.tabs.workers'),
        icon: Cpu,
        count: crashesToday > 0 ? crashesToday : undefined,
        countTone: 'crit',
      },
      {
        id: 'failures',
        label: t('mon.workers.tabs.failures'),
        icon: AlertOctagon,
        count: failureBadgeCount > 0 ? failureBadgeCount : undefined,
        countTone: 'crit',
      },
    ],
    [t, crashesToday, failureBadgeCount],
  );

  const openSettings = (tab: WorkerSettingsTabId) => {
    setSettingsTab(tab);
    setSettingsOpen(true);
  };

  if (overviewQuery.isError && !overview) {
    return (
      <div className="flex flex-col gap-4">
        <PageHeader title={t('mon.workers.title')} icon={Boxes} />
        <PanelState
          status="error"
          error={overviewQuery.error}
          onRetry={() => void overviewQuery.refetch()}
        />
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      <WorkersHeaderStrip
        overview={overview}
        loading={overviewQuery.isPending}
        onOpenEnvConfig={() => openSettings('env')}
        onOpenSettings={() => openSettings('runtime')}
      />

      <PageTabs tabs={tabs} value={activeTab} onChange={setActiveTab} className="mb-0" />

      {activeTab === 'queues' && (
        <QueuesTab
          range={range}
          overview={overview}
          workersList={workersList}
          loading={overviewQuery.isPending}
          selectedQueueName={selectedQueueName}
          pausingQueue={pauseMut.isPending ? (pauseTarget?.name ?? null) : null}
          onSelectQueue={setSelectedQueueName}
          onJumpToTab={setActiveTab}
          onPauseToggle={setPauseTarget}
          onRequestRetryFailed={(q) =>
            setRetryTarget({
              queue: q.name,
              availableFailed: q.failed,
              retryMax: overview?.settings.retryFailedMax ?? 100,
            })
          }
          onRequestDrain={(q) => setDrainTarget(q.name)}
        />
      )}

      {activeTab === 'workers' && (
        <WorkersTab
          workersList={workersList}
          loading={workersListQuery.isPending}
          error={workersListQuery.error}
          selectedWorkerId={selectedWorkerId}
          onRetry={() => void workersListQuery.refetch()}
          onSelectWorker={setSelectedWorkerId}
        />
      )}

      {activeTab === 'failures' && (
        <FailuresDelayedTab
          range={range}
          onRequestRetryQueue={(queue, availableFailed, retryMax) =>
            setRetryTarget({ queue, availableFailed, retryMax })
          }
        />
      )}

      {/* Drawers */}
      <QueueDetailDrawer
        queueName={selectedQueueName}
        range={range}
        capabilities={overview?.capabilities ?? []}
        open={Boolean(selectedQueueName)}
        onOpenChange={(o) => {
          if (!o) setSelectedQueueName(null);
        }}
        onPauseToggle={setPauseTarget}
        onRequestRetryFailed={(q) =>
          setRetryTarget({
            queue: q.name,
            availableFailed: q.failed,
            retryMax: overview?.settings.retryFailedMax ?? 100,
          })
        }
        onRequestDrain={(q) => setDrainTarget(q.name)}
        onSelectWorker={(workerId) => setSelectedWorkerId(workerId)}
      />

      <WorkerDetailDrawer
        workerId={selectedWorkerId}
        open={Boolean(selectedWorkerId)}
        onOpenChange={(o) => {
          if (!o) setSelectedWorkerId(null);
        }}
      />

      <WorkerSettingsDrawer
        open={settingsOpen}
        onOpenChange={setSettingsOpen}
        activeTab={settingsTab}
        onTabChange={setSettingsTab}
      />

      {/* Action Dialogs */}
      <ConfirmDialog
        open={Boolean(pauseTarget)}
        onOpenChange={(o) => {
          if (!o) setPauseTarget(null);
        }}
        tone="primary"
        title={t(
          pauseTarget?.paused
            ? 'mon.workers.dialogs.resume.title'
            : 'mon.workers.dialogs.pause.title',
          { queue: pauseTarget?.name ?? NO_VALUE },
        )}
        description={t(
          pauseTarget?.paused
            ? 'mon.workers.dialogs.resume.desc'
            : 'mon.workers.dialogs.pause.desc',
        )}
        impact={
          pauseTarget?.paused
            ? [t('mon.workers.dialogs.resume.impact1')]
            : [
                t('mon.workers.dialogs.pause.impact1'),
                t('mon.workers.dialogs.pause.impact2'),
              ]
        }
        confirmLabel={t(
          pauseTarget?.paused
            ? 'mon.workers.dialogs.resume.confirmBtn'
            : 'mon.workers.dialogs.pause.confirmBtn',
        )}
        loading={pauseMut.isPending}
        onConfirm={() => {
          if (pauseTarget) {
            pauseMut.mutate({ queue: pauseTarget.name, paused: pauseTarget.paused });
          }
        }}
      />

      <RetryFailedDialog
        open={Boolean(retryTarget)}
        onOpenChange={(o) => {
          if (!o) setRetryTarget(null);
        }}
        queueName={retryTarget?.queue ?? null}
        availableFailed={retryTarget?.availableFailed ?? 0}
        retryFailedMax={retryTarget?.retryMax ?? 100}
        loading={retryFailedMut.isPending}
        onConfirm={(queue, count) => retryFailedMut.mutate({ queue, count })}
      />

      <DrainQueueDialog
        open={Boolean(drainTarget)}
        onOpenChange={(o) => {
          if (!o) setDrainTarget(null);
        }}
        queueName={drainTarget}
        loading={drainMut.isPending}
        onConfirm={(queue, includeDelayed) =>
          drainMut.mutate({ queue, includeDelayed })
        }
      />
    </div>
  );
};

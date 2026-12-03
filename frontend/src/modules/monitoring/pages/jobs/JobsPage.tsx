import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertOctagon,
  AlertTriangle,
  BarChart3,
  Filter,
  ListChecks,
} from 'lucide-react';
import { useAppMutation, useLiveQuery, useTimeRange } from '@core/data';
import { useLocale } from '@core/i18n/index';
import { useSearchParams } from '@core/router';
import { Badge, Button } from '@core/ui/primitives';
import {
  PageHeader,
  PageTabs,
  PanelState,
  StatusBanner,
  type PageTab,
} from '@core/ui/blocks';
import { OVERVIEW_RANGES } from '../../constants/navigation';
import { MONITORING_KEYS } from '../../context/monitoring-context';
import { JOBS_OPS_KEYS, jobsOpsApi } from '../../services/jobs-ops.api';
import type {
  JobBulkRetryDto,
  JobDetailDto,
  JobProblemFilter,
  JobRowDto,
  JobStatus,
  JobTarget,
  JobsRange,
} from '../../types/jobs-ops.types';
import {
  BulkRetryConfirmDialog,
  BulkRetryResultDialog,
  CancelJobDialog,
  RemoveJobDialog,
  type CancelJobTarget,
  type RemoveJobTarget,
} from './JobActionDialogs';
import { JobDetailDrawer } from './JobDetailDrawer';
import { JobsConfigDrawer } from './JobsConfigDrawer';
import { JobsExplorerTab } from './JobsExplorerTab';
import { JobsFailureGroupsTab } from './JobsFailureGroupsTab';
import { JobsHeaderStrip } from './JobsHeaderStrip';
import { JobsReportTab } from './JobsReportTab';
import {
  EMPTY_EXPLORER_FILTERS,
  parseJobsUrlFilters,
  type JobsExplorerFilters,
} from './jobs-format';

type JobsTabId = 'explorer' | 'failures' | 'report';

export const JobsPage: React.FC = () => {
  const { t } = useLocale();
  const range = useTimeRange(OVERVIEW_RANGES) as JobsRange;
  const [search] = useSearchParams();
  const searchString = search.toString();

  const [activeTab, setActiveTab] = useState<JobsTabId>('explorer');
  const [filters, setFilters] = useState<JobsExplorerFilters>(() => ({
    ...EMPTY_EXPLORER_FILTERS,
    ...parseJobsUrlFilters(search).filters,
  }));
  const [selectedJob, setSelectedJob] = useState<JobTarget | null>(() => {
    const parsed = parseJobsUrlFilters(search);
    return parsed.jobId ? { id: parsed.jobId, queue: parsed.jobQueue } : null;
  });

  useEffect(() => {
    if (!searchString) return;
    const parsed = parseJobsUrlFilters(new URLSearchParams(searchString));
    if (Object.keys(parsed.filters).length > 0) {
      setFilters({ ...EMPTY_EXPLORER_FILTERS, ...parsed.filters });
      setActiveTab('explorer');
    }
    if (parsed.jobId) {
      setSelectedJob({ id: parsed.jobId, queue: parsed.jobQueue });
    }
  }, [searchString]);

  const [configOpen, setConfigOpen] = useState(false);
  const [selectedForBulk, setSelectedForBulk] = useState<
    Record<string, { queue: string; id: string }>
  >({});
  const [bulkConfirmOpen, setBulkConfirmOpen] = useState(false);
  const [bulkResult, setBulkResult] = useState<JobBulkRetryDto | null>(null);
  const [cancelTarget, setCancelTarget] = useState<CancelJobTarget | null>(null);
  const [removeTarget, setRemoveTarget] = useState<RemoveJobTarget | null>(null);

  const overviewQuery = useLiveQuery(JOBS_OPS_KEYS.overview(range), () =>
    jobsOpsApi.getOverview(range),
  );

  const retryMut = useAppMutation({
    mutationFn: (target: { id: string; queue?: string | null }) =>
      jobsOpsApi.retryJob(target.id, target.queue),
    invalidate: [JOBS_OPS_KEYS.all, MONITORING_KEYS.overview],
    success: (_res, vars) => t('mon.jobs.dialogs.retrySuccess', { id: vars.id }),
    error: t('mon.jobs.dialogs.retryError'),
  });

  const bulkRetryMut = useAppMutation({
    mutationFn: (items: { queue: string; id: string }[]) => jobsOpsApi.bulkRetry(items),
    invalidate: [JOBS_OPS_KEYS.all, MONITORING_KEYS.overview],
    success: false,
    error: t('mon.jobs.dialogs.bulkRetryError'),
    onSuccess: (res) => {
      setBulkConfirmOpen(false);
      setSelectedForBulk({});
      setBulkResult(res);
    },
  });

  const cancelMut = useAppMutation({
    mutationFn: (vars: { target: CancelJobTarget; reason: string | null }) =>
      jobsOpsApi.cancelJob(vars.target.id, {
        queue: vars.target.queue,
        reason: vars.reason,
      }),
    invalidate: [JOBS_OPS_KEYS.all, MONITORING_KEYS.overview],
    success: (res, vars) =>
      res.mode === 'cooperative'
        ? t('mon.jobs.dialogs.cancelSuccessCooperative', { id: vars.target.id })
        : t('mon.jobs.dialogs.cancelSuccessRemoved', { id: vars.target.id }),
    error: t('mon.jobs.dialogs.cancelError'),
    onSuccess: () => setCancelTarget(null),
  });

  const removeMut = useAppMutation({
    mutationFn: (target: RemoveJobTarget) => jobsOpsApi.removeJob(target.id, target.queue),
    invalidate: [JOBS_OPS_KEYS.all, MONITORING_KEYS.overview],
    success: (_res, vars) => t('mon.jobs.dialogs.removeSuccess', { id: vars.id }),
    error: t('mon.jobs.dialogs.removeError'),
    onSuccess: (_res, vars) => {
      setRemoveTarget(null);
      if (selectedJob && selectedJob.id === vars.id) {
        setSelectedJob(null);
      }
    },
  });

  const applyProblemFilter = useCallback((filter: JobProblemFilter) => {
    setFilters({
      ...EMPTY_EXPLORER_FILTERS,
      status: filter.status ?? '',
      queue: filter.queue ?? '',
      errorType: filter.errorType ?? '',
      type: filter.type ?? '',
    });
    setSelectedForBulk({});
    setActiveTab('explorer');
  }, []);

  const handleQuickFilterStatus = useCallback((status: JobStatus) => {
    setFilters((prev) => ({ ...prev, status }));
    setSelectedForBulk({});
    setActiveTab('explorer');
  }, []);

  const overview = overviewQuery.data;
  const failureGroupsCount = overview?.failureGroups.available
    ? overview.failureGroups.data.length
    : 0;

  const tabs = useMemo<PageTab<JobsTabId>[]>(
    () => [
      {
        id: 'explorer',
        label: t('mon.jobs.tabs.explorer'),
        icon: ListChecks,
      },
      {
        id: 'failures',
        label: t('mon.jobs.tabs.failures'),
        icon: AlertOctagon,
        count: failureGroupsCount > 0 ? failureGroupsCount : undefined,
        countTone: 'crit',
      },
      {
        id: 'report',
        label: t('mon.jobs.tabs.report'),
        icon: BarChart3,
      },
    ],
    [failureGroupsCount, t],
  );

  if (overviewQuery.isError && !overview) {
    return (
      <div className="flex flex-col gap-4">
        <PageHeader title={t('mon.jobs.title')} icon={ListChecks} />
        <PanelState
          status="error"
          error={overviewQuery.error}
          onRetry={() => void overviewQuery.refetch()}
        />
      </div>
    );
  }

  const problems = overview?.problems ?? [];
  const hasCriticalProblem = problems.some((p) => p.severity === 'critical');
  const bulkItems = Object.values(selectedForBulk);
  const retryingRowKey = retryMut.isPending && retryMut.variables?.queue
    ? `${retryMut.variables.queue}|${retryMut.variables.id}`
    : null;

  return (
    <div className="flex flex-col gap-3">
      <JobsHeaderStrip
        overview={overview}
        loading={overviewQuery.isPending}
        onQuickFilterStatus={handleQuickFilterStatus}
        onOpenConfig={() => setConfigOpen(true)}
      />

      {overview?.status === 'unavailable' && (
        <StatusBanner
          tone="crit"
          className="mb-0"
          title={t('mon.jobs.banner.unavailableTitle')}
          description={t('mon.jobs.banner.unavailableDesc', {
            state: overview.provider.connection,
          })}
        />
      )}

      {/* Problem Strip — only rendered when problems[] is non-empty */}
      {problems.length > 0 && (
        <div
          className={
            hasCriticalProblem
              ? 'flex flex-col gap-2 rounded-lg border border-crit-border bg-crit-bg/60 px-3.5 py-2.5'
              : 'flex flex-col gap-2 rounded-lg border border-warn-border bg-warn-bg/60 px-3.5 py-2.5'
          }
        >
          <div className="flex items-center gap-2 text-xs font-semibold text-fg">
            <AlertTriangle
              className={
                hasCriticalProblem
                  ? 'size-4 text-crit-fg'
                  : 'size-4 text-warn-fg'
              }
            />
            <span>
              {t('mon.jobs.banner.problemsTitle', { count: problems.length })}
            </span>
          </div>
          <div className="flex flex-col gap-1.5">
            {problems.map((p) => (
              <div
                key={p.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-border/60 bg-panel/80 px-2.5 py-1.5 text-xs"
              >
                <div className="flex min-w-0 items-center gap-2">
                  <Badge
                    tone={p.severity === 'critical' ? 'crit' : 'warn'}
                    size="xs"
                  >
                    <span className="font-mono">{p.code}</span>
                  </Badge>
                  <span className="text-fg-2">{p.message}</span>
                </div>
                <div className="flex shrink-0 items-center gap-1.5">
                  {p.filter && (
                    <Button
                      size="xs"
                      variant="secondary"
                      onClick={() => applyProblemFilter(p.filter!)}
                    >
                      <Filter className="size-3" />
                      <span>{t('mon.jobs.banner.filterProblemBtn')}</span>
                    </Button>
                  )}
                  {p.jobId && (
                    <Button
                      size="xs"
                      variant="secondary"
                      onClick={() =>
                        setSelectedJob({ id: p.jobId!, queue: p.queue })
                      }
                    >
                      <span>{t('mon.jobs.banner.inspectProblemBtn')}</span>
                    </Button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      <PageTabs
        tabs={tabs}
        value={activeTab}
        onChange={setActiveTab}
        className="mb-0"
      />

      {activeTab === 'explorer' && (
        <JobsExplorerTab
          filters={filters}
          onFiltersChange={(next) => {
            setFilters(next);
            setSelectedForBulk({});
          }}
          onClearFilters={() => {
            setFilters(EMPTY_EXPLORER_FILTERS);
            setSelectedForBulk({});
          }}
          queues={overview?.queues ?? []}
          kpis={overview?.kpis}
          settings={overview?.settings}
          selectedJob={selectedJob}
          onSelectJob={(job: JobRowDto) =>
            setSelectedJob({ id: job.id, queue: job.queue })
          }
          retryingJobKey={retryingRowKey}
          onRetryOne={(job) =>
            retryMut.mutate({ id: job.id, queue: job.queue })
          }
          selectedForBulk={selectedForBulk}
          onSelectedForBulkChange={setSelectedForBulk}
          onRequestBulkRetry={() => setBulkConfirmOpen(true)}
        />
      )}

      {activeTab === 'failures' && (
        <JobsFailureGroupsTab
          range={range}
          queues={overview?.queues ?? []}
          onFilterInExplorer={applyProblemFilter}
        />
      )}

      {activeTab === 'report' && (
        <JobsReportTab
          range={range}
          onFilterInExplorer={applyProblemFilter}
        />
      )}

      {/* Drawers & Action Dialogs */}
      <JobDetailDrawer
        target={selectedJob}
        open={Boolean(selectedJob)}
        retrying={retryMut.isPending}
        cancelling={cancelMut.isPending}
        removing={removeMut.isPending}
        onOpenChange={(o) => {
          if (!o) setSelectedJob(null);
        }}
        onSelectTarget={(nextTarget) => setSelectedJob(nextTarget)}
        onRetry={(detail: JobDetailDto) =>
          retryMut.mutate({ id: detail.job.id, queue: detail.job.queue })
        }
        onRequestCancel={setCancelTarget}
        onRequestRemove={setRemoveTarget}
      />

      <JobsConfigDrawer open={configOpen} onOpenChange={setConfigOpen} />

      <CancelJobDialog
        target={cancelTarget}
        open={Boolean(cancelTarget)}
        loading={cancelMut.isPending}
        onOpenChange={(o) => {
          if (!o) setCancelTarget(null);
        }}
        onConfirm={(reason) => {
          if (!cancelTarget) return;
          cancelMut.mutate({ target: cancelTarget, reason });
        }}
      />

      <RemoveJobDialog
        target={removeTarget}
        open={Boolean(removeTarget)}
        loading={removeMut.isPending}
        onOpenChange={(o) => {
          if (!o) setRemoveTarget(null);
        }}
        onConfirm={() => {
          if (!removeTarget) return;
          removeMut.mutate(removeTarget);
        }}
      />

      <BulkRetryConfirmDialog
        count={bulkItems.length}
        open={bulkConfirmOpen}
        loading={bulkRetryMut.isPending}
        onOpenChange={setBulkConfirmOpen}
        onConfirm={() => {
          if (bulkItems.length === 0) return;
          bulkRetryMut.mutate(bulkItems);
        }}
      />

      <BulkRetryResultDialog
        result={bulkResult}
        open={Boolean(bulkResult)}
        onOpenChange={(o) => {
          if (!o) setBulkResult(null);
        }}
      />
    </div>
  );
};

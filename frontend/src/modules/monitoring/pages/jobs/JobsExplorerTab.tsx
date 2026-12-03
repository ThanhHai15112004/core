import React, { useCallback, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Check,
  Filter,
  RotateCw,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import { useLiveQuery } from '@core/data';
import { useFormat } from '@core/hooks/useFormat';
import { useLocale } from '@core/i18n/index';
import { NO_VALUE } from '@core/lib/format';
import { cn } from '@core/lib/cn';
import {
  Badge,
  Button,
  Hint,
  Input,
  Popover,
  PopoverContent,
  PopoverTrigger,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@core/ui/primitives';
import {
  CopyButton,
  DataTable,
  FilterBar,
  Panel,
  PanelState,
  RelativeTime,
  SearchInput,
  StatusDot,
  Truncate,
  UsageBar,
  type ColumnDef,
} from '@core/ui/blocks';
import { JOBS_OPS_KEYS, jobsOpsApi } from '../../services/jobs-ops.api';
import type {
  JobPriorityLevel,
  JobRowDto,
  JobSearchDto,
  JobSearchParams,
  JobSourceKind,
  JobStatus,
  JobTarget,
  JobsKpisDto,
  JobsSearchWindow,
  JobsSettingsDto,
} from '../../types/jobs-ops.types';
import {
  countAdvancedFilters,
  hasAnyExplorerFilter,
  isBulkRetryEligible,
  jobPriorityTone,
  jobRowKey,
  jobStatusTone,
  parseNonNegativeInt,
  type JobsExplorerFilters,
} from './jobs-format';

interface JobsExplorerTabProps {
  filters: JobsExplorerFilters;
  onFiltersChange: (next: JobsExplorerFilters) => void;
  onClearFilters: () => void;
  queues: readonly string[];
  kpis: JobsKpisDto | undefined;
  settings: JobsSettingsDto | undefined;
  selectedJob: JobTarget | null;
  onSelectJob: (job: JobRowDto) => void;
  retryingJobKey: string | null;
  onRetryOne: (job: JobRowDto) => void;
  selectedForBulk: Record<string, { queue: string; id: string }>;
  onSelectedForBulkChange: (next: Record<string, { queue: string; id: string }>) => void;
  onRequestBulkRetry: () => void;
}

const STATUS_PILLS: readonly (JobStatus | '')[] = [
  '',
  'failed',
  'stalled',
  'active',
  'waiting',
  'retrying',
  'delayed',
  'completed',
  'cancelled',
];

const PRIORITIES: readonly JobPriorityLevel[] = ['critical', 'high', 'normal', 'low'];
const WINDOWS: readonly JobsSearchWindow[] = ['15m', '1h', '6h', '24h', '7d'];
const SOURCES: readonly JobSourceKind[] = ['http', 'scheduler', 'job', 'manual', 'system'];

interface ExtraPagesState {
  filterKey: string;
  pages: JobRowDto[];
  nextCursor: string | null;
  scanned: number;
  truncated: boolean;
}

export const JobsExplorerTab: React.FC<JobsExplorerTabProps> = ({
  filters,
  onFiltersChange,
  onClearFilters,
  queues,
  kpis,
  settings,
  selectedJob,
  onSelectJob,
  retryingJobKey,
  onRetryOne,
  selectedForBulk,
  onSelectedForBulkChange,
  onRequestBulkRetry,
}) => {
  const { t } = useLocale();
  const f = useFormat();

  const [moreOpen, setMoreOpen] = useState(false);
  const [extraState, setExtraState] = useState<ExtraPagesState | null>(null);
  const [loadingMore, setLoadingMore] = useState(false);

  const baseParams = useMemo<JobSearchParams>(
    () => ({
      status: filters.status || null,
      queue: filters.queue || null,
      priority: filters.priority || null,
      window: filters.window || null,
      search: filters.search.trim() || null,
      worker: filters.worker.trim() || null,
      source: filters.source || null,
      minAttempts: parseNonNegativeInt(filters.minAttempts),
      minDurationMs: parseNonNegativeInt(filters.minDurationMs),
      errorType: filters.errorType.trim() || null,
      type: filters.type.trim() || null,
      limit: 50,
    }),
    [filters],
  );

  const filterKey = useMemo(() => JSON.stringify(baseParams), [baseParams]);

  const searchQuery = useLiveQuery(
    JOBS_OPS_KEYS.search(baseParams),
    () => jobsOpsApi.search(baseParams),
    { tier: 'live' },
  );

  const activeExtra = extraState?.filterKey === filterKey ? extraState : null;
  const firstPage: JobSearchDto | undefined = searchQuery.data;

  const jobs = useMemo(() => {
    const head = firstPage?.jobs ?? [];
    if (!activeExtra || activeExtra.pages.length === 0) return head;
    const seen = new Set(head.map((j) => jobRowKey(j)));
    const merged = [...head];
    for (const item of activeExtra.pages) {
      const key = jobRowKey(item);
      if (!seen.has(key)) {
        seen.add(key);
        merged.push(item);
      }
    }
    return merged;
  }, [activeExtra, firstPage?.jobs]);

  const nextCursor = activeExtra ? activeExtra.nextCursor : (firstPage?.nextCursor ?? null);
  const totalScanned =
    (firstPage?.scanned ?? 0) + (activeExtra ? activeExtra.scanned : 0);
  const isTruncated = activeExtra
    ? activeExtra.truncated
    : Boolean(firstPage?.truncated);

  const handleLoadMore = async () => {
    if (!nextCursor || loadingMore) return;
    setLoadingMore(true);
    try {
      const page = await jobsOpsApi.search({ ...baseParams, cursor: nextCursor });
      setExtraState((prev) => {
        const basePages = prev && prev.filterKey === filterKey ? prev.pages : [];
        const prevScanned = prev && prev.filterKey === filterKey ? prev.scanned : 0;
        return {
          filterKey,
          pages: [...basePages, ...page.jobs],
          nextCursor: page.nextCursor,
          scanned: prevScanned + page.scanned,
          truncated: page.truncated,
        };
      });
    } finally {
      setLoadingMore(false);
    }
  };

  const retryEnabled = settings?.retry ?? false;
  const bulkMax = settings?.bulkRetryMax ?? 50;
  const selectedKeys = useMemo(() => Object.keys(selectedForBulk), [selectedForBulk]);
  const selectedCount = selectedKeys.length;

  const eligibleVisible = useMemo(
    () => jobs.filter((j) => isBulkRetryEligible(j)),
    [jobs],
  );

  const allEligibleSelected =
    eligibleVisible.length > 0 &&
    eligibleVisible.slice(0, bulkMax).every((j) => Boolean(selectedForBulk[jobRowKey(j)]));

  const handleToggleAllEligible = useCallback(() => {
    if (!retryEnabled || eligibleVisible.length === 0) return;
    if (allEligibleSelected) {
      onSelectedForBulkChange({});
      return;
    }
    const next: Record<string, { queue: string; id: string }> = {};
    for (const j of eligibleVisible) {
      if (Object.keys(next).length >= bulkMax) break;
      next[jobRowKey(j)] = { queue: j.queue, id: j.id };
    }
    onSelectedForBulkChange(next);
  }, [allEligibleSelected, bulkMax, eligibleVisible, onSelectedForBulkChange, retryEnabled]);

  const handleToggleRow = useCallback(
    (row: JobRowDto) => {
      const key = jobRowKey(row);
      if (selectedForBulk[key]) {
        const copy = { ...selectedForBulk };
        delete copy[key];
        onSelectedForBulkChange(copy);
        return;
      }
      if (!retryEnabled || !isBulkRetryEligible(row)) return;
      if (selectedCount >= bulkMax) return;
      onSelectedForBulkChange({
        ...selectedForBulk,
        [key]: { queue: row.queue, id: row.id },
      });
    },
    [bulkMax, onSelectedForBulkChange, retryEnabled, selectedCount, selectedForBulk],
  );

  const advancedCount = countAdvancedFilters(filters);
  const anyFilter = hasAnyExplorerFilter(filters);

  const columns = useMemo<ColumnDef<JobRowDto>[]>(
    () => [
      {
        id: 'select',
        header: () => (
          <div className="flex items-center justify-center">
            <input
              type="checkbox"
              checked={allEligibleSelected}
              disabled={!retryEnabled || eligibleVisible.length === 0}
              onChange={handleToggleAllEligible}
              aria-label={t('mon.jobs.explorer.selectAllAria')}
              className="size-3.5 cursor-pointer rounded border-border accent-info-fg disabled:cursor-not-allowed disabled:opacity-40"
            />
          </div>
        ),
        meta: { width: '36px', align: 'center' },
        enableSorting: false,
        cell: ({ row }) => {
          const job = row.original;
          const key = jobRowKey(job);
          const checked = Boolean(selectedForBulk[key]);
          const eligible = isBulkRetryEligible(job);
          const atLimit = !checked && selectedCount >= bulkMax;
          const disabled = !checked && (!retryEnabled || !eligible || atLimit);

          let reason = '';
          if (!retryEnabled) reason = t('mon.jobs.explorer.selectDisabledEnv');
          else if (job.status !== 'failed') reason = t('mon.jobs.explorer.selectDisabledNotFailed');
          else if (job.retryable === false)
            reason = t('mon.jobs.explorer.selectDisabledNonRetryable');
          else if (atLimit)
            reason = t('mon.jobs.explorer.selectDisabledMax', { max: bulkMax });

          const checkbox = (
            <input
              type="checkbox"
              checked={checked}
              disabled={disabled}
              onChange={() => handleToggleRow(job)}
              aria-label={t('mon.jobs.explorer.selectRowAria', { id: job.id })}
              className="size-3.5 cursor-pointer rounded border-border accent-info-fg disabled:cursor-not-allowed disabled:opacity-40"
            />
          );

          return (
            <div
              className="flex items-center justify-center py-0.5"
              onClick={(e) => e.stopPropagation()}
            >
              {reason ? <Hint content={reason}>{checkbox}</Hint> : checkbox}
            </div>
          );
        },
      },
      {
        id: 'job',
        header: t('mon.jobs.explorer.columns.job'),
        cell: ({ row }) => {
          const j = row.original;
          return (
            <div className="flex min-w-0 flex-col gap-0.5">
              <div className="flex items-center gap-1.5">
                <Truncate
                  text={j.type}
                  lines={1}
                  mono
                  className="font-semibold text-fg"
                />
                {j.longWait && (
                  <Badge tone="warn" size="xs">
                    <span>{t('mon.jobs.explorer.longWaitBadge')}</span>
                  </Badge>
                )}
                {j.longRunning && (
                  <Badge tone="warn" size="xs">
                    <span>{t('mon.jobs.explorer.longRunningBadge')}</span>
                  </Badge>
                )}
              </div>
              <div
                className="flex items-center gap-1 font-mono text-2xs text-muted"
                onClick={(e) => e.stopPropagation()}
              >
                <Truncate text={j.id} lines={1} className="max-w-44" />
                <CopyButton value={j.id} size="xs" />
              </div>
              {j.progress && j.progress.percent !== null && (
                <div className="mt-0.5 flex items-center gap-2">
                  <UsageBar
                    percent={j.progress.percent}
                    showValue={false}
                    className="w-24"
                  />
                  <span className="font-mono text-2xs tabular-nums text-muted">
                    {f.percent(j.progress.percent)}
                  </span>
                </div>
              )}
            </div>
          );
        },
      },
      {
        accessorKey: 'queue',
        header: t('mon.jobs.explorer.columns.queue'),
        meta: { mono: true },
      },
      {
        accessorKey: 'status',
        header: t('mon.jobs.explorer.columns.status'),
        cell: ({ row }) => {
          const j = row.original;
          const tone = jobStatusTone(j.status);
          return (
            <div className="flex flex-col items-start gap-0.5">
              <Badge tone={tone} size="xs">
                <StatusDot tone={tone} pulse={j.status === 'active'} size="xs" />
                <span>{t(`mon.jobs.jobStatus.${j.status}`)}</span>
              </Badge>
              {j.delayReason && (
                <span className="text-2xs text-muted">
                  {t(`mon.jobs.delayReason.${j.delayReason}`)}
                </span>
              )}
              {j.heartbeatAgeSec !== null && (
                <span className="font-mono text-2xs text-muted">
                  {t('mon.jobs.explorer.heartbeatHint', { sec: j.heartbeatAgeSec })}
                </span>
              )}
            </div>
          );
        },
      },
      {
        accessorKey: 'priorityLevel',
        header: t('mon.jobs.explorer.columns.priority'),
        cell: ({ row }) => (
          <Badge tone={jobPriorityTone(row.original.priorityLevel)} size="xs">
            <span>{t(`mon.jobs.priority.${row.original.priorityLevel}`)}</span>
          </Badge>
        ),
      },
      {
        accessorKey: 'attempts',
        header: t('mon.jobs.explorer.columns.attempts'),
        meta: { align: 'right', mono: true },
        cell: ({ row }) => `${row.original.attempts} / ${row.original.maxAttempts}`,
      },
      {
        id: 'timing',
        header: t('mon.jobs.explorer.columns.timing'),
        meta: { align: 'right', mono: true },
        cell: ({ row }) => {
          const j = row.original;
          const activeMs = j.runningMs ?? j.durationMs;
          const content = (
            <div className="flex flex-col items-end gap-0.5 text-2xs">
              <span>
                {t('mon.jobs.explorer.waitLabel', { value: f.duration(j.waitMs) })}
              </span>
              <span className={cn(j.longRunning ? 'font-semibold text-warn-fg' : 'text-muted')}>
                {j.runningMs !== null
                  ? t('mon.jobs.explorer.runLabel', { value: f.duration(activeMs) })
                  : t('mon.jobs.explorer.durLabel', { value: f.duration(activeMs) })}
              </span>
            </div>
          );
          return j.typicalMs ? (
            <Hint
              content={t('mon.jobs.explorer.typicalHint', {
                typical: f.duration(j.typicalMs),
              })}
            >
              <div>{content}</div>
            </Hint>
          ) : (
            content
          );
        },
      },
      {
        id: 'source',
        header: t('mon.jobs.explorer.columns.source'),
        cell: ({ row }) => {
          const s = row.original.source;
          return (
            <div className="flex flex-col items-start gap-0.5">
              <Badge size="xs">
                <span>{t(`mon.jobs.source.${s.kind}`)}</span>
              </Badge>
              {s.name && (
                <Truncate
                  text={s.name}
                  lines={1}
                  mono
                  className="max-w-36 text-2xs text-muted"
                />
              )}
            </div>
          );
        },
      },
      {
        id: 'detail',
        header: t('mon.jobs.explorer.columns.detail'),
        cell: ({ row }) => {
          const j = row.original;
          if (j.errorType || j.error) {
            return (
              <div className="flex min-w-0 flex-col gap-0.5">
                <div className="flex items-center gap-1">
                  <Truncate
                    text={j.errorType ?? j.error ?? NO_VALUE}
                    lines={1}
                    mono
                    className="max-w-44 text-crit-fg"
                  />
                  {j.retryable === false && (
                    <Badge tone="crit" size="xs">
                      <span>{t('mon.jobs.explorer.nonRetryableTag')}</span>
                    </Badge>
                  )}
                </div>
                <RelativeTime value={j.finishedAt ?? j.createdAt} className="text-2xs text-faint" />
              </div>
            );
          }
          return <RelativeTime value={j.createdAt} className="text-xs text-muted" />;
        },
      },
      {
        id: 'action',
        header: t('mon.jobs.explorer.columns.action'),
        meta: { align: 'right' },
        enableSorting: false,
        cell: ({ row }) => {
          const j = row.original;
          if (!isBulkRetryEligible(j)) return null;
          const rowKey = jobRowKey(j);
          const busy = retryingJobKey === rowKey;
          return (
            <div onClick={(e) => e.stopPropagation()}>
              <Hint
                content={
                  retryEnabled
                    ? t('mon.jobs.explorer.retryOneTitle')
                    : t('mon.jobs.explorer.selectDisabledEnv')
                }
              >
                <Button
                  size="xs"
                  variant="secondary"
                  disabled={!retryEnabled || busy}
                  onClick={() => onRetryOne(j)}
                >
                  <RotateCw className={cn('size-3', busy && 'animate-spin')} />
                </Button>
              </Hint>
            </div>
          );
        },
      },
    ],
    [
      allEligibleSelected,
      bulkMax,
      eligibleVisible.length,
      f,
      handleToggleAllEligible,
      handleToggleRow,
      onRetryOne,
      retryEnabled,
      retryingJobKey,
      selectedCount,
      selectedForBulk,
      t,
    ],
  );

  const selectedKey = selectedJob
    ? `${selectedJob.queue ?? ''}|${selectedJob.id}`
    : null;

  return (
    <div className="flex flex-col gap-3">
      {/* Quick Filter Pills */}
      <div className="flex flex-wrap items-center gap-1.5">
        {STATUS_PILLS.map((st) => {
          const active = filters.status === st;
          const badgeCount =
            st === 'failed'
              ? kpis?.failedNow
              : st === 'stalled'
                ? kpis?.stalled
                : st === 'active'
                  ? kpis?.active
                  : st === 'waiting'
                    ? kpis?.waiting
                    : st === 'retrying'
                      ? kpis?.retrying
                      : st === 'delayed'
                        ? kpis?.delayed
                        : null;
          const alertPill = st === 'failed' || st === 'stalled';
          return (
            <button
              key={st || '__all__'}
              type="button"
              onClick={() => onFiltersChange({ ...filters, status: st })}
              className={cn(
                'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium transition-colors',
                active
                  ? 'border-primary-bg bg-primary-bg/15 text-fg'
                  : 'border-border bg-panel text-muted hover:border-border-strong hover:text-fg',
              )}
            >
              <span>
                {st === '' ? t('mon.jobs.explorer.pillAll') : t(`mon.jobs.jobStatus.${st}`)}
              </span>
              {badgeCount !== null && badgeCount !== undefined && badgeCount > 0 && (
                <span
                  className={cn(
                    'rounded-full px-1.5 py-0.2 font-mono text-2xs tabular-nums',
                    alertPill
                      ? 'bg-crit-bg text-crit-fg'
                      : 'bg-panel-2 text-fg-2',
                  )}
                >
                  {f.compact(badgeCount)}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* 1-Row Search & Filter Bar + More Popover */}
      <FilterBar active={anyFilter} onClear={onClearFilters} className="mb-0">
        <SearchInput
          value={filters.search}
          onChange={(search) => onFiltersChange({ ...filters, search })}
          placeholder={t('mon.jobs.explorer.searchPlaceholder')}
          className="w-64"
        />

        <div className="w-44">
          <Select
            value={filters.queue || '__all__'}
            onValueChange={(v) =>
              onFiltersChange({ ...filters, queue: v === '__all__' ? '' : v })
            }
          >
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="__all__">{t('mon.jobs.explorer.allQueues')}</SelectItem>
              {queues.map((q) => (
                <SelectItem key={q} value={q}>
                  {q}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <div className="w-36">
          <Select
            value={filters.priority || '__all__'}
            onValueChange={(v) =>
              onFiltersChange({
                ...filters,
                priority: v === '__all__' ? '' : (v as JobPriorityLevel),
              })
            }
          >
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="__all__">{t('mon.jobs.explorer.allPriorities')}</SelectItem>
              {PRIORITIES.map((p) => (
                <SelectItem key={p} value={p}>
                  {t(`mon.jobs.priority.${p}`)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <div className="w-36">
          <Select
            value={filters.window || '__all__'}
            onValueChange={(v) =>
              onFiltersChange({
                ...filters,
                window: v === '__all__' ? '' : (v as JobsSearchWindow),
              })
            }
          >
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="__all__">{t('mon.jobs.explorer.allWindows')}</SelectItem>
              {WINDOWS.map((w) => (
                <SelectItem key={w} value={w}>
                  {t('mon.jobs.explorer.windowOption', { window: w })}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <Popover open={moreOpen} onOpenChange={setMoreOpen}>
          <PopoverTrigger asChild>
            <Button size="sm" variant="secondary">
              <SlidersHorizontal className="size-3.5" />
              <span>{t('mon.jobs.explorer.moreBtn')}</span>
              {advancedCount > 0 && (
                <Badge tone="info" size="xs">
                  <span className="font-mono">{advancedCount}</span>
                </Badge>
              )}
            </Button>
          </PopoverTrigger>
          <PopoverContent className="w-80">
            <div className="flex flex-col gap-3">
              <div className="flex items-center justify-between">
                <span className="flex items-center gap-1.5 text-xs font-semibold text-fg">
                  <Filter className="size-3.5" />
                  <span>{t('mon.jobs.explorer.moreTitle')}</span>
                </span>
                {advancedCount > 0 && (
                  <Button
                    size="xs"
                    variant="ghost"
                    onClick={() =>
                      onFiltersChange({
                        ...filters,
                        worker: '',
                        source: '',
                        minAttempts: '',
                        minDurationMs: '',
                        errorType: '',
                        type: '',
                      })
                    }
                  >
                    <span>{t('mon.jobs.explorer.resetMoreBtn')}</span>
                  </Button>
                )}
              </div>

              <label className="flex flex-col gap-1 text-xs text-muted">
                <span>{t('mon.jobs.explorer.fields.type')}</span>
                <Input
                  value={filters.type}
                  onChange={(e) => onFiltersChange({ ...filters, type: e.target.value })}
                  placeholder={t('mon.jobs.explorer.fields.typePlaceholder')}
                />
              </label>

              <label className="flex flex-col gap-1 text-xs text-muted">
                <span>{t('mon.jobs.explorer.fields.errorType')}</span>
                <Input
                  value={filters.errorType}
                  onChange={(e) => onFiltersChange({ ...filters, errorType: e.target.value })}
                  placeholder={t('mon.jobs.explorer.fields.errorTypePlaceholder')}
                />
              </label>

              <label className="flex flex-col gap-1 text-xs text-muted">
                <span>{t('mon.jobs.explorer.fields.worker')}</span>
                <Input
                  value={filters.worker}
                  onChange={(e) => onFiltersChange({ ...filters, worker: e.target.value })}
                  placeholder={t('mon.jobs.explorer.fields.workerPlaceholder')}
                />
              </label>

              <div className="flex flex-col gap-1 text-xs text-muted">
                <span>{t('mon.jobs.explorer.fields.source')}</span>
                <Select
                  value={filters.source || '__all__'}
                  onValueChange={(v) =>
                    onFiltersChange({
                      ...filters,
                      source: v === '__all__' ? '' : (v as JobSourceKind),
                    })
                  }
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="__all__">
                      {t('mon.jobs.explorer.fields.allSources')}
                    </SelectItem>
                    {SOURCES.map((s) => (
                      <SelectItem key={s} value={s}>
                        {t(`mon.jobs.source.${s}`)}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <label className="flex flex-col gap-1 text-xs text-muted">
                  <span>{t('mon.jobs.explorer.fields.minAttempts')}</span>
                  <Input
                    type="number"
                    min={0}
                    value={filters.minAttempts}
                    onChange={(e) =>
                      onFiltersChange({ ...filters, minAttempts: e.target.value })
                    }
                  />
                </label>
                <label className="flex flex-col gap-1 text-xs text-muted">
                  <span>{t('mon.jobs.explorer.fields.minDurationMs')}</span>
                  <Input
                    type="number"
                    min={0}
                    value={filters.minDurationMs}
                    onChange={(e) =>
                      onFiltersChange({ ...filters, minDurationMs: e.target.value })
                    }
                  />
                </label>
              </div>
            </div>
          </PopoverContent>
        </Popover>
      </FilterBar>

      {/* Main Explorer Table */}
      <Panel
        title={t('mon.jobs.tabs.explorer')}
        actions={
          firstPage ? (
            <div className="flex flex-wrap items-center gap-2 text-2xs text-muted">
              {firstPage.mode === 'lookup' && firstPage.matchedBy && (
                <Badge tone="info" size="xs">
                  <Check className="size-3" />
                  <span>
                    {t('mon.jobs.explorer.lookupBadge', {
                      by: t(`mon.jobs.matchBy.${firstPage.matchedBy}`),
                    })}
                  </span>
                </Badge>
              )}
              <span className="font-mono">
                {t('mon.jobs.explorer.scannedInfo', { count: f.number(totalScanned) })}
              </span>
              {isTruncated && (
                <span className="inline-flex items-center gap-1 text-warn-fg">
                  <AlertTriangle className="size-3" />
                  <span>{t('mon.jobs.explorer.truncatedInfo')}</span>
                </span>
              )}
            </div>
          ) : undefined
        }
      >
        {searchQuery.isPending && !firstPage ? (
          <PanelState status="loading" skeleton="rows" />
        ) : searchQuery.isError && !firstPage ? (
          <PanelState
            status="error"
            error={searchQuery.error}
            onRetry={() => void searchQuery.refetch()}
          />
        ) : (
          <DataTable
            data={jobs}
            columns={columns}
            getRowId={(r) => jobRowKey(r)}
            activeRowId={selectedKey}
            rowTone={(r) => jobStatusTone(r.status)}
            onRowClick={onSelectJob}
            emptyMessage={t('mon.jobs.explorer.empty')}
            loadMore={{
              hasMore: Boolean(nextCursor),
              loading: loadingMore,
              onLoadMore: () => void handleLoadMore(),
            }}
          />
        )}
      </Panel>

      {/* Floating Bulk Retry Bar */}
      {selectedCount > 0 && (
        <div className="sticky bottom-3 z-20 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border-strong bg-panel-2 px-4 py-2.5 shadow-lg">
          <div className="flex items-center gap-2 text-sm font-medium text-fg">
            <Badge tone="info" size="xs">
              <span className="font-mono tabular-nums">
                {t('mon.jobs.explorer.bulkBar.selected', {
                  count: selectedCount,
                  max: bulkMax,
                })}
              </span>
            </Badge>
          </div>
          <div className="flex items-center gap-2">
            <Button
              size="sm"
              variant="ghost"
              onClick={() => onSelectedForBulkChange({})}
            >
              <X className="size-3.5" />
              <span>{t('mon.jobs.explorer.bulkBar.clearBtn')}</span>
            </Button>
            <Button
              size="sm"
              variant="primary"
              disabled={!retryEnabled}
              onClick={onRequestBulkRetry}
            >
              <RotateCw className="size-3.5" />
              <span>
                {t('mon.jobs.explorer.bulkBar.retryBtn', { count: selectedCount })}
              </span>
            </Button>
          </div>
        </div>
      )}
    </div>
  );
};

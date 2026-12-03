import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowUp,
  ArrowUpRight,
  ChevronDown,
  ChevronRight,
  CircleHelp,
  FileCode2,
  Pause,
  SlidersHorizontal,
} from 'lucide-react';
import { useLiveQuery } from '@core/data';
import { useFormat } from '@core/hooks/useFormat';
import { useLocale } from '@core/i18n/index';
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
  Switch,
} from '@core/ui/primitives';
import {
  FilterBar,
  LevelBadge,
  Panel,
  PanelState,
  SearchInput,
  StatusBanner,
  Truncate,
} from '@core/ui/blocks';
import { useMonitoring } from '../../context/monitoring-context';
import { LOGS_OPS_KEYS, logsOpsApi } from '../../services/logs-ops.api';
import type {
  LogEntryLevel,
  LogRowDto,
  LogSearchDto,
  LogWindowKey,
  LogsRange,
} from '../../types/logs-ops.types';
import { LogContextDrawer } from './LogContextDrawer';
import { LogEntryExpandedRow } from './LogEntryExpandedRow';
import { LogLevelHistogram } from './LogLevelHistogram';
import {
  EMPTY_LOGS_FILTERS,
  countAdvancedLogFilters,
  formatLogClockMs,
  hasAnyLogFilter,
  mergeLiveTailRows,
  toLogSearchParams,
  toUiLogLevel,
  type LogsStreamFilters,
} from './logs-format';

interface LogsStreamTabProps {
  range: LogsRange;
  filters: LogsStreamFilters;
  onFiltersChange: (next: LogsStreamFilters) => void;
  onClearFilters: () => void;
  liveTail: boolean;
  runtimes: readonly string[];
  modules: readonly string[];
  onInspectErrorGroup: (fingerprint: string) => void;
}

const WINDOWS: readonly LogWindowKey[] = ['5m', '15m', '1h', '6h', '24h', '7d'];

interface TailScopedState {
  filterKey: string;
  tailRows: LogRowDto[];
  pausedRows: LogRowDto[];
}

interface OlderScopedState {
  filterKey: string;
  olderRows: LogRowDto[];
  nextCursor: string | null;
}

export const LogsStreamTab: React.FC<LogsStreamTabProps> = ({
  range,
  filters,
  onFiltersChange,
  onClearFilters,
  liveTail,
  runtimes,
  modules,
  onInspectErrorGroup,
}) => {
  const { t } = useLocale();
  const f = useFormat();
  const { navigate } = useMonitoring();

  const [moreOpen, setMoreOpen] = useState(false);
  const [expandedIds, setExpandedIds] = useState<Set<string>>(() => new Set());
  const [contextEntryId, setContextEntryId] = useState<string | null>(null);
  const [scrolledDown, setScrolledDown] = useState(false);
  const [loadingOlder, setLoadingOlder] = useState(false);

  const [tailState, setTailState] = useState<TailScopedState | null>(null);
  const [olderState, setOlderState] = useState<OlderScopedState | null>(null);

  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const scrolledDownRef = useRef(false);
  const tailCursorRef = useRef<{ filterKey: string; cursor: string | null }>({
    filterKey: '',
    cursor: null,
  });

  const baseParams = useMemo(() => toLogSearchParams(filters, 100), [filters]);
  const filterKey = useMemo(() => JSON.stringify(baseParams), [baseParams]);

  const searchQuery = useLiveQuery(
    LOGS_OPS_KEYS.search(baseParams),
    () => logsOpsApi.search(baseParams),
    { tier: 'live' },
  );

  const firstPage: LogSearchDto | undefined = searchQuery.data;

  // Poll /ops/logs/tail when Live Tail is ON
  useEffect(() => {
    if (!liveTail) return;
    if (tailCursorRef.current.filterKey !== filterKey) {
      tailCursorRef.current = { filterKey, cursor: null };
    }

    let cancelled = false;
    const poll = async () => {
      try {
        const res = await logsOpsApi.tail({
          ...baseParams,
          after:
            tailCursorRef.current.filterKey === filterKey
              ? tailCursorRef.current.cursor
              : null,
          limit: 200,
        });
        if (cancelled) return;
        if (res.latestCursor) {
          tailCursorRef.current = { filterKey, cursor: res.latestCursor };
        }
        if (res.items.length === 0) return;

        setTailState((prev) => {
          const active = prev && prev.filterKey === filterKey ? prev : null;
          const prevTail = active?.tailRows ?? [];
          const prevPaused = active?.pausedRows ?? [];
          if (scrolledDownRef.current) {
            return {
              filterKey,
              tailRows: prevTail,
              pausedRows: mergeLiveTailRows(res.items, prevPaused, 300),
            };
          }
          return {
            filterKey,
            tailRows: mergeLiveTailRows(res.items, prevTail, 400),
            pausedRows: prevPaused,
          };
        });
      } catch {
        // Bỏ qua lỗi tạm thời giữa các nhịp poll; bảng chính vẫn giữ trạng thái query
      }
    };

    const timer = setInterval(() => {
      void poll();
    }, 2500);

    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [baseParams, filterKey, liveTail]);

  const activeTail = tailState?.filterKey === filterKey ? tailState : null;
  const activeOlder = olderState?.filterKey === filterKey ? olderState : null;

  const rows = useMemo(() => {
    const tail = activeTail?.tailRows ?? [];
    const head = firstPage?.items ?? [];
    const older = activeOlder?.olderRows ?? [];
    const combined = [...tail, ...head, ...older];
    const seen = new Set<string>();
    const out: LogRowDto[] = [];
    for (const item of combined) {
      if (seen.has(item.id)) continue;
      seen.add(item.id);
      out.push(item);
    }
    return out;
  }, [activeOlder?.olderRows, activeTail?.tailRows, firstPage?.items]);

  const pausedCount = activeTail?.pausedRows.length ?? 0;
  const nextCursor = activeOlder ? activeOlder.nextCursor : (firstPage?.nextCursor ?? null);

  const handleViewportScroll = useCallback((e: React.UIEvent<HTMLDivElement>) => {
    const isDown = e.currentTarget.scrollTop > 40;
    if (isDown !== scrolledDownRef.current) {
      scrolledDownRef.current = isDown;
      setScrolledDown(isDown);
    }
  }, []);

  const handleJumpToTop = useCallback(() => {
    if (scrollContainerRef.current) {
      scrollContainerRef.current.scrollTop = 0;
    }
    scrolledDownRef.current = false;
    setScrolledDown(false);
    setTailState((prev) => {
      if (!prev || prev.filterKey !== filterKey) return prev;
      return {
        filterKey,
        tailRows: mergeLiveTailRows(prev.pausedRows, prev.tailRows, 400),
        pausedRows: [],
      };
    });
  }, [filterKey]);

  const handleLoadOlder = async () => {
    if (!nextCursor || loadingOlder) return;
    setLoadingOlder(true);
    try {
      const page = await logsOpsApi.search({ ...baseParams, cursor: nextCursor });
      setOlderState((prev) => {
        const baseOlder = prev && prev.filterKey === filterKey ? prev.olderRows : [];
        return {
          filterKey,
          olderRows: [...baseOlder, ...page.items],
          nextCursor: page.nextCursor,
        };
      });
    } finally {
      setLoadingOlder(false);
    }
  };

  const toggleExpanded = useCallback((id: string) => {
    setExpandedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }, []);

  const toggleLevel = useCallback(
    (lvl: LogEntryLevel) => {
      const has = filters.levels.includes(lvl);
      const nextLevels = has
        ? filters.levels.filter((x) => x !== lvl)
        : [...filters.levels, lvl];
      onFiltersChange({ ...filters, levels: nextLevels });
    },
    [filters, onFiltersChange],
  );

  const isPresetErrors =
    filters.levels.length === 2 &&
    filters.levels.includes('error') &&
    filters.levels.includes('fatal') &&
    !filters.status &&
    !filters.slowOnly;
  const isPreset5xx = filters.status === '5xx';
  const isPresetSlow = filters.slowOnly;
  const isPresetWorker = filters.runtime === 'worker' && filters.levels.length === 0;
  const anyFilter = hasAnyLogFilter(filters);
  const advCount = countAdvancedLogFilters(filters);

  const resolved = firstPage?.resolved ?? null;
  const coverage = firstPage?.coverage ?? [];

  return (
    <div className="flex flex-col gap-3">
      {/* Mini 5-Level Histogram */}
      <LogLevelHistogram
        range={range}
        selectedLevels={filters.levels}
        onToggleLevel={toggleLevel}
      />

      {/* 1-Click Presets */}
      <div className="flex flex-wrap items-center gap-1.5">
        <button
          type="button"
          onClick={onClearFilters}
          className={cn(
            'rounded-full border px-2.5 py-1 text-xs font-medium transition-colors',
            !anyFilter
              ? 'border-primary-bg bg-primary-bg/15 text-fg'
              : 'border-border bg-panel text-muted hover:border-border-strong hover:text-fg',
          )}
        >
          <span>{t('mon.logs.presets.all')}</span>
        </button>

        <button
          type="button"
          onClick={() =>
            onFiltersChange({ ...EMPTY_LOGS_FILTERS, levels: ['error', 'fatal'] })
          }
          className={cn(
            'rounded-full border px-2.5 py-1 text-xs font-medium transition-colors',
            isPresetErrors
              ? 'border-crit-border bg-crit-bg text-crit-fg'
              : 'border-border bg-panel text-muted hover:border-border-strong hover:text-fg',
          )}
        >
          <span>{t('mon.logs.presets.errorsFatal')}</span>
        </button>

        <button
          type="button"
          onClick={() => onFiltersChange({ ...EMPTY_LOGS_FILTERS, status: '5xx' })}
          className={cn(
            'rounded-full border px-2.5 py-1 text-xs font-medium transition-colors',
            isPreset5xx
              ? 'border-crit-border bg-crit-bg text-crit-fg'
              : 'border-border bg-panel text-muted hover:border-border-strong hover:text-fg',
          )}
        >
          <span>{t('mon.logs.presets.status5xx')}</span>
        </button>

        <button
          type="button"
          onClick={() => onFiltersChange({ ...EMPTY_LOGS_FILTERS, slowOnly: true })}
          className={cn(
            'rounded-full border px-2.5 py-1 text-xs font-medium transition-colors',
            isPresetSlow
              ? 'border-warn-border bg-warn-bg text-warn-fg'
              : 'border-border bg-panel text-muted hover:border-border-strong hover:text-fg',
          )}
        >
          <span>{t('mon.logs.presets.slow')}</span>
        </button>

        <button
          type="button"
          onClick={() => onFiltersChange({ ...EMPTY_LOGS_FILTERS, runtime: 'worker' })}
          className={cn(
            'rounded-full border px-2.5 py-1 text-xs font-medium transition-colors',
            isPresetWorker
              ? 'border-info-border bg-info-bg text-info-fg'
              : 'border-border bg-panel text-muted hover:border-border-strong hover:text-fg',
          )}
        >
          <span>{t('mon.logs.presets.worker')}</span>
        </button>
      </div>

      {/* Smart Query Bar + Inline Selects + More Popover */}
      <FilterBar active={anyFilter} onClear={onClearFilters} className="mb-0">
        <div className="flex items-center gap-1">
          <SearchInput
            value={filters.q}
            onChange={(q) => onFiltersChange({ ...filters, q })}
            placeholder={t('mon.logs.stream.searchPlaceholder')}
            className="w-80"
          />
          <Hint content={t('mon.logs.stream.syntaxHint')}>
            <span className="inline-flex cursor-help p-1 text-faint hover:text-muted">
              <CircleHelp className="size-4" />
            </span>
          </Hint>
        </div>

        <div className="w-36">
          <Select
            value={filters.runtime || '__all__'}
            onValueChange={(v) =>
              onFiltersChange({ ...filters, runtime: v === '__all__' ? '' : v })
            }
          >
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="__all__">{t('mon.logs.stream.allRuntimes')}</SelectItem>
              {runtimes.map((rt) => (
                <SelectItem key={rt} value={rt}>
                  {rt}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <div className="w-40">
          <Select
            value={filters.module || '__all__'}
            onValueChange={(v) =>
              onFiltersChange({ ...filters, module: v === '__all__' ? '' : v })
            }
          >
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="__all__">{t('mon.logs.stream.allModules')}</SelectItem>
              {modules.map((m) => (
                <SelectItem key={m} value={m}>
                  {m}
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
                window: v === '__all__' ? '' : (v as LogWindowKey),
              })
            }
          >
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="__all__">{t('mon.logs.stream.allWindows')}</SelectItem>
              {WINDOWS.map((w) => (
                <SelectItem key={w} value={w}>
                  {t('mon.logs.stream.windowOption', { window: w })}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <Popover open={moreOpen} onOpenChange={setMoreOpen}>
          <PopoverTrigger asChild>
            <Button size="sm" variant="secondary">
              <SlidersHorizontal className="size-3.5" />
              <span>{t('mon.logs.stream.moreBtn')}</span>
              {advCount > 0 && (
                <Badge tone="info" size="xs">
                  <span className="font-mono">{advCount}</span>
                </Badge>
              )}
            </Button>
          </PopoverTrigger>
          <PopoverContent className="w-96">
            <div className="flex flex-col gap-2.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-fg">
                  {t('mon.logs.stream.moreTitle')}
                </span>
                {advCount > 0 && (
                  <Button
                    size="xs"
                    variant="ghost"
                    onClick={() =>
                      onFiltersChange({
                        ...filters,
                        status: '',
                        endpoint: '',
                        errorType: '',
                        instance: '',
                        action: '',
                        fingerprint: '',
                        correlationId: '',
                        requestId: '',
                        traceId: '',
                        jobId: '',
                        executionId: '',
                        userId: '',
                        slowOnly: false,
                      })
                    }
                  >
                    <span>{t('mon.logs.stream.resetMoreBtn')}</span>
                  </Button>
                )}
              </div>

              <div className="grid grid-cols-2 gap-2">
                <label className="flex flex-col gap-1 text-2xs text-muted">
                  <span>{t('mon.logs.stream.fields.status')}</span>
                  <Input
                    value={filters.status}
                    onChange={(e) => onFiltersChange({ ...filters, status: e.target.value })}
                    placeholder={t('mon.logs.stream.fields.statusPlaceholder')}
                  />
                </label>
                <label className="flex flex-col gap-1 text-2xs text-muted">
                  <span>{t('mon.logs.stream.fields.errorType')}</span>
                  <Input
                    value={filters.errorType}
                    onChange={(e) =>
                      onFiltersChange({ ...filters, errorType: e.target.value })
                    }
                    placeholder={t('mon.logs.stream.fields.errorTypePlaceholder')}
                  />
                </label>
                <label className="flex flex-col gap-1 text-2xs text-muted">
                  <span>{t('mon.logs.stream.fields.endpoint')}</span>
                  <Input
                    value={filters.endpoint}
                    onChange={(e) => onFiltersChange({ ...filters, endpoint: e.target.value })}
                    placeholder={t('mon.logs.stream.fields.endpointPlaceholder')}
                  />
                </label>
                <label className="flex flex-col gap-1 text-2xs text-muted">
                  <span>{t('mon.logs.stream.fields.instance')}</span>
                  <Input
                    value={filters.instance}
                    onChange={(e) => onFiltersChange({ ...filters, instance: e.target.value })}
                    placeholder={t('mon.logs.stream.fields.instancePlaceholder')}
                  />
                </label>
                <label className="flex flex-col gap-1 text-2xs text-muted">
                  <span>{t('mon.logs.stream.fields.correlationId')}</span>
                  <Input
                    value={filters.correlationId}
                    onChange={(e) =>
                      onFiltersChange({ ...filters, correlationId: e.target.value })
                    }
                  />
                </label>
                <label className="flex flex-col gap-1 text-2xs text-muted">
                  <span>{t('mon.logs.stream.fields.traceId')}</span>
                  <Input
                    value={filters.traceId}
                    onChange={(e) => onFiltersChange({ ...filters, traceId: e.target.value })}
                  />
                </label>
                <label className="flex flex-col gap-1 text-2xs text-muted">
                  <span>{t('mon.logs.stream.fields.jobId')}</span>
                  <Input
                    value={filters.jobId}
                    onChange={(e) => onFiltersChange({ ...filters, jobId: e.target.value })}
                  />
                </label>
                <label className="flex flex-col gap-1 text-2xs text-muted">
                  <span>{t('mon.logs.stream.fields.userId')}</span>
                  <Input
                    value={filters.userId}
                    onChange={(e) => onFiltersChange({ ...filters, userId: e.target.value })}
                  />
                </label>
              </div>

              <label className="flex items-center justify-between gap-2 pt-1 text-xs text-fg-2">
                <span>{t('mon.logs.stream.fields.slowOnly')}</span>
                <Switch
                  checked={filters.slowOnly}
                  onCheckedChange={(slowOnly) => onFiltersChange({ ...filters, slowOnly })}
                />
              </label>
            </div>
          </PopoverContent>
        </Popover>
      </FilterBar>

      {/* Auto-ID Lookup Banner */}
      {resolved && resolved.kinds.length > 0 && (
        <StatusBanner
          tone="info"
          className="mb-0"
          title={t('mon.logs.stream.resolvedTitle', {
            id: resolved.id,
            kinds: resolved.kinds
              .map((k) => t(`mon.logs.stream.resolvedKinds.${k}`))
              .join(', '),
          })}
          actions={
            <>
              <Button
                size="xs"
                variant="secondary"
                onClick={() => navigate('traces', { id: resolved.id })}
              >
                <span>{t('mon.logs.stream.openTraceBtn')}</span>
                <ArrowUpRight className="size-3.5" />
              </Button>
              {resolved.kinds.includes('job') && (
                <Button
                  size="xs"
                  variant="secondary"
                  onClick={() =>
                    navigate('jobs', {
                      jobId: resolved.id,
                      ...(resolved.queue ? { queue: resolved.queue } : {}),
                    })
                  }
                >
                  <span>{t('mon.logs.stream.openJobBtn')}</span>
                  <ArrowUpRight className="size-3.5" />
                </Button>
              )}
            </>
          }
        />
      )}

      {/* Terminal Log Stream */}
      <Panel
        flush
        title={t('mon.logs.tabs.stream')}
        actions={
          <div className="flex flex-wrap items-center gap-2 text-2xs text-muted">
            {liveTail && scrolledDown && (
              <Badge tone="warn" size="xs">
                <Pause className="size-3" />
                <span>{t('mon.logs.stream.pausedOnScrollHint')}</span>
              </Badge>
            )}
            {firstPage && (
              <span className="font-mono">
                {t('mon.logs.stream.statsMatched', {
                  matched: f.number(firstPage.matched),
                  scanned: f.number(firstPage.scanned),
                })}
              </span>
            )}
          </div>
        }
      >
        {searchQuery.isPending && !firstPage ? (
          <div className="p-4">
            <PanelState status="loading" skeleton="rows" />
          </div>
        ) : searchQuery.isError && !firstPage ? (
          <div className="p-4">
            <PanelState
              status="error"
              error={searchQuery.error}
              onRetry={() => void searchQuery.refetch()}
            />
          </div>
        ) : rows.length === 0 ? (
          <div className="p-4">
            <PanelState status="empty" compact message={t('mon.logs.stream.empty')} />
          </div>
        ) : (
          <div className="relative">
            {liveTail && pausedCount > 0 && (
              <div className="sticky top-2 z-10 flex justify-center px-4 pt-2">
                <Button size="xs" variant="primary" onClick={handleJumpToTop}>
                  <ArrowUp className="size-3.5" />
                  <span>
                    {t('mon.logs.stream.floatingNewLines', { count: pausedCount })}
                  </span>
                </Button>
              </div>
            )}

            <div
              ref={scrollContainerRef}
              onScroll={handleViewportScroll}
              className="max-h-[62vh] divide-y divide-border overflow-y-auto"
            >
              {rows.map((row) => {
                const isExpanded = expandedIds.has(row.id);
                const isCrit = row.level === 'error' || row.level === 'fatal';
                return (
                  <div key={row.id} className={cn(isCrit && 'bg-crit-bg/15')}>
                    <button
                      type="button"
                      onClick={() => toggleExpanded(row.id)}
                      className="flex w-full items-center gap-2 px-3 py-1.5 text-left text-xs transition-colors hover:bg-panel-2/70"
                    >
                      <span className="shrink-0 text-faint">
                        {isExpanded ? (
                          <ChevronDown className="size-3.5" />
                        ) : (
                          <ChevronRight className="size-3.5" />
                        )}
                      </span>
                      <span className="w-24 shrink-0 font-mono text-2xs tabular-nums text-muted">
                        {formatLogClockMs(row.at)}
                      </span>
                      <LevelBadge level={toUiLogLevel(row.level)} />
                      <Badge size="xs">
                        <span className="font-mono">
                          {row.runtime ?? t('mon.logs.stream.unknownRuntime')}
                        </span>
                      </Badge>
                      <span className="w-28 shrink-0 truncate font-mono text-2xs text-info-fg">
                        {row.module ?? t('mon.logs.stream.unknownModule')}
                      </span>
                      <div className="min-w-0 flex-1">
                        <Truncate
                          text={row.message}
                          lines={1}
                          mono
                          className={cn(isCrit ? 'text-crit-fg' : 'text-fg')}
                        />
                      </div>
                      <div className="flex shrink-0 items-center gap-1.5">
                        {row.status !== null && (
                          <Badge
                            tone={row.status >= 500 ? 'crit' : row.status >= 400 ? 'warn' : 'ok'}
                            size="xs"
                          >
                            <span className="font-mono">{row.status}</span>
                          </Badge>
                        )}
                        {row.durationMs !== null && (
                          <Badge tone={row.slowRequest ? 'warn' : undefined} size="xs">
                            <span className="font-mono">{f.duration(row.durationMs)}</span>
                          </Badge>
                        )}
                        {row.errorType && (
                          <Badge tone="crit" size="xs">
                            <span className="font-mono">{row.errorType}</span>
                          </Badge>
                        )}
                        {row.hasStack && (
                          <FileCode2 className="size-3.5 text-crit-fg" />
                        )}
                      </div>
                    </button>

                    {isExpanded && (
                      <LogEntryExpandedRow
                        entryId={row.id}
                        onOpenContext={setContextEntryId}
                        onInspectErrorGroup={onInspectErrorGroup}
                      />
                    )}
                  </div>
                );
              })}
            </div>

            {nextCursor && (
              <div className="flex justify-center border-t border-border p-2.5">
                <Button
                  size="xs"
                  variant="secondary"
                  disabled={loadingOlder}
                  onClick={() => void handleLoadOlder()}
                >
                  <span>
                    {loadingOlder
                      ? t('mon.logs.stream.loadingOlderBtn')
                      : t('mon.logs.stream.loadOlderBtn')}
                  </span>
                </Button>
              </div>
            )}
          </div>
        )}

        {/* Honest Buffer Coverage Footer */}
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 border-t border-border bg-panel-2/40 px-3 py-2 text-2xs text-muted">
          <span className="font-medium text-fg-2">{t('mon.logs.stream.coveragePrefix')}</span>
          {coverage.length === 0 ? (
            <span>{t('mon.logs.stream.coverageEmpty')}</span>
          ) : (
            coverage.map((c) => (
              <span key={c.runtime} className="font-mono">
                {t('mon.logs.stream.coverageItem', {
                  runtime: c.runtime,
                  entries: f.number(c.entries),
                  capacity: f.number(c.capacity),
                  oldest: c.oldestAt ? f.dateTime(c.oldestAt, true) : '-',
                })}
              </span>
            ))
          )}
        </div>
      </Panel>

      <LogContextDrawer
        entryId={contextEntryId}
        open={Boolean(contextEntryId)}
        onOpenChange={(o) => {
          if (!o) setContextEntryId(null);
        }}
        onFocusEntry={setContextEntryId}
      />
    </div>
  );
};

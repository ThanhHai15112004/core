import React, { useDeferredValue, useMemo, useState } from 'react';
import { Activity, AlertTriangle, Clock, FileText, GitBranch, Search, XCircle } from 'lucide-react';
import { useAppMutation, useLiveQuery } from '@core/data';
import { useFormat } from '@core/hooks/useFormat';
import { useLocale } from '@core/i18n/index';
import { cn } from '@core/lib/cn';
import { NO_VALUE } from '@core/lib/format';
import { toneOf } from '@core/theme';
import { Badge, Button } from '@core/ui/primitives';
import {
  AvailableView,
  ConfirmDialog,
  DataTable,
  Panel,
  PanelState,
  RelativeTime,
  SearchInput,
  StatusDot,
  type ColumnDef,
} from '@core/ui/blocks';
import { DATABASE_OPS_KEYS, databaseOpsApi } from '../../services/database-ops.api';
import type {
  DbQueryStatDto,
  DbSession,
  DbSlowQueryDto,
} from '../../types/database-ops.types';

type LiveFilter = 'all' | 'active' | 'slow' | 'blocked';

interface DatabaseQueriesTabProps {
  range: string;
  active: boolean;
  driver?: string;
  onSelectDigest: (digestId: string) => void;
  onSelectSession: (sessionId: string) => void;
  onOpenTrace: (traceId?: string | null, requestId?: string | null, sql?: string) => void;
  onOpenLogs: (correlationId?: string | null, sql?: string) => void;
}

export const DatabaseQueriesTab: React.FC<DatabaseQueriesTabProps> = ({
  range,
  active,
  driver,
  onSelectDigest,
  onSelectSession,
  onOpenTrace,
  onOpenLogs,
}) => {
  const { t } = useLocale();
  const f = useFormat();

  const [liveFilter, setLiveFilter] = useState<LiveFilter>('all');
  const [cancelTargetId, setCancelTargetId] = useState<string | null>(null);
  const [digestSearch, setDigestSearch] = useState('');
  const [noIndexOnly, setNoIndexOnly] = useState(false);
  const deferredDigestSearch = useDeferredValue(digestSearch);

  const liveQuery = useLiveQuery(
    DATABASE_OPS_KEYS.liveQueries,
    databaseOpsApi.getLiveQueries,
    { tier: 'live', enabled: active },
  );

  const slowQuery = useLiveQuery(
    DATABASE_OPS_KEYS.slowQueries(range, 100),
    () => databaseOpsApi.getSlowQueries(range, 100),
    { tier: 'live', enabled: active },
  );

  const statsQuery = useLiveQuery(
    DATABASE_OPS_KEYS.queryStats(range, 0),
    () => databaseOpsApi.getQueryStats(range, 0),
    { tier: 'live', enabled: active },
  );

  const cancelMut = useAppMutation({
    mutationFn: (sessionId: string) => databaseOpsApi.cancelQuery(sessionId),
    invalidate: [DATABASE_OPS_KEYS.liveQueries, DATABASE_OPS_KEYS.connections],
    success: (_d, id) => t('mon.database.queries.cancelSuccess', { id }),
    error: t('mon.database.queries.cancelError'),
    onSuccess: () => setCancelTargetId(null),
  });

  const slowMs = liveQuery.data?.slowQueryMs ?? slowQuery.data?.thresholdMs ?? 500;
  const actionsEnabled = liveQuery.data?.actionsEnabled ?? false;

  const liveColumns = useMemo<ColumnDef<DbSession>[]>(
    () => [
      {
        id: 'session',
        header: t('mon.database.queries.colSession'),
        accessorKey: 'id',
        meta: { width: '108px', mono: true },
        cell: ({ row }) => (
          <div className="flex items-center gap-1.5 font-mono text-xs font-semibold text-fg">
            <span>{row.original.id}</span>
            {row.original.isSelf && (
              <Badge tone="unknown" size="xs">
                {t('mon.database.common.selfBadge')}
              </Badge>
            )}
          </div>
        ),
      },
      {
        id: 'runtime',
        header: t('mon.database.queries.colRuntime'),
        accessorFn: (r) => r.runtime ?? r.program ?? '',
        meta: { width: '115px', mono: true },
        cell: ({ row }) => (
          <span className="font-mono text-xs text-fg-2">
            {row.original.runtime ?? row.original.program ?? NO_VALUE}
          </span>
        ),
      },
      {
        id: 'state',
        header: t('mon.database.queries.colState'),
        accessorKey: 'state',
        meta: { width: '120px' },
        cell: ({ row }) => {
          const sTone =
            row.original.state === 'blocked'
              ? 'crit'
              : row.original.state === 'active'
                ? 'info'
                : toneOf(row.original.state);
          return (
            <Badge tone={sTone} size="xs">
              <StatusDot tone={sTone} size="xs" />
              <span>{t(`mon.database.status.${row.original.state}`)}</span>
            </Badge>
          );
        },
      },
      {
        id: 'duration',
        header: t('mon.database.queries.colDuration'),
        accessorFn: (r) => r.queryMs ?? -1,
        meta: { align: 'right', mono: true, width: '96px' },
        cell: ({ row }) => {
          const ms = row.original.queryMs;
          const isSlow = ms !== null && ms >= slowMs;
          return (
            <span className={cn('font-semibold', isSlow ? 'text-warn-fg' : 'text-fg')}>
              {f.duration(ms)}
            </span>
          );
        },
      },
      {
        id: 'sql',
        header: t('mon.database.queries.colSql'),
        accessorFn: (r) => r.query ?? '',
        meta: { truncate: true },
        cell: ({ row }) => (
          <span className="block truncate font-mono text-xs text-fg-2" title={row.original.query ?? ''}>
            {row.original.query ?? NO_VALUE}
          </span>
        ),
      },
      {
        id: 'actions',
        header: t('mon.database.queries.colActions'),
        meta: { align: 'right', width: '98px' },
        cell: ({ row }) => {
          const s = row.original;
          if (!actionsEnabled || s.isSelf || s.state === 'idle') return null;
          return (
            <div onClick={(e) => e.stopPropagation()}>
              <Button
                size="xs"
                variant="destructive-outline"
                onClick={() => setCancelTargetId(s.id)}
              >
                <XCircle className="size-3.5" />
                <span>{t('mon.database.queries.cancelBtn')}</span>
              </Button>
            </div>
          );
        },
      },
    ],
    [t, f, slowMs, actionsEnabled],
  );

  const slowColumns = useMemo<ColumnDef<DbSlowQueryDto>[]>(
    () => [
      {
        id: 'at',
        header: t('mon.database.queries.colTime'),
        accessorKey: 'at',
        meta: { width: '130px' },
        cell: ({ row }) => <RelativeTime value={row.original.at} className="text-xs text-fg-2" />,
      },
      {
        id: 'duration',
        header: t('mon.database.queries.colDuration'),
        accessorKey: 'durationMs',
        meta: { align: 'right', mono: true, width: '96px' },
        cell: ({ row }) => (
          <span className="font-semibold text-warn-fg">{f.duration(row.original.durationMs)}</span>
        ),
      },
      {
        id: 'runtime',
        header: t('mon.database.queries.colRuntime'),
        accessorFn: (r) => r.runtime ?? '',
        meta: { width: '105px', mono: true },
        cell: ({ row }) => row.original.runtime ?? NO_VALUE,
      },
      {
        id: 'sql',
        header: t('mon.database.queries.colSql'),
        accessorKey: 'sql',
        meta: { truncate: true },
        cell: ({ row }) => (
          <span className="block truncate font-mono text-xs text-fg" title={row.original.sql}>
            {row.original.sql}
          </span>
        ),
      },
      {
        id: 'trace',
        header: t('mon.database.queries.colTrace'),
        meta: { align: 'right', width: '180px' },
        cell: ({ row }) => {
          const item = row.original;
          const corr = item.correlationId ?? item.requestId;
          return (
            <div className="flex items-center justify-end gap-1">
              {(item.traceId || item.requestId) && (
                <Button
                  size="xs"
                  variant="ghost"
                  onClick={() => onOpenTrace(item.traceId, item.requestId, item.sql)}
                >
                  <GitBranch className="size-3.5" />
                  <span>{t('mon.database.common.openTrace')}</span>
                </Button>
              )}
              {corr && (
                <Button
                  size="xs"
                  variant="ghost"
                  onClick={() => onOpenLogs(corr, item.sql)}
                >
                  <FileText className="size-3.5" />
                  <span>{t('mon.database.common.openLogs')}</span>
                </Button>
              )}
            </div>
          );
        },
      },
    ],
    [t, f, onOpenTrace, onOpenLogs],
  );

  const digestColumns = useMemo<ColumnDef<DbQueryStatDto>[]>(
    () => [
      {
        id: 'sql',
        header: t('mon.database.queries.colSql'),
        accessorKey: 'sql',
        meta: { truncate: true },
        cell: ({ row }) => (
          <span className="block truncate font-mono text-xs text-fg" title={row.original.sql}>
            {row.original.sql}
          </span>
        ),
      },
      {
        id: 'calls',
        header: t('mon.database.queries.colCalls'),
        accessorKey: 'calls',
        meta: { align: 'right', mono: true, width: '88px' },
        cell: ({ row }) => f.compact(row.original.calls),
      },
      {
        id: 'avgMs',
        header: t('mon.database.queries.colAvgMs'),
        accessorFn: (r) => r.avgMs ?? -1,
        meta: { align: 'right', mono: true, width: '86px' },
        cell: ({ row }) => (
          <span className={row.original.slow ? 'font-semibold text-warn-fg' : undefined}>
            {row.original.timingReliable ? f.duration(row.original.avgMs) : NO_VALUE}
          </span>
        ),
      },
      {
        id: 'maxMs',
        header: t('mon.database.queries.colMaxMs'),
        accessorFn: (r) => r.maxMs ?? -1,
        meta: { align: 'right', mono: true, width: '86px' },
        cell: ({ row }) =>
          row.original.timingReliable ? f.duration(row.original.maxMs) : NO_VALUE,
      },
      {
        id: 'rows',
        header: t('mon.database.queries.colRows'),
        accessorFn: (r) => r.rowsExamined ?? -1,
        meta: { align: 'right', mono: true, width: '98px' },
        cell: ({ row }) => f.compact(row.original.rowsExamined),
      },
      {
        id: 'flags',
        header: t('mon.database.queries.colFlags'),
        meta: { align: 'right', width: '190px' },
        cell: ({ row }) => {
          const d = row.original;
          return (
            <div className="flex flex-wrap items-center justify-end gap-1">
              {(d.noIndexUsed ?? 0) > 0 && (
                <Badge tone="warn" size="xs">
                  <AlertTriangle className="size-3" />
                  <span>{t('mon.database.queries.noIndexBadge', { count: d.noIndexUsed ?? 0 })}</span>
                </Badge>
              )}
              {d.explainable && (
                <Badge tone="info" size="xs" className="font-mono">
                  {t('mon.database.queries.explainBadge')}
                </Badge>
              )}
            </div>
          );
        },
      },
    ],
    [t, f],
  );

  const filterSessions = (list: DbSession[]) => {
    switch (liveFilter) {
      case 'active':
        return list.filter((s) => s.state === 'active');
      case 'slow':
        return list.filter((s) => s.queryMs !== null && s.queryMs >= slowMs);
      case 'blocked':
        return list.filter((s) => s.state === 'blocked' || s.blockedBy.length > 0);
      default:
        return list;
    }
  };

  const filterDigests = (list: DbQueryStatDto[]) => {
    const q = deferredDigestSearch.trim().toLowerCase();
    return list.filter((d) => {
      if (noIndexOnly && !(d.noIndexUsed && d.noIndexUsed > 0)) return false;
      if (!q) return true;
      return d.sql.toLowerCase().includes(q);
    });
  };

  return (
    <div className="flex flex-col gap-4">
      {/* 1. Live Running Queries */}
      <Panel
        title={t('mon.database.queries.liveTitle')}
        icon={<Activity className="size-4" />}
        hint={t('mon.database.queries.liveHint')}
        actions={
          <div className="flex flex-wrap items-center gap-1 rounded-lg border border-border bg-panel-2 p-0.5">
            {(
              [
                { id: 'all', label: t('mon.database.queries.filterAll') },
                { id: 'active', label: t('mon.database.queries.filterActive') },
                { id: 'slow', label: t('mon.database.queries.filterSlow', { ms: slowMs }) },
                { id: 'blocked', label: t('mon.database.queries.filterBlocked') },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setLiveFilter(opt.id)}
                className={cn(
                  'rounded-md px-2.5 py-1 text-xs font-medium transition-colors',
                  liveFilter === opt.id
                    ? 'bg-primary text-primary-fg shadow-sm'
                    : 'text-muted hover:text-fg',
                )}
              >
                {opt.label}
              </button>
            ))}
          </div>
        }
      >
        <AvailableView
          source={liveQuery.data?.sessions}
          product={driver}
          onRetry={() => void liveQuery.refetch()}
        >
          {(sessions) => (
            <DataTable
              data={filterSessions(sessions)}
              columns={liveColumns}
              getRowId={(r) => r.id}
              onRowClick={(r) => onSelectSession(r.id)}
              rowTone={(r) =>
                r.state === 'blocked'
                  ? 'crit'
                  : r.queryMs !== null && r.queryMs >= slowMs
                    ? 'warn'
                    : undefined
              }
              emptyMessage={t('mon.database.queries.liveEmpty')}
            />
          )}
        </AvailableView>
      </Panel>

      {/* 2. Slow Queries History */}
      <Panel
        title={t('mon.database.queries.slowTitle', { ms: slowMs })}
        icon={<Clock className="size-4" />}
        hint={t('mon.database.queries.slowHint')}
      >
        {slowQuery.isPending && !slowQuery.data ? (
          <PanelState status="loading" skeleton="rows" />
        ) : slowQuery.error && !slowQuery.data ? (
          <PanelState
            status="error"
            error={slowQuery.error}
            onRetry={() => void slowQuery.refetch()}
          />
        ) : (
          <DataTable
            data={slowQuery.data?.items ?? []}
            columns={slowColumns}
            getRowId={(r, ) => `${r.at}-${r.sql.slice(0, 32)}-${r.durationMs}`}
            maxHeight={360}
            virtual={(slowQuery.data?.items.length ?? 0) > 40}
            emptyMessage={t('mon.database.queries.slowEmpty')}
          />
        )}
      </Panel>

      {/* 3. Query Digest Stats */}
      <Panel
        title={t('mon.database.queries.digestTitle')}
        icon={<Search className="size-4" />}
        hint={t('mon.database.queries.digestHint')}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              aria-pressed={noIndexOnly}
              onClick={() => setNoIndexOnly((v) => !v)}
              className={cn(
                'inline-flex h-7 items-center gap-1.5 rounded-lg border px-2.5 text-xs font-medium transition-colors',
                noIndexOnly
                  ? 'border-warn-border bg-warn-bg text-warn-fg'
                  : 'border-border bg-panel-2 text-muted hover:text-fg',
              )}
            >
              <AlertTriangle className="size-3.5" />
              <span>{t('mon.database.queries.noIndexOnly')}</span>
            </button>
            <SearchInput
              value={digestSearch}
              onChange={setDigestSearch}
              placeholder={t('mon.database.queries.digestSearchPlaceholder')}
              className="w-56"
            />
          </div>
        }
      >
        <AvailableView
          source={statsQuery.data?.stats}
          product={driver}
          onRetry={() => void statsQuery.refetch()}
        >
          {(stats) => (
            <DataTable
              data={filterDigests(stats)}
              columns={digestColumns}
              getRowId={(r) => r.id}
              onRowClick={(r) => onSelectDigest(r.id)}
              rowTone={(r) =>
                (r.noIndexUsed ?? 0) > 0 || r.slow ? 'warn' : undefined
              }
              maxHeight={420}
              virtual={stats.length > 40}
              emptyMessage={t('mon.database.queries.digestEmpty')}
            />
          )}
        </AvailableView>
      </Panel>

      {/* Cancel Confirm Dialog */}
      <ConfirmDialog
        open={Boolean(cancelTargetId)}
        onOpenChange={(o) => {
          if (!o) setCancelTargetId(null);
        }}
        tone="danger"
        typeToConfirm="CANCEL"
        title={t('mon.database.confirm.cancelTitle', { id: cancelTargetId ?? '' })}
        description={t('mon.database.confirm.cancelDesc')}
        confirmLabel={t('mon.database.confirm.cancelLabel')}
        loading={cancelMut.isPending}
        onConfirm={() => {
          if (cancelTargetId) cancelMut.mutate(cancelTargetId);
        }}
      />
    </div>
  );
};

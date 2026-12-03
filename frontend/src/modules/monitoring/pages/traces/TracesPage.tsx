import React, { useEffect, useMemo, useState } from 'react';
import { Clock, GitBranch, Search } from 'lucide-react';
import { useLiveQuery, useTimeRange } from '@core/data';
import { useFormat } from '@core/hooks/useFormat';
import { useLocale } from '@core/i18n/index';
import { useSearchParams } from '@core/router';
import { NO_VALUE } from '@core/lib/format';
import { Badge, Button, Input } from '@core/ui/primitives';
import {
  DataTable,
  PageHeader,
  PageTabs,
  Panel,
  PanelState,
  RelativeTime,
  StatusBanner,
  StatusDot,
  Truncate,
  type ColumnDef,
  type PageTab,
} from '@core/ui/blocks';
import { LOGS_RANGES } from '../../constants/navigation';
import { LOGS_OPS_KEYS, logsOpsApi } from '../../services/logs-ops.api';
import type {
  LogsRange,
  RecentTraceSummaryDto,
  SlowRequestItemDto,
} from '../../types/logs-ops.types';
import { parseTraceUrlId, traceStatusTone } from '../logs/logs-format';
import { SpanWaterfall } from './SpanWaterfall';

type TracesTabId = 'traces' | 'slow';

export const TracesPage: React.FC = () => {
  const { t } = useLocale();
  const f = useFormat();
  const range = useTimeRange(LOGS_RANGES) as LogsRange;
  const [search] = useSearchParams();
  const searchString = search.toString();

  const [activeTab, setActiveTab] = useState<TracesTabId>('traces');
  const [draftId, setDraftId] = useState(() => parseTraceUrlId(search));
  const [activeTraceId, setActiveTraceId] = useState(() => parseTraceUrlId(search));

  useEffect(() => {
    if (!searchString) return;
    const incoming = parseTraceUrlId(new URLSearchParams(searchString));
    if (incoming) {
      setDraftId(incoming);
      setActiveTraceId(incoming);
      setActiveTab('traces');
    }
  }, [searchString]);

  const recentQuery = useLiveQuery(
    LOGS_OPS_KEYS.recentTraces(50),
    () => logsOpsApi.getRecentTraces(50),
    { tier: 'live' },
  );

  const slowQuery = useLiveQuery(
    LOGS_OPS_KEYS.slowRequests(range, 100),
    () => logsOpsApi.getSlowRequests(range, 100),
    { enabled: activeTab === 'slow' },
  );

  const traceQuery = useLiveQuery(
    LOGS_OPS_KEYS.trace(activeTraceId),
    () => logsOpsApi.getTrace(activeTraceId),
    { enabled: Boolean(activeTraceId) },
  );

  const inspectTrace = (id: string) => {
    const trimmed = id.trim();
    if (!trimmed) return;
    setDraftId(trimmed);
    setActiveTraceId(trimmed);
    setActiveTab('traces');
  };

  const recentColumns = useMemo<ColumnDef<RecentTraceSummaryDto>[]>(
    () => [
      {
        accessorKey: 'traceId',
        header: t('mon.traces.recentCols.traceId'),
        meta: { mono: true, truncate: true },
      },
      {
        accessorKey: 'rootName',
        header: t('mon.traces.recentCols.rootName'),
        cell: ({ row }) => <Truncate text={row.original.rootName} lines={1} mono />,
      },
      {
        accessorKey: 'runtime',
        header: t('mon.traces.recentCols.runtime'),
        meta: { mono: true },
      },
      {
        accessorKey: 'status',
        header: t('mon.traces.recentCols.status'),
        cell: ({ row }) => {
          const tone = traceStatusTone(row.original.status === 'error' ? 'failed' : 'ok');
          return (
            <Badge tone={tone} size="xs">
              <StatusDot tone={tone} size="xs" />
              <span>
                {row.original.status === 'error'
                  ? t('mon.traces.waterfall.status.failed')
                  : t('mon.traces.waterfall.status.ok')}
              </span>
            </Badge>
          );
        },
      },
      {
        accessorKey: 'durationMs',
        header: t('mon.traces.recentCols.durationMs'),
        meta: { align: 'right', mono: true },
        cell: ({ row }) => f.duration(row.original.durationMs),
      },
      {
        accessorKey: 'spanCount',
        header: t('mon.traces.recentCols.spanCount'),
        meta: { align: 'right', mono: true },
        cell: ({ row }) => f.number(row.original.spanCount),
      },
      {
        accessorKey: 'startedAt',
        header: t('mon.traces.recentCols.startedAt'),
        meta: { align: 'right' },
        cell: ({ row }) => <RelativeTime value={row.original.startedAt} />,
      },
    ],
    [f, t],
  );

  const slowColumns = useMemo<ColumnDef<SlowRequestItemDto>[]>(
    () => [
      {
        accessorKey: 'at',
        header: t('mon.traces.slow.cols.at'),
        cell: ({ row }) => <RelativeTime value={row.original.at} />,
      },
      {
        id: 'route',
        header: t('mon.traces.slow.cols.route'),
        cell: ({ row }) => {
          const item = row.original;
          const label = [item.method, item.route].filter(Boolean).join(' ') || NO_VALUE;
          return <Truncate text={label} lines={1} mono />;
        },
      },
      {
        accessorKey: 'status',
        header: t('mon.traces.slow.cols.status'),
        meta: { align: 'right', mono: true },
        cell: ({ row }) => {
          const st = row.original.status;
          if (st === null) return NO_VALUE;
          const tone = st >= 500 ? 'crit' : st >= 400 ? 'warn' : 'ok';
          return (
            <Badge tone={tone} size="xs">
              <span className="font-mono">{st}</span>
            </Badge>
          );
        },
      },
      {
        accessorKey: 'durationMs',
        header: t('mon.traces.slow.cols.durationMs'),
        meta: { align: 'right', mono: true },
        cell: ({ row }) => (
          <Badge tone="warn" size="xs">
            <span className="font-mono">{f.duration(row.original.durationMs)}</span>
          </Badge>
        ),
      },
      {
        accessorKey: 'runtime',
        header: t('mon.traces.slow.cols.runtime'),
        meta: { mono: true },
        cell: ({ row }) => row.original.runtime ?? NO_VALUE,
      },
      {
        id: 'ids',
        header: t('mon.traces.slow.cols.ids'),
        meta: { mono: true },
        cell: ({ row }) =>
          row.original.traceId ??
          row.original.correlationId ??
          row.original.requestId ??
          row.original.id,
      },
    ],
    [f, t],
  );

  const slowItems = slowQuery.data?.items ?? [];

  const tabs = useMemo<PageTab<TracesTabId>[]>(
    () => [
      {
        id: 'traces',
        label: t('mon.traces.tabs.traces'),
        icon: GitBranch,
      },
      {
        id: 'slow',
        label: t('mon.traces.tabs.slowRequests'),
        icon: Clock,
        count: slowItems.length > 0 ? slowItems.length : undefined,
        countTone: 'warn',
      },
    ],
    [slowItems.length, t],
  );

  return (
    <div className="flex flex-col gap-3">
      <PageHeader
        className="mb-0"
        icon={GitBranch}
        title={t('mon.traces.title')}
        description={t('mon.traces.subtitle')}
      />

      <PageTabs
        tabs={tabs}
        value={activeTab}
        onChange={setActiveTab}
        className="mb-0"
      />

      {activeTab === 'traces' && (
        <div className="flex flex-col gap-4">
          <form
            className="flex flex-wrap items-center gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              inspectTrace(draftId);
            }}
          >
            <Input
              value={draftId}
              onChange={(e) => setDraftId(e.target.value)}
              placeholder={t('mon.traces.lookup.placeholder')}
              className="max-w-lg flex-1 font-mono"
            />
            <Button type="submit" size="sm" variant="primary" disabled={!draftId.trim()}>
              <Search className="size-3.5" />
              <span>{t('mon.traces.lookup.searchBtn')}</span>
            </Button>
          </form>

          {activeTraceId && (
            <>
              {traceQuery.isPending && !traceQuery.data ? (
                <PanelState status="loading" skeleton="rows" />
              ) : traceQuery.isError && !traceQuery.data ? (
                <PanelState
                  status="error"
                  error={traceQuery.error}
                  onRetry={() => void traceQuery.refetch()}
                />
              ) : traceQuery.data ? (
                <SpanWaterfall
                  trace={traceQuery.data}
                  onClose={() => setActiveTraceId('')}
                />
              ) : null}
            </>
          )}

          <Panel
            title={t('mon.traces.recentTitle')}
            actions={
              recentQuery.data ? (
                <Badge size="xs">
                  <span className="font-mono">{f.number(recentQuery.data.length)}</span>
                </Badge>
              ) : undefined
            }
          >
            {recentQuery.isPending && !recentQuery.data ? (
              <PanelState status="loading" skeleton="rows" />
            ) : (
              <DataTable
                data={recentQuery.data ?? []}
                columns={recentColumns}
                getRowId={(r) => r.traceId}
                activeRowId={activeTraceId}
                rowTone={(r) => (r.status === 'error' ? 'crit' : 'ok')}
                onRowClick={(r) => inspectTrace(r.traceId)}
                emptyMessage={t('mon.traces.recentEmpty')}
              />
            )}
          </Panel>
        </div>
      )}

      {activeTab === 'slow' && (
        <div className="flex flex-col gap-3">
          {slowQuery.data && !slowQuery.data.available && (
            <StatusBanner
              tone="crit"
              className="mb-0"
              title={t('mon.traces.slow.unavailableTitle')}
            />
          )}

          <Panel
            title={t('mon.traces.tabs.slowRequests')}
            actions={
              slowQuery.data ? (
                <Badge tone="warn" size="xs">
                  <span className="font-mono">
                    {t('mon.traces.slow.thresholdBadge', {
                      ms: f.number(slowQuery.data.thresholdMs),
                    })}
                  </span>
                </Badge>
              ) : undefined
            }
          >
            {slowQuery.isPending && !slowQuery.data ? (
              <PanelState status="loading" skeleton="rows" />
            ) : slowQuery.isError && !slowQuery.data ? (
              <PanelState
                status="error"
                error={slowQuery.error}
                onRetry={() => void slowQuery.refetch()}
              />
            ) : (
              <DataTable
                data={slowItems}
                columns={slowColumns}
                getRowId={(r) => r.id}
                rowTone={(r) => (r.status && r.status >= 500 ? 'crit' : 'warn')}
                onRowClick={(r) =>
                  inspectTrace(r.traceId ?? r.correlationId ?? r.requestId ?? r.id)
                }
                emptyMessage={t('mon.traces.slow.empty')}
              />
            )}
          </Panel>
        </div>
      )}
    </div>
  );
};

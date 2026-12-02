import React, { useMemo, useState } from 'react';
import { Boxes, Database, Layers, Network, Zap } from 'lucide-react';
import { useLiveQuery } from '@core/data';
import { useFormat } from '@core/hooks/useFormat';
import { useLocale } from '@core/i18n/index';
import { cn } from '@core/lib/cn';
import { NO_VALUE } from '@core/lib/format';
import { toneOf } from '@core/theme';
import { Badge } from '@core/ui/primitives';
import {
  DataTable,
  KeyValueGrid,
  Panel,
  PanelState,
  SearchInput,
  StatusDot,
  UsageBar,
  type ColumnDef,
} from '@core/ui/blocks';
import { METRICS_OPS_KEYS, metricsOpsApi } from '../../services/metrics-ops.api';
import type {
  MetricsOverviewView,
  ModuleErrorMetricItem,
  ProviderLatencyMetricItem,
  QueueMetricItem,
} from '../../types/metrics-ops.types';

interface DiagnosticsTabProps {
  range: string;
  active: boolean;
  overview: MetricsOverviewView | undefined;
}

export const DiagnosticsTab: React.FC<DiagnosticsTabProps> = ({
  range,
  active,
  overview,
}) => {
  const { t } = useLocale();
  const f = useFormat();
  const [moduleSearch, setModuleSearch] = useState('');

  const moduleErrorsQuery = useLiveQuery(
    METRICS_OPS_KEYS.errorsByModule(range),
    () => metricsOpsApi.getErrorsByModule(range),
    { tier: 'live', enabled: active },
  );

  const dependenciesQuery = useLiveQuery(
    METRICS_OPS_KEYS.dependencies(range),
    () => metricsOpsApi.getDependencies(range),
    { tier: 'live', enabled: active },
  );

  const moduleRows = useMemo(
    () => moduleErrorsQuery.data ?? overview?.errorsByModule ?? [],
    [moduleErrorsQuery.data, overview?.errorsByModule],
  );
  const redis = dependenciesQuery.data?.redis ?? overview?.redis;
  const providers = useMemo(
    () => dependenciesQuery.data?.providers ?? overview?.providers ?? [],
    [dependenciesQuery.data?.providers, overview?.providers],
  );
  const queues = overview?.queues ?? [];
  const db = overview?.database;

  const moduleColumns = useMemo<ColumnDef<ModuleErrorMetricItem>[]>(
    () => [
      {
        id: 'module',
        header: t('mon.alerts.diagnosticsTab.colModule'),
        accessorKey: 'module',
        meta: { mono: true },
        cell: ({ row }) => (
          <span className="font-mono text-xs font-semibold text-fg">{row.original.module}</span>
        ),
      },
      {
        id: 'version',
        header: t('mon.alerts.diagnosticsTab.colVersion'),
        accessorKey: 'version',
        meta: { width: '110px' },
        cell: ({ row }) => (
          <Badge tone="info" size="xs" className="font-mono">
            {row.original.version}
          </Badge>
        ),
      },
      {
        id: 'requests',
        header: t('mon.alerts.diagnosticsTab.colRequests'),
        accessorKey: 'requests',
        meta: { align: 'right', mono: true, width: '96px' },
        cell: ({ row }) => f.compact(row.original.requests),
      },
      {
        id: 'errors4xx',
        header: t('mon.alerts.diagnosticsTab.col4xx'),
        accessorKey: 'errors4xx',
        meta: { align: 'right', mono: true, width: '78px' },
        cell: ({ row }) => f.compact(row.original.errors4xx),
      },
      {
        id: 'errors5xx',
        header: t('mon.alerts.diagnosticsTab.col5xx'),
        accessorKey: 'errors5xx',
        meta: { align: 'right', mono: true, width: '78px' },
        cell: ({ row }) => (
          <span
            className={cn(
              'font-semibold',
              row.original.errors5xx > 0 ? 'text-crit-fg' : 'text-fg-2',
            )}
          >
            {f.compact(row.original.errors5xx)}
          </span>
        ),
      },
      {
        id: 'errorRate',
        header: t('mon.alerts.diagnosticsTab.colErrorRate'),
        accessorKey: 'errorRatePercent',
        meta: { align: 'right', mono: true, width: '96px' },
        cell: ({ row }) => {
          const pct = row.original.errorRatePercent;
          return (
            <span
              className={cn(
                'font-semibold',
                pct >= 5 ? 'text-crit-fg' : pct >= 1 ? 'text-warn-fg' : 'text-fg-2',
              )}
            >
              {f.percent(pct)}
            </span>
          );
        },
      },
      {
        id: 'p50',
        header: t('mon.alerts.diagnosticsTab.colP50'),
        accessorFn: (r) => r.p50Ms ?? -1,
        meta: { align: 'right', mono: true, width: '84px' },
        cell: ({ row }) => f.duration(row.original.p50Ms),
      },
      {
        id: 'p95',
        header: t('mon.alerts.diagnosticsTab.colP95'),
        accessorFn: (r) => r.p95Ms ?? -1,
        meta: { align: 'right', mono: true, width: '84px' },
        cell: ({ row }) => f.duration(row.original.p95Ms),
      },
      {
        id: 'p99',
        header: t('mon.alerts.diagnosticsTab.colP99'),
        accessorFn: (r) => r.p99Ms ?? -1,
        meta: { align: 'right', mono: true, width: '84px' },
        cell: ({ row }) => f.duration(row.original.p99Ms),
      },
    ],
    [t, f],
  );

  const queueColumns = useMemo<ColumnDef<QueueMetricItem>[]>(
    () => [
      {
        id: 'queue',
        header: t('mon.alerts.diagnosticsTab.colQueue'),
        accessorKey: 'queue',
        meta: { mono: true },
        cell: ({ row }) => (
          <span className="font-mono text-xs font-semibold text-fg">{row.original.queue}</span>
        ),
      },
      {
        id: 'backlog',
        header: t('mon.alerts.diagnosticsTab.colBacklog'),
        accessorKey: 'backlog',
        meta: { align: 'right', mono: true, width: '86px' },
        cell: ({ row }) => f.compact(row.original.backlog),
      },
      {
        id: 'active',
        header: t('mon.alerts.diagnosticsTab.colActive'),
        accessorKey: 'active',
        meta: { align: 'right', mono: true, width: '74px' },
        cell: ({ row }) => f.compact(row.original.active),
      },
      {
        id: 'failed',
        header: t('mon.alerts.diagnosticsTab.colFailed'),
        accessorKey: 'failed',
        meta: { align: 'right', mono: true, width: '74px' },
        cell: ({ row }) => (
          <span className={row.original.failed > 0 ? 'font-semibold text-crit-fg' : undefined}>
            {f.compact(row.original.failed)}
          </span>
        ),
      },
      {
        id: 'oldestAge',
        header: t('mon.alerts.diagnosticsTab.colOldestAge'),
        accessorFn: (r) => r.oldestJobAgeSec ?? -1,
        meta: { align: 'right', mono: true, width: '98px' },
        cell: ({ row }) =>
          row.original.oldestJobAgeSec !== null
            ? f.uptime(row.original.oldestJobAgeSec)
            : NO_VALUE,
      },
      {
        id: 'state',
        header: t('mon.alerts.diagnosticsTab.colQueueState'),
        meta: { align: 'right', width: '104px' },
        cell: ({ row }) => (
          <Badge tone={row.original.paused ? 'warn' : 'ok'} size="xs">
            {t(
              row.original.paused
                ? 'mon.alerts.diagnosticsTab.queuePaused'
                : 'mon.alerts.diagnosticsTab.queueRunning',
            )}
          </Badge>
        ),
      },
    ],
    [t, f],
  );

  const providerColumns = useMemo<ColumnDef<ProviderLatencyMetricItem>[]>(
    () => [
      {
        id: 'provider',
        header: t('mon.alerts.diagnosticsTab.colProvider'),
        accessorKey: 'provider',
        meta: { mono: true },
        cell: ({ row }) => (
          <span className="font-mono text-xs font-semibold text-fg">{row.original.provider}</span>
        ),
      },
      {
        id: 'source',
        header: t('mon.alerts.diagnosticsTab.colSource'),
        accessorKey: 'source',
        meta: { width: '140px' },
        cell: ({ row }) => (
          <Badge tone="unknown" size="xs" className="font-mono">
            {row.original.source}
          </Badge>
        ),
      },
      {
        id: 'circuit',
        header: t('mon.alerts.diagnosticsTab.colCircuit'),
        accessorFn: (r) => r.circuitState ?? '',
        meta: { width: '125px' },
        cell: ({ row }) => {
          const state = row.original.circuitState;
          if (!state) return <span className="text-xs text-muted">{NO_VALUE}</span>;
          const tone =
            state.toLowerCase() === 'open'
              ? 'crit'
              : state.toLowerCase() === 'half_open'
                ? 'warn'
                : 'ok';
          return (
            <Badge tone={tone} size="xs" className="font-mono">
              {state}
            </Badge>
          );
        },
      },
      {
        id: 'requests',
        header: t('mon.alerts.diagnosticsTab.colRequests'),
        accessorKey: 'requests',
        meta: { align: 'right', mono: true, width: '92px' },
        cell: ({ row }) => f.compact(row.original.requests),
      },
      {
        id: 'failures',
        header: t('mon.alerts.diagnosticsTab.colFailures'),
        accessorKey: 'failures',
        meta: { align: 'right', mono: true, width: '80px' },
        cell: ({ row }) => (
          <span className={row.original.failures > 0 ? 'font-semibold text-crit-fg' : undefined}>
            {f.compact(row.original.failures)}
          </span>
        ),
      },
      {
        id: 'errorRate',
        header: t('mon.alerts.diagnosticsTab.colErrorRate'),
        accessorKey: 'errorRatePercent',
        meta: { align: 'right', mono: true, width: '92px' },
        cell: ({ row }) => f.percent(row.original.errorRatePercent),
      },
      {
        id: 'avg',
        header: t('mon.alerts.diagnosticsTab.colAvg'),
        accessorFn: (r) => r.avgMs ?? -1,
        meta: { align: 'right', mono: true, width: '82px' },
        cell: ({ row }) => f.duration(row.original.avgMs),
      },
      {
        id: 'p95',
        header: t('mon.alerts.diagnosticsTab.colP95'),
        accessorFn: (r) => r.p95Ms ?? -1,
        meta: { align: 'right', mono: true, width: '82px' },
        cell: ({ row }) => f.duration(row.original.p95Ms),
      },
      {
        id: 'p99',
        header: t('mon.alerts.diagnosticsTab.colP99'),
        accessorFn: (r) => r.p99Ms ?? -1,
        meta: { align: 'right', mono: true, width: '82px' },
        cell: ({ row }) => f.duration(row.original.p99Ms),
      },
    ],
    [t, f],
  );

  const dbTone = toneOf(db?.state);
  const redisTone = toneOf(redis?.status);

  return (
    <div className="flex flex-col gap-4">
      {/* 1. Errors & Latency by Module / Version */}
      <Panel
        title={t('mon.alerts.diagnosticsTab.moduleErrorsTitle')}
        icon={<Layers className="size-4" />}
        hint={t('mon.alerts.diagnosticsTab.moduleErrorsHint')}
        actions={
          <SearchInput
            value={moduleSearch}
            onChange={setModuleSearch}
            placeholder={t('mon.alerts.diagnosticsTab.moduleSearchPlaceholder')}
            className="w-60"
          />
        }
      >
        {moduleErrorsQuery.isPending && moduleRows.length === 0 ? (
          <PanelState status="loading" skeleton="rows" />
        ) : moduleErrorsQuery.error && moduleRows.length === 0 ? (
          <PanelState
            status="error"
            error={moduleErrorsQuery.error}
            onRetry={() => void moduleErrorsQuery.refetch()}
          />
        ) : (
          <DataTable
            data={moduleRows}
            columns={moduleColumns}
            getRowId={(r) => `${r.module}@${r.version}`}
            globalFilter={moduleSearch}
            rowTone={(r) =>
              r.errorRatePercent >= 5 ? 'crit' : r.errorRatePercent >= 1 ? 'warn' : undefined
            }
            emptyMessage={t('mon.alerts.diagnosticsTab.moduleEmpty')}
          />
        )}
      </Panel>

      {/* 2. DB Pool + Redis + Queues (2-col Bento) */}
      <div className="grid grid-cols-1 items-start gap-4 xl:grid-cols-12">
        <div className="flex flex-col gap-4 xl:col-span-5">
          {/* DB Pool */}
          <Panel
            title={t('mon.alerts.diagnosticsTab.dbPoolTitle')}
            icon={<Database className="size-4" />}
            hint={t('mon.alerts.diagnosticsTab.dbPoolHint')}
            actions={
              db && (
                <Badge tone={dbTone} size="xs">
                  <StatusDot tone={dbTone} size="xs" />
                  <span className="font-mono">{db.state}</span>
                </Badge>
              )
            }
          >
            {db ? (
              <div className="flex flex-col gap-3">
                <UsageBar
                  percent={db.utilizationPercent}
                  thresholds={{ warn: 80, crit: 95 }}
                />
                <KeyValueGrid
                  columns={2}
                  items={[
                    {
                      label: t('mon.alerts.diagnosticsTab.dbUsedLimit'),
                      value: `${db.used ?? NO_VALUE} / ${db.limit ?? NO_VALUE}`,
                      mono: true,
                    },
                    {
                      label: t('mon.alerts.diagnosticsTab.dbIdle'),
                      value: db.idle !== null ? f.compact(db.idle) : NO_VALUE,
                      mono: true,
                    },
                    {
                      label: t('mon.alerts.diagnosticsTab.dbWaiting'),
                      value: db.waiting !== null ? f.compact(db.waiting) : NO_VALUE,
                      mono: true,
                    },
                    {
                      label: t('mon.alerts.diagnosticsTab.dbSessions'),
                      value: db.sessions !== null ? f.compact(db.sessions) : NO_VALUE,
                      mono: true,
                    },
                  ]}
                />
              </div>
            ) : (
              <PanelState status="loading" skeleton="rows" />
            )}
          </Panel>

          {/* Redis Latency */}
          <Panel
            title={t('mon.alerts.diagnosticsTab.redisTitle')}
            icon={<Zap className="size-4" />}
            hint={t('mon.alerts.diagnosticsTab.redisHint')}
            actions={
              redis && (
                <Badge tone={redisTone} size="xs">
                  <StatusDot tone={redisTone} size="xs" />
                  <span className="font-mono">{redis.status}</span>
                </Badge>
              )
            }
          >
            {dependenciesQuery.isPending && !redis ? (
              <PanelState status="loading" skeleton="rows" />
            ) : redis ? (
              <KeyValueGrid
                columns={3}
                items={[
                  {
                    label: t('mon.alerts.diagnosticsTab.redisPing'),
                    value: f.duration(redis.pingMs),
                    mono: true,
                  },
                  {
                    label: t('mon.alerts.diagnosticsTab.redisAvg'),
                    value: f.duration(redis.avgMs),
                    mono: true,
                  },
                  {
                    label: t('mon.alerts.diagnosticsTab.colP50'),
                    value: f.duration(redis.p50Ms),
                    mono: true,
                  },
                  {
                    label: t('mon.alerts.diagnosticsTab.colP95'),
                    value: f.duration(redis.p95Ms),
                    mono: true,
                  },
                  {
                    label: t('mon.alerts.diagnosticsTab.colP99'),
                    value: f.duration(redis.p99Ms),
                    mono: true,
                  },
                  {
                    label: t('mon.alerts.diagnosticsTab.redisSamples'),
                    value: f.compact(redis.sampleCount),
                    mono: true,
                  },
                ]}
              />
            ) : (
              <PanelState status="empty" compact message={t('mon.alerts.common.noData')} />
            )}
          </Panel>
        </div>

        {/* Queues Backlog & Oldest Job Age */}
        <Panel
          title={t('mon.alerts.diagnosticsTab.queuesTitle')}
          icon={<Boxes className="size-4" />}
          hint={t('mon.alerts.diagnosticsTab.queuesHint')}
          className="xl:col-span-7"
        >
          <DataTable
            data={queues}
            columns={queueColumns}
            getRowId={(q) => q.queue}
            rowTone={(q) =>
              q.failed > 0 || (q.oldestJobAgeSec ?? 0) >= 300
                ? 'crit'
                : q.backlog > 100
                  ? 'warn'
                  : undefined
            }
            emptyMessage={t('mon.alerts.diagnosticsTab.queuesEmpty')}
          />
        </Panel>
      </div>

      {/* 3. External Providers Latency */}
      <Panel
        title={t('mon.alerts.diagnosticsTab.providersTitle')}
        icon={<Network className="size-4" />}
        hint={t('mon.alerts.diagnosticsTab.providersHint')}
      >
        {dependenciesQuery.isPending && providers.length === 0 ? (
          <PanelState status="loading" skeleton="rows" />
        ) : (
          <DataTable
            data={providers}
            columns={providerColumns}
            getRowId={(p) => `${p.source}:${p.provider}`}
            rowTone={(p) =>
              p.circuitState?.toLowerCase() === 'open' || p.errorRatePercent >= 5
                ? 'crit'
                : p.errorRatePercent >= 1
                  ? 'warn'
                  : undefined
            }
            emptyMessage={t('mon.alerts.diagnosticsTab.providersEmpty')}
          />
        )}
      </Panel>
    </div>
  );
};

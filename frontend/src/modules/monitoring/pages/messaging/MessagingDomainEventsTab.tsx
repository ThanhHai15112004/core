import React, { useMemo, useState } from 'react';
import {
  Activity,
  AlertOctagon,
  BookOpen,
  GitBranch,
  Layers,
  ShieldCheck,
  Zap,
} from 'lucide-react';
import { useLiveQuery } from '@core/data';
import { useFormat } from '@core/hooks/useFormat';
import { useLocale } from '@core/i18n/index';
import { NO_VALUE } from '@core/lib/format';
import { Badge, Button } from '@core/ui/primitives';
import {
  DataTable,
  FilterBar,
  Panel,
  PanelState,
  RelativeTime,
  SearchInput,
  StatGrid,
  StatTile,
  type ColumnDef,
} from '@core/ui/blocks';
import { useMonitoring } from '../../context/monitoring-context';
import { MESSAGING_OPS_KEYS, messagingOpsApi } from '../../services/messaging-ops.api';
import type {
  DomainEventCatalogRowDto,
  DomainEventHandlerRowDto,
  DomainEventRecentDispatchDto,
} from '../../types/messaging-ops.types';
import { sortDomainHandlers } from './messaging-format';

export const MessagingDomainEventsTab: React.FC = () => {
  const { t } = useLocale();
  const f = useFormat();
  const { navigate } = useMonitoring();
  const [catalogSearch, setCatalogSearch] = useState('');

  const domainEventsQuery = useLiveQuery(
    MESSAGING_OPS_KEYS.domainEvents,
    messagingOpsApi.getDomainEvents,
  );

  const data = domainEventsQuery.data;

  const sortedHandlers = useMemo(
    () => (data ? sortDomainHandlers(data.handlers) : []),
    [data],
  );

  const filteredCatalog = useMemo(() => {
    if (!data) return [];
    const q = catalogSearch.trim().toLowerCase();
    if (!q) return data.catalog;
    return data.catalog.filter(
      (item) =>
        item.type.toLowerCase().includes(q) ||
        item.dotName.toLowerCase().includes(q) ||
        item.module.toLowerCase().includes(q) ||
        item.moduleDisplayName.toLowerCase().includes(q),
    );
  }, [data, catalogSearch]);

  const handlerColumns = useMemo<ColumnDef<DomainEventHandlerRowDto, unknown>[]>(
    () => [
      {
        id: 'idModule',
        header: t('mon.messaging.domainEventsTab.handlerCols.idModule'),
        accessorFn: (row) => row.id,
        cell: ({ row }) => (
          <div className="min-w-0">
            <div className="truncate font-mono text-xs font-semibold text-fg">
              {row.original.id}
            </div>
            <div className="truncate font-mono text-2xs text-muted">{row.original.module}</div>
          </div>
        ),
      },
      {
        id: 'pattern',
        header: t('mon.messaging.domainEventsTab.handlerCols.pattern'),
        accessorFn: (row) => row.eventPattern,
        cell: ({ row }) => (
          <span className="font-mono text-xs text-fg">{row.original.eventPattern}</span>
        ),
      },
      {
        id: 'criticality',
        header: t('mon.messaging.domainEventsTab.handlerCols.criticality'),
        accessorFn: (row) => row.criticality,
        cell: ({ row }) => (
          <Badge
            tone={row.original.criticality === 'required' ? 'warn' : 'unknown'}
            size="xs"
          >
            {t(`mon.messaging.domainEventsTab.criticality.${row.original.criticality}`)}
          </Badge>
        ),
      },
      {
        id: 'counts',
        header: t('mon.messaging.domainEventsTab.handlerCols.counts'),
        accessorFn: (row) => row.invokedCount,
        cell: ({ row }) => (
          <div className="flex items-center gap-1.5 font-mono text-xs tabular-nums">
            <span>{`${f.number(row.original.invokedCount)} / ${f.number(row.original.succeededCount)}`}</span>
            {row.original.failedCount > 0 && (
              <Badge tone="crit" size="xs">
                {f.number(row.original.failedCount)}
              </Badge>
            )}
          </div>
        ),
      },
      {
        id: 'lastError',
        header: t('mon.messaging.domainEventsTab.handlerCols.lastError'),
        accessorFn: (row) => row.lastErrorMessage ?? '',
        cell: ({ row }) => (
          <span
            className="block max-w-60 truncate font-mono text-xs text-crit-fg"
            title={row.original.lastErrorMessage ?? undefined}
          >
            {row.original.lastErrorMessage ?? NO_VALUE}
          </span>
        ),
      },
      {
        id: 'lastInvoked',
        header: t('mon.messaging.domainEventsTab.handlerCols.lastInvoked'),
        accessorFn: (row) => row.lastInvokedAt ?? '',
        cell: ({ row }) => <RelativeTime value={row.original.lastInvokedAt} className="text-xs" />,
      },
    ],
    [t, f],
  );

  const dispatchColumns = useMemo<ColumnDef<DomainEventRecentDispatchDto, unknown>[]>(
    () => [
      {
        id: 'event',
        header: t('mon.messaging.domainEventsTab.dispatchCols.event'),
        accessorFn: (row) => row.type,
        cell: ({ row }) => (
          <div className="min-w-0">
            <div className="truncate font-mono text-xs font-semibold text-fg">
              {row.original.type}
            </div>
            <div className="truncate font-mono text-2xs text-muted">{row.original.dotName}</div>
          </div>
        ),
      },
      {
        id: 'source',
        header: t('mon.messaging.domainEventsTab.dispatchCols.source'),
        accessorFn: (row) => row.sourceModule,
        cell: ({ row }) => (
          <Badge tone="unknown" size="xs" className="font-mono">
            {row.original.sourceModule}
          </Badge>
        ),
      },
      {
        id: 'handlers',
        header: t('mon.messaging.domainEventsTab.dispatchCols.handlers'),
        accessorFn: (row) => row.matchedHandlers,
        cell: ({ row }) => (
          <span className="font-mono text-xs tabular-nums">
            {`${row.original.matchedHandlers} / ${row.original.succeededCount}`}
          </span>
        ),
      },
      {
        id: 'failures',
        header: t('mon.messaging.domainEventsTab.dispatchCols.failures'),
        accessorFn: (row) => row.failedRequiredCount + row.failedOptionalCount,
        cell: ({ row }) => (
          <div className="flex items-center gap-1.5 font-mono text-xs tabular-nums">
            <Badge tone={row.original.failedRequiredCount > 0 ? 'crit' : 'ok'} size="xs">
              {row.original.failedRequiredCount}
            </Badge>
            <Badge tone={row.original.failedOptionalCount > 0 ? 'warn' : 'unknown'} size="xs">
              {row.original.failedOptionalCount}
            </Badge>
          </div>
        ),
      },
      {
        id: 'trace',
        header: t('mon.messaging.domainEventsTab.dispatchCols.trace'),
        enableSorting: false,
        cell: ({ row }) => {
          const item = row.original;
          return (
            <div className="flex items-center gap-1.5">
              {item.requestId && (
                <Button
                  size="xs"
                  variant="ghost"
                  onClick={() => navigate('traces', { requestId: item.requestId })}
                >
                  <GitBranch className="size-3" />
                  <span>{t('mon.messaging.domainEventsTab.openTraceBtn')}</span>
                </Button>
              )}
              {item.correlationId && (
                <Button
                  size="xs"
                  variant="ghost"
                  onClick={() => navigate('logs', { correlationId: item.correlationId })}
                >
                  <span>{t('mon.messaging.domainEventsTab.openLogsBtn')}</span>
                </Button>
              )}
              {!item.requestId && !item.correlationId && (
                <span className="text-2xs text-muted">{NO_VALUE}</span>
              )}
            </div>
          );
        },
      },
      {
        id: 'occurredAt',
        header: t('mon.messaging.domainEventsTab.dispatchCols.occurredAt'),
        accessorFn: (row) => row.occurredAt,
        cell: ({ row }) => <RelativeTime value={row.original.occurredAt} className="text-xs" />,
      },
    ],
    [t, navigate],
  );

  const catalogColumns = useMemo<ColumnDef<DomainEventCatalogRowDto, unknown>[]>(
    () => [
      {
        id: 'type',
        header: t('mon.messaging.domainEventsTab.catalogCols.type'),
        accessorFn: (row) => row.type,
        cell: ({ row }) => (
          <span className="font-mono text-xs font-semibold text-fg">{row.original.type}</span>
        ),
      },
      {
        id: 'dotName',
        header: t('mon.messaging.domainEventsTab.catalogCols.dotName'),
        accessorFn: (row) => row.dotName,
        cell: ({ row }) => (
          <span className="font-mono text-xs text-muted">{row.original.dotName}</span>
        ),
      },
      {
        id: 'module',
        header: t('mon.messaging.domainEventsTab.catalogCols.module'),
        accessorFn: (row) => row.module,
        cell: ({ row }) => (
          <div className="text-xs">
            <span className="font-medium text-fg">{row.original.moduleDisplayName}</span>
            <span className="ml-1.5 font-mono text-2xs text-muted">{row.original.module}</span>
          </div>
        ),
      },
      {
        id: 'handlers',
        header: t('mon.messaging.domainEventsTab.catalogCols.handlers'),
        accessorFn: (row) => row.subscribedHandlers,
        cell: ({ row }) => (
          <Badge tone={row.original.subscribedHandlers > 0 ? 'ok' : 'unknown'} size="xs">
            {f.number(row.original.subscribedHandlers)}
          </Badge>
        ),
      },
    ],
    [t, f],
  );

  if (domainEventsQuery.isPending && !data) {
    return <PanelState status="loading" skeleton="rows" />;
  }

  if (domainEventsQuery.error && !data) {
    return (
      <PanelState
        status="error"
        error={domainEventsQuery.error}
        onRetry={() => void domainEventsQuery.refetch()}
      />
    );
  }

  if (!data) return null;

  const reqFailTone = data.stats.totalRequiredFailures > 0 ? 'crit' : 'ok';

  return (
    <div className="flex flex-col gap-4">
      <StatGrid columns={4}>
        <StatTile
          icon={<BookOpen className="size-4" />}
          iconTone="info"
          label={t('mon.messaging.domainEventsTab.kpi.catalog')}
          value={f.number(data.stats.catalogCount)}
        />
        <StatTile
          icon={<Layers className="size-4" />}
          iconTone="info"
          label={t('mon.messaging.domainEventsTab.kpi.handlers')}
          value={f.number(data.stats.handlerCount)}
        />
        <StatTile
          icon={<Zap className="size-4" />}
          iconTone="ok"
          label={t('mon.messaging.domainEventsTab.kpi.published')}
          value={f.number(data.stats.totalPublished)}
          sub={t('mon.messaging.domainEventsTab.kpi.invocationsSub', {
            count: f.compact(data.stats.totalHandlerInvocations),
          })}
        />
        <StatTile
          icon={<AlertOctagon className="size-4" />}
          iconTone={reqFailTone}
          tone={reqFailTone}
          label={t('mon.messaging.domainEventsTab.kpi.requiredFailures')}
          value={f.number(data.stats.totalRequiredFailures)}
          sub={t('mon.messaging.domainEventsTab.kpi.optionalSub', {
            count: f.number(data.stats.totalOptionalFailures),
          })}
        />
      </StatGrid>

      {/* Policy Strip */}
      <Panel
        title={t('mon.messaging.domainEventsTab.policyTitle')}
        icon={<ShieldCheck className="size-4" />}
      >
        <div className="flex flex-wrap items-center gap-2">
          <Badge tone="info" size="xs">
            {t('mon.messaging.domainEventsTab.policyCanonical', {
              format: data.policy.canonicalFormat,
              alias: data.policy.aliasFormat,
            })}
          </Badge>
          <Badge tone="unknown" size="xs" className="font-mono">
            {t('mon.messaging.domainEventsTab.policyMaxBytes', {
              bytes: f.bytes(data.policy.maxPayloadBytes),
            })}
          </Badge>
          <Badge tone="unknown" size="xs" className="font-mono">
            {t('mon.messaging.domainEventsTab.policyMaxDepth', {
              depth: data.policy.maxPayloadDepth,
            })}
          </Badge>
          <Badge tone="ok" size="xs">
            {t('mon.messaging.domainEventsTab.policyBlocked')}
          </Badge>
        </div>
      </Panel>

      {/* Registered Handlers */}
      <Panel
        title={t('mon.messaging.domainEventsTab.handlersTitle', {
          count: sortedHandlers.length,
        })}
        hint={t('mon.messaging.domainEventsTab.handlersHint')}
        icon={<Activity className="size-4" />}
        flush
      >
        <DataTable
          data={sortedHandlers}
          columns={handlerColumns}
          getRowId={(r) => r.id}
          rowTone={(r) =>
            r.failedCount > 0
              ? r.criticality === 'required'
                ? 'crit'
                : 'warn'
              : undefined
          }
          emptyMessage={t('mon.messaging.domainEventsTab.handlersEmpty')}
          maxHeight={380}
          virtual={sortedHandlers.length > 40}
        />
      </Panel>

      {/* Recent Dispatches */}
      <Panel
        title={t('mon.messaging.domainEventsTab.dispatchesTitle', {
          count: data.recentDispatches.length,
        })}
        hint={t('mon.messaging.domainEventsTab.dispatchesHint')}
        icon={<Zap className="size-4" />}
        flush
      >
        <DataTable
          data={data.recentDispatches}
          columns={dispatchColumns}
          getRowId={(r) => r.id}
          rowTone={(r) =>
            r.failedRequiredCount > 0
              ? 'crit'
              : r.failedOptionalCount > 0
                ? 'warn'
                : undefined
          }
          emptyMessage={t('mon.messaging.domainEventsTab.dispatchesEmpty')}
          maxHeight={360}
          virtual={data.recentDispatches.length > 40}
        />
      </Panel>

      {/* Event Catalog */}
      <Panel
        title={t('mon.messaging.domainEventsTab.catalogTitle', {
          count: filteredCatalog.length,
        })}
        icon={<BookOpen className="size-4" />}
        flush
      >
        <div className="border-b border-border/60 px-4 py-3">
          <FilterBar>
            <SearchInput
              value={catalogSearch}
              onChange={setCatalogSearch}
              placeholder={t('mon.messaging.domainEventsTab.catalogSearchPlaceholder')}
              className="w-full sm:w-72"
            />
          </FilterBar>
        </div>

        <DataTable
          data={filteredCatalog}
          columns={catalogColumns}
          getRowId={(r) => `${r.module}-${r.dotName}`}
          emptyMessage={t('mon.messaging.domainEventsTab.catalogEmpty')}
          maxHeight={420}
          virtual={filteredCatalog.length > 40}
        />
      </Panel>
    </div>
  );
};

import React, { useMemo, useState } from 'react';
import { AlertTriangle, FileText, Network, ShieldAlert } from 'lucide-react';
import { useLiveQuery } from '@core/data';
import { useFormat } from '@core/hooks/useFormat';
import { useLocale } from '@core/i18n/index';
import { cn } from '@core/lib/cn';
import { NO_VALUE } from '@core/lib/format';
import { Badge, Button } from '@core/ui/primitives';
import {
  AvailableView,
  DataTable,
  Panel,
  PanelState,
  RelativeTime,
  type ColumnDef,
} from '@core/ui/blocks';
import { CACHE_OPS_KEYS, cacheOpsApi } from '../../services/cache-ops.api';
import type {
  CacheClientDto,
  CacheErrorKind,
  CacheErrorRecordDto,
} from '../../types/cache-ops.types';

type ClientFilter = 'all' | 'cache' | 'bull' | 'blocked';

interface CacheClientsTabProps {
  range: string;
  active: boolean;
  driver?: string;
  onOpenAudit: () => void;
  onOpenLogs: (correlationId?: string | null) => void;
}

export const CacheClientsTab: React.FC<CacheClientsTabProps> = ({
  range,
  active,
  driver,
  onOpenAudit,
  onOpenLogs,
}) => {
  const { t } = useLocale();
  const f = useFormat();

  const [clientFilter, setClientFilter] = useState<ClientFilter>('all');
  const [errorKind, setErrorKind] = useState<'ALL' | CacheErrorKind>('ALL');

  const clientsQuery = useLiveQuery(
    CACHE_OPS_KEYS.clients,
    cacheOpsApi.getClients,
    { tier: 'live', enabled: active },
  );

  const errorsQuery = useLiveQuery(
    CACHE_OPS_KEYS.errors(range),
    () => cacheOpsApi.getErrors(range),
    { tier: 'live', enabled: active },
  );

  const clientColumns = useMemo<ColumnDef<CacheClientDto>[]>(
    () => [
      {
        id: 'client',
        header: t('mon.cache.clients.colClient'),
        accessorFn: (r) => r.runtime ?? r.name,
        cell: ({ row }) => {
          const c = row.original;
          return (
            <div className="min-w-0">
              <div className="font-mono text-xs font-semibold text-fg">
                {c.runtime ?? (c.name || c.id)}
              </div>
              {c.name && <div className="truncate font-mono text-2xs text-muted">{c.name}</div>}
            </div>
          );
        },
      },
      {
        id: 'role',
        header: t('mon.cache.clients.colRole'),
        meta: { width: '165px' },
        cell: ({ row }) => {
          const c = row.original;
          return (
            <div className="flex flex-wrap items-center gap-1">
              <Badge tone={c.bull ? 'info' : 'ok'} size="xs">
                {t(c.bull ? 'mon.cache.clients.badgeBull' : 'mon.cache.clients.badgeCache')}
              </Badge>
              {c.blocked && (
                <Badge tone="crit" size="xs">
                  {t('mon.cache.clients.badgeBlocked')}
                </Badge>
              )}
            </div>
          );
        },
      },
      {
        id: 'addr',
        header: t('mon.cache.clients.colAddr'),
        accessorFn: (r) => r.addr ?? '',
        meta: { width: '150px', mono: true },
        cell: ({ row }) => row.original.addr ?? NO_VALUE,
      },
      {
        id: 'idle',
        header: t('mon.cache.clients.colIdle'),
        accessorFn: (r) => r.idleSec ?? -1,
        meta: { align: 'right', mono: true, width: '92px' },
        cell: ({ row }) =>
          row.original.idleSec !== null ? f.uptime(row.original.idleSec) : NO_VALUE,
      },
      {
        id: 'command',
        header: t('mon.cache.clients.colCommand'),
        accessorFn: (r) => r.command ?? '',
        meta: { width: '125px', mono: true },
        cell: ({ row }) => row.original.command ?? NO_VALUE,
      },
    ],
    [t, f],
  );

  const errorColumns = useMemo<ColumnDef<CacheErrorRecordDto>[]>(
    () => [
      {
        id: 'at',
        header: t('mon.cache.clients.colTime'),
        accessorKey: 'at',
        meta: { width: '125px' },
        cell: ({ row }) => <RelativeTime value={row.original.at} className="text-xs text-fg-2" />,
      },
      {
        id: 'kind',
        header: t('mon.cache.clients.colKind'),
        accessorKey: 'kind',
        meta: { width: '125px' },
        cell: ({ row }) => (
          <Badge tone={row.original.kind === 'oom' ? 'crit' : 'warn'} size="xs" className="font-mono">
            {row.original.kind}
          </Badge>
        ),
      },
      {
        id: 'op',
        header: t('mon.cache.clients.colOp'),
        meta: { width: '190px', mono: true },
        cell: ({ row }) => `${row.original.operation} · ${row.original.namespace}`,
      },
      {
        id: 'message',
        header: t('mon.cache.clients.colMessage'),
        accessorKey: 'message',
        meta: { truncate: true },
      },
      {
        id: 'actions',
        header: t('mon.cache.clients.colActions'),
        meta: { align: 'right', width: '110px' },
        cell: ({ row }) =>
          row.original.correlationId ? (
            <Button
              size="xs"
              variant="ghost"
              onClick={() => onOpenLogs(row.original.correlationId)}
            >
              <FileText className="size-3.5" />
              <span>{t('mon.cache.common.openLogs')}</span>
            </Button>
          ) : null,
      },
    ],
    [t, onOpenLogs],
  );

  const filterClients = (list: CacheClientDto[]) => {
    switch (clientFilter) {
      case 'cache':
        return list.filter((c) => !c.bull);
      case 'bull':
        return list.filter((c) => c.bull);
      case 'blocked':
        return list.filter((c) => c.blocked);
      default:
        return list;
    }
  };

  const serverStats =
    clientsQuery.data?.server.available ? clientsQuery.data.server.data : null;
  const counts = errorsQuery.data?.counts;
  const errorItems = errorsQuery.data?.items ?? [];
  const filteredErrors =
    errorKind === 'ALL' ? errorItems : errorItems.filter((e) => e.kind === errorKind);
  const countEntries = counts
    ? (Object.entries(counts) as Array<[CacheErrorKind, number]>).filter(([, c]) => c > 0)
    : [];

  return (
    <div className="flex flex-col gap-4">
      {/* 1. Redis Clients */}
      <Panel
        title={t('mon.cache.clients.title')}
        icon={<Network className="size-4" />}
        hint={t('mon.cache.clients.hint')}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {serverStats && (
              <Badge tone="unknown" size="xs" className="tabular-nums">
                {t('mon.cache.clients.serverSummary', {
                  connected: f.compact(serverStats.connectedClients),
                  max: f.compact(serverStats.maxClients),
                  blocked: f.compact(serverStats.blockedClients ?? 0),
                  rejected: f.compact(serverStats.rejectedConnections ?? 0),
                })}
              </Badge>
            )}
            <Button size="xs" variant="secondary" onClick={onOpenAudit}>
              <ShieldAlert className="size-3.5" />
              <span>{t('mon.cache.common.openAudit')}</span>
            </Button>
          </div>
        }
      >
        <div className="mb-3 flex flex-wrap items-center gap-1.5">
          {(
            [
              { id: 'all', label: t('mon.cache.clients.filterAll') },
              { id: 'cache', label: t('mon.cache.clients.filterCache') },
              { id: 'bull', label: t('mon.cache.clients.filterBull') },
              { id: 'blocked', label: t('mon.cache.clients.filterBlocked') },
            ] as const
          ).map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => setClientFilter(opt.id)}
              className={cn(
                'rounded-lg border px-2.5 py-1 text-xs font-medium transition-colors',
                clientFilter === opt.id
                  ? 'border-primary bg-primary text-primary-fg'
                  : 'border-border bg-panel-2 text-muted hover:text-fg',
              )}
            >
              {opt.label}
            </button>
          ))}
        </div>

        <AvailableView
          source={clientsQuery.data?.clients}
          product={driver}
          onRetry={() => void clientsQuery.refetch()}
        >
          {(clients) => (
            <DataTable
              data={filterClients(clients)}
              columns={clientColumns}
              getRowId={(r) => r.id}
              rowTone={(r) => (r.blocked ? 'crit' : undefined)}
              maxHeight={360}
              virtual={clients.length > 40}
              emptyMessage={t('mon.cache.clients.empty')}
            />
          )}
        </AvailableView>
      </Panel>

      {/* 2. Recent Errors */}
      <Panel
        title={t('mon.cache.clients.errorsTitle')}
        icon={<AlertTriangle className="size-4 text-crit-fg" />}
        hint={t('mon.cache.clients.errorsHint')}
        actions={
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => setErrorKind('ALL')}
              className={cn(
                'rounded-lg border px-2.5 py-1 text-xs font-medium transition-colors',
                errorKind === 'ALL'
                  ? 'border-primary bg-primary text-primary-fg'
                  : 'border-border bg-panel-2 text-muted hover:text-fg',
              )}
            >
              {t('mon.cache.common.all')}
            </button>
            {countEntries.map(([k, count]) => (
              <button
                key={k}
                type="button"
                onClick={() => setErrorKind(k)}
                className={cn(
                  'rounded-lg border px-2.5 py-1 font-mono text-xs font-medium transition-colors',
                  errorKind === k
                    ? 'border-primary bg-primary text-primary-fg'
                    : 'border-border bg-panel-2 text-muted hover:text-fg',
                )}
              >
                {`${k} (${count})`}
              </button>
            ))}
          </div>
        }
      >
        {errorsQuery.isPending && !errorsQuery.data ? (
          <PanelState status="loading" skeleton="rows" />
        ) : errorsQuery.error && !errorsQuery.data ? (
          <PanelState
            status="error"
            error={errorsQuery.error}
            onRetry={() => void errorsQuery.refetch()}
          />
        ) : (
          <DataTable
            data={filteredErrors}
            columns={errorColumns}
            getRowId={(r) => `${r.at}-${r.kind}-${r.namespace}`}
            maxHeight={360}
            emptyMessage={t('mon.cache.clients.errorsEmpty')}
          />
        )}
      </Panel>
    </div>
  );
};

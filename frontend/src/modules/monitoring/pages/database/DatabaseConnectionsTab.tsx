import React, { useDeferredValue, useMemo, useState } from 'react';
import { CheckCircle2, Cpu, GitFork, Lock, Network, XCircle } from 'lucide-react';
import { useAppMutation, useLiveQuery } from '@core/data';
import { useFormat } from '@core/hooks/useFormat';
import { useLocale } from '@core/i18n/index';
import { NO_VALUE } from '@core/lib/format';
import { toneOf } from '@core/theme';
import { Badge, Button } from '@core/ui/primitives';
import {
  AvailableView,
  ConfirmDialog,
  DataTable,
  Panel,
  SearchInput,
  StatusDot,
  type ColumnDef,
} from '@core/ui/blocks';
import { DATABASE_OPS_KEYS, databaseOpsApi } from '../../services/database-ops.api';
import type { BlockingNodeDto, DbSession, DbTransaction } from '../../types/database-ops.types';

interface DatabaseConnectionsTabProps {
  active: boolean;
  driver?: string;
  onSelectSession: (sessionId: string) => void;
}

const BlockingTreeNode: React.FC<{ node: BlockingNodeDto; depth: number }> = ({
  node,
  depth,
}) => {
  const { t } = useLocale();
  const f = useFormat();

  return (
    <div className={depth > 0 ? 'ml-5 border-l border-border pl-3 pt-2' : 'pt-1'}>
      <div className="rounded-xl border border-border border-l-[3px] border-l-warn bg-panel-2 p-2.5 text-xs">
        <div className="flex flex-wrap items-center gap-2">
          <Badge tone={depth === 0 ? 'crit' : 'warn'} size="xs" className="font-mono">
            {`#${node.session}`}
          </Badge>
          {node.runtime && (
            <Badge tone="unknown" size="xs" className="font-mono">
              {node.runtime}
            </Badge>
          )}
          {node.object && (
            <span className="font-mono text-2xs text-fg-2">{node.object}</span>
          )}
          {node.lockMode && (
            <Badge tone="info" size="xs" className="font-mono">
              {node.lockMode}
            </Badge>
          )}
          {node.waitMs !== null && (
            <span className="ml-auto font-mono text-2xs font-semibold tabular-nums text-crit-fg">
              {t('mon.database.connections.waitMsLabel', { ms: f.duration(node.waitMs) })}
            </span>
          )}
        </div>
        {node.query && (
          <div className="mt-1 truncate font-mono text-2xs text-muted" title={node.query}>
            {node.query}
          </div>
        )}
      </div>

      {node.children.length > 0 && (
        <div className="flex flex-col">
          {node.children.map((child) => (
            <BlockingTreeNode key={child.session} node={child} depth={depth + 1} />
          ))}
        </div>
      )}
    </div>
  );
};

export const DatabaseConnectionsTab: React.FC<DatabaseConnectionsTabProps> = ({
  active,
  driver,
  onSelectSession,
}) => {
  const { t } = useLocale();
  const f = useFormat();

  const [search, setSearch] = useState('');
  const [terminateId, setTerminateId] = useState<string | null>(null);
  const deferredSearch = useDeferredValue(search);

  const connQuery = useLiveQuery(
    DATABASE_OPS_KEYS.connections,
    databaseOpsApi.getConnections,
    { tier: 'live', enabled: active },
  );

  const txQuery = useLiveQuery(
    DATABASE_OPS_KEYS.transactions,
    databaseOpsApi.getTransactions,
    { tier: 'live', enabled: active },
  );

  const terminateMut = useAppMutation({
    mutationFn: (sessionId: string) => databaseOpsApi.terminateConnection(sessionId),
    invalidate: [DATABASE_OPS_KEYS.connections, DATABASE_OPS_KEYS.liveQueries, DATABASE_OPS_KEYS.all],
    success: (_d, id) => t('mon.database.connections.terminateSuccess', { id }),
    error: t('mon.database.connections.terminateError'),
    onSuccess: () => setTerminateId(null),
  });

  const actionsEnabled = connQuery.data?.actionsEnabled ?? false;

  const sessionColumns = useMemo<ColumnDef<DbSession>[]>(
    () => [
      {
        id: 'id',
        header: t('mon.database.queries.colSession'),
        accessorKey: 'id',
        meta: { width: '105px', mono: true },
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
        id: 'client',
        header: t('mon.database.connections.colClient'),
        accessorFn: (r) => r.runtime ?? r.program ?? r.client ?? '',
        meta: { width: '165px' },
        cell: ({ row }) => {
          const s = row.original;
          return (
            <div className="min-w-0">
              <div className="truncate font-mono text-xs font-medium text-fg">
                {s.runtime ?? s.program ?? s.user ?? NO_VALUE}
              </div>
              {s.client && (
                <div className="truncate font-mono text-2xs text-muted">{s.client}</div>
              )}
            </div>
          );
        },
      },
      {
        id: 'state',
        header: t('mon.database.queries.colState'),
        accessorKey: 'state',
        meta: { width: '125px' },
        cell: ({ row }) => {
          const st = row.original.state;
          const sTone = st === 'blocked' ? 'crit' : st === 'active' ? 'info' : toneOf(st);
          return (
            <Badge tone={sTone} size="xs">
              <StatusDot tone={sTone} size="xs" />
              <span>{t(`mon.database.status.${st}`)}</span>
            </Badge>
          );
        },
      },
      {
        id: 'txAge',
        header: t('mon.database.connections.colTxAge'),
        accessorFn: (r) => r.transactionSec ?? -1,
        meta: { align: 'right', mono: true, width: '92px' },
        cell: ({ row }) =>
          row.original.transactionSec !== null
            ? f.uptime(row.original.transactionSec)
            : NO_VALUE,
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
        meta: { align: 'right', width: '115px' },
        cell: ({ row }) => {
          const s = row.original;
          if (!actionsEnabled || s.isSelf) return null;
          return (
            <div onClick={(e) => e.stopPropagation()}>
              <Button
                size="xs"
                variant="destructive-outline"
                onClick={() => setTerminateId(s.id)}
              >
                <XCircle className="size-3.5" />
                <span>{t('mon.database.connections.terminateBtn')}</span>
              </Button>
            </div>
          );
        },
      },
    ],
    [t, f, actionsEnabled],
  );

  const txLongSec = txQuery.data?.longTransactionSec ?? 30;
  const txColumns = useMemo<ColumnDef<DbTransaction>[]>(
    () => [
      {
        id: 'id',
        header: t('mon.database.connections.colTxId'),
        accessorKey: 'id',
        meta: { width: '110px', mono: true },
      },
      {
        id: 'runtime',
        header: t('mon.database.queries.colRuntime'),
        accessorFn: (r) => r.runtime ?? '',
        meta: { width: '100px', mono: true },
        cell: ({ row }) => row.original.runtime ?? NO_VALUE,
      },
      {
        id: 'age',
        header: t('mon.database.connections.colTxAge'),
        accessorKey: 'ageSec',
        meta: { align: 'right', mono: true, width: '92px' },
        cell: ({ row }) => (
          <span className={row.original.ageSec >= txLongSec ? 'font-semibold text-warn-fg' : undefined}>
            {f.uptime(row.original.ageSec)}
          </span>
        ),
      },
      {
        id: 'locks',
        header: t('mon.database.connections.colLocksHeld'),
        accessorFn: (r) => r.locksHeld ?? -1,
        meta: { align: 'right', mono: true, width: '80px' },
        cell: ({ row }) => f.compact(row.original.locksHeld),
      },
      {
        id: 'query',
        header: t('mon.database.queries.colSql'),
        accessorFn: (r) => r.query ?? '',
        meta: { truncate: true },
        cell: ({ row }) => (
          <span className="block truncate font-mono text-xs text-fg-2" title={row.original.query ?? ''}>
            {row.original.query ?? NO_VALUE}
          </span>
        ),
      },
    ],
    [t, f, txLongSec],
  );

  const filterSessions = (list: DbSession[]) => {
    const q = deferredSearch.trim().toLowerCase();
    if (!q) return list;
    return list.filter(
      (s) =>
        s.id.toLowerCase().includes(q) ||
        (s.runtime?.toLowerCase().includes(q) ?? false) ||
        (s.user?.toLowerCase().includes(q) ?? false) ||
        (s.query?.toLowerCase().includes(q) ?? false),
    );
  };

  const chains = txQuery.data?.blockingChains ?? [];
  const deadlocks = txQuery.data?.deadlocks;

  return (
    <div className="flex flex-col gap-4">
      {/* 1. Pool Breakdown by Runtime */}
      {connQuery.data && connQuery.data.byRuntime.length > 0 && (
        <Panel
          title={t('mon.database.connections.poolBreakdownTitle')}
          icon={<Cpu className="size-4" />}
          hint={t('mon.database.connections.poolBreakdownHint')}
        >
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
            {connQuery.data.byRuntime.map((item) => (
              <div
                key={item.runtime}
                className="flex items-center justify-between gap-2 rounded-xl border border-border bg-panel-2/70 px-3 py-2 text-xs"
              >
                <span className="font-mono font-semibold text-fg">{item.runtime}</span>
                <span className="font-mono text-2xs tabular-nums text-fg-2">
                  {t('mon.database.connections.activeCount', {
                    active: item.active,
                    total: item.count,
                  })}
                </span>
              </div>
            ))}
          </div>
        </Panel>
      )}

      {/* 2. Active Sessions */}
      <Panel
        title={t('mon.database.connections.sessionsTitle')}
        icon={<Network className="size-4" />}
        hint={t('mon.database.connections.sessionsHint')}
        actions={
          <SearchInput
            value={search}
            onChange={setSearch}
            placeholder={t('mon.database.connections.searchPlaceholder')}
            className="w-64"
          />
        }
      >
        <AvailableView
          source={connQuery.data?.sessions}
          product={driver}
          onRetry={() => void connQuery.refetch()}
        >
          {(sessions) => (
            <DataTable
              data={filterSessions(sessions)}
              columns={sessionColumns}
              getRowId={(r) => r.id}
              onRowClick={(r) => onSelectSession(r.id)}
              rowTone={(r) => (r.state === 'blocked' ? 'crit' : undefined)}
              maxHeight={400}
              virtual={sessions.length > 40}
              emptyMessage={t('mon.database.connections.sessionsEmpty')}
            />
          )}
        </AvailableView>
      </Panel>

      {/* 3. Blocking Tree & Long Transactions */}
      <div className="grid grid-cols-1 items-start gap-4 xl:grid-cols-12">
        <Panel
          title={t('mon.database.connections.blockingTitle')}
          icon={<GitFork className="size-4" />}
          hint={t('mon.database.connections.blockingHint')}
          className="xl:col-span-5"
          actions={
            <Badge tone={chains.length > 0 ? 'crit' : 'ok'} size="xs" className="tabular-nums">
              {chains.length}
            </Badge>
          }
        >
          {chains.length === 0 ? (
            <div className="flex flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-border bg-panel-2/60 px-4 py-7 text-center">
              <CheckCircle2 className="size-6 text-ok-fg" />
              <p className="text-xs text-muted">{t('mon.database.connections.blockingEmpty')}</p>
            </div>
          ) : (
            <div className="flex flex-col gap-2">
              {chains.map((root) => (
                <BlockingTreeNode key={root.session} node={root} depth={0} />
              ))}
            </div>
          )}
        </Panel>

        <Panel
          title={t('mon.database.connections.txTitle', { sec: txLongSec })}
          icon={<Lock className="size-4" />}
          hint={t('mon.database.connections.txHint')}
          className="xl:col-span-7"
          actions={
            deadlocks && (
              <Badge tone={deadlocks.last24h > 0 ? 'warn' : 'unknown'} size="xs">
                {t('mon.database.connections.deadlocksBanner', {
                  today: deadlocks.today,
                  last24h: deadlocks.last24h,
                })}
              </Badge>
            )
          }
        >
          <AvailableView
            source={txQuery.data?.transactions}
            product={driver}
            onRetry={() => void txQuery.refetch()}
          >
            {(txs) => (
              <DataTable
                data={txs}
                columns={txColumns}
                getRowId={(r) => r.id}
                rowTone={(r) => (r.ageSec >= txLongSec ? 'warn' : undefined)}
                emptyMessage={t('mon.database.connections.txEmpty')}
              />
            )}
          </AvailableView>
        </Panel>
      </div>

      {/* Terminate Confirm Dialog */}
      <ConfirmDialog
        open={Boolean(terminateId)}
        onOpenChange={(o) => {
          if (!o) setTerminateId(null);
        }}
        tone="danger"
        typeToConfirm="TERMINATE"
        title={t('mon.database.confirm.terminateTitle', { id: terminateId ?? '' })}
        description={t('mon.database.confirm.terminateDesc')}
        impact={[t('mon.database.confirm.terminateImpact')]}
        confirmLabel={t('mon.database.confirm.terminateLabel')}
        loading={terminateMut.isPending}
        onConfirm={() => {
          if (terminateId) terminateMut.mutate(terminateId);
        }}
      />
    </div>
  );
};

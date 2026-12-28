import React, { useDeferredValue, useMemo, useState } from 'react';
import { Flame, FolderTree, HardDrive, Trash2 } from 'lucide-react';
import { useAppMutation, useLiveQuery } from '@core/data';
import { useFormat } from '@core/hooks/useFormat';
import { useLocale } from '@core/i18n/index';
import { NO_VALUE } from '@core/lib/format';
import { Badge, Button } from '@core/ui/primitives';
import {
  ConfirmDialog,
  DataTable,
  Panel,
  PanelState,
  SearchInput,
  type ColumnDef,
} from '@core/ui/blocks';
import { CACHE_OPS_KEYS, cacheOpsApi } from '../../services/cache-ops.api';
import type { HotKeyDto, LargeKeyDto, NamespaceRowDto } from '../../types/cache-ops.types';

interface CacheNamespacesTabProps {
  active: boolean;
  actionsEnabled: boolean;
  onSelectNamespace: (name: string) => void;
  onSelectKey: (key: string) => void;
}

export const CacheNamespacesTab: React.FC<CacheNamespacesTabProps> = ({
  active,
  actionsEnabled,
  onSelectNamespace,
  onSelectKey,
}) => {
  const { t } = useLocale();
  const f = useFormat();

  const [search, setSearch] = useState('');
  const [clearingNs, setClearingNs] = useState<NamespaceRowDto | null>(null);
  const deferredSearch = useDeferredValue(search);

  const nsQuery = useLiveQuery(
    CACHE_OPS_KEYS.namespaces,
    cacheOpsApi.getNamespaces,
    { tier: 'live', enabled: active },
  );

  const memoryQuery = useLiveQuery(
    CACHE_OPS_KEYS.memory,
    cacheOpsApi.getMemory,
    { tier: 'live', enabled: active },
  );

  const clearMut = useAppMutation({
    mutationFn: (name: string) => cacheOpsApi.clearNamespace(name),
    invalidate: [CACHE_OPS_KEYS.all],
    success: (res, name) =>
      t('mon.cache.namespaces.clearSuccess', { count: res.deleted, name }),
    error: t('mon.cache.namespaces.clearError'),
    onSuccess: () => setClearingNs(null),
  });

  const nsColumns = useMemo<ColumnDef<NamespaceRowDto>[]>(
    () => [
      {
        id: 'name',
        header: t('mon.cache.namespaces.colName'),
        accessorKey: 'name',
        cell: ({ row }) => {
          const ns = row.original;
          return (
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="font-mono text-xs font-semibold text-fg">{ns.name}</span>
              {ns.session && (
                <Badge tone="warn" size="xs">
                  {t('mon.cache.common.sessionBadge')}
                </Badge>
              )}
              {ns.sensitive && (
                <Badge tone="crit" size="xs">
                  {t('mon.cache.common.sensitiveBadge')}
                </Badge>
              )}
            </div>
          );
        },
      },
      {
        id: 'keys',
        header: t('mon.cache.namespaces.colKeys'),
        accessorKey: 'keys',
        meta: { align: 'right', mono: true, width: '96px' },
        cell: ({ row }) => f.compact(row.original.keys),
      },
      {
        id: 'bytes',
        header: t('mon.cache.namespaces.colBytes'),
        accessorKey: 'bytes',
        meta: { align: 'right', mono: true, width: '105px' },
        cell: ({ row }) => (
          <span className="font-semibold text-fg">{f.bytes(row.original.bytes)}</span>
        ),
      },
      {
        id: 'persistent',
        header: t('mon.cache.namespaces.colPersistent'),
        accessorKey: 'persistent',
        meta: { align: 'right', mono: true, width: '96px' },
        cell: ({ row }) => f.compact(row.original.persistent),
      },
      {
        id: 'avgTtl',
        header: t('mon.cache.namespaces.colAvgTtl'),
        accessorFn: (r) => r.avgTtlMs ?? -1,
        meta: { align: 'right', mono: true, width: '96px' },
        cell: ({ row }) =>
          row.original.avgTtlMs !== null ? f.duration(row.original.avgTtlMs) : NO_VALUE,
      },
      {
        id: 'expiringSoon',
        header: t('mon.cache.namespaces.colExpiring'),
        accessorKey: 'expiringSoon',
        meta: { align: 'right', mono: true, width: '96px' },
        cell: ({ row }) => f.compact(row.original.expiringSoon),
      },
      {
        id: 'actions',
        header: t('mon.cache.namespaces.colActions'),
        meta: { align: 'right', width: '98px' },
        cell: ({ row }) =>
          actionsEnabled ? (
            <div onClick={(e) => e.stopPropagation()}>
              <Button
                size="xs"
                variant="destructive-outline"
                onClick={() => setClearingNs(row.original)}
              >
                <Trash2 className="size-3.5" />
                <span>{t('mon.cache.namespaces.clearBtn')}</span>
              </Button>
            </div>
          ) : null,
      },
    ],
    [t, f, actionsEnabled],
  );

  const hotColumns = useMemo<ColumnDef<HotKeyDto>[]>(
    () => [
      {
        id: 'key',
        header: t('mon.cache.namespaces.colKey'),
        accessorKey: 'key',
        meta: { truncate: true },
        cell: ({ row }) => (
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <span className="truncate font-mono text-xs font-medium text-fg" title={row.original.key}>
                {row.original.key}
              </span>
              {row.original.hot && (
                <Badge tone="crit" size="xs">
                  {t('mon.cache.common.hotBadge')}
                </Badge>
              )}
            </div>
            <div className="font-mono text-2xs text-muted">{row.original.namespace}</div>
          </div>
        ),
      },
      {
        id: 'rpm',
        header: t('mon.cache.namespaces.colRpm'),
        accessorKey: 'rpm',
        meta: { align: 'right', mono: true, width: '88px' },
        cell: ({ row }) => (
          <span className={row.original.hot ? 'font-semibold text-crit-fg' : undefined}>
            {f.number(row.original.rpm, 0)}
          </span>
        ),
      },
      {
        id: 'share',
        header: t('mon.cache.namespaces.colShare'),
        accessorKey: 'sharePercent',
        meta: { align: 'right', mono: true, width: '82px' },
        cell: ({ row }) => f.percent(row.original.sharePercent),
      },
    ],
    [t, f],
  );

  const largeColumns = useMemo<ColumnDef<LargeKeyDto>[]>(
    () => [
      {
        id: 'key',
        header: t('mon.cache.namespaces.colKey'),
        accessorKey: 'key',
        meta: { truncate: true },
        cell: ({ row }) => (
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <span className="truncate font-mono text-xs font-medium text-fg" title={row.original.key}>
                {row.original.key}
              </span>
              {row.original.large && (
                <Badge tone="warn" size="xs">
                  {t('mon.cache.common.largeBadge')}
                </Badge>
              )}
            </div>
            <div className="font-mono text-2xs text-muted">{row.original.namespace}</div>
          </div>
        ),
      },
      {
        id: 'type',
        header: t('mon.cache.namespaces.colType'),
        accessorFn: (r) => r.type ?? '',
        meta: { width: '76px', mono: true },
        cell: ({ row }) => row.original.type ?? NO_VALUE,
      },
      {
        id: 'bytes',
        header: t('mon.cache.namespaces.colBytesHeader'),
        accessorKey: 'bytes',
        meta: { align: 'right', mono: true, width: '96px' },
        cell: ({ row }) => (
          <span className={row.original.large ? 'font-semibold text-warn-fg' : undefined}>
            {f.bytes(row.original.bytes)}
          </span>
        ),
      },
    ],
    [t, f],
  );

  const filteredNs = useMemo(() => {
    const list = nsQuery.data?.namespaces ?? [];
    const q = deferredSearch.trim().toLowerCase();
    if (!q) return list;
    return list.filter((n) => n.name.toLowerCase().includes(q));
  }, [nsQuery.data?.namespaces, deferredSearch]);

  const mem = memoryQuery.data;
  const hotKeys = mem?.hotKeys ?? [];
  const largeKeys = mem?.largestKeys ?? [];

  return (
    <div className="flex flex-col gap-4">
      {/* 1. Namespaces Table */}
      <Panel
        title={t('mon.cache.namespaces.tableTitle')}
        icon={<FolderTree className="size-4" />}
        hint={t('mon.cache.namespaces.tableHint')}
        actions={
          <SearchInput
            value={search}
            onChange={setSearch}
            placeholder={t('mon.cache.namespaces.searchPlaceholder')}
            className="w-60"
          />
        }
      >
        {nsQuery.isPending && !nsQuery.data ? (
          <PanelState status="loading" skeleton="rows" />
        ) : nsQuery.error && !nsQuery.data ? (
          <PanelState
            status="error"
            error={nsQuery.error}
            onRetry={() => void nsQuery.refetch()}
          />
        ) : (
          <DataTable
            data={filteredNs}
            columns={nsColumns}
            getRowId={(r) => r.name}
            onRowClick={(r) => onSelectNamespace(r.name)}
            rowTone={(r) => (r.session ? 'warn' : undefined)}
            initialSorting={[{ id: 'bytes', desc: true }]}
            maxHeight={380}
            emptyMessage={t('mon.cache.namespaces.tableEmpty')}
          />
        )}
      </Panel>

      {/* 2. Hot Keys & Large Keys side-by-side */}
      <div className="grid grid-cols-1 items-start gap-4 xl:grid-cols-12">
        <Panel
          title={t('mon.cache.namespaces.hotKeysTitle')}
          icon={<Flame className="size-4 text-crit-fg" />}
          hint={t('mon.cache.namespaces.hotKeysHint', {
            sec: mem?.hotKeyWindowSec ?? 60,
            warn: mem?.hotKeyWarnRpm ?? 500,
          })}
          className="xl:col-span-6"
        >
          {memoryQuery.isPending && !mem ? (
            <PanelState status="loading" skeleton="rows" />
          ) : (
            <DataTable
              data={hotKeys}
              columns={hotColumns}
              getRowId={(r) => r.key}
              onRowClick={(r) => onSelectKey(r.key)}
              rowTone={(r) => (r.hot ? 'crit' : undefined)}
              emptyMessage={t('mon.cache.namespaces.hotKeysEmpty')}
            />
          )}
        </Panel>

        <Panel
          title={t('mon.cache.namespaces.largeKeysTitle')}
          icon={<HardDrive className="size-4 text-warn-fg" />}
          hint={t('mon.cache.namespaces.largeKeysHint', {
            threshold: f.bytes(mem?.largeKeyBytes ?? 102400),
          })}
          className="xl:col-span-6"
        >
          {memoryQuery.isPending && !mem ? (
            <PanelState status="loading" skeleton="rows" />
          ) : (
            <DataTable
              data={largeKeys}
              columns={largeColumns}
              getRowId={(r) => r.key}
              onRowClick={(r) => onSelectKey(r.key)}
              rowTone={(r) => (r.large ? 'warn' : undefined)}
              emptyMessage={t('mon.cache.namespaces.largeKeysEmpty')}
            />
          )}
        </Panel>
      </div>

      {/* Clear Namespace Confirm */}
      <ConfirmDialog
        open={Boolean(clearingNs)}
        onOpenChange={(o) => {
          if (!o) setClearingNs(null);
        }}
        tone="danger"
        typeToConfirm={clearingNs?.name}
        title={t('mon.cache.namespaces.clearTitle', { name: clearingNs?.name ?? '' })}
        description={t('mon.cache.namespaces.clearDesc')}
        impact={
          clearingNs?.session ? [t('mon.cache.namespaces.clearSessionImpact')] : undefined
        }
        confirmLabel={t('mon.cache.namespaces.clearBtn')}
        loading={clearMut.isPending}
        onConfirm={() => {
          if (clearingNs) clearMut.mutate(clearingNs.name);
        }}
      />
    </div>
  );
};

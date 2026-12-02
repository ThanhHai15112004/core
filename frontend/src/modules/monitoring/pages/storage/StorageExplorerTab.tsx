import React, { useEffect, useMemo, useState } from 'react';
import { FolderTree, RefreshCw } from 'lucide-react';
import { useAppMutation, useLiveQuery } from '@core/data';
import { useFormat } from '@core/hooks/useFormat';
import { useLocale } from '@core/i18n/index';
import { cn } from '@core/lib/cn';
import { NO_VALUE } from '@core/lib/format';
import {
  Badge,
  Button,
  Input,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@core/ui/primitives';
import {
  AvailableView,
  DataTable,
  Panel,
  PanelState,
  RelativeTime,
  type ColumnDef,
} from '@core/ui/blocks';
import { STORAGE_OPS_KEYS, storageOpsApi } from '../../services/storage-ops.api';
import {
  OBJECT_KINDS,
  STORAGE_FILTER_AGES,
  type ListObjectsParams,
  type ObjectKind,
  type ObjectRowDto,
  type StorageFilterAge,
  type StorageObjectsDto,
} from '../../types/storage-ops.types';

interface StorageExplorerTabProps {
  range: string;
  active: boolean;
  driver?: string;
  onSelectObject: (key: string) => void;
}

export const StorageExplorerTab: React.FC<StorageExplorerTabProps> = ({
  range,
  active,
  driver,
  onSelectObject,
}) => {
  const { t } = useLocale();
  const f = useFormat();

  const [selectedContainer, setSelectedContainer] = useState<string>('all');
  const [prefix, setPrefix] = useState('');
  const [kindFilter, setKindFilter] = useState<'all' | ObjectKind>('all');
  const [ageFilter, setAgeFilter] = useState<'all' | StorageFilterAge>('all');
  const [minMb, setMinMb] = useState('');

  const [rows, setRows] = useState<ObjectRowDto[]>([]);
  const [lastPage, setLastPage] = useState<StorageObjectsDto | null>(null);
  const [examinedTotal, setExaminedTotal] = useState(0);

  const containersQuery = useLiveQuery(
    STORAGE_OPS_KEYS.containers(range),
    () => storageOpsApi.getContainers(range),
    { tier: 'slow', enabled: active },
  );

  const listMut = useAppMutation({
    mutationFn: (params: ListObjectsParams & { append: boolean }) =>
      storageOpsApi.listObjects({
        container: params.container,
        prefix: params.prefix,
        kind: params.kind,
        age: params.age,
        minSize: params.minSize,
        cursor: params.cursor,
        count: 100,
      }),
    success: false,
    onSuccess: (res, vars) => {
      setLastPage(res);
      if (res.objects.available) {
        const incoming = res.objects.data;
        if (vars.append) {
          setRows((prev) => {
            const seen = new Set(prev.map((o) => o.key));
            const next = [...prev];
            for (const item of incoming) {
              if (!seen.has(item.key)) next.push(item);
            }
            return next;
          });
          setExaminedTotal((prev) => prev + res.examined);
        } else {
          setRows(incoming);
          setExaminedTotal(res.examined);
        }
      }
    },
  });

  const runScan = listMut.mutate;
  useEffect(() => {
    if (active && !lastPage) {
      runScan({ cursor: '', append: false });
    }
  }, [active, lastPage, runScan]);

  const buildFilterParams = (cursor: string): ListObjectsParams => {
    const minBytes =
      minMb.trim() !== '' && Number.isFinite(Number(minMb))
        ? Math.max(0, Math.round(Number(minMb) * 1024 * 1024))
        : undefined;
    return {
      container: selectedContainer === 'all' ? undefined : selectedContainer,
      prefix: prefix.trim() || undefined,
      kind: kindFilter === 'all' ? undefined : kindFilter,
      age: ageFilter === 'all' ? undefined : ageFilter,
      minSize: minBytes,
      cursor,
    };
  };

  const handleSearch = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    runScan({ ...buildFilterParams(''), append: false });
  };

  const handleSelectContainer = (container: string) => {
    setSelectedContainer(container);
    const minBytes =
      minMb.trim() !== '' && Number.isFinite(Number(minMb))
        ? Math.max(0, Math.round(Number(minMb) * 1024 * 1024))
        : undefined;
    runScan({
      container: container === 'all' ? undefined : container,
      prefix: prefix.trim() || undefined,
      kind: kindFilter === 'all' ? undefined : kindFilter,
      age: ageFilter === 'all' ? undefined : ageFilter,
      minSize: minBytes,
      cursor: '',
      append: false,
    });
  };

  const columns = useMemo<ColumnDef<ObjectRowDto>[]>(
    () => [
      {
        id: 'key',
        header: t('mon.storage.overview.colKey'),
        accessorKey: 'key',
        meta: { truncate: true },
        cell: ({ row }) => (
          <span className="block truncate font-mono text-xs font-medium text-fg" title={row.original.key}>
            {row.original.key}
          </span>
        ),
      },
      {
        id: 'kind',
        header: t('mon.storage.overview.colKind'),
        accessorKey: 'kind',
        meta: { width: '115px' },
        cell: ({ row }) => (
          <Badge tone="unknown" size="xs">
            {t(`mon.storage.kinds.${row.original.kind}`)}
          </Badge>
        ),
      },
      {
        id: 'size',
        header: t('mon.storage.overview.colSize'),
        accessorKey: 'size',
        meta: { align: 'right', mono: true, width: '100px' },
        cell: ({ row }) => f.bytes(row.original.size),
      },
      {
        id: 'modified',
        header: t('mon.storage.overview.colModified'),
        accessorFn: (r) => r.lastModified ?? '',
        meta: { align: 'right', width: '130px' },
        cell: ({ row }) =>
          row.original.lastModified ? (
            <RelativeTime value={row.original.lastModified} className="text-xs text-fg-2" />
          ) : (
            NO_VALUE
          ),
      },
    ],
    [t, f],
  );

  const sectionSource = useMemo(() => {
    if (!lastPage) return null;
    if (!lastPage.objects.available) return lastPage.objects;
    return { available: true as const, data: rows };
  }, [lastPage, rows]);

  const containers = containersQuery.data?.containers ?? [];

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-[240px_minmax(0,1fr)]">
      {/* Left: Containers Sidebar */}
      <aside className="flex flex-col overflow-hidden rounded-xl border border-border bg-panel">
        <div className="border-b border-border px-3 py-2.5 text-xs font-semibold text-fg">
          {t('mon.storage.explorer.containersTitle')}
        </div>
        {containersQuery.isPending && !containersQuery.data ? (
          <div className="p-3">
            <PanelState status="loading" skeleton="rows" />
          </div>
        ) : (
          <nav className="flex max-h-[540px] flex-col gap-1 overflow-y-auto p-1.5">
            <button
              type="button"
              onClick={() => handleSelectContainer('all')}
              className={cn(
                'flex items-center justify-between gap-2 rounded-lg px-3 py-2 text-left text-xs transition-colors',
                selectedContainer === 'all'
                  ? 'bg-primary font-semibold text-primary-fg shadow-sm'
                  : 'text-fg-2 hover:bg-panel-2 hover:text-fg',
              )}
            >
              <span className="truncate">{t('mon.storage.explorer.containersAll')}</span>
            </button>

            {containers.map((c) => {
              const activeItem = selectedContainer === c.name;
              return (
                <button
                  key={c.name}
                  type="button"
                  onClick={() => handleSelectContainer(c.name)}
                  className={cn(
                    'flex flex-col gap-0.5 rounded-lg px-3 py-2 text-left text-xs transition-colors',
                    activeItem
                      ? 'bg-primary text-primary-fg shadow-sm'
                      : 'text-fg-2 hover:bg-panel-2 hover:text-fg',
                  )}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="truncate font-mono font-semibold">{c.name}</span>
                    {c.errors > 0 && (
                      <Badge tone="crit" size="xs" className="tabular-nums">
                        {c.errors}
                      </Badge>
                    )}
                  </div>
                  <div
                    className={cn(
                      'flex items-center justify-between font-mono text-2xs tabular-nums',
                      activeItem ? 'text-primary-fg/80' : 'text-muted',
                    )}
                  >
                    <span>{`${f.compact(c.objects)} obj`}</span>
                    <span>{f.bytes(c.bytes)}</span>
                  </div>
                </button>
              );
            })}
          </nav>
        )}
      </aside>

      {/* Right: Object Explorer Table */}
      <Panel
        title={
          selectedContainer === 'all'
            ? t('mon.storage.explorer.objectsTitle')
            : `${t('mon.storage.explorer.objectsTitle')} · ${selectedContainer}`
        }
        icon={<FolderTree className="size-4" />}
        actions={
          <Badge tone="unknown" size="xs" className="tabular-nums">
            {t('mon.storage.explorer.examinedCount', { count: f.compact(examinedTotal) })}
          </Badge>
        }
      >
        <form
          onSubmit={handleSearch}
          className="mb-4 flex flex-wrap items-center gap-2 rounded-xl border border-border/70 bg-panel-2/60 p-2.5"
        >
          <Input
            aria-label={t('mon.storage.explorer.prefixPlaceholder')}
            placeholder={t('mon.storage.explorer.prefixPlaceholder')}
            value={prefix}
            onChange={(e) => setPrefix(e.target.value)}
            className="h-8 w-52 font-mono text-xs"
          />
          <Select
            value={kindFilter}
            onValueChange={(v) => setKindFilter(v as 'all' | ObjectKind)}
          >
            <SelectTrigger size="sm" className="w-36">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">{t('mon.storage.explorer.kindAll')}</SelectItem>
              {OBJECT_KINDS.map((k) => (
                <SelectItem key={k} value={k}>
                  {t(`mon.storage.kinds.${k}`)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Select
            value={ageFilter}
            onValueChange={(v) => setAgeFilter(v as 'all' | StorageFilterAge)}
          >
            <SelectTrigger size="sm" className="w-36">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">{t('mon.storage.explorer.ageAll')}</SelectItem>
              {STORAGE_FILTER_AGES.map((a) => (
                <SelectItem key={a} value={a}>
                  {t(`mon.storage.ages.${a}`)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Input
            aria-label={t('mon.storage.explorer.minMbPlaceholder')}
            placeholder={t('mon.storage.explorer.minMbPlaceholder')}
            type="number"
            min={0}
            value={minMb}
            onChange={(e) => setMinMb(e.target.value)}
            className="h-8 w-24 font-mono text-xs"
          />
          <Button type="submit" size="xs" variant="primary" disabled={listMut.isPending}>
            <RefreshCw className={listMut.isPending ? 'size-3.5 animate-spin' : 'size-3.5'} />
            <span>{t('mon.storage.explorer.scanBtn')}</span>
          </Button>
        </form>

        <AvailableView
          source={sectionSource}
          product={driver}
          onRetry={() => handleSearch()}
        >
          {(list) => (
            <DataTable
              data={list}
              columns={columns}
              getRowId={(r) => r.key}
              onRowClick={(r) => onSelectObject(r.key)}
              maxHeight={480}
              virtual={list.length > 40}
              loadMore={
                lastPage && !lastPage.done
                  ? {
                      hasMore: true,
                      loading: listMut.isPending,
                      onLoadMore: () =>
                        runScan({ ...buildFilterParams(lastPage.cursor), append: true }),
                    }
                  : undefined
              }
              emptyMessage={t('mon.storage.explorer.empty')}
            />
          )}
        </AvailableView>
      </Panel>
    </div>
  );
};

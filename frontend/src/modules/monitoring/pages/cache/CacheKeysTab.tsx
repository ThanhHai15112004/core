import React, { useEffect, useMemo, useState } from 'react';
import { KeyRound, RefreshCw } from 'lucide-react';
import { useAppMutation } from '@core/data';
import { useFormat } from '@core/hooks/useFormat';
import { useLocale } from '@core/i18n/index';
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
import { AvailableView, DataTable, Panel, type ColumnDef } from '@core/ui/blocks';
import { cacheOpsApi } from '../../services/cache-ops.api';
import type { CacheKeysDto, KeyRowDto, ScanKeysParams } from '../../types/cache-ops.types';

interface CacheKeysTabProps {
  active: boolean;
  driver?: string;
  onSelectKey: (key: string) => void;
}

const KEY_TYPES = ['string', 'hash', 'list', 'set', 'zset', 'stream'] as const;

export const CacheKeysTab: React.FC<CacheKeysTabProps> = ({
  active,
  driver,
  onSelectKey,
}) => {
  const { t } = useLocale();
  const f = useFormat();

  const [match, setMatch] = useState('');
  const [namespace, setNamespace] = useState('');
  const [typeFilter, setTypeFilter] = useState('all');
  const [ttlFilter, setTtlFilter] = useState<'any' | 'persistent' | 'expiring' | 'lt1m'>('any');

  const [accumulatedKeys, setAccumulatedKeys] = useState<KeyRowDto[]>([]);
  const [lastPage, setLastPage] = useState<CacheKeysDto | null>(null);
  const [examinedTotal, setExaminedTotal] = useState(0);

  const scanMut = useAppMutation({
    mutationFn: (params: ScanKeysParams & { append: boolean }) =>
      cacheOpsApi.scanKeys({
        match: params.match,
        namespace: params.namespace,
        type: params.type,
        ttl: params.ttl,
        cursor: params.cursor,
        count: 100,
      }),
    success: false,
    onSuccess: (res, vars) => {
      setLastPage(res);
      if (res.keys.available) {
        const incoming = res.keys.data;
        if (vars.append) {
          setAccumulatedKeys((prev) => {
            const seen = new Set(prev.map((k) => k.key));
            const next = [...prev];
            for (const item of incoming) {
              if (!seen.has(item.key)) next.push(item);
            }
            return next;
          });
          setExaminedTotal((prev) => prev + res.examined);
        } else {
          setAccumulatedKeys(incoming);
          setExaminedTotal(res.examined);
        }
      }
    },
  });

  const runScan = scanMut.mutate;
  useEffect(() => {
    if (active && !lastPage) {
      runScan({ cursor: '0', ttl: 'any', append: false });
    }
  }, [active, lastPage, runScan]);

  const triggerFreshScan = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    runScan({
      match: match.trim() || undefined,
      namespace: namespace.trim() || undefined,
      type: typeFilter === 'all' ? undefined : typeFilter,
      ttl: ttlFilter,
      cursor: '0',
      append: false,
    });
  };

  const handleLoadMore = () => {
    if (!lastPage || lastPage.done) return;
    runScan({
      match: match.trim() || undefined,
      namespace: namespace.trim() || undefined,
      type: typeFilter === 'all' ? undefined : typeFilter,
      ttl: ttlFilter,
      cursor: lastPage.cursor,
      append: true,
    });
  };

  const columns = useMemo<ColumnDef<KeyRowDto>[]>(
    () => [
      {
        id: 'key',
        header: t('mon.cache.namespaces.colKey'),
        accessorKey: 'key',
        meta: { truncate: true },
        cell: ({ row }) => (
          <span className="block truncate font-mono text-xs font-medium text-fg" title={row.original.key}>
            {row.original.key}
          </span>
        ),
      },
      {
        id: 'namespace',
        header: t('mon.cache.keys.colNamespace'),
        accessorKey: 'namespace',
        meta: { width: '140px', mono: true },
      },
      {
        id: 'type',
        header: t('mon.cache.namespaces.colType'),
        accessorFn: (r) => r.type ?? '',
        meta: { width: '88px', mono: true },
        cell: ({ row }) => row.original.type ?? NO_VALUE,
      },
      {
        id: 'ttl',
        header: t('mon.cache.keys.colTtl'),
        accessorFn: (r) => r.ttlMs ?? 999_999_999,
        meta: { align: 'right', mono: true, width: '130px' },
        cell: ({ row }) =>
          row.original.ttlMs === null ? (
            <Badge tone="unknown" size="xs">
              {t('mon.cache.common.persistent')}
            </Badge>
          ) : (
            f.duration(row.original.ttlMs)
          ),
      },
      {
        id: 'bytes',
        header: t('mon.cache.keys.colBytes'),
        accessorFn: (r) => r.bytes ?? -1,
        meta: { align: 'right', mono: true, width: '98px' },
        cell: ({ row }) => f.bytes(row.original.bytes),
      },
    ],
    [t, f],
  );

  const sectionSource = useMemo(() => {
    if (!lastPage) return null;
    if (!lastPage.keys.available) return lastPage.keys;
    return { available: true as const, data: accumulatedKeys };
  }, [lastPage, accumulatedKeys]);

  return (
    <Panel
      title={t('mon.cache.keys.title')}
      icon={<KeyRound className="size-4" />}
      hint={t('mon.cache.keys.hint')}
      actions={
        <div className="flex flex-wrap items-center gap-2">
          <Badge tone="unknown" size="xs" className="tabular-nums">
            {t('mon.cache.keys.examinedCount', { count: f.compact(examinedTotal) })}
          </Badge>
          {lastPage?.done && (
            <Badge tone="ok" size="xs">
              {t('mon.cache.keys.scanDone')}
            </Badge>
          )}
        </div>
      }
    >
      {/* Compact Scan Filter Bar */}
      <form
        onSubmit={triggerFreshScan}
        className="mb-4 flex flex-wrap items-center gap-2 rounded-xl border border-border/70 bg-panel-2/60 p-2.5"
      >
        <Input
          aria-label={t('mon.cache.keys.matchPlaceholder')}
          placeholder={t('mon.cache.keys.matchPlaceholder')}
          value={match}
          onChange={(e) => setMatch(e.target.value)}
          className="h-8 w-52 font-mono text-xs"
        />
        <Input
          aria-label={t('mon.cache.keys.namespacePlaceholder')}
          placeholder={t('mon.cache.keys.namespacePlaceholder')}
          value={namespace}
          onChange={(e) => setNamespace(e.target.value)}
          className="h-8 w-44 font-mono text-xs"
        />
        <Select value={typeFilter} onValueChange={setTypeFilter}>
          <SelectTrigger size="sm" className="w-32">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">{t('mon.cache.keys.typeAll')}</SelectItem>
            {KEY_TYPES.map((tp) => (
              <SelectItem key={tp} value={tp}>
                {tp}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select
          value={ttlFilter}
          onValueChange={(v) =>
            setTtlFilter(v as 'any' | 'persistent' | 'expiring' | 'lt1m')
          }
        >
          <SelectTrigger size="sm" className="w-40">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="any">{t('mon.cache.keys.ttlAny')}</SelectItem>
            <SelectItem value="persistent">{t('mon.cache.keys.ttlPersistent')}</SelectItem>
            <SelectItem value="expiring">{t('mon.cache.keys.ttlExpiring')}</SelectItem>
            <SelectItem value="lt1m">{t('mon.cache.keys.ttlLt1m')}</SelectItem>
          </SelectContent>
        </Select>
        <Button type="submit" size="xs" variant="primary" disabled={scanMut.isPending}>
          <RefreshCw className={scanMut.isPending ? 'size-3.5 animate-spin' : 'size-3.5'} />
          <span>{t('mon.cache.keys.scanBtn')}</span>
        </Button>
      </form>

      <AvailableView
        source={sectionSource}
        product={driver}
        onRetry={() => triggerFreshScan()}
      >
        {(rows) => (
          <DataTable
            data={rows}
            columns={columns}
            getRowId={(r) => r.key}
            onRowClick={(r) => onSelectKey(r.key)}
            maxHeight={480}
            virtual={rows.length > 40}
            loadMore={
              lastPage && !lastPage.done
                ? {
                    hasMore: true,
                    loading: scanMut.isPending,
                    onLoadMore: handleLoadMore,
                  }
                : undefined
            }
            emptyMessage={t('mon.cache.keys.empty')}
          />
        )}
      </AvailableView>
    </Panel>
  );
};

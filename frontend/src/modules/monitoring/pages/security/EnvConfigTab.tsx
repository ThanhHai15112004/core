import React, { useDeferredValue, useMemo, useState } from 'react';
import { Filter, SlidersHorizontal } from 'lucide-react';
import { useLocale } from '@core/i18n/index';
import { NO_VALUE } from '@core/lib/format';
import { cn } from '@core/lib/cn';
import { Badge } from '@core/ui/primitives';
import {
  CopyButton,
  DataTable,
  MaskedValue,
  Panel,
  PanelState,
  SearchInput,
  type ColumnDef,
} from '@core/ui/blocks';
import type { ConfigItemDto } from '../../types/system-ops.types';

interface EnvConfigTabProps {
  items: ConfigItemDto[] | undefined;
  loading: boolean;
  error: unknown;
  onRetry: () => void;
}

function formatConfigVal(val: unknown): string {
  if (val === null || val === undefined || val === '') return NO_VALUE;
  if (typeof val === 'boolean' || typeof val === 'number' || typeof val === 'string') {
    return String(val);
  }
  try {
    return JSON.stringify(val);
  } catch {
    return String(val);
  }
}

export const EnvConfigTab: React.FC<EnvConfigTabProps> = ({
  items,
  loading,
  error,
  onRetry,
}) => {
  const { t } = useLocale();
  const [search, setSearch] = useState('');
  const deferredSearch = useDeferredValue(search);
  const [domain, setDomain] = useState('all');
  const [onlyEnv, setOnlyEnv] = useState(false);

  const list = useMemo(() => items ?? [], [items]);

  const domains = useMemo(() => {
    const counts = new Map<string, number>();
    for (const item of list) {
      counts.set(item.domain, (counts.get(item.domain) ?? 0) + 1);
    }
    return [...counts.entries()].sort((a, b) => a[0].localeCompare(b[0]));
  }, [list]);

  const envCount = useMemo(() => list.filter((i) => i.source === 'env').length, [list]);

  const filtered = useMemo(() => {
    const q = deferredSearch.trim().toLowerCase();
    return list.filter((item) => {
      if (domain !== 'all' && item.domain !== domain) return false;
      if (onlyEnv && item.source !== 'env') return false;
      if (!q) return true;
      const valStr = item.sensitive ? '' : formatConfigVal(item.value).toLowerCase();
      return (
        item.key.toLowerCase().includes(q) ||
        item.domain.toLowerCase().includes(q) ||
        valStr.includes(q)
      );
    });
  }, [list, domain, onlyEnv, deferredSearch]);

  const columns: ColumnDef<ConfigItemDto>[] = useMemo(() => {
    const cols: ColumnDef<ConfigItemDto>[] = [];
    if (domain === 'all') {
      cols.push({
        accessorKey: 'domain',
        header: t('mon.security.config.colDomain'),
        meta: { width: '130px' },
        cell: ({ row }) => (
          <Badge tone="unknown" size="xs" className="font-mono">
            {row.original.domain}
          </Badge>
        ),
      });
    }
    cols.push(
      {
        accessorKey: 'key',
        header: t('mon.security.config.colKey'),
        cell: ({ row }) => (
          <div className="flex min-w-0 items-center gap-1.5">
            <span className="truncate font-mono text-xs text-fg" title={row.original.key}>
              {row.original.key}
            </span>
            <CopyButton value={`${row.original.domain}.${row.original.key}`} />
          </div>
        ),
      },
      {
        id: 'value',
        header: t('mon.security.config.colValue'),
        meta: { truncate: true },
        cell: ({ row }) => {
          if (row.original.sensitive) return <MaskedValue />;
          const text = formatConfigVal(row.original.value);
          return (
            <span className="block truncate font-mono text-xs text-fg-2" title={text}>
              {text}
            </span>
          );
        },
      },
      {
        accessorKey: 'source',
        header: t('mon.security.config.colSource'),
        meta: { align: 'right', width: '100px' },
        cell: ({ row }) => (
          <Badge tone={row.original.source === 'env' ? 'info' : 'unknown'} size="xs">
            {row.original.source === 'env'
              ? t('mon.security.config.sourceEnv')
              : t('mon.security.config.sourceDefault')}
          </Badge>
        ),
      },
    );
    return cols;
  }, [t, domain]);

  if (loading && !items) {
    return (
      <div className="rounded-xl border border-border bg-panel p-4">
        <PanelState status="loading" skeleton="rows" />
      </div>
    );
  }

  if (error && !items) {
    return (
      <div className="rounded-xl border border-border bg-panel p-4">
        <PanelState status="error" error={error} onRetry={onRetry} />
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-[230px_minmax(0,1fr)]">
      {/* Cột trái: Nhóm biến môi trường */}
      <aside className="flex flex-col overflow-hidden rounded-xl border border-border bg-panel">
        <div className="border-b border-border p-2.5">
          <SearchInput
            value={search}
            onChange={setSearch}
            placeholder={t('mon.security.config.searchPlaceholder')}
          />
        </div>
        <nav className="flex max-h-[520px] flex-col gap-1 overflow-y-auto p-1.5">
          <button
            type="button"
            onClick={() => setDomain('all')}
            className={cn(
              'flex items-center justify-between gap-2 rounded-lg px-3 py-2 text-left text-xs transition-colors',
              domain === 'all'
                ? 'bg-primary font-semibold text-primary-fg shadow-sm'
                : 'text-fg-2 hover:bg-panel-2 hover:text-fg',
            )}
          >
            <span className="truncate">{t('mon.security.config.domainAll', { count: list.length })}</span>
          </button>
          {domains.map(([d, count]) => (
            <button
              key={d}
              type="button"
              onClick={() => setDomain(d)}
              className={cn(
                'flex items-center justify-between gap-2 rounded-lg px-3 py-2 text-left text-xs transition-colors',
                domain === d
                  ? 'bg-primary font-semibold text-primary-fg shadow-sm'
                  : 'text-fg-2 hover:bg-panel-2 hover:text-fg',
              )}
            >
              <span className="truncate font-mono">{d}</span>
              <span
                className={cn(
                  'shrink-0 text-2xs tabular-nums',
                  domain === d ? 'text-primary-fg/80' : 'text-muted',
                )}
              >
                {count}
              </span>
            </button>
          ))}
        </nav>
      </aside>

      {/* Cột phải: Bảng đọc giá trị đang nạp */}
      <Panel
        flush
        title={domain === 'all' ? t('mon.security.config.title') : `${t('mon.security.config.title')} · ${domain}`}
        icon={<SlidersHorizontal className="size-4" />}
        actions={
          <div className="flex items-center gap-2">
            <button
              type="button"
              aria-pressed={onlyEnv}
              onClick={() => setOnlyEnv((v) => !v)}
              className={cn(
                'inline-flex h-7 items-center gap-1.5 rounded-lg border px-2.5 text-xs font-medium transition-colors',
                onlyEnv
                  ? 'border-info-border bg-info-bg text-info-fg'
                  : 'border-border bg-bg text-muted hover:text-fg',
              )}
            >
              <Filter className="size-3" />
              <span>{t('mon.security.config.onlyEnv', { count: envCount })}</span>
            </button>
            <Badge tone="unknown" size="xs">
              {t('mon.security.config.readOnlyTag')}
            </Badge>
          </div>
        }
      >
        <DataTable
          data={filtered}
          columns={columns}
          getRowId={(r) => `${r.domain}.${r.key}`}
          maxHeight={520}
          virtual={filtered.length > 50}
          emptyMessage={t('mon.security.config.empty')}
        />
      </Panel>
    </div>
  );
};

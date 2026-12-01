import React, { useMemo, useState } from 'react';
import { Filter } from 'lucide-react';
import { useLocale } from '@core/i18n/index';
import { NO_VALUE } from '@core/lib/format';
import { cn } from '@core/lib/cn';
import { Badge, Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@core/ui/primitives';
import { CopyButton, DataTable, MaskedValue, Panel, PanelState, SearchInput, type ColumnDef } from '@core/ui/blocks';
import type { ConfigItemDto } from '../../types/system-ops.types';

interface EnvConfigTabProps {
  items: ConfigItemDto[] | undefined;
  loading: boolean;
  error: unknown;
  onRetry: () => void;
}

function formatConfigVal(val: unknown): string {
  if (val === null || val === undefined || val === '') return NO_VALUE;
  if (typeof val === 'boolean' || typeof val === 'number' || typeof val === 'string') return String(val);
  try {
    return JSON.stringify(val);
  } catch {
    return String(val);
  }
}

export const EnvConfigTab: React.FC<EnvConfigTabProps> = ({ items, loading, error, onRetry }) => {
  const { t } = useLocale();
  const [search, setSearch] = useState('');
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
    const q = search.trim().toLowerCase();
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
  }, [list, domain, onlyEnv, search]);

  const columns: ColumnDef<ConfigItemDto>[] = useMemo(
    () => [
      {
        accessorKey: 'domain',
        header: t('mon.security.config.colDomain'),
        meta: { width: '130px' },
        cell: ({ row }) => (
          <Badge tone="unknown" size="xs" className="font-mono">
            {row.original.domain}
          </Badge>
        ),
      },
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
          <Badge tone={row.original.source === 'env' ? 'info' : 'unknown'} size="xs" className="font-mono">
            {row.original.source === 'env'
              ? t('mon.security.config.sourceEnv')
              : t('mon.security.config.sourceDefault')}
          </Badge>
        ),
      },
    ],
    [t],
  );

  return (
    <Panel
      flush
      title={t('mon.security.config.title')}
      actions={
        <Badge tone="unknown" size="xs" className="font-mono">
          {t('mon.security.config.readOnlyTag')}
        </Badge>
      }
    >
      <div className="flex flex-wrap items-center gap-2 border-b border-border px-3 py-2.5">
        <SearchInput
          value={search}
          onChange={setSearch}
          placeholder={t('mon.security.config.searchPlaceholder')}
          className="w-64 flex-1 sm:flex-none"
        />

        <Select value={domain} onValueChange={setDomain}>
          <SelectTrigger className="h-8 w-44 text-xs">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">{t('mon.security.config.domainAll', { count: list.length })}</SelectItem>
            {domains.map(([d, count]) => (
              <SelectItem key={d} value={d}>
                {`${d} (${count})`}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        <button
          type="button"
          aria-pressed={onlyEnv}
          onClick={() => setOnlyEnv((v) => !v)}
          className={cn(
            'inline-flex h-8 items-center gap-1.5 rounded-md border px-2.5 text-xs transition-colors',
            onlyEnv
              ? 'border-info-border bg-info-bg text-info-fg'
              : 'border-border bg-bg text-muted hover:text-fg',
          )}
        >
          <Filter className="size-3" />
          <span>{t('mon.security.config.onlyEnv', { count: envCount })}</span>
        </button>
      </div>

      {loading && !items ? (
        <div className="p-3">
          <PanelState status="loading" skeleton="rows" />
        </div>
      ) : error && !items ? (
        <div className="p-3">
          <PanelState status="error" error={error} onRetry={onRetry} />
        </div>
      ) : (
        <DataTable
          data={filtered}
          columns={columns}
          getRowId={(r) => `${r.domain}.${r.key}`}
          maxHeight={520}
          virtual={filtered.length > 50}
          emptyMessage={t('mon.security.config.empty')}
        />
      )}
    </Panel>
  );
};

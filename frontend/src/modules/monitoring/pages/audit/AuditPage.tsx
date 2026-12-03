import React, { useEffect, useMemo, useState } from 'react';
import { FileSearch, ShieldAlert } from 'lucide-react';
import { errorStatus, useLiveQuery } from '@core/data';
import { useFormat } from '@core/hooks/useFormat';
import { useLocale } from '@core/i18n/index';
import { useSearchParams } from '@core/router';
import { NO_VALUE } from '@core/lib/format';
import { cn } from '@core/lib/cn';
import {
  Badge,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@core/ui/primitives';
import {
  DataTable,
  FilterBar,
  PageHeader,
  Panel,
  PanelState,
  RelativeTime,
  SearchInput,
  StatusBanner,
  Truncate,
  type ColumnDef,
} from '@core/ui/blocks';
import { LOGS_OPS_KEYS, logsOpsApi } from '../../services/logs-ops.api';
import type { AuditDomain, AuditEventDto, LogWindowKey } from '../../types/logs-ops.types';
import { auditDomainTone, parseAuditUrlFilters, toAuditApiParams } from '../logs/logs-format';

const AUDIT_DOMAINS: readonly AuditDomain[] = [
  'database',
  'cache',
  'storage',
  'queue',
  'messaging',
  'scheduler',
  'jobs',
  'runtime',
  'logs',
];

const WINDOWS: readonly LogWindowKey[] = ['5m', '15m', '1h', '6h', '24h', '7d'];

interface AuditOlderState {
  filterKey: string;
  items: AuditEventDto[];
  nextCursor: string | null;
}

export const AuditPage: React.FC = () => {
  const { t } = useLocale();
  const f = useFormat();
  const [search] = useSearchParams();
  const searchString = search.toString();

  const initial = parseAuditUrlFilters(search);
  const [domain, setDomain] = useState<AuditDomain | ''>(initial.domain);
  const [result, setResult] = useState<'success' | 'failed' | ''>(initial.result);
  const [windowKey, setWindowKey] = useState<LogWindowKey | ''>(initial.window);
  const [q, setQ] = useState(initial.q);

  const [olderState, setOlderState] = useState<AuditOlderState | null>(null);
  const [loadingMore, setLoadingMore] = useState(false);

  useEffect(() => {
    if (!searchString) return;
    const parsed = parseAuditUrlFilters(new URLSearchParams(searchString));
    setDomain(parsed.domain);
    setResult(parsed.result);
    setWindowKey(parsed.window);
    setQ(parsed.q);
  }, [searchString]);

  const apiParams = useMemo(
    () => toAuditApiParams({ domain, result, window: windowKey, q }),
    [domain, q, result, windowKey],
  );
  const filterKey = useMemo(() => JSON.stringify(apiParams), [apiParams]);

  const auditQuery = useLiveQuery(
    LOGS_OPS_KEYS.audit(apiParams),
    () => logsOpsApi.getAudit(apiParams),
    { tier: 'live' },
  );

  const activeOlder = olderState?.filterKey === filterKey ? olderState : null;
  const firstPage = auditQuery.data;

  const items = useMemo(() => {
    const head = firstPage?.items ?? [];
    const tail = activeOlder?.items ?? [];
    if (tail.length === 0) return head;
    const seen = new Set(head.map((x) => x.id));
    const merged = [...head];
    for (const item of tail) {
      if (!seen.has(item.id)) {
        seen.add(item.id);
        merged.push(item);
      }
    }
    return merged;
  }, [activeOlder?.items, firstPage?.items]);

  const nextCursor = activeOlder ? activeOlder.nextCursor : (firstPage?.nextCursor ?? null);

  const handleLoadMore = async () => {
    if (!nextCursor || loadingMore) return;
    setLoadingMore(true);
    try {
      const page = await logsOpsApi.getAudit({ ...apiParams, cursor: nextCursor });
      setOlderState((prev) => {
        const base = prev && prev.filterKey === filterKey ? prev.items : [];
        return {
          filterKey,
          items: [...base, ...page.items],
          nextCursor: page.nextCursor,
        };
      });
    } finally {
      setLoadingMore(false);
    }
  };

  const domainCounts = useMemo(() => {
    const map = new Map<AuditDomain, number>();
    for (const d of firstPage?.domains ?? []) {
      map.set(d.domain, d.entries);
    }
    return map;
  }, [firstPage?.domains]);

  const columns = useMemo<ColumnDef<AuditEventDto>[]>(
    () => [
      {
        accessorKey: 'at',
        header: t('mon.audit.columns.at'),
        cell: ({ row }) => <RelativeTime value={row.original.at} />,
      },
      {
        accessorKey: 'domain',
        header: t('mon.audit.columns.domain'),
        cell: ({ row }) => (
          <Badge tone={auditDomainTone(row.original.domain)} size="xs">
            <span>{t(`mon.audit.domains.${row.original.domain}`)}</span>
          </Badge>
        ),
      },
      {
        accessorKey: 'action',
        header: t('mon.audit.columns.action'),
        meta: { mono: true },
      },
      {
        accessorKey: 'target',
        header: t('mon.audit.columns.target'),
        cell: ({ row }) =>
          row.original.target ? (
            <Truncate text={row.original.target} lines={1} mono className="max-w-48" />
          ) : (
            <span className="text-faint">{NO_VALUE}</span>
          ),
      },
      {
        accessorKey: 'result',
        header: t('mon.audit.columns.result'),
        cell: ({ row }) => (
          <Badge tone={row.original.result === 'failed' ? 'crit' : 'ok'} size="xs">
            <span>{t(`mon.audit.resultOptions.${row.original.result}`)}</span>
          </Badge>
        ),
      },
      {
        id: 'actor',
        header: t('mon.audit.columns.actor'),
        meta: { mono: true },
        cell: ({ row }) => {
          const r = row.original;
          if (!r.actor && !r.ip) return NO_VALUE;
          return [r.actor, r.ip].filter(Boolean).join(' · ');
        },
      },
      {
        accessorKey: 'durationMs',
        header: t('mon.audit.columns.durationMs'),
        meta: { align: 'right', mono: true },
        cell: ({ row }) => f.duration(row.original.durationMs),
      },
      {
        id: 'detail',
        header: t('mon.audit.columns.detail'),
        cell: ({ row }) => {
          const r = row.original;
          if (r.error) {
            return <Truncate text={r.error} lines={2} mono className="text-crit-fg" />;
          }
          if (r.detail) {
            return <Truncate text={r.detail} lines={2} mono className="text-muted" />;
          }
          return <span className="text-faint">{NO_VALUE}</span>;
        },
      },
    ],
    [f, t],
  );

  const isDisabled403 = auditQuery.isError && errorStatus(auditQuery.error) === 403;
  const anyFilter = Boolean(domain || result || windowKey || q.trim());

  return (
    <div className="flex flex-col gap-3">
      <PageHeader
        className="mb-0"
        icon={FileSearch}
        title={t('mon.audit.title')}
        description={t('mon.audit.subtitle')}
        actions={
          firstPage ? (
            <Badge size="xs">
              <span className="font-mono">
                {t('mon.audit.totalBadge', { count: f.number(firstPage.total) })}
              </span>
            </Badge>
          ) : undefined
        }
      />

      {isDisabled403 ? (
        <StatusBanner
          tone="warn"
          className="mb-0"
          title={t('mon.audit.disabledTitle')}
          description={t('mon.audit.disabledDesc')}
        />
      ) : (
        <>
          {/* 9-Domain Filter Pills */}
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => setDomain('')}
              className={cn(
                'rounded-full border px-2.5 py-1 text-xs font-medium transition-colors',
                domain === ''
                  ? 'border-primary-bg bg-primary-bg/15 text-fg'
                  : 'border-border bg-panel text-muted hover:border-border-strong hover:text-fg',
              )}
            >
              <span>{t('mon.audit.allDomains')}</span>
            </button>
            {AUDIT_DOMAINS.map((d) => {
              const count = domainCounts.get(d);
              const active = domain === d;
              return (
                <button
                  key={d}
                  type="button"
                  onClick={() => setDomain(d)}
                  className={cn(
                    'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium transition-colors',
                    active
                      ? 'border-primary-bg bg-primary-bg/15 text-fg'
                      : 'border-border bg-panel text-muted hover:border-border-strong hover:text-fg',
                  )}
                >
                  <span>{t(`mon.audit.domains.${d}`)}</span>
                  {count !== undefined && count > 0 && (
                    <span className="rounded-full bg-panel-2 px-1.5 font-mono text-2xs tabular-nums text-fg-2">
                      {f.compact(count)}
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          <FilterBar
            active={anyFilter}
            onClear={() => {
              setDomain('');
              setResult('');
              setWindowKey('');
              setQ('');
            }}
            className="mb-0"
          >
            <SearchInput
              value={q}
              onChange={setQ}
              placeholder={t('mon.audit.searchPlaceholder')}
              className="w-72"
            />

            <div className="w-36">
              <Select
                value={result || '__all__'}
                onValueChange={(v) =>
                  setResult(v === '__all__' ? '' : (v as 'success' | 'failed'))
                }
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="__all__">{t('mon.audit.allResults')}</SelectItem>
                  <SelectItem value="success">{t('mon.audit.resultOptions.success')}</SelectItem>
                  <SelectItem value="failed">{t('mon.audit.resultOptions.failed')}</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="w-36">
              <Select
                value={windowKey || '__all__'}
                onValueChange={(v) =>
                  setWindowKey(v === '__all__' ? '' : (v as LogWindowKey))
                }
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="__all__">{t('mon.audit.allWindows')}</SelectItem>
                  {WINDOWS.map((w) => (
                    <SelectItem key={w} value={w}>
                      {t('mon.audit.windowOption', { window: w })}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </FilterBar>

          <Panel
            title={t('mon.audit.title')}
            icon={<ShieldAlert className="size-4" />}
          >
            {auditQuery.isPending && !firstPage ? (
              <PanelState status="loading" skeleton="rows" />
            ) : auditQuery.isError && !firstPage ? (
              <PanelState
                status="error"
                error={auditQuery.error}
                onRetry={() => void auditQuery.refetch()}
              />
            ) : (
              <DataTable
                data={items}
                columns={columns}
                getRowId={(r) => r.id}
                rowTone={(r) => (r.result === 'failed' ? 'crit' : undefined)}
                emptyMessage={t('mon.audit.empty')}
                loadMore={{
                  hasMore: Boolean(nextCursor),
                  loading: loadingMore,
                  onLoadMore: () => void handleLoadMore(),
                }}
              />
            )}

            {firstPage && firstPage.domains.length > 0 && (
              <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 border-t border-border pt-2.5 text-2xs text-muted">
                <span className="font-medium text-fg-2">{t('mon.audit.coveragePrefix')}</span>
                {firstPage.domains.map((d) => (
                  <span key={d.domain} className="font-mono">
                    {t('mon.audit.coverageItem', {
                      domain: t(`mon.audit.domains.${d.domain}`),
                      entries: f.number(d.entries),
                      oldest: d.oldestAt ? f.dateTime(d.oldestAt, true) : NO_VALUE,
                    })}
                  </span>
                ))}
              </div>
            )}
          </Panel>
        </>
      )}
    </div>
  );
};

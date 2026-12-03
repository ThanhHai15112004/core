import React, { useMemo, useState } from 'react';
import { Filter, Flame, Sparkles } from 'lucide-react';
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
  Truncate,
  type ColumnDef,
} from '@core/ui/blocks';
import { Sparkline } from '@core/ui/charts';
import { LOGS_OPS_KEYS, logsOpsApi } from '../../services/logs-ops.api';
import type { ErrorGroupRowDto, LogsRange } from '../../types/logs-ops.types';
import { errorTrendTone } from './logs-format';

interface LogsErrorGroupsTabProps {
  range: LogsRange;
  selectedFingerprint: string | null;
  onSelectFingerprint: (fp: string) => void;
  onFilterInStream: (fp: string) => void;
}

export const LogsErrorGroupsTab: React.FC<LogsErrorGroupsTabProps> = ({
  range,
  selectedFingerprint,
  onSelectFingerprint,
  onFilterInStream,
}) => {
  const { t } = useLocale();
  const f = useFormat();
  const [searchText, setSearchText] = useState('');

  const errorsQuery = useLiveQuery(
    LOGS_OPS_KEYS.errors(range, searchText.trim() || null),
    () => logsOpsApi.getErrors(range, searchText.trim() || null),
    { tier: 'live' },
  );

  const items = errorsQuery.data?.items ?? [];

  const columns = useMemo<ColumnDef<ErrorGroupRowDto>[]>(
    () => [
      {
        id: 'error',
        header: t('mon.logs.errors.columns.error'),
        cell: ({ row }) => {
          const g = row.original;
          return (
            <div className="flex min-w-0 flex-col gap-0.5">
              <div className="flex flex-wrap items-center gap-1.5">
                {g.errorType && (
                  <span className="font-mono text-xs font-semibold text-crit-fg">
                    {g.errorType}
                  </span>
                )}
                {g.isNew && (
                  <Badge tone="info" size="xs">
                    <Sparkles className="size-3" />
                    <span>{t('mon.logs.errors.badgeNew')}</span>
                  </Badge>
                )}
                {g.spiking && (
                  <Badge tone="crit" size="xs">
                    <Flame className="size-3" />
                    <span>{t('mon.logs.errors.badgeSpiking')}</span>
                  </Badge>
                )}
                {g.module && (
                  <Badge size="xs">
                    <span className="font-mono">{g.module}</span>
                  </Badge>
                )}
              </div>
              <Truncate text={g.template} lines={2} mono className="text-fg-2" />
            </div>
          );
        },
      },
      {
        id: 'spark',
        header: t('mon.logs.errors.columns.spark'),
        meta: { width: '110px' },
        enableSorting: false,
        cell: ({ row }) => (
          <div className="w-24">
            <Sparkline
              values={row.original.spark}
              tone={row.original.spiking ? 'crit' : 'warn'}
              area
            />
          </div>
        ),
      },
      {
        accessorKey: 'count',
        header: t('mon.logs.errors.columns.count'),
        meta: { align: 'right', mono: true },
        cell: ({ row }) => `${f.number(row.original.count)} / ${f.number(row.original.total)}`,
      },
      {
        accessorKey: 'changePercent',
        header: t('mon.logs.errors.columns.trend'),
        meta: { align: 'right', mono: true },
        cell: ({ row }) => {
          const g = row.original;
          const pct = g.changePercent;
          return (
            <Badge tone={errorTrendTone(g.trend, g.spiking)} size="xs">
              <span className="font-mono tabular-nums">
                {pct !== null ? `${pct > 0 ? '+' : ''}${pct}%` : g.trend.toUpperCase()}
              </span>
            </Badge>
          );
        },
      },
      {
        id: 'affected',
        header: t('mon.logs.errors.columns.affected'),
        cell: ({ row }) => {
          const g = row.original;
          return (
            <div className="flex flex-wrap gap-1">
              {g.runtimes.map((rt) => (
                <Badge key={rt} size="xs">
                  <span className="font-mono">{rt}</span>
                </Badge>
              ))}
              {g.routes.slice(0, 2).map((route) => (
                <Badge key={route} size="xs">
                  <span className="font-mono">{route}</span>
                </Badge>
              ))}
              {g.runtimes.length === 0 && g.routes.length === 0 && (
                <span className="text-faint">{NO_VALUE}</span>
              )}
            </div>
          );
        },
      },
      {
        accessorKey: 'lastSeen',
        header: t('mon.logs.errors.columns.lastAt'),
        meta: { align: 'right' },
        cell: ({ row }) => <RelativeTime value={row.original.lastSeen} />,
      },
      {
        id: 'action',
        header: t('mon.logs.errors.columns.action'),
        meta: { align: 'right' },
        enableSorting: false,
        cell: ({ row }) => (
          <Button
            size="xs"
            variant="secondary"
            onClick={(e) => {
              e.stopPropagation();
              onFilterInStream(row.original.fingerprint);
            }}
          >
            <Filter className="size-3" />
            <span>{t('mon.logs.errors.viewInStreamBtn')}</span>
          </Button>
        ),
      },
    ],
    [f, onFilterInStream, t],
  );

  return (
    <div className="flex flex-col gap-3">
      <FilterBar
        active={Boolean(searchText)}
        onClear={() => setSearchText('')}
        className="mb-0"
      >
        <SearchInput
          value={searchText}
          onChange={setSearchText}
          placeholder={t('mon.logs.errors.searchPlaceholder')}
          className="w-80"
        />
      </FilterBar>

      <Panel
        title={t('mon.logs.tabs.errors')}
        actions={
          <Badge size="xs">
            <span className="font-mono tabular-nums">{f.number(items.length)}</span>
          </Badge>
        }
      >
        {errorsQuery.isPending && !errorsQuery.data ? (
          <PanelState status="loading" skeleton="rows" />
        ) : errorsQuery.isError && !errorsQuery.data ? (
          <PanelState
            status="error"
            error={errorsQuery.error}
            onRetry={() => void errorsQuery.refetch()}
          />
        ) : (
          <DataTable
            data={items}
            columns={columns}
            getRowId={(r) => r.fingerprint}
            activeRowId={selectedFingerprint}
            rowTone={(r) => (r.spiking ? 'crit' : r.isNew ? 'info' : 'warn')}
            onRowClick={(r) => onSelectFingerprint(r.fingerprint)}
            emptyMessage={t('mon.logs.errors.empty')}
          />
        )}
      </Panel>
    </div>
  );
};

import React, { useMemo, useState } from 'react';
import { AlertTriangle, FileText } from 'lucide-react';
import { useLiveQuery } from '@core/data';
import { useLocale } from '@core/i18n/index';
import { cn } from '@core/lib/cn';
import { Badge, Button } from '@core/ui/primitives';
import { DataTable, Panel, PanelState, RelativeTime, type ColumnDef } from '@core/ui/blocks';
import { STORAGE_OPS_KEYS, storageOpsApi } from '../../services/storage-ops.api';
import type {
  StorageErrorDto,
  StorageErrorKind,
  StorageOp,
} from '../../types/storage-ops.types';

interface StorageErrorsTabProps {
  range: string;
  active: boolean;
  onOpenLogs: (correlationId?: string | null) => void;
}

export const StorageErrorsTab: React.FC<StorageErrorsTabProps> = ({
  range,
  active,
  onOpenLogs,
}) => {
  const { t } = useLocale();
  const [kindFilter, setKindFilter] = useState<'ALL' | StorageErrorKind>('ALL');
  const [opFilter, setOpFilter] = useState<'ALL' | StorageOp>('ALL');

  const errorsQuery = useLiveQuery(
    STORAGE_OPS_KEYS.errors(range),
    () => storageOpsApi.getErrors(range),
    { tier: 'live', enabled: active },
  );

  const columns = useMemo<ColumnDef<StorageErrorDto>[]>(
    () => [
      {
        id: 'at',
        header: t('mon.storage.errors.colTime'),
        accessorKey: 'at',
        meta: { width: '125px' },
        cell: ({ row }) => <RelativeTime value={row.original.at} className="text-xs text-fg-2" />,
      },
      {
        id: 'op',
        header: t('mon.storage.errors.colOp'),
        accessorKey: 'op',
        meta: { width: '82px', mono: true },
        cell: ({ row }) => (
          <Badge tone="info" size="xs" className="font-mono uppercase">
            {row.original.op}
          </Badge>
        ),
      },
      {
        id: 'kind',
        header: t('mon.storage.errors.colKind'),
        accessorKey: 'kind',
        meta: { width: '130px', mono: true },
        cell: ({ row }) => (
          <Badge
            tone={row.original.kind === 'no_space' || row.original.kind === 'connection' ? 'crit' : 'warn'}
            size="xs"
            className="font-mono"
          >
            {row.original.kind}
          </Badge>
        ),
      },
      {
        id: 'key',
        header: t('mon.storage.errors.colKey'),
        accessorKey: 'key',
        meta: { truncate: true },
        cell: ({ row }) => (
          <div className="min-w-0">
            <div className="truncate font-mono text-xs text-fg" title={row.original.key}>
              {row.original.key}
            </div>
            <div className="font-mono text-2xs text-muted">{row.original.container}</div>
          </div>
        ),
      },
      {
        id: 'message',
        header: t('mon.storage.errors.colMessage'),
        accessorKey: 'message',
        meta: { truncate: true },
      },
      {
        id: 'actions',
        header: t('mon.storage.errors.colActions'),
        meta: { align: 'right', width: '110px' },
        cell: ({ row }) =>
          row.original.correlationId ? (
            <Button
              size="xs"
              variant="ghost"
              onClick={() => onOpenLogs(row.original.correlationId)}
            >
              <FileText className="size-3.5" />
              <span>{t('mon.storage.common.openLogs')}</span>
            </Button>
          ) : null,
      },
    ],
    [t, onOpenLogs],
  );

  const items = errorsQuery.data?.items ?? [];
  const filtered = items.filter((e) => {
    if (kindFilter !== 'ALL' && e.kind !== kindFilter) return false;
    if (opFilter !== 'ALL' && e.op !== opFilter) return false;
    return true;
  });

  const kindEntries = errorsQuery.data
    ? (Object.entries(errorsQuery.data.counts) as Array<[StorageErrorKind, number]>).filter(
        ([, c]) => c > 0,
      )
    : [];
  const opEntries = errorsQuery.data
    ? (Object.entries(errorsQuery.data.byOp) as Array<[StorageOp, number]>).filter(
        ([, c]) => c > 0,
      )
    : [];

  return (
    <Panel
      title={t('mon.storage.errors.title')}
      icon={<AlertTriangle className="size-4 text-crit-fg" />}
      hint={t('mon.storage.errors.hint')}
    >
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <div className="flex flex-wrap items-center gap-1">
          <button
            type="button"
            onClick={() => setKindFilter('ALL')}
            className={cn(
              'rounded-lg border px-2.5 py-1 text-xs font-medium transition-colors',
              kindFilter === 'ALL'
                ? 'border-primary bg-primary text-primary-fg'
                : 'border-border bg-panel-2 text-muted hover:text-fg',
            )}
          >
            {t('mon.storage.common.all')}
          </button>
          {kindEntries.map(([k, count]) => (
            <button
              key={k}
              type="button"
              onClick={() => setKindFilter(k)}
              className={cn(
                'rounded-lg border px-2.5 py-1 font-mono text-xs font-medium transition-colors',
                kindFilter === k
                  ? 'border-primary bg-primary text-primary-fg'
                  : 'border-border bg-panel-2 text-muted hover:text-fg',
              )}
            >
              {`${k} (${count})`}
            </button>
          ))}
        </div>

        {opEntries.length > 0 && (
          <div className="flex flex-wrap items-center gap-1 border-l border-border pl-2">
            <button
              type="button"
              onClick={() => setOpFilter('ALL')}
              className={cn(
                'rounded-lg border px-2.5 py-1 text-xs font-medium transition-colors',
                opFilter === 'ALL'
                  ? 'border-primary bg-primary text-primary-fg'
                  : 'border-border bg-panel-2 text-muted hover:text-fg',
              )}
            >
              {t('mon.storage.common.all')}
            </button>
            {opEntries.map(([op, count]) => (
              <button
                key={op}
                type="button"
                onClick={() => setOpFilter(op)}
                className={cn(
                  'rounded-lg border px-2.5 py-1 font-mono text-xs font-medium uppercase transition-colors',
                  opFilter === op
                    ? 'border-primary bg-primary text-primary-fg'
                    : 'border-border bg-panel-2 text-muted hover:text-fg',
                )}
              >
                {`${op} (${count})`}
              </button>
            ))}
          </div>
        )}
      </div>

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
          data={filtered}
          columns={columns}
          getRowId={(r) => `${r.at}-${r.op}-${r.key}`}
          maxHeight={440}
          emptyMessage={t('mon.storage.errors.empty')}
        />
      )}
    </Panel>
  );
};

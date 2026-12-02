import React, { useMemo, useState } from 'react';
import { AlertTriangle, FileText, History } from 'lucide-react';
import { useLiveQuery } from '@core/data';
import { useLocale } from '@core/i18n/index';
import { cn } from '@core/lib/cn';
import { NO_VALUE } from '@core/lib/format';
import { TONE_CLASS, toneOf } from '@core/theme';
import { Badge, Button } from '@core/ui/primitives';
import { DataTable, Panel, PanelState, RelativeTime, type ColumnDef } from '@core/ui/blocks';
import { DATABASE_OPS_KEYS, databaseOpsApi } from '../../services/database-ops.api';
import type { DbErrorKind, DbErrorRecordDto } from '../../types/database-ops.types';

interface DatabaseErrorsTabProps {
  range: string;
  active: boolean;
  onOpenLogs: (correlationId?: string | null, sql?: string) => void;
}

export const DatabaseErrorsTab: React.FC<DatabaseErrorsTabProps> = ({
  range,
  active,
  onOpenLogs,
}) => {
  const { t } = useLocale();
  const [kindFilter, setKindFilter] = useState<'ALL' | DbErrorKind>('ALL');

  const errorsQuery = useLiveQuery(
    DATABASE_OPS_KEYS.errors(range),
    () => databaseOpsApi.getErrors(range),
    { tier: 'live', enabled: active },
  );

  const eventsQuery = useLiveQuery(
    DATABASE_OPS_KEYS.events(range),
    () => databaseOpsApi.getEvents(range),
    { tier: 'live', enabled: active },
  );

  const errorColumns = useMemo<ColumnDef<DbErrorRecordDto>[]>(
    () => [
      {
        id: 'at',
        header: t('mon.database.errors.colTime'),
        accessorKey: 'at',
        meta: { width: '125px' },
        cell: ({ row }) => <RelativeTime value={row.original.at} className="text-xs text-fg-2" />,
      },
      {
        id: 'kind',
        header: t('mon.database.errors.colKind'),
        accessorKey: 'kind',
        meta: { width: '155px' },
        cell: ({ row }) => (
          <Badge
            tone={
              row.original.kind === 'deadlock' || row.original.kind === 'connection'
                ? 'crit'
                : 'warn'
            }
            size="xs"
            className="font-mono"
          >
            {row.original.kind}
          </Badge>
        ),
      },
      {
        id: 'runtime',
        header: t('mon.database.errors.colRuntime'),
        accessorFn: (r) => r.runtime ?? '',
        meta: { width: '100px', mono: true },
        cell: ({ row }) => row.original.runtime ?? NO_VALUE,
      },
      {
        id: 'message',
        header: t('mon.database.errors.colMessage'),
        accessorKey: 'message',
        cell: ({ row }) => (
          <div className="min-w-0">
            <div className="text-xs font-medium text-fg">{row.original.message}</div>
            {row.original.sql && (
              <div className="mt-0.5 truncate font-mono text-2xs text-muted" title={row.original.sql}>
                {row.original.sql}
              </div>
            )}
          </div>
        ),
      },
      {
        id: 'actions',
        header: t('mon.database.errors.colActions'),
        meta: { align: 'right', width: '115px' },
        cell: ({ row }) =>
          row.original.correlationId ? (
            <Button
              size="xs"
              variant="ghost"
              onClick={() => onOpenLogs(row.original.correlationId, row.original.sql)}
            >
              <FileText className="size-3.5" />
              <span>{t('mon.database.common.openLogs')}</span>
            </Button>
          ) : null,
      },
    ],
    [t, onOpenLogs],
  );

  const counts = errorsQuery.data?.counts;
  const items = errorsQuery.data?.items ?? [];
  const filteredErrors =
    kindFilter === 'ALL' ? items : items.filter((e) => e.kind === kindFilter);

  const countEntries = counts
    ? (Object.entries(counts) as Array<[DbErrorKind, number]>).filter(([, c]) => c > 0)
    : [];

  return (
    <div className="flex flex-col gap-4">
      {/* 1. SQL & Constraint Errors */}
      <Panel
        title={t('mon.database.errors.errorsTitle')}
        icon={<AlertTriangle className="size-4 text-crit-fg" />}
        hint={t('mon.database.errors.errorsHint')}
        actions={
          <div className="flex flex-wrap items-center gap-1.5">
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
              {t('mon.database.common.all')}
            </button>
            {countEntries.map(([kind, count]) => (
              <button
                key={kind}
                type="button"
                onClick={() => setKindFilter(kind)}
                className={cn(
                  'rounded-lg border px-2.5 py-1 font-mono text-xs font-medium transition-colors',
                  kindFilter === kind
                    ? 'border-primary bg-primary text-primary-fg'
                    : 'border-border bg-panel-2 text-muted hover:text-fg',
                )}
              >
                {`${kind} (${count})`}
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
            getRowId={(r) => `${r.at}-${r.kind}-${r.sql.slice(0, 20)}`}
            maxHeight={400}
            emptyMessage={t('mon.database.errors.errorsEmpty')}
          />
        )}
      </Panel>

      {/* 2. Events Timeline */}
      <Panel
        title={t('mon.database.errors.eventsTitle')}
        icon={<History className="size-4" />}
        hint={t('mon.database.errors.eventsHint')}
      >
        {eventsQuery.isPending && !eventsQuery.data ? (
          <PanelState status="loading" skeleton="rows" />
        ) : !eventsQuery.data?.length ? (
          <PanelState status="empty" compact message={t('mon.database.errors.eventsEmpty')} />
        ) : (
          <div className="flex flex-col gap-2">
            {eventsQuery.data.map((ev) => {
              const tone = toneOf(ev.severity);
              return (
                <div
                  key={ev.id}
                  className={cn(
                    'flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border border-l-[3px] bg-panel-2 px-3.5 py-2.5 text-xs',
                    tone === 'crit'
                      ? 'border-l-crit'
                      : tone === 'warn'
                        ? 'border-l-warn'
                        : tone === 'ok'
                          ? 'border-l-ok'
                          : 'border-l-info',
                  )}
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge tone={tone} size="xs">
                        {t(`mon.database.status.${ev.severity}`)}
                      </Badge>
                      <span className={cn('font-mono text-2xs font-semibold', TONE_CLASS[tone].fg)}>
                        {ev.type}
                      </span>
                      {ev.runtime && (
                        <Badge tone="unknown" size="xs" className="font-mono">
                          {ev.runtime}
                        </Badge>
                      )}
                      <RelativeTime value={ev.at} className="text-2xs text-faint" />
                    </div>
                    <p className="mt-1 text-fg-2">{ev.message}</p>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </Panel>
    </div>
  );
};

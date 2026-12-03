import React, { useMemo, useState } from 'react';
import { useLiveQuery } from '@core/data';
import { useFormat } from '@core/hooks/useFormat';
import { useLocale } from '@core/i18n/index';
import { NO_VALUE } from '@core/lib/format';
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
  Panel,
  PanelState,
  RelativeTime,
  SearchInput,
  Truncate,
  UsageBar,
  type ColumnDef,
} from '@core/ui/blocks';
import { INCIDENTS_OPS_KEYS, incidentsOpsApi } from '../../services/incidents-ops.api';
import type {
  IncidentPostmortemView,
  IncidentView,
  PostmortemStatus,
} from '../../types/incidents-ops.types';
import {
  postmortemStatusTone,
  severityTone,
  summarizePreventiveActions,
} from './incidents-format';

interface PostmortemsNoiseTabProps {
  onSelectIncident: (incidentId: number) => void;
  onEditPostmortem: (pm: IncidentPostmortemView) => void;
}

export const PostmortemsNoiseTab: React.FC<PostmortemsNoiseTabProps> = ({
  onSelectIncident,
  onEditPostmortem,
}) => {
  const { t } = useLocale();
  const f = useFormat();

  const [pmStatus, setPmStatus] = useState<'__all__' | PostmortemStatus>('__all__');
  const [pmSearch, setPmSearch] = useState('');

  const pmParams = useMemo(
    () => ({
      page: 1,
      limit: 50,
      status: pmStatus === '__all__' ? null : pmStatus,
      search: pmSearch.trim() || null,
    }),
    [pmSearch, pmStatus],
  );

  const pmQuery = useLiveQuery(INCIDENTS_OPS_KEYS.postmortems(pmParams), () =>
    incidentsOpsApi.listPostmortems(pmParams),
  );
  const repeatedQuery = useLiveQuery(
    INCIDENTS_OPS_KEYS.repeatedAlerts,
    incidentsOpsApi.listRepeatedAlerts,
  );

  const pmColumns = useMemo<ColumnDef<IncidentPostmortemView>[]>(
    () => [
      {
        accessorKey: 'incidentCode',
        header: t('mon.incidents.noiseTab.pmColumns.code'),
        meta: { mono: true },
      },
      {
        accessorKey: 'title',
        header: t('mon.incidents.noiseTab.pmColumns.title'),
        cell: ({ row }) => <Truncate text={row.original.title} lines={1} />,
      },
      {
        accessorKey: 'status',
        header: t('mon.incidents.noiseTab.pmColumns.status'),
        cell: ({ row }) => (
          <Badge tone={postmortemStatusTone(row.original.status)} size="xs">
            <span>{t(`mon.incidents.postmortemStatus.${row.original.status}`)}</span>
          </Badge>
        ),
      },
      {
        id: 'actions',
        header: t('mon.incidents.noiseTab.pmColumns.actions'),
        cell: ({ row }) => {
          const sum = summarizePreventiveActions(row.original.preventiveActions);
          if (sum.total === 0) return <span className="text-faint">{NO_VALUE}</span>;
          const pct = Math.round((sum.done / sum.total) * 100);
          return (
            <div className="flex items-center gap-2">
              <UsageBar percent={pct} showValue={false} className="w-20" />
              <span className="font-mono text-2xs tabular-nums text-muted">
                {sum.done}/{sum.total}
              </span>
            </div>
          );
        },
      },
      {
        accessorKey: 'publishedAt',
        header: t('mon.incidents.noiseTab.pmColumns.publishedAt'),
        meta: { align: 'right' },
        cell: ({ row }) => <RelativeTime value={row.original.publishedAt} />,
      },
    ],
    [t],
  );

  const repeatedColumns = useMemo<ColumnDef<IncidentView>[]>(
    () => [
      {
        accessorKey: 'incidentCode',
        header: t('mon.incidents.noiseTab.repeatedColumns.code'),
        meta: { mono: true },
      },
      {
        accessorKey: 'alertCode',
        header: t('mon.incidents.noiseTab.repeatedColumns.alertCode'),
        meta: { mono: true },
      },
      {
        accessorKey: 'severity',
        header: t('mon.incidents.noiseTab.repeatedColumns.severity'),
        cell: ({ row }) => (
          <Badge tone={severityTone(row.original.severity)} size="xs">
            <span className="font-mono font-semibold">{row.original.severity}</span>
          </Badge>
        ),
      },
      {
        accessorKey: 'title',
        header: t('mon.incidents.noiseTab.repeatedColumns.title'),
        cell: ({ row }) => <Truncate text={row.original.title} lines={1} />,
      },
      {
        accessorKey: 'occurrenceCount',
        header: t('mon.incidents.noiseTab.repeatedColumns.occurrences'),
        meta: { align: 'right', mono: true },
        cell: ({ row }) => f.number(row.original.occurrenceCount),
      },
      {
        accessorKey: 'suppressedCount',
        header: t('mon.incidents.noiseTab.repeatedColumns.suppressed'),
        meta: { align: 'right', mono: true },
        cell: ({ row }) => (
          <Badge tone={row.original.suppressedCount > 0 ? 'warn' : 'unknown'} size="xs">
            <span className="font-mono tabular-nums">
              {f.number(row.original.suppressedCount)}
            </span>
          </Badge>
        ),
      },
      {
        accessorKey: 'lastSeenAt',
        header: t('mon.incidents.noiseTab.repeatedColumns.lastSeenAt'),
        meta: { align: 'right' },
        cell: ({ row }) => <RelativeTime value={row.original.lastSeenAt} />,
      },
    ],
    [f, t],
  );

  const pms = pmQuery.data?.data ?? [];
  const repeated = repeatedQuery.data ?? [];

  return (
    <div className="flex flex-col gap-4">
      <Panel
        title={t('mon.incidents.noiseTab.postmortemsTitle')}
        actions={
          <Badge size="xs">
            <span className="font-mono">{f.number(pmQuery.data?.meta?.total ?? pms.length)}</span>
          </Badge>
        }
      >
        <FilterBar
          active={pmStatus !== '__all__' || Boolean(pmSearch)}
          onClear={() => {
            setPmStatus('__all__');
            setPmSearch('');
          }}
        >
          <SearchInput
            value={pmSearch}
            onChange={setPmSearch}
            placeholder={t('mon.incidents.noiseTab.postmortemsSearchPlaceholder')}
            className="w-64"
          />
          <div className="w-40">
            <Select
              value={pmStatus}
              onValueChange={(v) => setPmStatus(v as '__all__' | PostmortemStatus)}
            >
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="__all__">
                  {t('mon.incidents.noiseTab.allStatuses')}
                </SelectItem>
                <SelectItem value="DRAFT">{t('mon.incidents.postmortemStatus.DRAFT')}</SelectItem>
                <SelectItem value="PUBLISHED">
                  {t('mon.incidents.postmortemStatus.PUBLISHED')}
                </SelectItem>
              </SelectContent>
            </Select>
          </div>
        </FilterBar>

        {pmQuery.isPending && !pmQuery.data ? (
          <PanelState status="loading" skeleton="rows" />
        ) : pmQuery.isError && !pmQuery.data ? (
          <PanelState
            status="error"
            error={pmQuery.error}
            onRetry={() => void pmQuery.refetch()}
          />
        ) : (
          <DataTable
            data={pms}
            columns={pmColumns}
            getRowId={(r) => String(r.id)}
            onRowClick={onEditPostmortem}
            emptyMessage={t('mon.incidents.noiseTab.pmEmpty')}
          />
        )}
      </Panel>

      <Panel
        title={t('mon.incidents.noiseTab.repeatedTitle')}
        actions={
          <Badge size="xs">
            <span className="font-mono">{f.number(repeated.length)}</span>
          </Badge>
        }
      >
        {repeatedQuery.isPending && !repeatedQuery.data ? (
          <PanelState status="loading" skeleton="rows" />
        ) : repeatedQuery.isError && !repeatedQuery.data ? (
          <PanelState
            status="error"
            error={repeatedQuery.error}
            onRetry={() => void repeatedQuery.refetch()}
          />
        ) : (
          <DataTable
            data={repeated}
            columns={repeatedColumns}
            getRowId={(r) => String(r.id)}
            rowTone={(r) => severityTone(r.severity)}
            onRowClick={(r) => onSelectIncident(r.id)}
            emptyMessage={t('mon.incidents.noiseTab.repeatedEmpty')}
          />
        )}
      </Panel>
    </div>
  );
};

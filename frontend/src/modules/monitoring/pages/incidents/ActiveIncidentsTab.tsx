import React, { useMemo, useState } from 'react';
import { useFormat } from '@core/hooks/useFormat';
import { useLocale } from '@core/i18n/index';
import { cn } from '@core/lib/cn';
import {
  Badge,
  Button,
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
  StatusDot,
  Truncate,
  type ColumnDef,
} from '@core/ui/blocks';
import { useLiveQuery } from '@core/data';
import { INCIDENTS_OPS_KEYS, incidentsOpsApi } from '../../services/incidents-ops.api';
import {
  ALL_INCIDENT_SEVERITIES,
  ALL_INCIDENT_SOURCES,
  ALL_INCIDENT_STATUSES,
  type IncidentSeverity,
  type IncidentSource,
  type IncidentStatus,
  type IncidentView,
  type ListIncidentsParams,
} from '../../types/incidents-ops.types';
import {
  computeSlaState,
  incidentStatusTone,
  severityTone,
} from './incidents-format';

export type IncidentQuickPreset =
  | 'all'
  | 'open'
  | 'p1'
  | 'p2'
  | 'breached'
  | 'repeated'
  | 'resolved';

interface ActiveIncidentsTabProps {
  preset: IncidentQuickPreset;
  onPresetChange: (preset: IncidentQuickPreset) => void;
  selectedIncidentId: number | null;
  onSelectIncident: (id: number) => void;
}

const PRESETS: readonly IncidentQuickPreset[] = [
  'all',
  'open',
  'p1',
  'p2',
  'breached',
  'repeated',
  'resolved',
];

export const ActiveIncidentsTab: React.FC<ActiveIncidentsTabProps> = ({
  preset,
  onPresetChange,
  selectedIncidentId,
  onSelectIncident,
}) => {
  const { t } = useLocale();
  const f = useFormat();

  const [page, setPage] = useState(1);
  const [searchText, setSearchText] = useState('');
  const [severityFilter, setSeverityFilter] = useState<'__all__' | IncidentSeverity>('__all__');
  const [statusFilter, setStatusFilter] = useState<'__all__' | IncidentStatus>('__all__');
  const [sourceFilter, setSourceFilter] = useState<'__all__' | IncidentSource>('__all__');

  const queryParams = useMemo<ListIncidentsParams>(() => {
    const base: ListIncidentsParams = {
      page,
      limit: 25,
      search: searchText.trim() || null,
      severity: severityFilter === '__all__' ? null : severityFilter,
      status: statusFilter === '__all__' ? null : statusFilter,
      source: sourceFilter === '__all__' ? null : sourceFilter,
    };
    if (preset === 'open' && !base.status) base.status = 'OPEN';
    if (preset === 'p1' && !base.severity) base.severity = 'P1';
    if (preset === 'p2' && !base.severity) base.severity = 'P2';
    if (preset === 'breached') base.slaBreached = true;
    if (preset === 'repeated') base.isRepeated = true;
    if (preset === 'resolved' && !base.status) base.status = 'RESOLVED';
    return base;
  }, [page, preset, searchText, severityFilter, sourceFilter, statusFilter]);

  const listQuery = useLiveQuery(
    INCIDENTS_OPS_KEYS.incidents(queryParams),
    () => incidentsOpsApi.listIncidents(queryParams),
    { tier: 'live' },
  );

  const items = listQuery.data?.data ?? [];
  const meta = listQuery.data?.meta;
  const totalPages = meta?.totalPages ?? 1;
  const currentPage = meta?.page ?? page;
  const totalCount = meta?.total ?? items.length;

  const columns = useMemo<ColumnDef<IncidentView>[]>(
    () => [
      {
        accessorKey: 'incidentCode',
        header: t('mon.incidents.activeTab.columns.code'),
        meta: { mono: true },
      },
      {
        accessorKey: 'severity',
        header: t('mon.incidents.activeTab.columns.severity'),
        cell: ({ row }) => {
          const sev = row.original.severity;
          const tone = severityTone(sev);
          return (
            <Badge tone={tone} size="xs">
              <StatusDot tone={tone} size="xs" />
              <span className="font-mono font-semibold">{sev}</span>
            </Badge>
          );
        },
      },
      {
        id: 'title',
        header: t('mon.incidents.activeTab.columns.title'),
        cell: ({ row }) => {
          const item = row.original;
          return (
            <div className="flex min-w-0 flex-col gap-0.5">
              <Truncate text={item.title} lines={1} className="font-medium text-fg" />
              <div className="flex flex-wrap items-center gap-1.5 text-2xs text-muted">
                <span className="font-mono">{item.alertCode}</span>
                <Badge size="xs">
                  <span>{t(`mon.incidents.source.${item.source}`)}</span>
                </Badge>
              </div>
            </div>
          );
        },
      },
      {
        accessorKey: 'status',
        header: t('mon.incidents.activeTab.columns.status'),
        cell: ({ row }) => {
          const st = row.original.status;
          const tone = incidentStatusTone(st);
          return (
            <Badge tone={tone} size="xs">
              <StatusDot tone={tone} size="xs" />
              <span>{t(`mon.incidents.status.${st}`)}</span>
            </Badge>
          );
        },
      },
      {
        id: 'sla',
        header: t('mon.incidents.activeTab.columns.sla'),
        cell: ({ row }) => {
          const r = row.original;
          const sla = computeSlaState(r.slaDueAt, r.slaBreached, r.status);
          const tone =
            sla.kind === 'breached'
              ? 'crit'
              : sla.kind === 'due_soon'
                ? 'warn'
                : sla.kind === 'met'
                  ? 'ok'
                  : 'info';
          const text =
            sla.kind === 'breached'
              ? t('mon.incidents.sla.breached', { min: sla.minutes ?? 0 })
              : sla.kind === 'due_soon' || sla.kind === 'on_track'
                ? t('mon.incidents.sla.dueIn', { min: sla.minutes ?? 0 })
                : sla.kind === 'met'
                  ? t('mon.incidents.sla.met')
                  : t('mon.incidents.sla.none');
          return (
            <Badge tone={tone} size="xs">
              <span className="font-mono tabular-nums">{text}</span>
            </Badge>
          );
        },
      },
      {
        accessorKey: 'ownerUserId',
        header: t('mon.incidents.activeTab.columns.owner'),
        meta: { mono: true },
        cell: ({ row }) =>
          t('mon.incidents.activeTab.ownerValue', { id: row.original.ownerUserId }),
      },
      {
        id: 'repeats',
        header: t('mon.incidents.activeTab.columns.repeats'),
        meta: { align: 'right', mono: true },
        cell: ({ row }) => {
          const r = row.original;
          return (
            <span className={cn(r.isRepeated ? 'text-warn-fg font-semibold' : 'text-muted')}>
              {t('mon.incidents.activeTab.repeatsFormat', {
                occ: r.occurrenceCount,
                sup: r.suppressedCount,
              })}
            </span>
          );
        },
      },
      {
        accessorKey: 'updatedAt',
        header: t('mon.incidents.activeTab.columns.updatedAt'),
        meta: { align: 'right' },
        cell: ({ row }) => <RelativeTime value={row.original.updatedAt} />,
      },
    ],
    [t],
  );

  const clearAll = () => {
    onPresetChange('all');
    setSearchText('');
    setSeverityFilter('__all__');
    setStatusFilter('__all__');
    setSourceFilter('__all__');
    setPage(1);
  };

  const anyFilter =
    preset !== 'all' ||
    Boolean(searchText.trim()) ||
    severityFilter !== '__all__' ||
    statusFilter !== '__all__' ||
    sourceFilter !== '__all__';

  return (
    <div className="flex flex-col gap-3">
      {/* Quick Filter Pills */}
      <div className="flex flex-wrap items-center gap-1.5">
        {PRESETS.map((p) => {
          const active = preset === p;
          const isAlert = p === 'p1' || p === 'breached';
          return (
            <button
              key={p}
              type="button"
              onClick={() => {
                onPresetChange(p);
                setSeverityFilter('__all__');
                setStatusFilter('__all__');
                setPage(1);
              }}
              className={cn(
                'rounded-full border px-2.5 py-1 text-xs font-medium transition-colors',
                active
                  ? isAlert
                    ? 'border-crit-border bg-crit-bg text-crit-fg'
                    : 'border-primary-bg bg-primary-bg/15 text-fg'
                  : 'border-border bg-panel text-muted hover:border-border-strong hover:text-fg',
              )}
            >
              <span>{t(`mon.incidents.activeTab.pills.${p}`)}</span>
            </button>
          );
        })}
      </div>

      <FilterBar active={anyFilter} onClear={clearAll} className="mb-0">
        <SearchInput
          value={searchText}
          onChange={(v) => {
            setSearchText(v);
            setPage(1);
          }}
          placeholder={t('mon.incidents.activeTab.searchPlaceholder')}
          className="w-64"
        />

        <div className="w-40">
          <Select
            value={severityFilter}
            onValueChange={(v) => {
              setSeverityFilter(v as '__all__' | IncidentSeverity);
              setPage(1);
            }}
          >
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="__all__">
                {t('mon.incidents.activeTab.allSeverities')}
              </SelectItem>
              {ALL_INCIDENT_SEVERITIES.map((s) => (
                <SelectItem key={s} value={s}>
                  {t(`mon.incidents.severity.${s}`)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <div className="w-40">
          <Select
            value={statusFilter}
            onValueChange={(v) => {
              setStatusFilter(v as '__all__' | IncidentStatus);
              setPage(1);
            }}
          >
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="__all__">
                {t('mon.incidents.activeTab.allStatuses')}
              </SelectItem>
              {ALL_INCIDENT_STATUSES.map((st) => (
                <SelectItem key={st} value={st}>
                  {t(`mon.incidents.status.${st}`)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <div className="w-40">
          <Select
            value={sourceFilter}
            onValueChange={(v) => {
              setSourceFilter(v as '__all__' | IncidentSource);
              setPage(1);
            }}
          >
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="__all__">
                {t('mon.incidents.activeTab.allSources')}
              </SelectItem>
              {ALL_INCIDENT_SOURCES.map((src) => (
                <SelectItem key={src} value={src}>
                  {t(`mon.incidents.source.${src}`)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </FilterBar>

      <Panel
        title={t('mon.incidents.tabs.active')}
        actions={
          meta ? (
            <Badge size="xs">
              <span className="font-mono tabular-nums">{f.number(meta.total)}</span>
            </Badge>
          ) : undefined
        }
      >
        {listQuery.isPending && !listQuery.data ? (
          <PanelState status="loading" skeleton="rows" />
        ) : listQuery.isError && !listQuery.data ? (
          <PanelState
            status="error"
            error={listQuery.error}
            onRetry={() => void listQuery.refetch()}
          />
        ) : (
          <>
            <DataTable
              data={items}
              columns={columns}
              getRowId={(r) => String(r.id)}
              activeRowId={selectedIncidentId ? String(selectedIncidentId) : null}
              rowTone={(r) =>
                r.slaBreached
                  ? 'crit'
                  : r.status === 'OPEN'
                    ? severityTone(r.severity)
                    : incidentStatusTone(r.status)
              }
              onRowClick={(r) => onSelectIncident(r.id)}
              emptyMessage={t('mon.incidents.activeTab.empty')}
            />

            {totalPages > 1 && (
              <div className="mt-3 flex items-center justify-between border-t border-border pt-3 text-xs text-muted">
                <span>
                  {t('mon.incidents.activeTab.pageInfo', {
                    page: currentPage,
                    totalPages,
                    total: f.number(totalCount),
                  })}
                </span>
                <div className="flex items-center gap-2">
                  <Button
                    size="xs"
                    variant="secondary"
                    disabled={page <= 1}
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                  >
                    <span>{t('mon.incidents.activeTab.prevPage')}</span>
                  </Button>
                  <Button
                    size="xs"
                    variant="secondary"
                    disabled={page >= totalPages}
                    onClick={() => setPage((p) => p + 1)}
                  >
                    <span>{t('mon.incidents.activeTab.nextPage')}</span>
                  </Button>
                </div>
              </div>
            )}
          </>
        )}
      </Panel>
    </div>
  );
};

import React, { useMemo, useState } from 'react';
import { createColumnHelper } from '@tanstack/react-table';
import { useLocale } from '@core/i18n/index';
import { NO_VALUE } from '@core/lib/format';
import { useFormat } from '@core/hooks/useFormat';
import { Badge, ToggleGroup, ToggleGroupItem } from '@core/ui/primitives';
import { DataTable, FilterBar, Panel, QueryView, SearchInput, StatGrid, StatTile, StatusDot } from '@core/ui/blocks';
import type { InstalledModule } from '../../types/packages.types';
import { useInstalledModulesQuery } from './usePackages';

const col = createColumnHelper<InstalledModule>();

type StatusFilter = 'all' | 'enabled' | 'disabled';

export const InstalledModulesView: React.FC = () => {
  const { t } = useLocale();
  const f = useFormat();
  const query = useInstalledModulesQuery();
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [teamFilter, setTeamFilter] = useState<string>('all');
  const data = query.data;

  const teams = useMemo(() => {
    const unique = new Set<string>();
    for (const m of data?.items ?? []) {
      if (m.ownership?.team && m.ownership.team !== 'unassigned') {
        unique.add(m.ownership.team);
      }
    }
    return [...unique].sort((a, b) => a.localeCompare(b));
  }, [data?.items]);

  const rows = useMemo(() => {
    const q = search.trim().toLowerCase();
    return (data?.items ?? []).filter(
      (m) =>
        (statusFilter === 'all' || m.status === statusFilter) &&
        (teamFilter === 'all' || m.ownership?.team === teamFilter) &&
        (!q ||
          [
            m.name,
            m.displayName,
            m.category,
            m.ownership?.team ?? '',
            m.ownership?.teamName ?? '',
            ...(m.ownership?.reviewers ?? []),
            ...m.dependencies,
          ].some((s) => s.toLowerCase().includes(q))),
    );
  }, [data?.items, statusFilter, teamFilter, search]);

  const columns = useMemo(
    () => [
      col.accessor('displayName', {
        header: t('gov.modules.col.name'),
        cell: (c) => {
          const m = c.row.original;
          return (
            <div className="min-w-0">
              <div className="truncate font-medium text-fg">{m.displayName}</div>
              <div className="truncate font-mono text-2xs text-faint">{m.name}</div>
            </div>
          );
        },
        meta: { width: '24%' },
      }),
      col.accessor('version', {
        header: t('gov.modules.col.version'),
        cell: (c) => <span className="font-mono text-xs">{c.getValue()}</span>,
        meta: { width: '7rem' },
      }),
      col.accessor('type', {
        header: t('gov.modules.col.type'),
        cell: (c) => (
          <Badge tone={c.getValue() === 'project' ? 'info' : undefined}>
            {t(c.getValue() === 'project' ? 'gov.modules.typeProject' : 'gov.modules.typeCore')}
          </Badge>
        ),
        meta: { width: '7rem' },
      }),
      col.accessor('status', {
        header: t('gov.modules.col.status'),
        cell: (c) => (
          <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
            <StatusDot tone={c.getValue() === 'enabled' ? 'ok' : 'unknown'} />
            {t(c.getValue() === 'enabled' ? 'gov.modules.statusEnabled' : 'gov.modules.statusDisabled')}
          </span>
        ),
        meta: { width: '8rem' },
      }),
      col.accessor('category', {
        header: t('gov.modules.col.category'),
        cell: (c) => <Badge>{c.getValue()}</Badge>,
        meta: { width: '9rem' },
      }),
      col.accessor((m) => m.ownership?.team ?? '', {
        id: 'owner',
        header: t('gov.modules.col.owner'),
        cell: (c) => {
          const own = c.row.original.ownership;
          if (!own || own.source === 'unassigned') {
            return <Badge tone="warn">{t('gov.modules.unassigned')}</Badge>;
          }
          return (
            <div className="min-w-0">
              <div className="truncate font-mono text-xs text-fg">{own.team}</div>
              <div className="truncate text-2xs text-faint">
                {own.escalationChannel} · {own.reviewSla}
              </div>
            </div>
          );
        },
        meta: { width: '13rem' },
      }),
      col.accessor((m) => m.dependencies.join(', '), {
        id: 'dependencies',
        header: t('gov.modules.col.dependencies'),
        cell: (c) => (
          <span className="block truncate font-mono text-2xs text-muted">
            {c.getValue() || NO_VALUE}
          </span>
        ),
        meta: { truncate: true },
      }),
      col.accessor('tablesCount', {
        header: t('gov.modules.col.tables'),
        cell: (c) => (c.getValue() > 0 ? f.number(c.getValue()) : NO_VALUE),
        meta: { align: 'right', mono: true, width: '6rem' },
      }),
    ],
    [t, f],
  );

  return (
    <>
      <StatGrid columns={4}>
        <StatTile label={t('gov.modules.kpi.total')} value={data ? f.number(data.summary.total) : NO_VALUE} loading={query.isPending} />
        <StatTile label={t('gov.modules.kpi.enabled')} value={data ? f.number(data.summary.enabled) : NO_VALUE} tone="ok" loading={query.isPending} />
        <StatTile label={t('gov.modules.kpi.disabled')} value={data ? f.number(data.summary.disabled) : NO_VALUE} tone={data && data.summary.disabled > 0 ? 'warn' : undefined} loading={query.isPending} />
        <StatTile label={t('gov.modules.kpi.project')} value={data ? f.number(data.summary.project) : NO_VALUE} loading={query.isPending} />
      </StatGrid>

      <FilterBar
        active={Boolean(search) || statusFilter !== 'all' || teamFilter !== 'all'}
        onClear={() => {
          setSearch('');
          setStatusFilter('all');
          setTeamFilter('all');
        }}
      >
        <ToggleGroup
          type="single"
          value={statusFilter}
          onValueChange={(v) => v && setStatusFilter(v as StatusFilter)}
          aria-label={t('gov.modules.col.status')}
        >
          <ToggleGroupItem value="all">{t('gov.modules.filterAll')}</ToggleGroupItem>
          <ToggleGroupItem value="enabled">{t('gov.modules.filterEnabled')}</ToggleGroupItem>
          <ToggleGroupItem value="disabled">{t('gov.modules.filterDisabled')}</ToggleGroupItem>
        </ToggleGroup>
        {teams.length > 0 && (
          <ToggleGroup
            type="single"
            value={teamFilter}
            onValueChange={(v) => v && setTeamFilter(v)}
            aria-label={t('gov.modules.col.owner')}
            className="max-w-full overflow-x-auto"
          >
            <ToggleGroupItem value="all">{t('gov.modules.allTeams')}</ToggleGroupItem>
            {teams.map((team) => (
              <ToggleGroupItem key={team} value={team}>
                {team}
              </ToggleGroupItem>
            ))}
          </ToggleGroup>
        )}
        <SearchInput value={search} onChange={setSearch} placeholder={t('gov.modules.search')} className="w-72 max-sm:w-full" />
      </FilterBar>

      <Panel flush>
        <QueryView query={query} isEmpty={(d) => d.items.length === 0} emptyMessage={t('gov.modules.empty')}>
          {() => (
            <DataTable
              data={rows}
              columns={columns}
              getRowId={(m) => m.name}
              rowTone={(m) => (m.status === 'disabled' ? 'warn' : undefined)}
              emptyMessage={t('ui.table.noMatch')}
            />
          )}
        </QueryView>
      </Panel>
    </>
  );
};

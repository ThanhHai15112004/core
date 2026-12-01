import React, { useMemo, useState } from 'react';
import { ShieldCheck, Wrench } from 'lucide-react';
import { useLocale } from '@core/i18n/index';
import { NO_VALUE } from '@core/lib/format';
import { cn } from '@core/lib/cn';
import { toneOf } from '@core/theme';
import { Badge, Button, Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@core/ui/primitives';
import { DataTable, Panel, PanelState, SearchInput, StatusDot, type ColumnDef } from '@core/ui/blocks';
import type {
  InstalledModuleDto,
  OwnershipAuditReportDto,
  PackageSummaryDto,
} from '../../types/system-ops.types';
import { PackageActionDrawer } from './PackageActionDrawer';
import { ModuleDetailDrawer, OwnershipAuditDrawer } from './ModuleDetailDrawer';

interface PackagesModulesTabProps {
  packages: PackageSummaryDto[] | undefined;
  packagesLoading: boolean;
  packagesError: unknown;
  onRetryPackages: () => void;
  modules: InstalledModuleDto[];
  modulesLoading: boolean;
  ownership: OwnershipAuditReportDto | undefined;
}

type TypeFilter = 'all' | 'core' | 'project';

export const PackagesModulesTab: React.FC<PackagesModulesTabProps> = ({
  packages,
  packagesLoading,
  packagesError,
  onRetryPackages,
  modules,
  modulesLoading,
  ownership,
}) => {
  const { t } = useLocale();
  const [selectedPkg, setSelectedPkg] = useState<PackageSummaryDto | null>(null);
  const [selectedMod, setSelectedMod] = useState<InstalledModuleDto | null>(null);
  const [ownershipOpen, setOwnershipOpen] = useState(false);

  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState<TypeFilter>('all');
  const [teamFilter, setTeamFilter] = useState('all');

  const teams = useMemo(() => {
    const map = new Map<string, string>();
    for (const m of modules) {
      if (m.ownership?.team) map.set(m.ownership.team, m.ownership.teamName || m.ownership.team);
    }
    return [...map.entries()].sort((a, b) => a[0].localeCompare(b[0]));
  }, [modules]);

  const coreCount = useMemo(() => modules.filter((m) => m.type === 'core').length, [modules]);
  const projectCount = useMemo(() => modules.filter((m) => m.type === 'project').length, [modules]);

  const filteredModules = useMemo(() => {
    const q = search.trim().toLowerCase();
    return modules.filter((m) => {
      if (typeFilter !== 'all' && m.type !== typeFilter) return false;
      if (teamFilter !== 'all' && m.ownership?.team !== teamFilter) return false;
      if (!q) return true;
      return (
        m.name.toLowerCase().includes(q) ||
        m.displayName.toLowerCase().includes(q) ||
        (m.description?.toLowerCase().includes(q) ?? false) ||
        (m.ownership?.team.toLowerCase().includes(q) ?? false)
      );
    });
  }, [modules, search, typeFilter, teamFilter]);

  const columns: ColumnDef<InstalledModuleDto>[] = useMemo(
    () => [
      {
        accessorKey: 'name',
        header: t('mon.releases.modules.colModule'),
        cell: ({ row }) => (
          <div className="min-w-0">
            <div className="truncate text-xs font-medium text-fg">{row.original.displayName}</div>
            <div className="truncate font-mono text-2xs text-faint">{row.original.name}</div>
          </div>
        ),
      },
      {
        accessorKey: 'version',
        header: t('mon.releases.modules.colVersion'),
        meta: { mono: true, width: '96px' },
        cell: ({ row }) => `v${row.original.version}`,
      },
      {
        accessorKey: 'type',
        header: t('mon.releases.modules.colType'),
        meta: { width: '96px' },
        cell: ({ row }) => (
          <Badge tone={row.original.type === 'core' ? 'info' : 'warn'} size="xs">
            {t(row.original.type === 'core' ? 'mon.releases.modules.typeCore' : 'mon.releases.modules.typeProject')}
          </Badge>
        ),
      },
      {
        id: 'team',
        accessorFn: (r) => r.ownership?.team ?? '',
        header: t('mon.releases.modules.colTeam'),
        meta: { truncate: true, mono: true },
        cell: ({ row }) => row.original.ownership?.team ?? NO_VALUE,
      },
      {
        accessorKey: 'tablesCount',
        header: t('mon.releases.modules.colTables'),
        meta: { align: 'right', mono: true, width: '120px' },
        cell: ({ row }) => (
          <span className="inline-flex items-center gap-1.5">
            <span>{row.original.tablesCount}</span>
            {row.original.hasMigrations && (
              <Badge tone="unknown" size="xs">
                {t('mon.releases.modules.migrationBadge')}
              </Badge>
            )}
          </span>
        ),
      },
      {
        accessorKey: 'status',
        header: t('mon.releases.modules.colStatus'),
        meta: { align: 'right', width: '100px' },
        cell: ({ row }) => (
          <Badge tone={row.original.status === 'enabled' ? 'ok' : 'unknown'} size="xs">
            {t(row.original.status === 'enabled' ? 'mon.releases.modules.statusEnabled' : 'mon.releases.modules.statusDisabled')}
          </Badge>
        ),
      },
    ],
    [t],
  );

  return (
    <div className="flex flex-col gap-4">
      {/* 1. 12 Infrastructure Packages */}
      <Panel title={t('mon.releases.packages.title')} hint={t('mon.releases.packages.hint')}>
        {packagesLoading && !packages ? (
          <PanelState status="loading" skeleton="block" />
        ) : packagesError && !packages ? (
          <PanelState status="error" error={packagesError} onRetry={onRetryPackages} />
        ) : !packages || packages.length === 0 ? (
          <PanelState status="empty" compact message={t('mon.releases.packages.empty')} />
        ) : (
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {packages.map((pkg) => {
              const tone = toneOf(pkg.statusReport.status);
              return (
                <button
                  key={pkg.packageId}
                  type="button"
                  onClick={() => setSelectedPkg(pkg)}
                  className="flex min-w-0 flex-col justify-between gap-2 rounded-md border border-border bg-bg p-3 text-left transition-colors hover:border-border-strong hover:bg-panel-2"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="flex min-w-0 items-center gap-2">
                      <StatusDot tone={tone} size="sm" />
                      <span className="truncate text-xs font-semibold text-fg">{pkg.displayName}</span>
                    </span>
                    {pkg.actions.length > 0 ? (
                      <Badge tone="info" size="xs" className="shrink-0 font-mono">
                        <Wrench className="size-2.5" />
                        {t('mon.releases.packages.actionsCount', { count: pkg.actions.length })}
                      </Badge>
                    ) : (
                      <span className="shrink-0 font-mono text-2xs text-faint">
                        {t('mon.releases.packages.noActions')}
                      </span>
                    )}
                  </div>
                  <p
                    className={cn(
                      'line-clamp-2 font-mono text-2xs',
                      tone === 'crit' ? 'text-crit-fg' : tone === 'warn' ? 'text-warn-fg' : 'text-muted',
                    )}
                    title={pkg.statusReport.summary}
                  >
                    {pkg.statusReport.summary}
                  </p>
                </button>
              );
            })}
          </div>
        )}
      </Panel>

      {/* 2. 61 Installed Modules + Ownership Audit */}
      <Panel
        flush
        title={t('mon.releases.modules.title')}
        actions={
          ownership && (
            <div className="flex items-center gap-2">
              <Badge tone={ownership.codeownersInSync ? 'ok' : 'warn'} size="xs">
                {t(ownership.codeownersInSync ? 'mon.releases.modules.codeownersSync' : 'mon.releases.modules.codeownersDrift')}
              </Badge>
              <Button size="xs" variant="secondary" onClick={() => setOwnershipOpen(true)}>
                <ShieldCheck />
                <span>{t('mon.releases.modules.ownershipAuditBtn')}</span>
              </Button>
            </div>
          )
        }
      >
        <div className="flex flex-wrap items-center gap-2 border-b border-border px-3 py-2.5">
          <SearchInput
            value={search}
            onChange={setSearch}
            placeholder={t('mon.releases.modules.searchPlaceholder')}
            className="w-60 flex-1 sm:flex-none"
          />

          <div className="inline-flex h-8 items-center rounded-md border border-border-strong bg-bg p-0.5">
            {(
              [
                ['all', t('mon.releases.modules.filterAll', { count: modules.length })],
                ['core', t('mon.releases.modules.filterCore', { count: coreCount })],
                ['project', t('mon.releases.modules.filterProject', { count: projectCount })],
              ] as const
            ).map(([val, label]) => (
              <button
                key={val}
                type="button"
                onClick={() => setTypeFilter(val)}
                className={cn(
                  'h-full rounded-sm px-2.5 text-xs transition-colors',
                  typeFilter === val ? 'bg-panel-3 font-medium text-fg' : 'text-muted hover:text-fg',
                )}
              >
                {label}
              </button>
            ))}
          </div>

          {teams.length > 0 && (
            <Select value={teamFilter} onValueChange={setTeamFilter}>
              <SelectTrigger className="h-8 w-52 text-xs">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">{t('mon.releases.modules.teamAll')}</SelectItem>
                {teams.map(([handle]) => (
                  <SelectItem key={handle} value={handle}>
                    {handle}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}
        </div>

        {modulesLoading && modules.length === 0 ? (
          <div className="p-3">
            <PanelState status="loading" skeleton="rows" />
          </div>
        ) : (
          <DataTable
            data={filteredModules}
            columns={columns}
            getRowId={(r) => r.name}
            onRowClick={setSelectedMod}
            activeRowId={selectedMod?.name}
            maxHeight={480}
            virtual={filteredModules.length > 40}
          />
        )}
      </Panel>

      <PackageActionDrawer pkg={selectedPkg} onClose={() => setSelectedPkg(null)} />
      <ModuleDetailDrawer mod={selectedMod} onClose={() => setSelectedMod(null)} />
      <OwnershipAuditDrawer open={ownershipOpen} report={ownership} onClose={() => setOwnershipOpen(false)} />
    </div>
  );
};

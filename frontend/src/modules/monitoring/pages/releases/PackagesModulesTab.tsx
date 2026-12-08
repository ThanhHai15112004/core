import React, { useDeferredValue, useMemo, useState } from 'react';
import { Boxes, CircleAlert, Layers, ShieldCheck, Wrench } from 'lucide-react';
import { useAppMutation } from '@core/data';
import { useLocale } from '@core/i18n/index';
import { NO_VALUE } from '@core/lib/format';
import { cn } from '@core/lib/cn';
import { toneOf } from '@core/theme';
import {
  Badge,
  Button,
  Hint,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Switch,
} from '@core/ui/primitives';
import { DataTable, Panel, PanelState, SearchInput, StatusDot, type ColumnDef } from '@core/ui/blocks';
import { MONITORING_KEYS } from '../../context/monitoring-context';
import { SYSTEM_OPS_KEYS, systemOpsApi } from '../../services/system-ops.api';
import type {
  InfraCapabilityKeyDto,
  InfraCapabilityViewDto,
  InstalledModuleDto,
  ModuleStateViewDto,
  ModuleStatesListResponseDto,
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
  modulesError: unknown;
  onRetryModules: () => void;
  moduleStates?: ModuleStatesListResponseDto | undefined;
  ownership: OwnershipAuditReportDto | undefined;
}

const PACKAGE_TO_INFRA_CAPABILITY: Readonly<Record<string, InfraCapabilityKeyDto>> = {
  redis: 'redis',
  queue: 'queue',
  messaging: 'queue',
  metrics: 'metrics',
  tracing: 'tracing',
  cache: 'cache',
  storage: 'storage',
  runtime: 'runtime-agent',
  logging: 'log-stream',
};

type TypeFilter = 'all' | 'core' | 'project';

const PACKAGE_STATUS_ORDER: Record<PackageSummaryDto['statusReport']['status'], number> = {
  error: 0,
  warning: 1,
  healthy: 2,
  idle: 3,
};

export const PackagesModulesTab: React.FC<PackagesModulesTabProps> = ({
  packages,
  packagesLoading,
  packagesError,
  onRetryPackages,
  modules,
  modulesLoading,
  modulesError,
  onRetryModules,
  moduleStates,
  ownership,
}) => {
  const { t } = useLocale();
  const [selectedPkg, setSelectedPkg] = useState<PackageSummaryDto | null>(null);
  const [selectedMod, setSelectedMod] = useState<InstalledModuleDto | null>(null);
  const [ownershipOpen, setOwnershipOpen] = useState(false);

  const [search, setSearch] = useState('');
  const deferredSearch = useDeferredValue(search);
  const [typeFilter, setTypeFilter] = useState<TypeFilter>('all');
  const [teamFilter, setTeamFilter] = useState('all');

  const capByKey = useMemo(() => {
    const map = new Map<InfraCapabilityKeyDto, InfraCapabilityViewDto>();
    for (const cap of moduleStates?.capabilities ?? []) {
      map.set(cap.key, cap);
    }
    return map;
  }, [moduleStates]);

  const moduleStateByName = useMemo(() => {
    const map = new Map<string, ModuleStateViewDto>();
    for (const m of moduleStates?.modules ?? []) {
      map.set(m.name, m);
    }
    return map;
  }, [moduleStates]);

  const toggleInfraMut = useAppMutation({
    mutationFn: (vars: { key: InfraCapabilityKeyDto; enabled: boolean }) =>
      systemOpsApi.toggleInfraCapability(vars.key, { enabled: vars.enabled }),
    invalidate: [
      SYSTEM_OPS_KEYS.moduleStates,
      SYSTEM_OPS_KEYS.packages,
      SYSTEM_OPS_KEYS.modules,
      SYSTEM_OPS_KEYS.systemInfo,
      MONITORING_KEYS.overview,
    ],
    success: (res, vars) =>
      t(
        res.requiresRestart
          ? 'mon.releases.packages.infraToggleRestartSuccess'
          : 'mon.releases.packages.infraToggleSuccess',
        { key: vars.key },
      ),
    error: t('mon.releases.packages.infraToggleError'),
  });

  const toggleModuleMut = useAppMutation({
    mutationFn: (vars: { name: string; enabled: boolean }) =>
      systemOpsApi.toggleModuleState(vars.name, { enabled: vars.enabled }),
    invalidate: [
      SYSTEM_OPS_KEYS.moduleStates,
      SYSTEM_OPS_KEYS.modules,
      SYSTEM_OPS_KEYS.systemInfo,
      MONITORING_KEYS.overview,
    ],
    success: (_res, vars) => t('mon.releases.modules.toggleSuccess', { module: vars.name }),
    error: t('mon.releases.modules.toggleError'),
  });

  const sortedPackages = useMemo(() => {
    if (!packages) return [];
    return [...packages].sort((a, b) => {
      const rankDiff =
        (PACKAGE_STATUS_ORDER[a.statusReport.status] ?? 9) -
        (PACKAGE_STATUS_ORDER[b.statusReport.status] ?? 9);
      if (rankDiff !== 0) return rankDiff;
      return a.displayName.localeCompare(b.displayName);
    });
  }, [packages]);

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
    const q = deferredSearch.trim().toLowerCase();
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
  }, [modules, deferredSearch, typeFilter, teamFilter]);

  const columns: ColumnDef<InstalledModuleDto>[] = useMemo(
    () => [
      {
        accessorKey: 'name',
        header: t('mon.releases.modules.colModule'),
        cell: ({ row }) => (
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <span className="truncate text-xs font-semibold text-fg">{row.original.displayName}</span>
              {row.original.description && (
                <Hint content={row.original.description}>
                  <span
                    className="inline-flex shrink-0 cursor-help items-center text-muted transition-colors hover:text-info-fg"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <CircleAlert className="size-3.5" />
                  </span>
                </Hint>
              )}
            </div>
            <div className="truncate font-mono text-2xs text-muted">{row.original.name}</div>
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
        meta: { align: 'right', width: '132px' },
        cell: ({ row }) => (
          <span className="inline-flex items-center gap-1.5 tabular-nums">
            <span className="font-mono text-xs">{row.original.tablesCount}</span>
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
        meta: { align: 'right', width: '136px' },
        cell: ({ row }) => {
          const st = moduleStateByName.get(row.original.name);
          return (
            <div className="inline-flex items-center justify-end gap-1.5">
              {st?.requiresRestart && (
                <Badge tone="warn" size="xs">
                  {t('mon.releases.modules.restartRequiredBadge')}
                </Badge>
              )}
              <Badge tone={row.original.status === 'enabled' ? 'ok' : 'unknown'} size="xs">
                {t(row.original.status === 'enabled' ? 'mon.releases.modules.statusEnabled' : 'mon.releases.modules.statusDisabled')}
              </Badge>
            </div>
          );
        },
      },
      {
        id: 'toggle',
        header: t('mon.releases.modules.colToggle'),
        enableSorting: false,
        meta: { align: 'right', width: '88px' },
        cell: ({ row }) => {
          const st = moduleStateByName.get(row.original.name);
          const isLocked = Boolean(st?.isLocked);
          const checked = st ? st.runtimeEnabled : row.original.status === 'enabled';
          const busy =
            toggleModuleMut.isPending && toggleModuleMut.variables?.name === row.original.name;
          const missingInfra = st?.missingInfra ?? [];
          const control = (
            <div
              onClick={(e) => e.stopPropagation()}
              className="inline-flex items-center justify-end"
            >
              <Switch
                aria-label={row.original.name}
                checked={checked}
                disabled={isLocked || busy || !moduleStates}
                onCheckedChange={(next) =>
                  toggleModuleMut.mutate({ name: row.original.name, enabled: next })
                }
              />
            </div>
          );

          if (isLocked) {
            return (
              <Hint content={t('mon.releases.modules.lockedHint')}>
                <span className="inline-flex">{control}</span>
              </Hint>
            );
          }
          if (missingInfra.length > 0) {
            return (
              <Hint
                content={t('mon.releases.modules.blockedByInfraHint', {
                  infra: missingInfra.join(', '),
                })}
              >
                <span className="inline-flex">{control}</span>
              </Hint>
            );
          }
          return control;
        },
      },
    ],
    [t, moduleStateByName, moduleStates, toggleModuleMut],
  );

  return (
    <div className="flex flex-col gap-4">
      {/* 1. Infrastructure Packages */}
      <Panel
        title={t('mon.releases.packages.title')}
        icon={<Boxes className="size-4" />}
        hint={t('mon.releases.packages.hint')}
        actions={
          <Badge tone="ok" size="xs">
            {t('mon.releases.common.actionable')}
          </Badge>
        }
      >
        {packagesLoading && !packages ? (
          <PanelState status="loading" skeleton="block" />
        ) : packagesError && !packages ? (
          <PanelState status="error" error={packagesError} onRetry={onRetryPackages} />
        ) : sortedPackages.length === 0 ? (
          <PanelState status="empty" compact message={t('mon.releases.packages.empty')} />
        ) : (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {sortedPackages.map((pkg) => {
              const tone = toneOf(pkg.statusReport.status);
              const capKey = PACKAGE_TO_INFRA_CAPABILITY[pkg.packageId];
              const cap = capKey ? capByKey.get(capKey) : undefined;
              const infraBusy =
                Boolean(capKey) &&
                toggleInfraMut.isPending &&
                toggleInfraMut.variables?.key === capKey;
              return (
                <button
                  key={pkg.packageId}
                  type="button"
                  onClick={() => setSelectedPkg(pkg)}
                  className={cn(
                    'flex min-w-0 flex-col justify-between gap-2.5 rounded-xl border border-border bg-panel-2/60 p-3.5 text-left shadow-sm transition-all hover:border-border-strong hover:bg-panel-2 hover:shadow-md',
                    tone === 'crit' && 'border-l-[3px] border-l-crit border-crit-border/60',
                    tone === 'warn' && 'border-l-[3px] border-l-warn border-warn-border/60',
                  )}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <StatusDot tone={tone} size="sm" />
                        <span className="truncate text-sm font-semibold text-fg">{pkg.displayName}</span>
                      </div>
                      <div className="mt-0.5 truncate pl-4 font-mono text-2xs text-muted">{pkg.packageId}</div>
                    </div>
                    <div className="flex shrink-0 items-center gap-1.5">
                      {cap && capKey && (
                        <Hint
                          content={
                            cap.requiresRestart
                              ? t('mon.releases.packages.infraRestartNote')
                              : t('mon.releases.packages.infraToggleHint')
                          }
                        >
                          <div
                            onClick={(e) => e.stopPropagation()}
                            className="inline-flex items-center"
                          >
                            <Switch
                              aria-label={pkg.displayName}
                              checked={cap.runtimeEnabled}
                              disabled={infraBusy}
                              onCheckedChange={(next) =>
                                toggleInfraMut.mutate({ key: capKey, enabled: next })
                              }
                            />
                          </div>
                        </Hint>
                      )}
                      {cap && !cap.effectiveEnabled ? (
                        <Badge tone="unknown" size="xs" className="shrink-0">
                          {t('mon.releases.packages.infraDisabledBadge')}
                        </Badge>
                      ) : pkg.actions.length > 0 ? (
                        <Badge tone="info" size="xs" className="shrink-0 tabular-nums">
                          <Wrench className="size-2.5" />
                          <span>{t('mon.releases.packages.actionsCount', { count: pkg.actions.length })}</span>
                        </Badge>
                      ) : (
                        <Badge tone="unknown" size="xs" className="shrink-0">
                          {t('mon.releases.packages.noActions')}
                        </Badge>
                      )}
                    </div>
                  </div>
                  <p
                    className={cn(
                      'line-clamp-2 text-xs leading-relaxed',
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

      {/* 2. Installed Modules + Ownership Audit */}
      <Panel
        flush
        title={t('mon.releases.modules.title')}
        icon={<Layers className="size-4" />}
        hint={t('mon.releases.modules.hint')}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Badge tone="ok" size="xs">
              {t('mon.releases.common.actionable')}
            </Badge>
            {ownership && (
              <>
                <Badge tone={ownership.codeownersInSync ? 'ok' : 'warn'} size="xs">
                  {t(ownership.codeownersInSync ? 'mon.releases.modules.codeownersSync' : 'mon.releases.modules.codeownersDrift')}
                </Badge>
                <Button size="xs" variant="secondary" onClick={() => setOwnershipOpen(true)}>
                  <ShieldCheck />
                  <span>{t('mon.releases.modules.ownershipAuditBtn')}</span>
                </Button>
              </>
            )}
          </div>
        }
      >
        <div className="flex flex-wrap items-center gap-2 border-b border-border px-3.5 py-2.5">
          <div className="inline-flex rounded-lg border border-border bg-panel-2 p-0.5">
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
                  'rounded-md px-2.5 py-1 text-xs font-medium tabular-nums transition-colors',
                  typeFilter === val ? 'bg-panel text-fg shadow-sm' : 'text-muted hover:text-fg',
                )}
              >
                {label}
              </button>
            ))}
          </div>

          <SearchInput
            value={search}
            onChange={setSearch}
            placeholder={t('mon.releases.modules.searchPlaceholder')}
            className="w-60 flex-1 sm:flex-none"
          />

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
          <div className="p-4">
            <PanelState status="loading" skeleton="rows" />
          </div>
        ) : modulesError && modules.length === 0 ? (
          <div className="p-4">
            <PanelState status="error" error={modulesError} onRetry={onRetryModules} />
          </div>
        ) : (
          <DataTable
            data={filteredModules}
            columns={columns}
            getRowId={(r) => r.name}
            onRowClick={setSelectedMod}
            activeRowId={selectedMod?.name}
            emptyMessage={t('mon.releases.modules.empty')}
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

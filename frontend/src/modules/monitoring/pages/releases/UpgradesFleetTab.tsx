import React, { useCallback, useDeferredValue, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowUpCircle,
  CheckCircle2,
  GitCompare,
  History,
  Plus,
  RotateCcw,
  Server,
} from 'lucide-react';
import { useLocale } from '@core/i18n/index';
import { useLiveQuery } from '@core/data';
import { NO_VALUE } from '@core/lib/format';
import { cn } from '@core/lib/cn';
import type { Tone } from '@core/theme';
import { Badge, Button, Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@core/ui/primitives';
import { DataTable, Panel, PanelState, RelativeTime, SearchInput, type ColumnDef } from '@core/ui/blocks';
import { SYSTEM_OPS_KEYS, systemOpsApi } from '../../services/system-ops.api';
import type {
  AvailableUpdateDto,
  CompatibilityMatrixDto,
  DeprecationItemDto,
  MatrixModuleEntryDto,
  ProjectFleetItemDto,
  ProjectPriority,
  UpdatesReportDto,
  UpgradeHistoryItemDto,
} from '../../types/system-ops.types';
import {
  RollbackGuideDrawer,
  UpgradeWizardDrawer,
  type RollbackGuideTarget,
  type UpgradeWizardTarget,
} from './UpgradeWizardDrawer';
import { ReportProjectDialog } from './ReportProjectDialog';

interface UpgradesFleetTabProps {
  updates: UpdatesReportDto | undefined;
  matrix: CompatibilityMatrixDto | undefined;
  matrixLoading: boolean;
  deprecations: DeprecationItemDto[];
  history: UpgradeHistoryItemDto[];
  historyLoading: boolean;
}

type MatrixFilter = 'all' | 'updatable' | 'incompatible';

const PRIORITY_TONE: Record<ProjectPriority, Tone> = {
  CRITICAL: 'crit',
  HIGH: 'warn',
  MEDIUM: 'info',
  LOW: 'ok',
};

export const UpgradesFleetTab: React.FC<UpgradesFleetTabProps> = ({
  updates,
  matrix,
  matrixLoading,
  deprecations,
  history,
  historyLoading,
}) => {
  const { t } = useLocale();
  const [wizardTarget, setWizardTarget] = useState<UpgradeWizardTarget | null>(null);
  const [rollbackTarget, setRollbackTarget] = useState<RollbackGuideTarget | null>(null);
  const [reportOpen, setReportOpen] = useState(false);

  const [matrixSearch, setMatrixSearch] = useState('');
  const deferredMatrixSearch = useDeferredValue(matrixSearch);
  const [matrixFilter, setMatrixFilter] = useState<MatrixFilter>('all');
  const [priorityFilter, setPriorityFilter] = useState<string>('all');

  const labelWithFallback = useCallback(
    (prefix: string, code: string) => {
      const key = `${prefix}.${code}`;
      const translated = t(key);
      return translated === key ? code : translated;
    },
    [t],
  );

  const projectsQuery = useLiveQuery(
    SYSTEM_OPS_KEYS.projects(priorityFilter === 'all' ? undefined : priorityFilter),
    () => systemOpsApi.getProjects(priorityFilter === 'all' ? undefined : priorityFilter),
    { tier: 'slow' },
  );

  const availableUpdates: AvailableUpdateDto[] = useMemo(() => {
    const list: AvailableUpdateDto[] = [];
    if (updates?.coreUpdate) list.push(updates.coreUpdate);
    if (updates?.moduleUpdates) list.push(...updates.moduleUpdates);
    return list;
  }, [updates]);

  const matrixModules = useMemo(() => matrix?.modules ?? [], [matrix?.modules]);

  const filteredMatrix = useMemo(() => {
    const q = deferredMatrixSearch.trim().toLowerCase();
    return matrixModules.filter((m) => {
      if (matrixFilter === 'updatable' && !m.updateAvailable) return false;
      if (matrixFilter === 'incompatible' && m.compatibilityStatus === 'COMPATIBLE') return false;
      if (!q) return true;
      return m.name.toLowerCase().includes(q) || m.displayName.toLowerCase().includes(q);
    });
  }, [matrixModules, deferredMatrixSearch, matrixFilter]);

  const matrixColumns: ColumnDef<MatrixModuleEntryDto>[] = useMemo(
    () => [
      {
        accessorKey: 'name',
        header: t('mon.releases.modules.colModule'),
        cell: ({ row }) => (
          <div className="min-w-0">
            <div className="truncate text-xs font-semibold text-fg">{row.original.displayName}</div>
            <div className="truncate font-mono text-2xs text-muted">{row.original.name}</div>
          </div>
        ),
      },
      {
        accessorKey: 'installedVersion',
        header: t('mon.releases.upgrades.colInstalled'),
        meta: { mono: true, width: '96px' },
        cell: ({ row }) => `v${row.original.installedVersion}`,
      },
      {
        accessorKey: 'latestAvailableVersion',
        header: t('mon.releases.upgrades.colLatest'),
        meta: { mono: true, width: '96px' },
        cell: ({ row }) =>
          row.original.latestAvailableVersion ? (
            <span className="font-semibold text-primary-hover">{`v${row.original.latestAvailableVersion}`}</span>
          ) : (
            NO_VALUE
          ),
      },
      {
        accessorKey: 'compatibleCoreRange',
        header: t('mon.releases.upgrades.colCoreRange'),
        meta: { mono: true, width: '110px' },
      },
      {
        accessorKey: 'compatibilityStatus',
        header: t('mon.releases.upgrades.colCompat'),
        meta: { width: '130px' },
        cell: ({ row }) => {
          const st = row.original.compatibilityStatus;
          const tone: Tone = st === 'COMPATIBLE' ? 'ok' : st === 'WARNING' ? 'warn' : 'crit';
          const key = st === 'COMPATIBLE' ? 'compatOk' : st === 'WARNING' ? 'compatWarn' : 'compatErr';
          return (
            <Badge tone={tone} size="xs">
              {t(`mon.releases.upgrades.${key}`)}
            </Badge>
          );
        },
      },
      {
        id: 'action',
        header: t('mon.releases.upgrades.colAction'),
        meta: { align: 'right', width: '140px' },
        enableSorting: false,
        cell: ({ row }) =>
          row.original.updateAvailable ? (
            <Button
              size="xs"
              variant="secondary"
              onClick={(e) => {
                e.stopPropagation();
                setWizardTarget({
                  targetType: 'MODULE',
                  targetName: row.original.name,
                  toVersion: row.original.latestAvailableVersion ?? undefined,
                });
              }}
            >
              <ArrowUpCircle />
              <span>{t('mon.releases.upgrades.previewBtn')}</span>
            </Button>
          ) : null,
      },
    ],
    [t],
  );

  const fleetColumns: ColumnDef<ProjectFleetItemDto>[] = useMemo(
    () => [
      {
        accessorKey: 'projectCode',
        header: t('mon.releases.upgrades.colProject'),
        cell: ({ row }) => (
          <div className="flex min-w-0 items-center gap-2">
            <div className="min-w-0">
              <div className="truncate text-xs font-semibold text-fg">{row.original.projectName}</div>
              <div className="truncate font-mono text-2xs text-muted">{row.original.projectCode}</div>
            </div>
            {row.original.isSelf && (
              <Badge tone="info" size="xs">
                {t('mon.releases.upgrades.fleetSelf')}
              </Badge>
            )}
          </div>
        ),
      },
      {
        accessorKey: 'environment',
        header: t('mon.releases.upgrades.colEnv'),
        meta: { width: '110px' },
        cell: ({ row }) => (
          <Badge tone={row.original.environment === 'production' ? 'info' : 'unknown'} size="xs">
            {labelWithFallback('mon.env', row.original.environment)}
          </Badge>
        ),
      },
      {
        accessorKey: 'coreVersion',
        header: t('mon.releases.upgrades.colCoreVer'),
        meta: { mono: true, width: '140px' },
        cell: ({ row }) => `v${row.original.coreVersion} / v${row.original.latestCoreVersion}`,
      },
      {
        accessorKey: 'upgradePriority',
        header: t('mon.releases.upgrades.colPriority'),
        meta: { width: '120px' },
        cell: ({ row }) => (
          <Badge tone={PRIORITY_TONE[row.original.upgradePriority]} size="xs">
            {labelWithFallback('mon.releases.upgrades.priorities', row.original.upgradePriority)}
          </Badge>
        ),
      },
      {
        accessorKey: 'lastReportedAt',
        header: t('mon.releases.upgrades.colReported'),
        meta: { align: 'right', width: '130px' },
        cell: ({ row }) => (
          <span className="text-xs tabular-nums text-muted">
            <RelativeTime value={row.original.lastReportedAt} />
          </span>
        ),
      },
    ],
    [t, labelWithFallback],
  );

  const historyColumns: ColumnDef<UpgradeHistoryItemDto>[] = useMemo(
    () => [
      {
        accessorKey: 'targetName',
        header: t('mon.releases.upgrades.colTarget'),
        meta: { mono: true },
        cell: ({ row }) => `${row.original.targetType}:${row.original.targetName}`,
      },
      {
        id: 'change',
        header: t('mon.releases.upgrades.colChange'),
        meta: { mono: true, width: '140px' },
        cell: ({ row }) => `v${row.original.fromVersion} → v${row.original.toVersion}`,
      },
      {
        accessorKey: 'mode',
        header: t('mon.releases.upgrades.colMode'),
        meta: { width: '120px' },
        cell: ({ row }) => (
          <Badge
            tone={row.original.mode === 'APPLIED' ? 'ok' : row.original.mode === 'FAILED' ? 'crit' : 'info'}
            size="xs"
          >
            {labelWithFallback('mon.releases.upgrades.modes', row.original.mode)}
          </Badge>
        ),
      },
      {
        accessorKey: 'executedBy',
        header: t('mon.releases.upgrades.colActor'),
        meta: { truncate: true },
      },
      {
        accessorKey: 'executedAt',
        header: t('mon.releases.upgrades.colTime'),
        meta: { align: 'right', width: '130px' },
        cell: ({ row }) => (
          <span className="text-xs tabular-nums text-muted">
            <RelativeTime value={row.original.executedAt} />
          </span>
        ),
      },
    ],
    [t, labelWithFallback],
  );

  const incompatibleCount = matrix?.incompatibleCount ?? 0;

  return (
    <div className="flex flex-col gap-4">
      {/* 1. Active Deprecations */}
      {deprecations.length > 0 && (
        <Panel
          title={t('mon.releases.upgrades.deprecationsTitle')}
          icon={<AlertTriangle className="size-4" />}
          actions={
            <div className="flex items-center gap-1.5">
              <Badge tone="unknown" size="xs">
                {t('mon.releases.common.readOnly')}
              </Badge>
              <Badge tone="warn" size="xs" className="tabular-nums">
                {deprecations.length}
              </Badge>
            </div>
          }
        >
          <ul className="flex flex-col gap-2.5">
            {deprecations.map((d) => (
              <li
                key={d.code}
                className="flex flex-wrap items-start justify-between gap-3 rounded-xl border border-border border-l-[3px] border-l-warn bg-panel-2 p-3.5 text-xs shadow-sm"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <AlertTriangle className="size-3.5 shrink-0 text-warn-fg" />
                    <span className="font-mono font-semibold text-fg">{d.target}</span>
                    {d.module && (
                      <Badge tone="unknown" size="xs" className="font-mono">
                        {d.module}
                      </Badge>
                    )}
                  </div>
                  <p className="mt-1 leading-relaxed text-fg-2">{d.message}</p>
                  <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-2xs">
                    <span className="text-muted">{t('mon.releases.upgrades.deprecationsReplace')}</span>
                    <code className="rounded bg-panel-3 px-1.5 py-0.5 font-mono text-fg-2">{d.replacement}</code>
                  </div>
                </div>
                <div className="flex shrink-0 items-center gap-1.5">
                  {d.daysRemaining !== undefined && (
                    <Badge tone="warn" size="xs" className="tabular-nums">
                      {t('mon.releases.upgrades.deprecationsDays', { days: d.daysRemaining })}
                    </Badge>
                  )}
                  <Badge tone={(d.hitCount ?? 0) > 0 ? 'crit' : 'unknown'} size="xs" className="tabular-nums">
                    {t('mon.releases.upgrades.deprecationsHits', { count: d.hitCount ?? 0 })}
                  </Badge>
                </div>
              </li>
            ))}
          </ul>
        </Panel>
      )}

      {/* 2. Available Updates */}
      <Panel
        title={t('mon.releases.upgrades.updatesTitle')}
        icon={<ArrowUpCircle className="size-4" />}
        actions={
          <Badge tone={availableUpdates.length > 0 ? 'ok' : 'unknown'} size="xs">
            {t(availableUpdates.length > 0 ? 'mon.releases.common.actionable' : 'mon.releases.upgrades.upToDateBadge')}
          </Badge>
        }
      >
        {availableUpdates.length === 0 ? (
          <div className="flex items-center gap-2 py-2 text-xs text-ok-fg">
            <CheckCircle2 className="size-4" />
            <span>{t('mon.releases.upgrades.upToDate')}</span>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
            {availableUpdates.map((u) => {
              const isHighRisk = u.securityAdvisories.length > 0 || u.hasBreakingChanges;
              return (
                <div
                  key={`${u.targetType}:${u.targetName}`}
                  className={cn(
                    'flex flex-col justify-between gap-3 rounded-xl border border-border border-l-[3px] bg-panel-2/60 p-4 shadow-sm transition-colors hover:border-border-strong',
                    isHighRisk ? 'border-l-crit' : 'border-l-info',
                  )}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="text-sm font-semibold text-fg">{u.displayName}</span>
                        <Badge
                          tone={u.targetType === 'CORE' ? 'info' : 'unknown'}
                          size="xs"
                          className={u.targetType === 'CORE' ? undefined : 'font-mono'}
                        >
                          {u.targetType === 'CORE' ? t('mon.releases.upgrades.coreUpgradeLabel') : u.targetName}
                        </Badge>
                      </div>
                      <div className="mt-1 font-mono text-xs text-primary-hover">
                        {`v${u.currentVersion} → v${u.compatibleTargetVersion}`}
                      </div>
                    </div>
                    <div className="flex shrink-0 flex-wrap gap-1">
                      {u.securityAdvisories.length > 0 && (
                        <Badge tone="crit" size="xs" className="tabular-nums">
                          {t('mon.releases.upgrades.securityTag', { count: u.securityAdvisories.length })}
                        </Badge>
                      )}
                      {u.hasBreakingChanges && (
                        <Badge tone="crit" size="xs">
                          {t('mon.releases.upgrades.breakingTag')}
                        </Badge>
                      )}
                      {u.hasMigrations && (
                        <Badge tone="warn" size="xs">
                          {t('mon.releases.upgrades.migrationTag')}
                        </Badge>
                      )}
                    </div>
                  </div>

                  {u.changelog && <p className="line-clamp-2 text-xs leading-relaxed text-muted">{u.changelog}</p>}

                  <div className="flex items-center justify-end gap-2 border-t border-border/60 pt-2.5">
                    <Button
                      size="xs"
                      variant="secondary"
                      onClick={() =>
                        setRollbackTarget({
                          targetType: u.targetType,
                          targetName: u.targetName,
                          fromVersion: u.currentVersion,
                          toVersion: u.compatibleTargetVersion,
                        })
                      }
                    >
                      <RotateCcw />
                      <span>{t('mon.releases.upgrades.rollbackBtn')}</span>
                    </Button>
                    <Button
                      size="xs"
                      variant="primary"
                      onClick={() =>
                        setWizardTarget({
                          targetType: u.targetType,
                          targetName: u.targetName,
                          toVersion: u.compatibleTargetVersion,
                        })
                      }
                    >
                      <ArrowUpCircle />
                      <span>{t('mon.releases.upgrades.previewBtn')}</span>
                    </Button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </Panel>

      {/* 3. Compatibility Matrix */}
      <Panel
        flush
        title={t('mon.releases.upgrades.matrixTitle')}
        icon={<GitCompare className="size-4" />}
        actions={
          <Badge tone="unknown" size="xs">
            {t('mon.releases.common.readOnly')}
          </Badge>
        }
      >
        <div className="flex flex-wrap items-center gap-2 border-b border-border px-3.5 py-2.5">
          <div className="inline-flex rounded-lg border border-border bg-panel-2 p-0.5">
            {(
              [
                ['all', t('mon.releases.upgrades.matrixFilterAll')],
                ['updatable', t('mon.releases.upgrades.matrixFilterUpdatable', { count: matrix?.updatableCount ?? 0 })],
                ['incompatible', t('mon.releases.upgrades.matrixFilterIncompatible', { count: incompatibleCount })],
              ] as const
            ).map(([val, label]) => {
              const active = matrixFilter === val;
              return (
                <button
                  key={val}
                  type="button"
                  onClick={() => setMatrixFilter(val)}
                  className={cn(
                    'rounded-md px-2.5 py-1 text-xs font-medium tabular-nums transition-colors',
                    active
                      ? val === 'incompatible' && incompatibleCount > 0
                        ? 'bg-crit-bg text-crit-fg shadow-sm'
                        : 'bg-panel text-fg shadow-sm'
                      : 'text-muted hover:text-fg',
                  )}
                >
                  {label}
                </button>
              );
            })}
          </div>

          <SearchInput
            value={matrixSearch}
            onChange={setMatrixSearch}
            placeholder={t('mon.releases.upgrades.matrixSearch')}
            className="w-60 flex-1 sm:flex-none"
          />
        </div>

        {matrixLoading && !matrix ? (
          <div className="p-4">
            <PanelState status="loading" skeleton="rows" />
          </div>
        ) : (
          <DataTable
            data={filteredMatrix}
            columns={matrixColumns}
            getRowId={(r) => r.name}
            maxHeight={360}
            virtual={filteredMatrix.length > 40}
          />
        )}
      </Panel>

      {/* 4. Project Fleet + Upgrade History */}
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
        <Panel
          flush
          title={t('mon.releases.upgrades.fleetTitle')}
          icon={<Server className="size-4" />}
          actions={
            <div className="flex flex-wrap items-center gap-2">
              <Badge tone="ok" size="xs">
                {t('mon.releases.common.editable')}
              </Badge>
              <Select value={priorityFilter} onValueChange={setPriorityFilter}>
                <SelectTrigger className="h-7 w-36 text-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">{t('mon.releases.upgrades.fleetPriorityAll')}</SelectItem>
                  {(['CRITICAL', 'HIGH', 'MEDIUM', 'LOW'] as const).map((p) => (
                    <SelectItem key={p} value={p}>
                      {labelWithFallback('mon.releases.upgrades.priorities', p)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Button size="xs" variant="secondary" onClick={() => setReportOpen(true)}>
                <Plus />
                <span>{t('mon.releases.upgrades.fleetReportBtn')}</span>
              </Button>
            </div>
          }
        >
          {projectsQuery.isPending && !projectsQuery.data ? (
            <div className="p-4">
              <PanelState status="loading" skeleton="rows" />
            </div>
          ) : (
            <DataTable
              data={projectsQuery.data?.projects ?? []}
              columns={fleetColumns}
              getRowId={(r) => r.projectCode}
              emptyMessage={t('mon.releases.upgrades.fleetEmpty')}
            />
          )}
        </Panel>

        <Panel
          flush
          title={t('mon.releases.upgrades.historyTitle')}
          icon={<History className="size-4" />}
          hint={t('mon.releases.upgrades.historyHint')}
          actions={
            <Badge tone="unknown" size="xs">
              {t('mon.releases.common.readOnly')}
            </Badge>
          }
        >
          {historyLoading && history.length === 0 ? (
            <div className="p-4">
              <PanelState status="loading" skeleton="rows" />
            </div>
          ) : (
            <DataTable
              data={history}
              columns={historyColumns}
              getRowId={(r) => String(r.id)}
              emptyMessage={t('mon.releases.upgrades.historyEmpty')}
              maxHeight={300}
              onRowClick={(r) =>
                setRollbackTarget({
                  targetType: r.targetType,
                  targetName: r.targetName,
                  fromVersion: r.fromVersion,
                  toVersion: r.toVersion,
                })
              }
            />
          )}
        </Panel>
      </div>

      <UpgradeWizardDrawer target={wizardTarget} onClose={() => setWizardTarget(null)} />
      <RollbackGuideDrawer target={rollbackTarget} onClose={() => setRollbackTarget(null)} />
      <ReportProjectDialog open={reportOpen} onOpenChange={setReportOpen} />
    </div>
  );
};

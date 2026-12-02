import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  BookOpen,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Terminal,
} from 'lucide-react';
import { useLiveQuery } from '@core/data';
import { useFormat } from '@core/hooks/useFormat';
import { useLocale } from '@core/i18n/index';
import { NO_VALUE } from '@core/lib/format';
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
  CodeBlock,
  DataTable,
  FilterBar,
  Panel,
  PanelState,
  RelativeTime,
  type ColumnDef,
} from '@core/ui/blocks';
import { DR_OPS_KEYS, drOpsApi } from '../../services/dr-ops.api';
import type {
  DrDrillStatus,
  DrDrillType,
  DrDrillView,
  DrOverviewView,
  ListDrDrillsParams,
} from '../../types/dr-ops.types';
import { DrDrillDetailDrawer } from './DrDrillDetailDrawer';
import { drDrillStatusTone, formatSecondsCompact } from './dr-format';

interface DrDrillsRunbookTabProps {
  overview: DrOverviewView | undefined;
  onOpenRunDrill: () => void;
}

const PAGE_LIMIT = 10;

export const DrDrillsRunbookTab: React.FC<DrDrillsRunbookTabProps> = ({
  overview,
  onOpenRunDrill,
}) => {
  const { t } = useLocale();
  const f = useFormat();

  const [typeFilter, setTypeFilter] = useState<'ALL' | DrDrillType>('ALL');
  const [statusFilter, setStatusFilter] = useState<'ALL' | DrDrillStatus>('ALL');
  const [page, setPage] = useState(1);
  const [selectedDrill, setSelectedDrill] = useState<DrDrillView | null>(null);
  const [activeSectionId, setActiveSectionId] = useState<string>('rpo-rto');

  const queryParams = useMemo<ListDrDrillsParams>(
    () => ({
      page,
      limit: PAGE_LIMIT,
      drillType: typeFilter !== 'ALL' ? typeFilter : undefined,
      status: statusFilter !== 'ALL' ? statusFilter : undefined,
    }),
    [page, typeFilter, statusFilter],
  );

  const drillsQuery = useLiveQuery(DR_OPS_KEYS.drills(queryParams), () =>
    drOpsApi.listDrills(queryParams),
  );

  const runbookQuery = useLiveQuery(DR_OPS_KEYS.runbook, drOpsApi.getRunbook, {
    tier: 'slow',
  });

  const rows = drillsQuery.data?.data ?? [];
  const meta = drillsQuery.data?.meta;
  const totalPages = Math.max(1, meta?.totalPages ?? 1);
  const total = meta?.total ?? rows.length;

  const runbook = runbookQuery.data;
  const activeSection = useMemo(
    () =>
      runbook?.sections.find((sec) => sec.id === activeSectionId) ??
      runbook?.sections[0] ??
      null,
    [runbook, activeSectionId],
  );

  const columns = useMemo<ColumnDef<DrDrillView, unknown>[]>(
    () => [
      {
        id: 'codeScenario',
        header: t('mon.dr.drillsTab.cols.codeScenario'),
        accessorFn: (row) => row.drillCode,
        cell: ({ row }) => {
          const item = row.original;
          return (
            <div className="min-w-0 max-w-52">
              <div className="truncate font-mono text-xs font-semibold text-fg">
                {item.drillCode}
              </div>
              <div className="truncate text-2xs text-muted" title={item.scenario}>
                {item.scenario}
              </div>
            </div>
          );
        },
      },
      {
        id: 'drillType',
        header: t('mon.dr.drillsTab.cols.type'),
        accessorFn: (row) => row.drillType,
        cell: ({ row }) => (
          <Badge tone="unknown" size="xs">
            {t(`mon.dr.drillType.${row.original.drillType}`)}
          </Badge>
        ),
      },
      {
        id: 'status',
        header: t('mon.dr.drillsTab.cols.status'),
        accessorFn: (row) => row.status,
        cell: ({ row }) => (
          <Badge tone={drDrillStatusTone(row.original.status)} size="xs">
            {t(`mon.dr.drillStatus.${row.original.status}`)}
          </Badge>
        ),
      },
      {
        id: 'rpo',
        header: t('mon.dr.drillsTab.cols.rpo'),
        accessorFn: (row) => row.measuredRpoSeconds ?? -1,
        cell: ({ row }) => {
          const item = row.original;
          return (
            <div className="flex flex-wrap items-center gap-1 tabular-nums">
              <span className="font-mono text-xs text-fg">
                {formatSecondsCompact(item.measuredRpoSeconds)}
              </span>
              <Badge tone={item.rpoMet ? 'ok' : 'crit'} size="xs">
                {item.rpoMet ? t('mon.dr.badge.rpoMet') : t('mon.dr.badge.rpoBreached')}
              </Badge>
            </div>
          );
        },
      },
      {
        id: 'rto',
        header: t('mon.dr.drillsTab.cols.rto'),
        accessorFn: (row) => row.measuredRtoSeconds ?? -1,
        cell: ({ row }) => {
          const item = row.original;
          return (
            <div className="flex flex-wrap items-center gap-1 tabular-nums">
              <span className="font-mono text-xs text-fg">
                {formatSecondsCompact(item.measuredRtoSeconds)}
              </span>
              <Badge tone={item.rtoMet ? 'ok' : 'crit'} size="xs">
                {item.rtoMet ? t('mon.dr.badge.rtoMet') : t('mon.dr.badge.rtoBreached')}
              </Badge>
            </div>
          );
        },
      },
      {
        id: 'lessons',
        header: t('mon.dr.drillsTab.cols.lessons'),
        accessorFn: (row) => row.lessonsLearned ?? '',
        cell: ({ row }) => (
          <span
            className="block max-w-44 truncate text-xs text-fg-2"
            title={row.original.lessonsLearned ?? undefined}
          >
            {row.original.lessonsLearned ?? NO_VALUE}
          </span>
        ),
      },
      {
        id: 'startedAt',
        header: t('mon.dr.drillsTab.cols.startedAt'),
        accessorFn: (row) => row.startedAt,
        cell: ({ row }) => <RelativeTime value={row.original.startedAt} className="text-xs text-fg" />,
      },
    ],
    [t],
  );

  return (
    <div className="grid grid-cols-1 items-start gap-4 xl:grid-cols-12">
      {/* Left: Drills History */}
      <div className="flex flex-col gap-4 xl:col-span-7">
        <Panel
          title={t('mon.dr.drillsTab.historyTitle')}
          hint={t('mon.dr.drillsTab.historyHint')}
          icon={<CheckCircle2 className="size-4" />}
          actions={
            <div className="flex flex-wrap items-center gap-2">
              {overview?.profile.nextDrillDueAt && (
                <Badge tone={overview.drillOverdue ? 'crit' : 'unknown'} size="xs">
                  <span>{t('mon.dr.drillsTab.nextDueLabel')}</span>{' '}
                  <RelativeTime value={overview.profile.nextDrillDueAt} />
                </Badge>
              )}
              <Button size="xs" variant="primary" onClick={onOpenRunDrill}>
                <CheckCircle2 className="size-3.5" />
                <span>{t('mon.dr.drillsTab.runDrillBtn')}</span>
              </Button>
            </div>
          }
          flush
        >
          <div className="border-b border-border/60 px-4 py-3">
            <FilterBar>
              <Select
                value={typeFilter}
                onValueChange={(v) => {
                  setTypeFilter(v as 'ALL' | DrDrillType);
                  setPage(1);
                }}
              >
                <SelectTrigger className="w-48">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="ALL">{t('mon.dr.drillsTab.allTypes')}</SelectItem>
                  <SelectItem value="MANUAL_SIMULATION">
                    {t('mon.dr.drillType.MANUAL_SIMULATION')}
                  </SelectItem>
                  <SelectItem value="SCHEDULED_SIMULATION">
                    {t('mon.dr.drillType.SCHEDULED_SIMULATION')}
                  </SelectItem>
                  <SelectItem value="LIVE_GAME_DAY">
                    {t('mon.dr.drillType.LIVE_GAME_DAY')}
                  </SelectItem>
                  <SelectItem value="TABLETOP">{t('mon.dr.drillType.TABLETOP')}</SelectItem>
                </SelectContent>
              </Select>

              <Select
                value={statusFilter}
                onValueChange={(v) => {
                  setStatusFilter(v as 'ALL' | DrDrillStatus);
                  setPage(1);
                }}
              >
                <SelectTrigger className="w-40">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="ALL">{t('mon.dr.drillsTab.allStatuses')}</SelectItem>
                  <SelectItem value="PASSED">{t('mon.dr.drillStatus.PASSED')}</SelectItem>
                  <SelectItem value="FAILED">{t('mon.dr.drillStatus.FAILED')}</SelectItem>
                  <SelectItem value="RUNNING">{t('mon.dr.drillStatus.RUNNING')}</SelectItem>
                </SelectContent>
              </Select>
            </FilterBar>
          </div>

          {drillsQuery.isPending && !drillsQuery.data ? (
            <div className="p-4">
              <PanelState status="loading" skeleton="rows" />
            </div>
          ) : drillsQuery.error && rows.length === 0 ? (
            <div className="p-4">
              <PanelState
                status="error"
                error={drillsQuery.error}
                onRetry={() => void drillsQuery.refetch()}
              />
            </div>
          ) : (
            <DataTable
              data={rows}
              columns={columns}
              getRowId={(row) => String(row.id)}
              onRowClick={setSelectedDrill}
              activeRowId={selectedDrill ? String(selectedDrill.id) : null}
              rowTone={(row) => (row.status === 'FAILED' ? 'crit' : undefined)}
              emptyMessage={t('mon.dr.drillsTab.empty')}
              footer={
                <div className="flex w-full flex-wrap items-center justify-between gap-2 text-xs text-muted">
                  <span>
                    {t('mon.dr.syncTab.paginationSummary', {
                      page,
                      totalPages,
                      total: f.compact(total),
                    })}
                  </span>
                  <div className="flex items-center gap-1.5">
                    <Button
                      size="xs"
                      variant="secondary"
                      disabled={page <= 1}
                      onClick={() => setPage((p) => Math.max(1, p - 1))}
                    >
                      <ChevronLeft className="size-3.5" />
                      <span>{t('mon.dr.syncTab.prevPage')}</span>
                    </Button>
                    <Button
                      size="xs"
                      variant="secondary"
                      disabled={page >= totalPages}
                      onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                    >
                      <span>{t('mon.dr.syncTab.nextPage')}</span>
                      <ChevronRight className="size-3.5" />
                    </Button>
                  </div>
                </div>
              }
            />
          )}
        </Panel>
      </div>

      {/* Right: DR Runbook */}
      <div className="flex flex-col gap-4 xl:col-span-5">
        <Panel
          title={t('mon.dr.drillsTab.runbookTitle')}
          icon={<BookOpen className="size-4 text-primary-hover" />}
          actions={
            runbook && (
              <Badge tone="unknown" size="xs" className="font-mono">
                {t('mon.dr.drillsTab.runbookMeta', {
                  version: runbook.version,
                  date: runbook.updatedAt,
                })}
              </Badge>
            )
          }
        >
          {runbookQuery.isPending && !runbook ? (
            <PanelState status="loading" skeleton="rows" />
          ) : !runbook ? (
            <PanelState status="empty" compact message={t('mon.dr.drillsTab.empty')} />
          ) : (
            <div className="flex flex-col gap-4">
              {/* Anti Split-Brain Rules Callout */}
              {runbook.antiSplitBrainRules.length > 0 && (
                <div className="rounded-xl border border-crit-border bg-crit-bg/50 px-3.5 py-2.5 text-xs text-crit-fg">
                  <div className="mb-1.5 flex items-center gap-1.5 font-semibold">
                    <AlertTriangle className="size-3.5 shrink-0" />
                    <span>{t('mon.dr.drillsTab.antiSplitBrainTitle')}</span>
                  </div>
                  <ul className="list-disc space-y-1 pl-4 text-fg-2">
                    {runbook.antiSplitBrainRules.map((rule, i) => (
                      <li key={i}>{rule}</li>
                    ))}
                  </ul>
                </div>
              )}

              {/* Topology Mode Comparison */}
              <div className="rounded-xl border border-border bg-panel-2/40 p-3">
                <div className="mb-2 text-xs font-semibold text-fg">
                  {t('mon.dr.drillsTab.topologyCompareTitle')}
                </div>
                <div className="flex flex-col gap-1.5">
                  {runbook.topologyModes.map((item) => {
                    const isCurrent = overview?.profile.topologyMode === item.mode;
                    return (
                      <div
                        key={item.mode}
                        className={`rounded-lg border px-2.5 py-2 text-xs ${
                          isCurrent
                            ? 'border-primary bg-primary-subtle/40'
                            : 'border-border/70 bg-panel'
                        }`}
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="font-semibold text-fg">
                            {t(`mon.dr.topologyMode.${item.mode}`)}
                          </span>
                          <div className="flex items-center gap-1.5">
                            <span className="font-mono text-2xs text-muted">
                              {`${item.typicalRpo} / ${item.typicalRto}`}
                            </span>
                            {isCurrent && (
                              <Badge tone="info" size="xs">
                                {t('mon.dr.drillsTab.activeModeTag')}
                              </Badge>
                            )}
                          </div>
                        </div>
                        <p className="mt-1 text-2xs text-muted">{item.summary}</p>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Section Pills */}
              <div className="flex flex-wrap gap-1.5">
                {runbook.sections.map((sec) => (
                  <button
                    key={sec.id}
                    type="button"
                    onClick={() => setActiveSectionId(sec.id)}
                    className={`rounded-lg border px-2.5 py-1 text-xs font-medium transition-colors ${
                      activeSection?.id === sec.id
                        ? 'border-primary bg-primary-subtle text-primary-hover'
                        : 'border-border bg-panel-2 text-fg-2 hover:text-fg'
                    }`}
                  >
                    {sec.title}
                  </button>
                ))}
              </div>

              {activeSection && (
                <div className="flex flex-col gap-3 rounded-xl border border-border bg-panel-2/40 p-3.5">
                  <div>
                    <h4 className="text-sm font-semibold text-fg">{activeSection.title}</h4>
                    <p className="mt-1 text-xs text-fg-2">{activeSection.summary}</p>
                  </div>

                  <div>
                    <div className="mb-1.5 text-xs font-semibold text-fg">
                      {t('mon.dr.drillsTab.stepsTitle')}
                    </div>
                    <ol className="list-decimal space-y-1.5 pl-4 text-xs text-fg-2">
                      {activeSection.steps.map((step, i) => (
                        <li key={i}>{step}</li>
                      ))}
                    </ol>
                  </div>

                  {activeSection.commands && activeSection.commands.length > 0 && (
                    <div className="flex flex-col gap-1.5">
                      <div className="flex items-center gap-1.5 text-xs font-semibold text-fg">
                        <Terminal className="size-3.5 text-muted" />
                        <span>{t('mon.dr.drillsTab.commandsTitle')}</span>
                      </div>
                      {activeSection.commands.map((cmd, i) => (
                        <CodeBlock key={i} code={cmd} copy wrap />
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </Panel>
      </div>

      <DrDrillDetailDrawer
        drill={selectedDrill}
        open={Boolean(selectedDrill)}
        onOpenChange={(o) => {
          if (!o) setSelectedDrill(null);
        }}
      />
    </div>
  );
};

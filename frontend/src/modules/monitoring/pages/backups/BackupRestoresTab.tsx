import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  BookOpen,
  CheckSquare,
  ChevronLeft,
  ChevronRight,
  RotateCcw,
  Square,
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
  DetailSection,
  DetailSheet,
  FilterBar,
  JsonView,
  KeyValueGrid,
  Panel,
  PanelState,
  RelativeTime,
  SearchInput,
  type ColumnDef,
} from '@core/ui/blocks';
import { BACKUP_OPS_KEYS, backupOpsApi } from '../../services/backup-ops.api';
import type {
  BackupRestoreHistoryView,
  BackupRunbookSection,
  ListRestoreHistoriesParams,
  RestoreOperationType,
  RestoreScope,
  RestoreStatus,
} from '../../types/backup-ops.types';
import { restoreStatusTone } from './backup-format';

interface BackupRestoresTabProps {
  onOpenRestoreDialog: () => void;
}

const PAGE_LIMIT = 15;

export const BackupRestoresTab: React.FC<BackupRestoresTabProps> = ({ onOpenRestoreDialog }) => {
  const { t } = useLocale();
  const f = useFormat();

  const [opFilter, setOpFilter] = useState<'ALL' | RestoreOperationType>('ALL');
  const [scopeFilter, setScopeFilter] = useState<'ALL' | RestoreScope>('ALL');
  const [statusFilter, setStatusFilter] = useState<'ALL' | RestoreStatus>('ALL');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [selectedHistory, setSelectedHistory] = useState<BackupRestoreHistoryView | null>(null);
  const [activeSectionId, setActiveSectionId] = useState<BackupRunbookSection['id']>('database');
  const [checkedSteps, setCheckedSteps] = useState<Record<number, boolean>>({});

  const queryParams = useMemo<ListRestoreHistoriesParams>(
    () => ({
      page,
      limit: PAGE_LIMIT,
      operationType: opFilter !== 'ALL' ? opFilter : undefined,
      scope: scopeFilter !== 'ALL' ? scopeFilter : undefined,
      status: statusFilter !== 'ALL' ? statusFilter : undefined,
      search: search.trim() || undefined,
    }),
    [page, opFilter, scopeFilter, statusFilter, search],
  );

  const restoresQuery = useLiveQuery(BACKUP_OPS_KEYS.restores(queryParams), () =>
    backupOpsApi.listRestores(queryParams),
  );
  const runbookQuery = useLiveQuery(BACKUP_OPS_KEYS.runbook, backupOpsApi.getRunbook, {
    tier: 'slow',
  });

  const histories = restoresQuery.data?.data ?? [];
  const meta = restoresQuery.data?.meta;
  const totalPages = Math.max(1, meta?.totalPages ?? 1);
  const total = meta?.total ?? histories.length;

  const runbook = runbookQuery.data;
  const activeSection = useMemo(
    () =>
      runbook?.sections.find((s) => s.id === activeSectionId) ??
      runbook?.sections[0] ??
      null,
    [runbook, activeSectionId],
  );

  const checklist = runbook?.postRestoreChecklist ?? [];
  const checkedCount = checklist.filter((_, idx) => Boolean(checkedSteps[idx])).length;

  const toggleCheck = (idx: number) => {
    setCheckedSteps((prev) => ({ ...prev, [idx]: !prev[idx] }));
  };

  const columns = useMemo<ColumnDef<BackupRestoreHistoryView, unknown>[]>(
    () => [
      {
        id: 'restoreCode',
        header: t('mon.backups.restores.cols.code'),
        accessorFn: (row) => row.restoreCode,
        cell: ({ row }) => {
          const item = row.original;
          return (
            <div className="min-w-0">
              <div className="truncate font-mono text-xs font-semibold text-fg">
                {item.restoreCode}
              </div>
              <div className="truncate font-mono text-2xs text-muted">
                {item.backupCode ?? NO_VALUE}
              </div>
            </div>
          );
        },
      },
      {
        id: 'typeScope',
        header: t('mon.backups.restores.cols.typeScope'),
        accessorFn: (row) => row.operationType,
        cell: ({ row }) => {
          const item = row.original;
          const opTone =
            item.operationType === 'LIVE_RESTORE'
              ? 'crit'
              : item.operationType === 'DRILL_ISOLATED'
                ? 'info'
                : 'warn';
          return (
            <div className="flex flex-wrap items-center gap-1">
              <Badge tone={opTone} size="xs">
                {t(`mon.backups.restoreOp.${item.operationType}`)}
              </Badge>
              <Badge tone="unknown" size="xs">
                {t(`mon.backups.scope.${item.scope}`)}
              </Badge>
            </div>
          );
        },
      },
      {
        id: 'target',
        header: t('mon.backups.restores.cols.target'),
        accessorFn: (row) => row.targetEnvironment,
        cell: ({ row }) => {
          const item = row.original;
          return (
            <div className="min-w-0 text-xs">
              <div className="truncate font-medium text-fg">{item.targetEnvironment}</div>
              {item.targetDatabase && (
                <div className="truncate font-mono text-2xs text-muted">{item.targetDatabase}</div>
              )}
            </div>
          );
        },
      },
      {
        id: 'status',
        header: t('mon.backups.restores.cols.status'),
        accessorFn: (row) => row.status,
        cell: ({ row }) => {
          const item = row.original;
          return (
            <div className="flex flex-wrap items-center gap-1.5">
              <Badge tone={restoreStatusTone(item.status)} size="xs">
                {t(`mon.backups.restoreStatus.${item.status}`)}
              </Badge>
              {item.durationMs !== null && (
                <span className="font-mono text-2xs text-muted">{f.duration(item.durationMs)}</span>
              )}
            </div>
          );
        },
      },
      {
        id: 'actorReason',
        header: t('mon.backups.restores.cols.actorReason'),
        accessorFn: (row) => row.actorName,
        cell: ({ row }) => {
          const item = row.original;
          return (
            <div className="min-w-0 max-w-xs text-xs">
              <div className="truncate font-medium text-fg">{item.actorName}</div>
              <div className="truncate text-2xs text-muted" title={item.reason}>
                {item.reason}
              </div>
            </div>
          );
        },
      },
      {
        id: 'startedAt',
        header: t('mon.backups.restores.cols.startedAt'),
        accessorFn: (row) => row.startedAt,
        cell: ({ row }) => <RelativeTime value={row.original.startedAt} className="text-xs text-fg" />,
      },
    ],
    [t, f],
  );

  return (
    <div className="grid grid-cols-1 items-start gap-4 xl:grid-cols-12">
      {/* Left: Restore & Drill Audit History */}
      <div className="flex flex-col gap-3 xl:col-span-7">
        <Panel
          title={t('mon.backups.restores.historyTitle')}
          hint={t('mon.backups.restores.historyHint')}
          actions={
            <Button size="xs" variant="primary" onClick={onOpenRestoreDialog}>
              <RotateCcw className="size-3.5" />
              <span>{t('mon.backups.restores.newRestoreBtn')}</span>
            </Button>
          }
          flush
        >
          <div className="border-b border-border/60 px-4 py-3">
            <FilterBar>
              <SearchInput
                value={search}
                onChange={(v) => {
                  setSearch(v);
                  setPage(1);
                }}
                placeholder={t('mon.backups.restores.searchPlaceholder')}
                className="w-full sm:w-56"
              />
              <Select
                value={opFilter}
                onValueChange={(v) => {
                  setOpFilter(v as 'ALL' | RestoreOperationType);
                  setPage(1);
                }}
              >
                <SelectTrigger className="w-40">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="ALL">{t('mon.backups.restores.allOpTypes')}</SelectItem>
                  <SelectItem value="DRILL_ISOLATED">
                    {t('mon.backups.restoreOp.DRILL_ISOLATED')}
                  </SelectItem>
                  <SelectItem value="MANUAL_RESTORE">
                    {t('mon.backups.restoreOp.MANUAL_RESTORE')}
                  </SelectItem>
                  <SelectItem value="LIVE_RESTORE">
                    {t('mon.backups.restoreOp.LIVE_RESTORE')}
                  </SelectItem>
                </SelectContent>
              </Select>

              <Select
                value={scopeFilter}
                onValueChange={(v) => {
                  setScopeFilter(v as 'ALL' | RestoreScope);
                  setPage(1);
                }}
              >
                <SelectTrigger className="w-36">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="ALL">{t('mon.backups.restores.allScopes')}</SelectItem>
                  <SelectItem value="DATABASE">{t('mon.backups.scope.DATABASE')}</SelectItem>
                  <SelectItem value="STORAGE">{t('mon.backups.scope.STORAGE')}</SelectItem>
                  <SelectItem value="SECRETS_CONFIG">
                    {t('mon.backups.scope.SECRETS_CONFIG')}
                  </SelectItem>
                  <SelectItem value="FULL">{t('mon.backups.scope.FULL')}</SelectItem>
                </SelectContent>
              </Select>

              <Select
                value={statusFilter}
                onValueChange={(v) => {
                  setStatusFilter(v as 'ALL' | RestoreStatus);
                  setPage(1);
                }}
              >
                <SelectTrigger className="w-32">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="ALL">{t('mon.backups.restores.allStatuses')}</SelectItem>
                  <SelectItem value="SUCCESS">{t('mon.backups.restoreStatus.SUCCESS')}</SelectItem>
                  <SelectItem value="RUNNING">{t('mon.backups.restoreStatus.RUNNING')}</SelectItem>
                  <SelectItem value="FAILED">{t('mon.backups.restoreStatus.FAILED')}</SelectItem>
                </SelectContent>
              </Select>
            </FilterBar>
          </div>

          {restoresQuery.isPending && !restoresQuery.data ? (
            <div className="p-4">
              <PanelState status="loading" skeleton="rows" />
            </div>
          ) : restoresQuery.error && histories.length === 0 ? (
            <div className="p-4">
              <PanelState
                status="error"
                error={restoresQuery.error}
                onRetry={() => void restoresQuery.refetch()}
              />
            </div>
          ) : (
            <DataTable
              data={histories}
              columns={columns}
              getRowId={(row) => String(row.id)}
              onRowClick={setSelectedHistory}
              rowTone={(row) => (row.status === 'FAILED' ? 'crit' : undefined)}
              emptyMessage={t('mon.backups.restores.empty')}
              footer={
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted">
                  <span>
                    {t('mon.backups.records.paginationSummary', {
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
                      <span>{t('mon.backups.records.prevPage')}</span>
                    </Button>
                    <Button
                      size="xs"
                      variant="secondary"
                      disabled={page >= totalPages}
                      onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                    >
                      <span>{t('mon.backups.records.nextPage')}</span>
                      <ChevronRight className="size-3.5" />
                    </Button>
                  </div>
                </div>
              }
            />
          )}
        </Panel>
      </div>

      {/* Right: Emergency Restore Runbook */}
      <div className="flex flex-col gap-4 xl:col-span-5">
        <Panel
          title={t('mon.backups.restores.runbookTitle')}
          icon={<BookOpen className="size-4 text-primary-hover" />}
          actions={
            runbook && (
              <Badge tone="unknown" size="xs" className="font-mono">
                {t('mon.backups.restores.runbookMeta', {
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
            <PanelState status="empty" compact message={t('mon.backups.restores.runbookLoading')} />
          ) : (
            <div className="flex flex-col gap-4">
              <div className="font-mono text-2xs text-muted">{runbook.docPath}</div>

              {/* Section Selector Pills */}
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
                    {t(`mon.backups.restores.runbookSections.${sec.id}`)}
                  </button>
                ))}
              </div>

              {activeSection && (
                <div className="flex flex-col gap-3 rounded-xl border border-border bg-panel-2/40 p-3.5">
                  <div>
                    <h4 className="text-sm font-semibold text-fg">{activeSection.title}</h4>
                    <p className="mt-1 text-xs text-fg-2">{activeSection.summary}</p>
                  </div>

                  {activeSection.warnings.length > 0 && (
                    <div className="rounded-lg border border-warn-border bg-warn-bg px-3 py-2 text-xs text-warn-fg">
                      <div className="mb-1 flex items-center gap-1.5 font-semibold">
                        <AlertTriangle className="size-3.5" />
                        <span>{t('mon.backups.restores.warningsTitle')}</span>
                      </div>
                      <ul className="list-disc space-y-1 pl-4">
                        {activeSection.warnings.map((w, i) => (
                          <li key={i}>{w}</li>
                        ))}
                      </ul>
                    </div>
                  )}

                  <div>
                    <div className="mb-1.5 text-xs font-semibold text-fg">
                      {t('mon.backups.restores.stepsTitle')}
                    </div>
                    <ol className="list-decimal space-y-1.5 pl-4 text-xs text-fg-2">
                      {activeSection.steps.map((step, i) => (
                        <li key={i}>{step}</li>
                      ))}
                    </ol>
                  </div>

                  {activeSection.commands.length > 0 && (
                    <div className="flex flex-col gap-1.5">
                      <div className="flex items-center gap-1.5 text-xs font-semibold text-fg">
                        <Terminal className="size-3.5 text-muted" />
                        <span>{t('mon.backups.restores.commandsTitle')}</span>
                      </div>
                      {activeSection.commands.map((cmd, i) => (
                        <CodeBlock key={i} code={cmd} copy wrap />
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* Interactive Post-Restore Checklist */}
              {checklist.length > 0 && (
                <div className="rounded-xl border border-border bg-panel-2/40 p-3.5">
                  <div className="mb-2 text-xs font-semibold text-fg">
                    {t('mon.backups.restores.checklistTitle', {
                      checked: checkedCount,
                      total: checklist.length,
                    })}
                  </div>
                  <div className="flex flex-col gap-1.5">
                    {checklist.map((item, idx) => {
                      const done = Boolean(checkedSteps[idx]);
                      return (
                        <button
                          key={idx}
                          type="button"
                          onClick={() => toggleCheck(idx)}
                          className={`flex items-start gap-2 rounded-lg px-2 py-1.5 text-left text-xs transition-colors hover:bg-panel-2 ${
                            done ? 'text-muted line-through' : 'text-fg-2'
                          }`}
                        >
                          {done ? (
                            <CheckSquare className="mt-0.5 size-3.5 shrink-0 text-ok-fg" />
                          ) : (
                            <Square className="mt-0.5 size-3.5 shrink-0 text-muted" />
                          )}
                          <span>{item}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          )}
        </Panel>
      </div>

      {/* Restore History Detail Drawer */}
      <DetailSheet
        open={Boolean(selectedHistory)}
        onOpenChange={(o) => {
          if (!o) setSelectedHistory(null);
        }}
        title={
          selectedHistory
            ? t('mon.backups.restores.detailTitle', { code: selectedHistory.restoreCode })
            : NO_VALUE
        }
        status={
          selectedHistory
            ? {
                tone: restoreStatusTone(selectedHistory.status),
                label: t(`mon.backups.restoreStatus.${selectedHistory.status}`),
              }
            : undefined
        }
        width="lg"
      >
        {selectedHistory && (
          <div className="flex flex-col gap-5 px-5 py-4">
            {selectedHistory.errorMessage && (
              <div className="rounded-lg border border-crit-border bg-crit-bg px-3 py-2 text-xs font-mono text-crit-fg">
                {selectedHistory.errorMessage}
              </div>
            )}

            <DetailSection title={t('mon.backups.restores.detailSummary')}>
              <KeyValueGrid
                columns={2}
                items={[
                  {
                    label: t('mon.backups.restores.fieldBackupCode'),
                    value: selectedHistory.backupCode ?? NO_VALUE,
                    mono: true,
                  },
                  {
                    label: t('mon.backups.restores.fieldOpType'),
                    value: t(`mon.backups.restoreOp.${selectedHistory.operationType}`),
                  },
                  {
                    label: t('mon.backups.restores.fieldScope'),
                    value: t(`mon.backups.scope.${selectedHistory.scope}`),
                  },
                  {
                    label: t('mon.backups.restores.fieldEnv'),
                    value: selectedHistory.targetEnvironment,
                  },
                  {
                    label: t('mon.backups.restores.fieldDb'),
                    value: selectedHistory.targetDatabase ?? NO_VALUE,
                    mono: true,
                  },
                  {
                    label: t('mon.backups.restores.fieldVerificationMode'),
                    value: selectedHistory.verificationMode ?? NO_VALUE,
                    mono: true,
                  },
                  {
                    label: t('mon.backups.restores.fieldActor'),
                    value: selectedHistory.actorName,
                  },
                  {
                    label: t('mon.backups.restores.fieldDuration'),
                    value:
                      selectedHistory.durationMs !== null
                        ? f.duration(selectedHistory.durationMs)
                        : NO_VALUE,
                  },
                ]}
              />
              <div className="mt-3 rounded-lg border border-border/70 bg-panel-2/60 px-3 py-2 text-xs">
                <div className="text-2xs font-medium text-muted">
                  {t('mon.backups.restores.fieldReason')}
                </div>
                <p className="mt-0.5 text-fg">{selectedHistory.reason}</p>
              </div>
            </DetailSection>

            {selectedHistory.verificationResult && (
              <DetailSection title={t('mon.backups.restores.detailResult')}>
                <JsonView value={selectedHistory.verificationResult} />
              </DetailSection>
            )}
          </div>
        )}
      </DetailSheet>
    </div>
  );
};

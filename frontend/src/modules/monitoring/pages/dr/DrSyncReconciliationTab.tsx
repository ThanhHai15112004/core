import React, { useMemo, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  GitCompare,
  Play,
  RefreshCw,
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
  DataTable,
  FilterBar,
  Panel,
  PanelState,
  RelativeTime,
  type ColumnDef,
} from '@core/ui/blocks';
import { DR_OPS_KEYS, drOpsApi } from '../../services/dr-ops.api';
import type {
  DrReconcileStatus,
  DrReconciliationReportView,
  DrSyncRunView,
  DrSyncScope,
  DrSyncStatus,
  ListDrReconciliationsParams,
  ListDrSyncRunsParams,
} from '../../types/dr-ops.types';
import {
  drReconcileStatusTone,
  drSyncStatusTone,
  formatSecondsCompact,
} from './dr-format';
import { DrReconciliationDetailDrawer } from './DrReconciliationDetailDrawer';
import { DrSyncDetailDrawer } from './DrSyncDetailDrawer';

interface DrSyncReconciliationTabProps {
  onOpenRunSync: () => void;
  onOpenRunReconciliation: () => void;
}

const PAGE_LIMIT = 10;

export const DrSyncReconciliationTab: React.FC<DrSyncReconciliationTabProps> = ({
  onOpenRunSync,
  onOpenRunReconciliation,
}) => {
  const { t } = useLocale();
  const f = useFormat();

  const [syncScope, setSyncScope] = useState<'ALL' | DrSyncScope>('ALL');
  const [syncStatus, setSyncStatus] = useState<'ALL' | DrSyncStatus>('ALL');
  const [syncPage, setSyncPage] = useState(1);
  const [selectedSync, setSelectedSync] = useState<DrSyncRunView | null>(null);

  const [recScope, setRecScope] = useState<'ALL' | DrSyncScope>('ALL');
  const [recStatus, setRecStatus] = useState<'ALL' | DrReconcileStatus>('ALL');
  const [recPage, setRecPage] = useState(1);
  const [selectedReport, setSelectedReport] = useState<DrReconciliationReportView | null>(null);

  const syncParams = useMemo<ListDrSyncRunsParams>(
    () => ({
      page: syncPage,
      limit: PAGE_LIMIT,
      scope: syncScope !== 'ALL' ? syncScope : undefined,
      status: syncStatus !== 'ALL' ? syncStatus : undefined,
    }),
    [syncPage, syncScope, syncStatus],
  );

  const recParams = useMemo<ListDrReconciliationsParams>(
    () => ({
      page: recPage,
      limit: PAGE_LIMIT,
      scope: recScope !== 'ALL' ? recScope : undefined,
      status: recStatus !== 'ALL' ? recStatus : undefined,
    }),
    [recPage, recScope, recStatus],
  );

  const syncQuery = useLiveQuery(DR_OPS_KEYS.syncRuns(syncParams), () =>
    drOpsApi.listSyncRuns(syncParams),
  );

  const recQuery = useLiveQuery(DR_OPS_KEYS.reconciliations(recParams), () =>
    drOpsApi.listReconciliations(recParams),
  );

  const syncRows = syncQuery.data?.data ?? [];
  const syncMeta = syncQuery.data?.meta;
  const syncTotalPages = Math.max(1, syncMeta?.totalPages ?? 1);
  const syncTotal = syncMeta?.total ?? syncRows.length;

  const recRows = recQuery.data?.data ?? [];
  const recMeta = recQuery.data?.meta;
  const recTotalPages = Math.max(1, recMeta?.totalPages ?? 1);
  const recTotal = recMeta?.total ?? recRows.length;

  const syncColumns = useMemo<ColumnDef<DrSyncRunView, unknown>[]>(
    () => [
      {
        id: 'syncCode',
        header: t('mon.dr.syncTab.syncCols.code'),
        accessorFn: (row) => row.syncCode,
        cell: ({ row }) => {
          const item = row.original;
          return (
            <div className="min-w-0">
              <div className="truncate font-mono text-xs font-semibold text-fg">
                {item.syncCode}
              </div>
              <div className="truncate text-2xs text-muted">
                {t(`mon.dr.syncTrigger.${item.triggerSource}`)}
              </div>
            </div>
          );
        },
      },
      {
        id: 'scope',
        header: t('mon.dr.syncTab.syncCols.scope'),
        accessorFn: (row) => row.scope,
        cell: ({ row }) => (
          <Badge tone="unknown" size="xs">
            {t(`mon.dr.syncScope.${row.original.scope}`)}
          </Badge>
        ),
      },
      {
        id: 'status',
        header: t('mon.dr.syncTab.syncCols.status'),
        accessorFn: (row) => row.status,
        cell: ({ row }) => (
          <Badge tone={drSyncStatusTone(row.original.status)} size="xs">
            {t(`mon.dr.syncStatus.${row.original.status}`)}
          </Badge>
        ),
      },
      {
        id: 'dbLag',
        header: t('mon.dr.syncTab.syncCols.dbLag'),
        accessorFn: (row) => row.dbLagSeconds ?? -1,
        cell: ({ row }) => {
          const item = row.original;
          return (
            <div className="min-w-0 font-mono text-xs tabular-nums">
              <div className="text-fg">{formatSecondsCompact(item.dbLagSeconds)}</div>
              <div className="max-w-44 truncate text-2xs text-muted" title={item.dbCheckpoint ?? undefined}>
                {item.dbCheckpoint ?? NO_VALUE}
              </div>
            </div>
          );
        },
      },
      {
        id: 'storage',
        header: t('mon.dr.syncTab.syncCols.storage'),
        accessorFn: (row) => row.storageSyncedCount,
        cell: ({ row }) => {
          const item = row.original;
          return (
            <div className="flex flex-wrap items-center gap-1.5 font-mono text-xs tabular-nums">
              <span className="text-fg">
                {`${f.number(item.storageSyncedCount)} / ${f.number(item.storageSkippedCount)}`}
              </span>
              {item.storageFailedCount > 0 && (
                <Badge tone="crit" size="xs">
                  {f.number(item.storageFailedCount)}
                </Badge>
              )}
              <span className="text-2xs text-muted">
                {`(${f.bytes(item.storageSyncedBytes)})`}
              </span>
            </div>
          );
        },
      },
      {
        id: 'rpo',
        header: t('mon.dr.syncTab.syncCols.rpo'),
        accessorFn: (row) => row.actualRpoSeconds ?? -1,
        cell: ({ row }) => {
          const item = row.original;
          return (
            <div className="flex flex-wrap items-center gap-1.5 tabular-nums">
              <span className="font-mono text-xs text-fg">
                {`${formatSecondsCompact(item.actualRpoSeconds)} / ${formatSecondsCompact(item.rpoTargetSeconds)}`}
              </span>
              <Badge tone={item.rpoMet ? 'ok' : 'crit'} size="xs">
                {item.rpoMet ? t('mon.dr.badge.rpoMet') : t('mon.dr.badge.rpoBreached')}
              </Badge>
            </div>
          );
        },
      },
      {
        id: 'startedAt',
        header: t('mon.dr.syncTab.syncCols.startedAt'),
        accessorFn: (row) => row.startedAt,
        cell: ({ row }) => {
          const item = row.original;
          return (
            <div className="min-w-0 text-xs">
              <RelativeTime value={item.startedAt} className="text-fg" />
              {item.durationMs !== null && (
                <div className="font-mono text-2xs text-muted">{f.duration(item.durationMs)}</div>
              )}
            </div>
          );
        },
      },
    ],
    [t, f],
  );

  const recColumns = useMemo<ColumnDef<DrReconciliationReportView, unknown>[]>(
    () => [
      {
        id: 'reportCode',
        header: t('mon.dr.syncTab.reconcileCols.code'),
        accessorFn: (row) => row.reportCode,
        cell: ({ row }) => {
          const item = row.original;
          return (
            <div className="min-w-0">
              <div className="truncate font-mono text-xs font-semibold text-fg">
                {item.reportCode}
              </div>
              {item.switchExecutionId !== null && (
                <div className="font-mono text-2xs text-muted">
                  {t('mon.dr.syncTab.switchRef', { id: item.switchExecutionId })}
                </div>
              )}
            </div>
          );
        },
      },
      {
        id: 'scope',
        header: t('mon.dr.syncTab.reconcileCols.scope'),
        accessorFn: (row) => row.scope,
        cell: ({ row }) => (
          <Badge tone="unknown" size="xs">
            {t(`mon.dr.syncScope.${row.original.scope}`)}
          </Badge>
        ),
      },
      {
        id: 'status',
        header: t('mon.dr.syncTab.reconcileCols.status'),
        accessorFn: (row) => row.status,
        cell: ({ row }) => (
          <Badge tone={drReconcileStatusTone(row.original.status)} size="xs">
            {t(`mon.dr.reconcileStatus.${row.original.status}`)}
          </Badge>
        ),
      },
      {
        id: 'dbStats',
        header: t('mon.dr.syncTab.reconcileCols.dbStats'),
        accessorFn: (row) => row.dbTablesChecked,
        cell: ({ row }) => {
          const item = row.original;
          const dbErr = item.dbMissingCount + item.dbDuplicateCount + item.dbMismatchCount;
          return (
            <div className="min-w-0 text-xs tabular-nums">
              <div className="font-mono text-fg">
                {t('mon.dr.syncTab.checkedCount', { count: item.dbTablesChecked })}
              </div>
              <div className={dbErr > 0 ? 'text-2xs font-medium text-crit-fg' : 'text-2xs text-muted'}>
                {t('mon.dr.syncTab.countsLine', {
                  missing: item.dbMissingCount,
                  dup: item.dbDuplicateCount,
                  mismatch: item.dbMismatchCount,
                })}
              </div>
            </div>
          );
        },
      },
      {
        id: 'storageStats',
        header: t('mon.dr.syncTab.reconcileCols.storageStats'),
        accessorFn: (row) => row.storageObjectsChecked,
        cell: ({ row }) => {
          const item = row.original;
          const stErr =
            item.storageMissingCount + item.storageDuplicateCount + item.storageMismatchCount;
          return (
            <div className="min-w-0 text-xs tabular-nums">
              <div className="font-mono text-fg">
                {t('mon.dr.syncTab.checkedCount', { count: item.storageObjectsChecked })}
              </div>
              <div className={stErr > 0 ? 'text-2xs font-medium text-crit-fg' : 'text-2xs text-muted'}>
                {t('mon.dr.syncTab.countsLine', {
                  missing: item.storageMissingCount,
                  dup: item.storageDuplicateCount,
                  mismatch: item.storageMismatchCount,
                })}
              </div>
            </div>
          );
        },
      },
      {
        id: 'totalDiscrepancies',
        header: t('mon.dr.syncTab.reconcileCols.discrepancies'),
        accessorFn: (row) => row.totalDiscrepancies,
        cell: ({ row }) => {
          const total = row.original.totalDiscrepancies;
          return (
            <Badge tone={total > 0 ? 'crit' : 'ok'} size="xs">
              {total === 0
                ? t('mon.dr.badge.zeroDiscrepancies')
                : t('mon.dr.badge.discrepancyCount', { count: total })}
            </Badge>
          );
        },
      },
      {
        id: 'startedAt',
        header: t('mon.dr.syncTab.reconcileCols.startedAt'),
        accessorFn: (row) => row.startedAt,
        cell: ({ row }) => {
          const item = row.original;
          return (
            <div className="min-w-0 text-xs">
              <RelativeTime value={item.startedAt} className="text-fg" />
              <div className="truncate text-2xs text-muted">{item.actorName}</div>
            </div>
          );
        },
      },
    ],
    [t],
  );

  return (
    <div className="flex flex-col gap-4">
      {/* Top Half: Sync Runs */}
      <Panel
        title={t('mon.dr.syncTab.syncTitle')}
        hint={t('mon.dr.syncTab.syncHint')}
        icon={<RefreshCw className="size-4" />}
        actions={
          <Button size="xs" variant="primary" onClick={onOpenRunSync}>
            <Play className="size-3.5" />
            <span>{t('mon.dr.syncTab.runSyncBtn')}</span>
          </Button>
        }
        flush
      >
        <div className="border-b border-border/60 px-4 py-3">
          <FilterBar>
            <Select
              value={syncScope}
              onValueChange={(v) => {
                setSyncScope(v as 'ALL' | DrSyncScope);
                setSyncPage(1);
              }}
            >
              <SelectTrigger className="w-44">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="ALL">{t('mon.dr.syncTab.allScopes')}</SelectItem>
                <SelectItem value="FULL">{t('mon.dr.syncScope.FULL')}</SelectItem>
                <SelectItem value="DATABASE">{t('mon.dr.syncScope.DATABASE')}</SelectItem>
                <SelectItem value="STORAGE">{t('mon.dr.syncScope.STORAGE')}</SelectItem>
              </SelectContent>
            </Select>

            <Select
              value={syncStatus}
              onValueChange={(v) => {
                setSyncStatus(v as 'ALL' | DrSyncStatus);
                setSyncPage(1);
              }}
            >
              <SelectTrigger className="w-48">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="ALL">{t('mon.dr.syncTab.allStatuses')}</SelectItem>
                <SelectItem value="SUCCESS">{t('mon.dr.syncStatus.SUCCESS')}</SelectItem>
                <SelectItem value="DEGRADED">{t('mon.dr.syncStatus.DEGRADED')}</SelectItem>
                <SelectItem value="FAILED">{t('mon.dr.syncStatus.FAILED')}</SelectItem>
                <SelectItem value="RUNNING">{t('mon.dr.syncStatus.RUNNING')}</SelectItem>
              </SelectContent>
            </Select>
          </FilterBar>
        </div>

        {syncQuery.isPending && !syncQuery.data ? (
          <div className="p-4">
            <PanelState status="loading" skeleton="rows" />
          </div>
        ) : syncQuery.error && syncRows.length === 0 ? (
          <div className="p-4">
            <PanelState
              status="error"
              error={syncQuery.error}
              onRetry={() => void syncQuery.refetch()}
            />
          </div>
        ) : (
          <DataTable
            data={syncRows}
            columns={syncColumns}
            getRowId={(row) => String(row.id)}
            onRowClick={setSelectedSync}
            activeRowId={selectedSync ? String(selectedSync.id) : null}
            rowTone={(row) =>
              row.status === 'FAILED' || !row.rpoMet ? 'crit' : undefined
            }
            emptyMessage={t('mon.dr.syncTab.syncEmpty')}
            footer={
              <div className="flex w-full flex-wrap items-center justify-between gap-2 text-xs text-muted">
                <span>
                  {t('mon.dr.syncTab.paginationSummary', {
                    page: syncPage,
                    totalPages: syncTotalPages,
                    total: f.compact(syncTotal),
                  })}
                </span>
                <div className="flex items-center gap-1.5">
                  <Button
                    size="xs"
                    variant="secondary"
                    disabled={syncPage <= 1}
                    onClick={() => setSyncPage((p) => Math.max(1, p - 1))}
                  >
                    <ChevronLeft className="size-3.5" />
                    <span>{t('mon.dr.syncTab.prevPage')}</span>
                  </Button>
                  <Button
                    size="xs"
                    variant="secondary"
                    disabled={syncPage >= syncTotalPages}
                    onClick={() => setSyncPage((p) => Math.min(syncTotalPages, p + 1))}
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

      {/* Bottom Half: Reconciliation Reports */}
      <Panel
        title={t('mon.dr.syncTab.reconcileTitle')}
        hint={t('mon.dr.syncTab.reconcileHint')}
        icon={<GitCompare className="size-4" />}
        actions={
          <Button size="xs" variant="secondary" onClick={onOpenRunReconciliation}>
            <GitCompare className="size-3.5" />
            <span>{t('mon.dr.syncTab.runReconcileBtn')}</span>
          </Button>
        }
        flush
      >
        <div className="border-b border-border/60 px-4 py-3">
          <FilterBar>
            <Select
              value={recScope}
              onValueChange={(v) => {
                setRecScope(v as 'ALL' | DrSyncScope);
                setRecPage(1);
              }}
            >
              <SelectTrigger className="w-44">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="ALL">{t('mon.dr.syncTab.allScopes')}</SelectItem>
                <SelectItem value="FULL">{t('mon.dr.syncScope.FULL')}</SelectItem>
                <SelectItem value="DATABASE">{t('mon.dr.syncScope.DATABASE')}</SelectItem>
                <SelectItem value="STORAGE">{t('mon.dr.syncScope.STORAGE')}</SelectItem>
              </SelectContent>
            </Select>

            <Select
              value={recStatus}
              onValueChange={(v) => {
                setRecStatus(v as 'ALL' | DrReconcileStatus);
                setRecPage(1);
              }}
            >
              <SelectTrigger className="w-48">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="ALL">{t('mon.dr.syncTab.allStatuses')}</SelectItem>
                <SelectItem value="PASSED">{t('mon.dr.reconcileStatus.PASSED')}</SelectItem>
                <SelectItem value="DISCREPANCIES_FOUND">
                  {t('mon.dr.reconcileStatus.DISCREPANCIES_FOUND')}
                </SelectItem>
                <SelectItem value="FAILED">{t('mon.dr.reconcileStatus.FAILED')}</SelectItem>
              </SelectContent>
            </Select>
          </FilterBar>
        </div>

        {recQuery.isPending && !recQuery.data ? (
          <div className="p-4">
            <PanelState status="loading" skeleton="rows" />
          </div>
        ) : recQuery.error && recRows.length === 0 ? (
          <div className="p-4">
            <PanelState
              status="error"
              error={recQuery.error}
              onRetry={() => void recQuery.refetch()}
            />
          </div>
        ) : (
          <DataTable
            data={recRows}
            columns={recColumns}
            getRowId={(row) => String(row.id)}
            onRowClick={setSelectedReport}
            activeRowId={selectedReport ? String(selectedReport.id) : null}
            rowTone={(row) =>
              row.totalDiscrepancies > 0 || row.status === 'FAILED' ? 'crit' : undefined
            }
            emptyMessage={t('mon.dr.syncTab.reconcileEmpty')}
            footer={
              <div className="flex w-full flex-wrap items-center justify-between gap-2 text-xs text-muted">
                <span>
                  {t('mon.dr.syncTab.paginationSummary', {
                    page: recPage,
                    totalPages: recTotalPages,
                    total: f.compact(recTotal),
                  })}
                </span>
                <div className="flex items-center gap-1.5">
                  <Button
                    size="xs"
                    variant="secondary"
                    disabled={recPage <= 1}
                    onClick={() => setRecPage((p) => Math.max(1, p - 1))}
                  >
                    <ChevronLeft className="size-3.5" />
                    <span>{t('mon.dr.syncTab.prevPage')}</span>
                  </Button>
                  <Button
                    size="xs"
                    variant="secondary"
                    disabled={recPage >= recTotalPages}
                    onClick={() => setRecPage((p) => Math.min(recTotalPages, p + 1))}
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

      <DrSyncDetailDrawer
        syncRun={selectedSync}
        open={Boolean(selectedSync)}
        onOpenChange={(o) => {
          if (!o) setSelectedSync(null);
        }}
      />

      <DrReconciliationDetailDrawer
        report={selectedReport}
        open={Boolean(selectedReport)}
        onOpenChange={(o) => {
          if (!o) setSelectedReport(null);
        }}
      />
    </div>
  );
};

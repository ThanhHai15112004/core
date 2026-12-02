import React, { useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, RotateCcw, ShieldCheck, X } from 'lucide-react';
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
  SearchInput,
  type ColumnDef,
} from '@core/ui/blocks';
import { BACKUP_OPS_KEYS, backupOpsApi } from '../../services/backup-ops.api';
import type {
  BackupRecordStatus,
  BackupRecordView,
  BackupTargetType,
  BackupVerifyStatus,
  ListBackupRecordsParams,
} from '../../types/backup-ops.types';
import { formatCompressionRatio, recordStatusTone, verifyStatusTone } from './backup-format';

interface BackupRecordsTabProps {
  targetFilter: 'ALL' | BackupTargetType;
  onTargetFilterChange: (next: 'ALL' | BackupTargetType) => void;
  onSelectRecord: (record: BackupRecordView) => void;
  onVerifyRecord: (record: BackupRecordView) => void;
  onRestoreRecord: (record: BackupRecordView) => void;
}

const PAGE_LIMIT = 20;

export const BackupRecordsTab: React.FC<BackupRecordsTabProps> = ({
  targetFilter,
  onTargetFilterChange,
  onSelectRecord,
  onVerifyRecord,
  onRestoreRecord,
}) => {
  const { t } = useLocale();
  const f = useFormat();

  const [statusFilter, setStatusFilter] = useState<'ALL' | BackupRecordStatus>('ALL');
  const [verifyFilter, setVerifyFilter] = useState<'ALL' | BackupVerifyStatus>('ALL');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);

  const queryParams = useMemo<ListBackupRecordsParams>(
    () => ({
      page,
      limit: PAGE_LIMIT,
      targetType: targetFilter !== 'ALL' ? targetFilter : undefined,
      status: statusFilter !== 'ALL' ? statusFilter : undefined,
      verifyStatus: verifyFilter !== 'ALL' ? verifyFilter : undefined,
      search: search.trim() || undefined,
    }),
    [page, targetFilter, statusFilter, verifyFilter, search],
  );

  const recordsQuery = useLiveQuery(BACKUP_OPS_KEYS.records(queryParams), () =>
    backupOpsApi.listRecords(queryParams),
  );

  const records = recordsQuery.data?.data ?? [];
  const meta = recordsQuery.data?.meta;
  const totalPages = Math.max(1, meta?.totalPages ?? 1);
  const total = meta?.total ?? records.length;

  const hasFilters =
    targetFilter !== 'ALL' || statusFilter !== 'ALL' || verifyFilter !== 'ALL' || search.trim() !== '';

  const resetFilters = () => {
    onTargetFilterChange('ALL');
    setStatusFilter('ALL');
    setVerifyFilter('ALL');
    setSearch('');
    setPage(1);
  };

  const columns = useMemo<ColumnDef<BackupRecordView, unknown>[]>(
    () => [
      {
        id: 'backupCode',
        header: t('mon.backups.records.cols.code'),
        accessorFn: (row) => row.backupCode,
        cell: ({ row }) => {
          const r = row.original;
          return (
            <div className="min-w-0">
              <div className="truncate font-mono text-xs font-semibold text-fg">
                {r.backupCode}
              </div>
              <div className="flex flex-wrap items-center gap-1.5 text-2xs text-muted">
                {r.policyCode && <span className="font-mono">{r.policyCode}</span>}
                {r.policyCode && <span>{'·'}</span>}
                <span>{t(`mon.backups.trigger.${r.triggerSource}`)}</span>
              </div>
            </div>
          );
        },
      },
      {
        id: 'targetStatus',
        header: t('mon.backups.records.cols.targetStatus'),
        accessorFn: (row) => row.status,
        cell: ({ row }) => {
          const r = row.original;
          return (
            <div className="flex flex-wrap items-center gap-1.5">
              <Badge tone={r.targetType === 'DATABASE' ? 'info' : 'unknown'} size="xs">
                {t(`mon.backups.target.${r.targetType}`)}
              </Badge>
              <Badge tone={recordStatusTone(r.status)} size="xs">
                {t(`mon.backups.recordStatus.${r.status}`)}
              </Badge>
              {r.durationMs !== null && (
                <span className="font-mono text-2xs text-muted">{f.duration(r.durationMs)}</span>
              )}
            </div>
          );
        },
      },
      {
        id: 'verifyCrypto',
        header: t('mon.backups.records.cols.verifyCrypto'),
        accessorFn: (row) => row.verifyStatus,
        cell: ({ row }) => {
          const r = row.original;
          return (
            <div className="flex flex-wrap items-center gap-1.5">
              <Badge tone={verifyStatusTone(r.verifyStatus)} size="xs">
                {t(`mon.backups.verifyStatus.${r.verifyStatus}`)}
              </Badge>
              <Badge tone={r.encrypted ? 'ok' : 'warn'} size="xs">
                {r.encrypted
                  ? t('mon.backups.kpi.encryptedBadge')
                  : t('mon.backups.kpi.plainBadge')}
              </Badge>
              {r.compressed && (
                <Badge tone="unknown" size="xs">
                  {t('mon.backups.kpi.compressedBadge')}
                </Badge>
              )}
            </div>
          );
        },
      },
      {
        id: 'size',
        header: t('mon.backups.records.cols.size'),
        accessorFn: (row) => row.storedSizeBytes ?? 0,
        cell: ({ row }) => {
          const r = row.original;
          const ratio = formatCompressionRatio(r.originalSizeBytes, r.storedSizeBytes);
          return (
            <div className="font-mono text-xs tabular-nums">
              <div className="flex items-center gap-1.5 text-fg">
                <span>{r.storedSizeBytes !== null ? f.bytes(r.storedSizeBytes) : NO_VALUE}</span>
                {ratio && (
                  <Badge tone="info" size="xs">
                    {ratio}
                  </Badge>
                )}
              </div>
              {r.originalSizeBytes !== null && (
                <div className="text-2xs text-muted">
                  {t('mon.backups.records.sizeOriginal', { size: f.bytes(r.originalSizeBytes) })}
                </div>
              )}
            </div>
          );
        },
      },
      {
        id: 'timing',
        header: t('mon.backups.records.cols.timing'),
        accessorFn: (row) => row.startedAt,
        cell: ({ row }) => {
          const r = row.original;
          return (
            <div className="text-xs">
              <RelativeTime value={r.completedAt ?? r.startedAt} className="font-medium text-fg" />
              {r.expiresAt && (
                <div className="text-2xs text-muted">
                  {t('mon.backups.records.expiresLabel', { time: f.date(r.expiresAt) })}
                </div>
              )}
            </div>
          );
        },
      },
      {
        id: 'actions',
        header: t('mon.backups.records.cols.actions'),
        meta: { align: 'right' },
        enableSorting: false,
        cell: ({ row }) => {
          const r = row.original;
          const canAct = r.status === 'SUCCESS';
          return (
            <div className="inline-flex items-center gap-1" onClick={(e) => e.stopPropagation()}>
              <Button
                size="xs"
                variant="secondary"
                disabled={!canAct}
                onClick={() => onVerifyRecord(r)}
              >
                <ShieldCheck className="size-3" />
                <span>{t('mon.backups.records.verifyDrillBtn')}</span>
              </Button>
              <Button
                size="xs"
                variant="primary"
                disabled={!canAct}
                onClick={() => onRestoreRecord(r)}
              >
                <RotateCcw className="size-3" />
                <span>{t('mon.backups.records.restoreBtn')}</span>
              </Button>
            </div>
          );
        },
      },
    ],
    [t, f, onVerifyRecord, onRestoreRecord],
  );

  return (
    <div className="flex flex-col gap-3">
      <FilterBar>
        <SearchInput
          value={search}
          onChange={(v) => {
            setSearch(v);
            setPage(1);
          }}
          placeholder={t('mon.backups.records.searchPlaceholder')}
          className="w-full sm:w-72"
        />

        <Select
          value={targetFilter}
          onValueChange={(v) => {
            onTargetFilterChange(v as 'ALL' | BackupTargetType);
            setPage(1);
          }}
        >
          <SelectTrigger className="w-40">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="ALL">{t('mon.backups.records.filterAllTargets')}</SelectItem>
            <SelectItem value="DATABASE">{t('mon.backups.target.DATABASE')}</SelectItem>
            <SelectItem value="STORAGE">{t('mon.backups.target.STORAGE')}</SelectItem>
          </SelectContent>
        </Select>

        <Select
          value={statusFilter}
          onValueChange={(v) => {
            setStatusFilter(v as 'ALL' | BackupRecordStatus);
            setPage(1);
          }}
        >
          <SelectTrigger className="w-40">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="ALL">{t('mon.backups.records.filterAllStatuses')}</SelectItem>
            <SelectItem value="SUCCESS">{t('mon.backups.recordStatus.SUCCESS')}</SelectItem>
            <SelectItem value="RUNNING">{t('mon.backups.recordStatus.RUNNING')}</SelectItem>
            <SelectItem value="FAILED">{t('mon.backups.recordStatus.FAILED')}</SelectItem>
            <SelectItem value="EXPIRED">{t('mon.backups.recordStatus.EXPIRED')}</SelectItem>
            <SelectItem value="PURGED">{t('mon.backups.recordStatus.PURGED')}</SelectItem>
          </SelectContent>
        </Select>

        <Select
          value={verifyFilter}
          onValueChange={(v) => {
            setVerifyFilter(v as 'ALL' | BackupVerifyStatus);
            setPage(1);
          }}
        >
          <SelectTrigger className="w-40">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="ALL">{t('mon.backups.records.filterAllVerify')}</SelectItem>
            <SelectItem value="PASSED">{t('mon.backups.verifyStatus.PASSED')}</SelectItem>
            <SelectItem value="PENDING">{t('mon.backups.verifyStatus.PENDING')}</SelectItem>
            <SelectItem value="FAILED">{t('mon.backups.verifyStatus.FAILED')}</SelectItem>
            <SelectItem value="SKIPPED">{t('mon.backups.verifyStatus.SKIPPED')}</SelectItem>
          </SelectContent>
        </Select>

        {hasFilters && (
          <Button size="xs" variant="ghost" onClick={resetFilters}>
            <X className="size-3.5" />
            <span>{t('mon.backups.records.resetFilters')}</span>
          </Button>
        )}
      </FilterBar>

      <Panel flush>
        {recordsQuery.isPending && !recordsQuery.data ? (
          <div className="p-4">
            <PanelState status="loading" skeleton="rows" />
          </div>
        ) : recordsQuery.error && records.length === 0 ? (
          <div className="p-4">
            <PanelState
              status="error"
              error={recordsQuery.error}
              onRetry={() => void recordsQuery.refetch()}
            />
          </div>
        ) : (
          <DataTable
            data={records}
            columns={columns}
            getRowId={(row) => String(row.id)}
            onRowClick={onSelectRecord}
            rowTone={(row) =>
              row.status === 'FAILED' || row.verifyStatus === 'FAILED' ? 'crit' : undefined
            }
            emptyMessage={t('mon.backups.records.empty')}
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
  );
};

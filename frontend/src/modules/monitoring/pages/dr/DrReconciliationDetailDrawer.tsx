import React, { useMemo, useState } from 'react';
import { useFormat } from '@core/hooks/useFormat';
import { useLocale } from '@core/i18n/index';
import { NO_VALUE } from '@core/lib/format';
import { cn } from '@core/lib/cn';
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
  DetailSection,
  DetailSheet,
  type ColumnDef,
} from '@core/ui/blocks';
import type {
  DrDiscrepancyItem,
  DrReconciliationReportView,
} from '../../types/dr-ops.types';
import { drDiscrepancyKindTone, drReconcileStatusTone } from './dr-format';

interface DrReconciliationDetailDrawerProps {
  report: DrReconciliationReportView | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export const DrReconciliationDetailDrawer: React.FC<DrReconciliationDetailDrawerProps> = ({
  report,
  open,
  onOpenChange,
}) => {
  const { t } = useLocale();
  const f = useFormat();
  const [areaFilter, setAreaFilter] = useState<'ALL' | 'DATABASE' | 'STORAGE'>('ALL');

  const filteredFindings = useMemo(() => {
    if (!report) return [];
    if (areaFilter === 'ALL') return report.findings;
    return report.findings.filter((item) => item.area === areaFilter);
  }, [report, areaFilter]);

  const columns = useMemo<ColumnDef<DrDiscrepancyItem, unknown>[]>(
    () => [
      {
        id: 'area',
        header: t('mon.dr.reconcileDetail.cols.area'),
        accessorFn: (row) => row.area,
        cell: ({ row }) => (
          <Badge tone={row.original.area === 'DATABASE' ? 'info' : 'unknown'} size="xs">
            {row.original.area === 'DATABASE'
              ? t('mon.dr.reconcileDetail.areaDb')
              : t('mon.dr.reconcileDetail.areaStorage')}
          </Badge>
        ),
      },
      {
        id: 'kind',
        header: t('mon.dr.reconcileDetail.cols.kind'),
        accessorFn: (row) => row.kind,
        cell: ({ row }) => (
          <Badge tone={drDiscrepancyKindTone(row.original.kind)} size="xs">
            {t(`mon.dr.discrepancyKind.${row.original.kind}`)}
          </Badge>
        ),
      },
      {
        id: 'targetKey',
        header: t('mon.dr.reconcileDetail.cols.key'),
        accessorFn: (row) => row.key,
        cell: ({ row }) => (
          <div className="min-w-0 max-w-48">
            <div className="truncate font-mono text-xs font-semibold text-fg" title={row.original.key}>
              {row.original.key}
            </div>
            <div className="truncate font-mono text-2xs text-muted">{row.original.target}</div>
          </div>
        ),
      },
      {
        id: 'values',
        header: t('mon.dr.reconcileDetail.cols.values'),
        accessorFn: (row) => String(row.primaryValue ?? ''),
        cell: ({ row }) => (
          <div className="font-mono text-2xs tabular-nums">
            <div className="text-fg-2">
              {t('mon.dr.reconcileDetail.primaryPrefix')}{' '}
              {row.original.primaryValue !== null ? String(row.original.primaryValue) : NO_VALUE}
            </div>
            <div className="text-muted">
              {t('mon.dr.reconcileDetail.drPrefix')}{' '}
              {row.original.drValue !== null ? String(row.original.drValue) : NO_VALUE}
            </div>
          </div>
        ),
      },
      {
        id: 'detail',
        header: t('mon.dr.reconcileDetail.cols.detail'),
        accessorFn: (row) => row.detail,
        cell: ({ row }) => (
          <span className="text-xs text-fg-2">{row.original.detail}</span>
        ),
      },
    ],
    [t],
  );

  const renderCountBox = (
    title: string,
    missing: number,
    duplicate: number,
    mismatch: number,
  ) => {
    const hasErr = missing + duplicate + mismatch > 0;
    return (
      <div
        className={cn(
          'rounded-xl border p-3.5',
          hasErr ? 'border-crit-border bg-crit-bg/35' : 'border-border bg-panel-2/60',
        )}
      >
        <div className="mb-2.5 text-xs font-semibold text-fg">{title}</div>
        <div className="grid grid-cols-3 gap-2 text-center">
          {[
            { label: t('mon.dr.reconcileDetail.missingLabel'), value: missing },
            { label: t('mon.dr.reconcileDetail.duplicateLabel'), value: duplicate },
            { label: t('mon.dr.reconcileDetail.mismatchLabel'), value: mismatch },
          ].map((stat) => (
            <div
              key={stat.label}
              className="rounded-lg border border-border/70 bg-panel px-2 py-1.5"
            >
              <div className="text-2xs text-muted">{stat.label}</div>
              <div
                className={cn(
                  'mt-0.5 font-mono text-base font-bold tabular-nums',
                  stat.value > 0 ? 'text-crit-fg' : 'text-ok-fg',
                )}
              >
                {f.number(stat.value)}
              </div>
            </div>
          ))}
        </div>
      </div>
    );
  };

  return (
    <DetailSheet
      open={open}
      onOpenChange={onOpenChange}
      title={report ? t('mon.dr.reconcileDetail.title', { code: report.reportCode }) : NO_VALUE}
      status={
        report
          ? {
              tone: drReconcileStatusTone(report.status),
              label: t(`mon.dr.reconcileStatus.${report.status}`),
            }
          : undefined
      }
      width="xl"
    >
      {report && (
        <div className="flex flex-col gap-5">
          {report.errorMessage && (
            <div className="rounded-lg border border-crit-border bg-crit-bg px-3 py-2 font-mono text-xs text-crit-fg">
              {report.errorMessage}
            </div>
          )}

          <DetailSection title={t('mon.dr.reconcileDetail.countsSection')}>
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
              {renderCountBox(
                t('mon.dr.reconcileDetail.dbBoxTitle', { count: report.dbTablesChecked }),
                report.dbMissingCount,
                report.dbDuplicateCount,
                report.dbMismatchCount,
              )}
              {renderCountBox(
                t('mon.dr.reconcileDetail.storageBoxTitle', {
                  count: report.storageObjectsChecked,
                }),
                report.storageMissingCount,
                report.storageDuplicateCount,
                report.storageMismatchCount,
              )}
            </div>
          </DetailSection>

          <DetailSection
            title={t('mon.dr.reconcileDetail.findingsTitle', { count: report.findings.length })}
            actions={
              <Select
                value={areaFilter}
                onValueChange={(v) => setAreaFilter(v as 'ALL' | 'DATABASE' | 'STORAGE')}
              >
                <SelectTrigger className="h-8 w-40 text-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="ALL">{t('mon.dr.reconcileDetail.allAreas')}</SelectItem>
                  <SelectItem value="DATABASE">{t('mon.dr.reconcileDetail.areaDb')}</SelectItem>
                  <SelectItem value="STORAGE">{t('mon.dr.reconcileDetail.areaStorage')}</SelectItem>
                </SelectContent>
              </Select>
            }
          >
            <DataTable
              data={filteredFindings}
              columns={columns}
              getRowId={(row) =>
                `${row.area}-${row.target}-${row.key}-${row.kind}-${String(row.primaryValue)}-${String(row.drValue)}-${row.detail}`
              }
              rowTone={(row) => drDiscrepancyKindTone(row.kind)}
              emptyMessage={t('mon.dr.reconcileDetail.noFindings')}
              maxHeight={420}
              virtual={filteredFindings.length > 40}
            />
          </DetailSection>
        </div>
      )}
    </DetailSheet>
  );
};

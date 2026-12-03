import React, { useMemo } from 'react';
import { Filter } from 'lucide-react';
import { useLiveQuery } from '@core/data';
import { useFormat } from '@core/hooks/useFormat';
import { useLocale } from '@core/i18n/index';
import { NO_VALUE } from '@core/lib/format';
import { Badge, Button } from '@core/ui/primitives';
import {
  ComparisonTable,
  DataTable,
  Panel,
  QueryView,
  type ColumnDef,
  type ComparisonRow,
} from '@core/ui/blocks';
import { JOBS_OPS_KEYS, jobsOpsApi } from '../../services/jobs-ops.api';
import type { JobProblemFilter, JobTypeRowDto, JobsRange } from '../../types/jobs-ops.types';

interface JobsReportTabProps {
  range: JobsRange;
  onFilterInExplorer: (filter: JobProblemFilter) => void;
}

export const JobsReportTab: React.FC<JobsReportTabProps> = ({ range, onFilterInExplorer }) => {
  const { t } = useLocale();
  const f = useFormat();

  const reportQuery = useLiveQuery(JOBS_OPS_KEYS.report(range), () => jobsOpsApi.getReport(range));

  const comparisonRows = useMemo<ComparisonRow[]>(() => {
    const data = reportQuery.data;
    if (!data) return [];
    const { today, yesterday } = data;
    return [
      {
        id: 'created',
        label: t('mon.jobs.report.metrics.created'),
        current: today.created,
        previous: yesterday.created,
        format: (v) => f.number(v),
        higherIsWorse: null,
      },
      {
        id: 'completed',
        label: t('mon.jobs.report.metrics.completed'),
        current: today.completed,
        previous: yesterday.completed,
        format: (v) => f.number(v),
        higherIsWorse: false,
      },
      {
        id: 'failed',
        label: t('mon.jobs.report.metrics.failed'),
        current: today.failed,
        previous: yesterday.failed,
        format: (v) => f.number(v),
        higherIsWorse: true,
      },
      {
        id: 'retried',
        label: t('mon.jobs.report.metrics.retried'),
        current: today.retried,
        previous: yesterday.retried,
        format: (v) => f.number(v),
        higherIsWorse: true,
      },
      {
        id: 'successRate',
        label: t('mon.jobs.report.metrics.successRate'),
        current: today.successRatePercent,
        previous: yesterday.successRatePercent,
        format: (v) => (v === null ? NO_VALUE : f.percent(v)),
        higherIsWorse: false,
      },
      {
        id: 'avgWait',
        label: t('mon.jobs.report.metrics.avgWait'),
        current: today.avgWaitMs,
        previous: yesterday.avgWaitMs,
        format: (v) => f.duration(v),
        higherIsWorse: true,
      },
      {
        id: 'avgProcessing',
        label: t('mon.jobs.report.metrics.avgProcessing'),
        current: today.avgProcessingMs,
        previous: yesterday.avgProcessingMs,
        format: (v) => f.duration(v),
        higherIsWorse: true,
      },
      {
        id: 'p95Processing',
        label: t('mon.jobs.report.metrics.p95Processing'),
        current: today.p95ProcessingMs,
        previous: yesterday.p95ProcessingMs,
        format: (v) => f.duration(v),
        higherIsWorse: true,
      },
    ];
  }, [f, reportQuery.data, t]);

  const typeColumns = useMemo<ColumnDef<JobTypeRowDto>[]>(
    () => [
      {
        accessorKey: 'type',
        header: t('mon.jobs.report.columns.type'),
        meta: { mono: true, truncate: true },
      },
      {
        accessorKey: 'created',
        header: t('mon.jobs.report.columns.created'),
        meta: { align: 'right', mono: true },
        cell: ({ row }) => f.number(row.original.created),
      },
      {
        accessorKey: 'runs',
        header: t('mon.jobs.report.columns.runs'),
        meta: { align: 'right', mono: true },
        cell: ({ row }) => f.number(row.original.runs),
      },
      {
        accessorKey: 'failed',
        header: t('mon.jobs.report.columns.failed'),
        meta: { align: 'right', mono: true },
        cell: ({ row }) =>
          row.original.failed > 0 ? (
            <span className="text-crit-fg font-semibold">{f.number(row.original.failed)}</span>
          ) : (
            f.number(row.original.failed)
          ),
      },
      {
        accessorKey: 'failureRatePercent',
        header: t('mon.jobs.report.columns.failureRate'),
        meta: { align: 'right', mono: true },
        cell: ({ row }) => {
          const pct = row.original.failureRatePercent;
          if (pct === null) return NO_VALUE;
          const tone = pct >= 10 ? 'crit' : pct > 0 ? 'warn' : 'ok';
          return (
            <Badge tone={tone} size="xs">
              <span className="font-mono tabular-nums">{f.percent(pct)}</span>
            </Badge>
          );
        },
      },
      {
        accessorKey: 'avgMs',
        header: t('mon.jobs.report.columns.avgMs'),
        meta: { align: 'right', mono: true },
        cell: ({ row }) => f.duration(row.original.avgMs),
      },
      {
        accessorKey: 'p95Ms',
        header: t('mon.jobs.report.columns.p95Ms'),
        meta: { align: 'right', mono: true },
        cell: ({ row }) => f.duration(row.original.p95Ms),
      },
      {
        id: 'action',
        header: t('mon.jobs.report.columns.action'),
        meta: { align: 'right' },
        cell: ({ row }) => (
          <Button
            size="xs"
            variant="secondary"
            onClick={(e) => {
              e.stopPropagation();
              onFilterInExplorer({ type: row.original.type });
            }}
          >
            <Filter className="size-3" />
            <span>{t('mon.jobs.report.filterTypeBtn')}</span>
          </Button>
        ),
      },
    ],
    [f, onFilterInExplorer, t],
  );

  return (
    <QueryView query={reportQuery} skeleton="rows">
      {(data) => (
        <div className="flex flex-col gap-4">
          <Panel title={t('mon.jobs.report.comparisonTitle')}>
            <ComparisonTable
              rows={comparisonRows}
              labels={{
                current: t('mon.jobs.report.todayLabel'),
                previous: t('mon.jobs.report.yesterdayLabel'),
              }}
            />
          </Panel>

          <Panel
            title={t('mon.jobs.report.typesTitle')}
            actions={
              <Badge size="xs">
                <span className="font-mono tabular-nums">{data.types.length}</span>
              </Badge>
            }
          >
            <DataTable
              data={data.types}
              columns={typeColumns}
              getRowId={(r) => r.type}
              initialSorting={[{ id: 'runs', desc: true }]}
              emptyMessage={t('mon.jobs.report.typesEmpty')}
              onRowClick={(r) => onFilterInExplorer({ type: r.type })}
            />
          </Panel>
        </div>
      )}
    </QueryView>
  );
};

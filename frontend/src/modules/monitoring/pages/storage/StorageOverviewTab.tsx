import React, { useMemo } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  FileText,
  FolderTree,
  HardDrive,
  TrendingUp,
  UploadCloud,
} from 'lucide-react';
import { useLiveQuery } from '@core/data';
import { useFormat } from '@core/hooks/useFormat';
import { useLocale } from '@core/i18n/index';
import { cn } from '@core/lib/cn';
import { NO_VALUE } from '@core/lib/format';
import { TONE_CLASS, toneOf, type Tone } from '@core/theme';
import { Badge } from '@core/ui/primitives';
import {
  DataTable,
  Panel,
  PanelState,
  RelativeTime,
  StatGrid,
  StatTile,
  UsageBar,
  type ColumnDef,
} from '@core/ui/blocks';
import { TimeSeriesChart, type TimeSeries } from '@core/ui/charts';
import { STORAGE_OPS_KEYS, storageOpsApi } from '../../services/storage-ops.api';
import type { LargestObjectDto, StorageOverviewDto } from '../../types/storage-ops.types';

export type StorageTabId = 'overview' | 'explorer' | 'uploads' | 'errors';

interface StorageOverviewTabProps {
  overview: StorageOverviewDto | undefined;
  loading: boolean;
  onSelectTab: (tab: StorageTabId) => void;
  onSelectObject: (key: string) => void;
}

function resolveStorageTab(raw: string | null | undefined): StorageTabId {
  switch (raw) {
    case 'explorer':
    case 'uploads':
    case 'errors':
      return raw;
    default:
      return 'overview';
  }
}

export const StorageOverviewTab: React.FC<StorageOverviewTabProps> = ({
  overview,
  loading,
  onSelectTab,
  onSelectObject,
}) => {
  const { t } = useLocale();
  const f = useFormat();

  const usageQuery = useLiveQuery(
    STORAGE_OPS_KEYS.usage,
    storageOpsApi.getUsage,
    { tier: 'slow' },
  );

  const usage = usageQuery.data;
  const kpis = overview?.kpis;
  const cap = overview?.capacity.available ? overview.capacity.data : null;

  const capTone: Tone =
    cap?.percent === null || cap?.percent === undefined
      ? 'unknown'
      : cap.percent >= 90
        ? 'crit'
        : cap.percent >= 80
          ? 'warn'
          : 'ok';

  const staleCount = overview?.uploads.stale ?? 0;
  const failedOps = kpis?.failedOps ?? 0;
  const uploadsTone: Tone = failedOps > 0 ? 'crit' : staleCount > 0 ? 'warn' : 'ok';

  const historySeries: TimeSeries[] = useMemo(() => {
    if (!usage?.history.length) return [];
    return [
      {
        id: 'storage-used',
        label: t('mon.storage.kpi.capacityTitle'),
        color: 'series-1',
        area: true,
        points: usage.history.map((p) => ({ t: p.t, v: p.bytes })),
      },
    ];
  }, [usage?.history, t]);

  const largestColumns = useMemo<ColumnDef<LargestObjectDto>[]>(
    () => [
      {
        id: 'key',
        header: t('mon.storage.overview.colKey'),
        accessorKey: 'key',
        meta: { truncate: true },
        cell: ({ row }) => (
          <div className="flex items-center gap-1.5">
            <span className="truncate font-mono text-xs font-medium text-fg" title={row.original.key}>
              {row.original.key}
            </span>
            {row.original.large && (
              <Badge tone="warn" size="xs">
                {t('mon.storage.common.largeBadge')}
              </Badge>
            )}
          </div>
        ),
      },
      {
        id: 'container',
        header: t('mon.storage.overview.colContainer'),
        accessorKey: 'container',
        meta: { width: '125px', mono: true },
      },
      {
        id: 'kind',
        header: t('mon.storage.overview.colKind'),
        accessorKey: 'kind',
        meta: { width: '96px' },
        cell: ({ row }) => t(`mon.storage.kinds.${row.original.kind}`),
      },
      {
        id: 'size',
        header: t('mon.storage.overview.colSize'),
        accessorKey: 'size',
        meta: { align: 'right', mono: true, width: '96px' },
        cell: ({ row }) => (
          <span className="font-semibold text-fg">{f.bytes(row.original.size)}</span>
        ),
      },
      {
        id: 'modified',
        header: t('mon.storage.overview.colModified'),
        accessorFn: (r) => r.lastModified ?? 0,
        meta: { align: 'right', width: '125px' },
        cell: ({ row }) =>
          row.original.lastModified ? (
            <RelativeTime value={row.original.lastModified} className="text-xs text-fg-2" />
          ) : (
            NO_VALUE
          ),
      },
    ],
    [t, f],
  );

  const byKindTotalBytes = Math.max(
    1,
    ...(usage?.byKind.map((k) => k.bytes) ?? [1]),
  );
  const byAgeTotalBytes = Math.max(
    1,
    ...(usage?.byAge.map((a) => a.bytes) ?? [1]),
  );
  const alerts = overview?.alerts ?? [];

  return (
    <div className="flex flex-col gap-4">
      {/* 1. 4 KPI Cards */}
      <StatGrid
        columns={4}
        className="mb-0 grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-2 xl:grid-cols-4"
      >
        <StatTile
          icon={<HardDrive className="size-5" />}
          iconTone={capTone === 'unknown' ? 'info' : capTone}
          tone={capTone}
          label={t('mon.storage.kpi.capacityTitle')}
          value={f.bytes(cap?.usedBytes ?? kpis?.usedBytes)}
          inlineNote={
            cap?.percent !== null && cap?.percent !== undefined
              ? f.percent(cap.percent)
              : undefined
          }
          inlineNoteTone={capTone}
          sub={
            cap?.percent !== null && cap?.percent !== undefined ? (
              <div className="flex items-center gap-2">
                <span className="truncate">
                  {cap?.totalBytes
                    ? t('mon.storage.kpi.capacitySub', {
                        limit: f.bytes(cap.totalBytes),
                        source: cap.source ?? NO_VALUE,
                      })
                    : t('mon.storage.kpi.capacityNoLimit')}
                </span>
                <UsageBar
                  percent={cap.percent}
                  thresholds={{ warn: 80, crit: 90 }}
                  showValue={false}
                  className="w-16 shrink-0"
                />
              </div>
            ) : (
              <span>
                {cap?.totalBytes
                  ? t('mon.storage.kpi.capacitySub', {
                      limit: f.bytes(cap.totalBytes),
                      source: cap.source ?? NO_VALUE,
                    })
                  : t('mon.storage.kpi.capacityNoLimit')}
              </span>
            )
          }
          loading={loading && !overview}
          onClick={() => onSelectTab('explorer')}
        />

        <StatTile
          icon={<FolderTree className="size-5" />}
          iconTone="info"
          tone="info"
          label={t('mon.storage.kpi.objectsTitle')}
          value={f.compact(kpis?.objects)}
          inlineNote={kpis?.objectsTruncated ? t('mon.storage.common.truncatedBadge') : undefined}
          inlineNoteTone="warn"
          sub={
            kpis
              ? t('mon.storage.kpi.objectsSub', {
                  containers: f.compact(kpis.containers ?? 0),
                  created: f.compact(overview?.growth.createdToday ?? 0),
                })
              : NO_VALUE
          }
          loading={loading && !overview}
          onClick={() => onSelectTab('explorer')}
        />

        <StatTile
          icon={<TrendingUp className="size-5" />}
          iconTone="info"
          tone="info"
          label={t('mon.storage.kpi.growthTitle')}
          value={f.signedBytes(kpis?.growthTodayBytes)}
          sub={
            overview
              ? t('mon.storage.kpi.growthSub', {
                  d7: f.signedBytes(overview.growth.d7Bytes),
                  d30: f.signedBytes(usage?.growth.d30Bytes),
                })
              : NO_VALUE
          }
          loading={loading && !overview}
        />

        <StatTile
          icon={<UploadCloud className="size-5" />}
          iconTone={uploadsTone}
          tone={uploadsTone}
          label={t('mon.storage.kpi.uploadsTitle')}
          value={overview ? f.compact(staleCount) : NO_VALUE}
          inlineNote={
            failedOps > 0 ? `${f.compact(failedOps)} err` : undefined
          }
          inlineNoteTone="crit"
          sub={
            overview
              ? t('mon.storage.kpi.uploadsSub', {
                  active: f.compact(overview.uploads.active),
                  failed: f.compact(failedOps),
                })
              : NO_VALUE
          }
          loading={loading && !overview}
          onClick={() => onSelectTab('uploads')}
        />
      </StatGrid>

      {/* 2. 2-Column Bento (67% / 33%) */}
      <div className="grid grid-cols-1 items-start gap-4 xl:grid-cols-12">
        <div className="flex flex-col gap-4 xl:col-span-8">
          <Panel
            title={t('mon.storage.overview.chartTitle')}
            icon={<TrendingUp className="size-4" />}
          >
            {usageQuery.isPending && !usage ? (
              <PanelState status="loading" skeleton="chart" className="h-[240px]" />
            ) : (
              <TimeSeriesChart
                series={historySeries}
                format={(v) => f.bytes(v)}
                height="md"
                emptyMessage={t('mon.storage.overview.chartEmpty')}
                ariaLabel={t('mon.storage.overview.chartTitle')}
              />
            )}
          </Panel>

          <Panel
            title={t('mon.storage.overview.largestTitle')}
            icon={<HardDrive className="size-4" />}
          >
            {usageQuery.isPending && !usage ? (
              <PanelState status="loading" skeleton="rows" />
            ) : (
              <DataTable
                data={usage?.largest ?? []}
                columns={largestColumns}
                getRowId={(r) => r.key}
                onRowClick={(r) => onSelectObject(r.key)}
                rowTone={(r) => (r.large ? 'warn' : undefined)}
                emptyMessage={t('mon.storage.overview.largestEmpty')}
              />
            )}
          </Panel>
        </div>

        <div className="flex flex-col gap-4 xl:col-span-4">
          {/* By Kind */}
          <Panel
            title={t('mon.storage.overview.byKindTitle')}
            icon={<FileText className="size-4" />}
          >
            <div className="min-h-[160px]">
              {usageQuery.isPending && !usage ? (
                <PanelState status="loading" skeleton="rows" />
              ) : !usage?.byKind.length ? (
                <PanelState status="empty" compact message={t('mon.storage.common.noData')} />
              ) : (
                <div className="flex flex-col gap-2.5">
                  {usage.byKind.map((row) => {
                    const pct = Math.max(4, Math.round((row.bytes / byKindTotalBytes) * 100));
                    return (
                      <div key={row.kind} className="text-xs">
                        <div className="mb-1 flex items-center justify-between gap-2">
                          <span className="font-medium text-fg">
                            {t(`mon.storage.kinds.${row.kind}`)}
                          </span>
                          <span className="font-mono text-2xs tabular-nums text-muted">
                            {`${f.bytes(row.bytes)} · ${f.compact(row.objects)}`}
                          </span>
                        </div>
                        <div className="h-1.5 w-full overflow-hidden rounded-full bg-panel-3">
                          <div className="h-full rounded-full bg-primary" style={{ width: `${pct}%` }} />
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </Panel>

          {/* By Age */}
          <Panel
            title={t('mon.storage.overview.byAgeTitle')}
            icon={<Clock className="size-4" />}
          >
            <div className="min-h-[160px]">
              {usageQuery.isPending && !usage ? (
                <PanelState status="loading" skeleton="rows" />
              ) : !usage?.byAge.length ? (
                <PanelState status="empty" compact message={t('mon.storage.common.noData')} />
              ) : (
                <div className="flex flex-col gap-2.5">
                  {usage.byAge.map((row) => {
                    const pct = Math.max(4, Math.round((row.bytes / byAgeTotalBytes) * 100));
                    return (
                      <div key={row.bucket} className="text-xs">
                        <div className="mb-1 flex items-center justify-between gap-2">
                          <span className="font-medium text-fg">
                            {t(`mon.storage.ages.${row.bucket}`)}
                          </span>
                          <span className="font-mono text-2xs tabular-nums text-muted">
                            {`${f.bytes(row.bytes)} · ${f.compact(row.objects)}`}
                          </span>
                        </div>
                        <div className="h-1.5 w-full overflow-hidden rounded-full bg-panel-3">
                          <div className="h-full rounded-full bg-info" style={{ width: `${pct}%` }} />
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </Panel>

          {/* Active Alerts */}
          <Panel
            title={t('mon.storage.overview.alertsTitle')}
            icon={<AlertTriangle className="size-4 text-warn-fg" />}
            actions={
              <Badge
                tone={
                  alerts.some((a) => a.severity === 'critical')
                    ? 'crit'
                    : alerts.length > 0
                      ? 'warn'
                      : 'ok'
                }
                size="xs"
                className="tabular-nums"
              >
                {alerts.length}
              </Badge>
            }
          >
            {alerts.length === 0 ? (
              <div className="flex flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-border bg-panel-2/60 px-4 py-5 text-center">
                <CheckCircle2 className="size-5 text-ok-fg" />
                <p className="text-xs text-muted">{t('mon.storage.overview.alertsEmpty')}</p>
              </div>
            ) : (
              <div className="flex flex-col gap-2">
                {alerts.map((a) => {
                  const tone = toneOf(a.severity);
                  return (
                    <button
                      key={a.id}
                      type="button"
                      onClick={() => onSelectTab(resolveStorageTab(a.tab))}
                      className={cn(
                        'rounded-xl border border-border border-l-[3px] bg-panel-2 p-2.5 text-left transition-colors hover:border-border-strong',
                        tone === 'crit'
                          ? 'border-l-crit'
                          : tone === 'warn'
                            ? 'border-l-warn'
                            : 'border-l-info',
                      )}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className={cn('text-xs font-semibold', TONE_CLASS[tone].fg)}>
                          {a.title}
                        </span>
                        <RelativeTime value={a.since} className="text-2xs text-faint" />
                      </div>
                      <p className="mt-1 text-2xs text-fg-2">{a.message}</p>
                    </button>
                  );
                })}
              </div>
            )}
          </Panel>
        </div>
      </div>
    </div>
  );
};

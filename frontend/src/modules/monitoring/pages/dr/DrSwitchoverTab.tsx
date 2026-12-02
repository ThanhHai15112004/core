import React, { useMemo, useState } from 'react';
import {
  ArrowLeftRight,
  ChevronLeft,
  ChevronRight,
  History,
  ShieldAlert,
} from 'lucide-react';
import { useLiveQuery } from '@core/data';
import { useFormat } from '@core/hooks/useFormat';
import { useLocale } from '@core/i18n/index';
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
  DrOverviewView,
  DrSwitchDirection,
  DrSwitchExecutionView,
  DrSwitchStatus,
  ListDrSwitchesParams,
} from '../../types/dr-ops.types';
import { DrActiveSwitchCard } from './DrActiveSwitchCard';
import { DrInitiateSwitchDialog } from './DrInitiateSwitchDialog';
import { DrSwitchDetailDrawer } from './DrSwitchDetailDrawer';
import { drSwitchStatusTone, formatSecondsCompact } from './dr-format';

interface DrSwitchoverTabProps {
  overview: DrOverviewView;
  onRunReconciliation: (switchId: number) => void;
}

const PAGE_LIMIT = 10;

export const DrSwitchoverTab: React.FC<DrSwitchoverTabProps> = ({
  overview,
  onRunReconciliation,
}) => {
  const { t } = useLocale();
  const f = useFormat();

  const [dirFilter, setDirFilter] = useState<'ALL' | DrSwitchDirection>('ALL');
  const [statusFilter, setStatusFilter] = useState<'ALL' | DrSwitchStatus>('ALL');
  const [page, setPage] = useState(1);
  const [initiateDirection, setInitiateDirection] = useState<DrSwitchDirection | null>(null);
  const [selectedSwitch, setSelectedSwitch] = useState<DrSwitchExecutionView | null>(null);

  const queryParams = useMemo<ListDrSwitchesParams>(
    () => ({
      page,
      limit: PAGE_LIMIT,
      direction: dirFilter !== 'ALL' ? dirFilter : undefined,
      status: statusFilter !== 'ALL' ? statusFilter : undefined,
    }),
    [page, dirFilter, statusFilter],
  );

  const switchesQuery = useLiveQuery(DR_OPS_KEYS.switches(queryParams), () =>
    drOpsApi.listSwitches(queryParams),
  );

  const rows = switchesQuery.data?.data ?? [];
  const meta = switchesQuery.data?.meta;
  const totalPages = Math.max(1, meta?.totalPages ?? 1);
  const total = meta?.total ?? rows.length;

  const columns = useMemo<ColumnDef<DrSwitchExecutionView, unknown>[]>(
    () => [
      {
        id: 'switchCode',
        header: t('mon.dr.switchTab.cols.code'),
        accessorFn: (row) => row.switchCode,
        cell: ({ row }) => (
          <span className="font-mono text-xs font-semibold text-fg">
            {row.original.switchCode}
          </span>
        ),
      },
      {
        id: 'direction',
        header: t('mon.dr.switchTab.cols.direction'),
        accessorFn: (row) => row.direction,
        cell: ({ row }) => {
          const item = row.original;
          return (
            <div className="min-w-0 text-xs">
              <div className="font-medium text-fg">
                {t(`mon.dr.switchDirection.${item.direction}`)}
              </div>
              <div className="font-mono text-2xs text-muted">
                {`${item.fromSite} → ${item.toSite}`}
              </div>
            </div>
          );
        },
      },
      {
        id: 'mode',
        header: t('mon.dr.switchTab.cols.mode'),
        accessorFn: (row) => row.mode,
        cell: ({ row }) => (
          <Badge tone={row.original.mode === 'LIVE' ? 'crit' : 'info'} size="xs">
            {t(`mon.dr.switchMode.${row.original.mode}`)}
          </Badge>
        ),
      },
      {
        id: 'status',
        header: t('mon.dr.switchTab.cols.status'),
        accessorFn: (row) => row.status,
        cell: ({ row }) => (
          <Badge tone={drSwitchStatusTone(row.original.status)} size="xs">
            {t(`mon.dr.switchStatus.${row.original.status}`)}
          </Badge>
        ),
      },
      {
        id: 'rto',
        header: t('mon.dr.switchTab.cols.rto'),
        accessorFn: (row) => row.actualRtoSeconds ?? -1,
        cell: ({ row }) => {
          const item = row.original;
          return (
            <div className="flex flex-wrap items-center gap-1.5 tabular-nums">
              <span className="font-mono text-xs text-fg">
                {`${formatSecondsCompact(item.actualRtoSeconds)} / ${formatSecondsCompact(item.rtoTargetSeconds)}`}
              </span>
              {item.rtoMet !== null && (
                <Badge tone={item.rtoMet ? 'ok' : 'crit'} size="xs">
                  {item.rtoMet ? t('mon.dr.badge.rtoMet') : t('mon.dr.badge.rtoBreached')}
                </Badge>
              )}
            </div>
          );
        },
      },
      {
        id: 'actor',
        header: t('mon.dr.switchTab.cols.actor'),
        accessorFn: (row) => row.initiatedByName,
        cell: ({ row }) => (
          <span className="text-xs text-fg-2">{row.original.initiatedByName}</span>
        ),
      },
      {
        id: 'startedAt',
        header: t('mon.dr.switchTab.cols.startedAt'),
        accessorFn: (row) => row.startedAt,
        cell: ({ row }) => <RelativeTime value={row.original.startedAt} className="text-xs text-fg" />,
      },
    ],
    [t],
  );

  return (
    <div className="flex flex-col gap-4">
      {/* Active Switchover War-Room Card OR Launchpad */}
      {overview.activeSwitch ? (
        <DrActiveSwitchCard
          activeSwitch={overview.activeSwitch}
          liveSwitchEnabled={overview.liveSwitchEnabled}
          onRunReconciliation={onRunReconciliation}
        />
      ) : (
        <Panel
          title={t('mon.dr.switchTab.launchpadTitle')}
          icon={<ShieldAlert className="size-4" />}
        >
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <div className="flex flex-col justify-between gap-3 rounded-xl border border-border bg-panel-2/60 p-4">
              <div>
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-sm font-semibold text-fg">
                    {t('mon.dr.switchTab.failoverTitle')}
                  </h3>
                  <Badge
                    tone={overview.profile.activeSite === 'PRIMARY' ? 'ok' : 'unknown'}
                    size="xs"
                  >
                    {overview.profile.activeSite}
                  </Badge>
                </div>
                <p className="mt-1 text-xs text-muted">{t('mon.dr.switchTab.failoverDesc')}</p>
              </div>
              <div className="flex justify-end">
                <Button
                  size="sm"
                  variant="primary"
                  onClick={() => setInitiateDirection('FAILOVER')}
                >
                  <ArrowLeftRight className="size-3.5" />
                  <span>{t('mon.dr.switchTab.failoverBtn')}</span>
                </Button>
              </div>
            </div>

            <div className="flex flex-col justify-between gap-3 rounded-xl border border-border bg-panel-2/60 p-4">
              <div>
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-sm font-semibold text-fg">
                    {t('mon.dr.switchTab.failbackTitle')}
                  </h3>
                  <Badge
                    tone={overview.profile.activeSite === 'DR' ? 'warn' : 'unknown'}
                    size="xs"
                  >
                    {overview.profile.activeSite}
                  </Badge>
                </div>
                <p className="mt-1 text-xs text-muted">{t('mon.dr.switchTab.failbackDesc')}</p>
              </div>
              <div className="flex justify-end">
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() => setInitiateDirection('FAILBACK')}
                >
                  <ArrowLeftRight className="size-3.5" />
                  <span>{t('mon.dr.switchTab.failbackBtn')}</span>
                </Button>
              </div>
            </div>
          </div>
        </Panel>
      )}

      {/* Switch Executions History */}
      <Panel
        title={t('mon.dr.switchTab.historyTitle')}
        icon={<History className="size-4" />}
        flush
      >
        <div className="border-b border-border/60 px-4 py-3">
          <FilterBar>
            <Select
              value={dirFilter}
              onValueChange={(v) => {
                setDirFilter(v as 'ALL' | DrSwitchDirection);
                setPage(1);
              }}
            >
              <SelectTrigger className="w-48">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="ALL">{t('mon.dr.switchTab.allDirections')}</SelectItem>
                <SelectItem value="FAILOVER">{t('mon.dr.switchDirection.FAILOVER')}</SelectItem>
                <SelectItem value="FAILBACK">{t('mon.dr.switchDirection.FAILBACK')}</SelectItem>
              </SelectContent>
            </Select>

            <Select
              value={statusFilter}
              onValueChange={(v) => {
                setStatusFilter(v as 'ALL' | DrSwitchStatus);
                setPage(1);
              }}
            >
              <SelectTrigger className="w-44">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="ALL">{t('mon.dr.switchTab.allStatuses')}</SelectItem>
                <SelectItem value="IN_PROGRESS">
                  {t('mon.dr.switchStatus.IN_PROGRESS')}
                </SelectItem>
                <SelectItem value="COMPLETED">{t('mon.dr.switchStatus.COMPLETED')}</SelectItem>
                <SelectItem value="ABORTED">{t('mon.dr.switchStatus.ABORTED')}</SelectItem>
                <SelectItem value="FAILED">{t('mon.dr.switchStatus.FAILED')}</SelectItem>
              </SelectContent>
            </Select>
          </FilterBar>
        </div>

        {switchesQuery.isPending && !switchesQuery.data ? (
          <div className="p-4">
            <PanelState status="loading" skeleton="rows" />
          </div>
        ) : switchesQuery.error && rows.length === 0 ? (
          <div className="p-4">
            <PanelState
              status="error"
              error={switchesQuery.error}
              onRetry={() => void switchesQuery.refetch()}
            />
          </div>
        ) : (
          <DataTable
            data={rows}
            columns={columns}
            getRowId={(row) => String(row.id)}
            onRowClick={setSelectedSwitch}
            activeRowId={selectedSwitch ? String(selectedSwitch.id) : null}
            rowTone={(row) => (row.status === 'FAILED' ? 'crit' : undefined)}
            emptyMessage={t('mon.dr.switchTab.historyEmpty')}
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

      <DrInitiateSwitchDialog
        open={Boolean(initiateDirection)}
        onOpenChange={(o) => {
          if (!o) setInitiateDirection(null);
        }}
        direction={initiateDirection ?? 'FAILOVER'}
        overview={overview}
      />

      <DrSwitchDetailDrawer
        switchExec={selectedSwitch}
        open={Boolean(selectedSwitch)}
        onOpenChange={(o) => {
          if (!o) setSelectedSwitch(null);
        }}
      />
    </div>
  );
};

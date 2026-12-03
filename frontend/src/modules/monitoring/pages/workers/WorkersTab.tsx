import React, { useMemo } from 'react';
import { AlertTriangle, Boxes, Cpu, History, RotateCw } from 'lucide-react';
import { useFormat } from '@core/hooks/useFormat';
import { useLocale } from '@core/i18n/index';
import { NO_VALUE } from '@core/lib/format';
import { Badge } from '@core/ui/primitives';
import {
  DataTable,
  Panel,
  PanelState,
  RelativeTime,
  StatGrid,
  StatTile,
  StatusDot,
  UsageBar,
  type ColumnDef,
} from '@core/ui/blocks';
import type { WorkerRowDto, WorkersListDto } from '../../types/worker-ops.types';
import { workerStatusTone } from './worker-format';

interface WorkersTabProps {
  workersList: WorkersListDto | undefined;
  loading: boolean;
  error: unknown;
  selectedWorkerId: string | null;
  onRetry: () => void;
  onSelectWorker: (workerId: string) => void;
}

export const WorkersTab: React.FC<WorkersTabProps> = ({
  workersList,
  loading,
  error,
  selectedWorkerId,
  onRetry,
  onSelectWorker,
}) => {
  const { t } = useLocale();
  const f = useFormat();

  const workerColumns = useMemo<ColumnDef<WorkerRowDto, unknown>[]>(
    () => [
      {
        id: 'worker',
        header: t('mon.workers.workersTab.cols.worker'),
        accessorFn: (row) => row.id,
        cell: ({ row }) => {
          const w = row.original;
          return (
            <div className="min-w-0">
              <div className="truncate font-mono text-xs font-semibold text-fg">{w.id}</div>
              <div className="truncate font-mono text-2xs text-muted">
                {`${w.host ?? NO_VALUE} · PID ${w.pid ?? NO_VALUE}`}
              </div>
            </div>
          );
        },
      },
      {
        id: 'status',
        header: t('mon.workers.workersTab.cols.status'),
        accessorFn: (row) => row.status,
        cell: ({ row }) => {
          const tone = workerStatusTone(row.original.status);
          return (
            <Badge tone={tone} size="xs">
              <StatusDot tone={tone} size="xs" />
              <span>{t(`mon.workers.workerStatus.${row.original.status}`)}</span>
            </Badge>
          );
        },
      },
      {
        id: 'concurrency',
        header: t('mon.workers.workersTab.cols.concurrency'),
        accessorFn: (row) => row.utilizationPercent ?? row.concurrency,
        meta: { width: '165px' },
        cell: ({ row }) => {
          const w = row.original;
          return (
            <div className="flex flex-col gap-1">
              <div className="flex items-center justify-between font-mono text-xs tabular-nums">
                <span className="font-semibold text-fg">
                  {`${w.active !== null ? w.active : NO_VALUE} / ${w.concurrency}`}
                </span>
                <span className="text-2xs text-muted">{f.percent(w.utilizationPercent)}</span>
              </div>
              <UsageBar
                percent={w.utilizationPercent}
                thresholds={{ warn: 75, crit: 90 }}
                showValue={false}
              />
            </div>
          );
        },
      },
      {
        id: 'cpu',
        header: t('mon.workers.workersTab.cols.cpu'),
        accessorFn: (row) => row.cpuPercent ?? -1,
        meta: { align: 'right', mono: true },
        cell: ({ row }) => (
          <span className="font-mono text-xs tabular-nums">
            {f.percent(row.original.cpuPercent)}
          </span>
        ),
      },
      {
        id: 'memory',
        header: t('mon.workers.workersTab.cols.memory'),
        accessorFn: (row) => row.memoryMb ?? -1,
        meta: { align: 'right', mono: true },
        cell: ({ row }) => {
          const w = row.original;
          return (
            <span className="font-mono text-xs tabular-nums">
              {w.memoryMb !== null
                ? w.memoryLimitMb !== null
                  ? `${f.mb(w.memoryMb)} / ${f.mb(w.memoryLimitMb)}`
                  : f.mb(w.memoryMb)
                : NO_VALUE}
            </span>
          );
        },
      },
      {
        id: 'queues',
        header: t('mon.workers.workersTab.cols.queues'),
        enableSorting: false,
        cell: ({ row }) => (
          <div className="flex flex-wrap gap-1">
            {row.original.queues.slice(0, 4).map((q) => (
              <Badge key={q} tone="unknown" size="xs" className="font-mono">
                {q}
              </Badge>
            ))}
            {row.original.queues.length > 4 && (
              <Badge tone="unknown" size="xs" className="font-mono">
                {`+${row.original.queues.length - 4}`}
              </Badge>
            )}
          </div>
        ),
      },
      {
        id: 'uptime',
        header: t('mon.workers.workersTab.cols.uptime'),
        accessorFn: (row) => row.uptimeSec,
        meta: { align: 'right', mono: true },
        cell: ({ row }) => (
          <span className="font-mono text-xs text-fg-2 tabular-nums">
            {f.uptime(row.original.uptimeSec)}
          </span>
        ),
      },
    ],
    [t, f],
  );

  type HistoryRow = WorkersListDto['stability']['history'][number];
  const historyColumns = useMemo<ColumnDef<HistoryRow, unknown>[]>(
    () => [
      {
        id: 'at',
        header: t('mon.workers.workersTab.stabilityCols.at'),
        accessorFn: (row) => row.at,
        meta: { width: '130px' },
        cell: ({ row }) => (
          <RelativeTime value={row.original.at} className="font-mono text-xs text-muted" />
        ),
      },
      {
        id: 'code',
        header: t('mon.workers.workersTab.stabilityCols.code'),
        accessorFn: (row) => row.reasonCode,
        meta: { width: '160px' },
        cell: ({ row }) => (
          <Badge
            tone={row.original.reasonCode.toLowerCase().includes('crash') ? 'crit' : 'warn'}
            size="xs"
            className="font-mono"
          >
            {row.original.reasonCode}
          </Badge>
        ),
      },
      {
        id: 'reason',
        header: t('mon.workers.workersTab.stabilityCols.reason'),
        accessorFn: (row) => row.reason,
        cell: ({ row }) => <span className="text-xs text-fg-2">{row.original.reason}</span>,
      },
      {
        id: 'downtime',
        header: t('mon.workers.workersTab.stabilityCols.downtime'),
        accessorFn: (row) => row.downtimeMs ?? -1,
        meta: { align: 'right', mono: true, width: '120px' },
        cell: ({ row }) => (
          <span className="font-mono text-xs text-fg-2 tabular-nums">
            {f.duration(row.original.downtimeMs)}
          </span>
        ),
      },
    ],
    [t, f],
  );

  if (loading && !workersList) {
    return <PanelState status="loading" skeleton="rows" />;
  }

  if (error && !workersList) {
    return <PanelState status="error" error={error} onRetry={onRetry} />;
  }

  const workers = workersList?.workers ?? [];
  const conc = workersList?.concurrency;
  const stability = workersList?.stability;
  const crashesToday = stability?.crashesToday ?? 0;
  const restartsToday = stability?.restartsToday ?? 0;

  return (
    <div className="flex flex-col gap-4">
      <StatGrid columns={4} className="mb-0">
        <StatTile
          icon={<Boxes className="size-5" />}
          iconTone={workers.length > 0 ? 'ok' : 'crit'}
          tone={workers.length > 0 ? 'ok' : 'crit'}
          label={t('mon.workers.workersTab.kpiInstances')}
          value={f.number(workers.length)}
          sub={t('mon.workers.workersTab.kpiInstancesSub', {
            broker: f.number(workersList?.brokerWorkers),
          })}
        />

        <StatTile
          icon={<Cpu className="size-5" />}
          iconTone={(conc?.utilizationPercent ?? 0) >= 85 ? 'warn' : 'info'}
          label={t('mon.workers.workersTab.kpiConcurrency')}
          value={f.percent(conc?.utilizationPercent)}
          sub={t('mon.workers.workersTab.kpiConcurrencySub', {
            active: f.number(conc?.active),
            available: f.number(conc?.available),
          })}
        />

        <StatTile
          icon={<RotateCw className="size-5" />}
          iconTone={restartsToday > 0 ? 'warn' : 'ok'}
          tone={restartsToday > 0 ? 'warn' : 'ok'}
          label={t('mon.workers.workersTab.kpiRestarts')}
          value={f.number(restartsToday)}
          sub={t('mon.workers.workersTab.kpiRestartsSub')}
        />

        <StatTile
          icon={<AlertTriangle className="size-5" />}
          iconTone={crashesToday > 0 ? 'crit' : 'ok'}
          tone={crashesToday > 0 ? 'crit' : 'ok'}
          label={t('mon.workers.workersTab.kpiCrashes')}
          value={f.number(crashesToday)}
          sub={t('mon.workers.workersTab.kpiCrashesSub')}
        />
      </StatGrid>

      <Panel
        title={t('mon.workers.workersTab.instancesTitle')}
        hint={t('mon.workers.workersTab.instancesHint')}
        icon={<Boxes className="size-4" />}
        flush
        expandable
      >
        <DataTable
          data={workers}
          columns={workerColumns}
          getRowId={(row) => row.id}
          activeRowId={selectedWorkerId}
          onRowClick={(row) => onSelectWorker(row.id)}
          rowTone={(row) => workerStatusTone(row.status)}
          emptyMessage={t('mon.workers.workersTab.instancesEmpty')}
        />
      </Panel>

      <Panel
        title={t('mon.workers.workersTab.stabilityTitle')}
        icon={<History className="size-4" />}
        flush
      >
        <DataTable
          data={stability?.history ?? []}
          columns={historyColumns}
          getRowId={(row, ) => `${row.at}-${row.reasonCode}`}
          maxHeight={260}
          emptyMessage={t('mon.workers.workersTab.stabilityEmpty')}
        />
      </Panel>
    </div>
  );
};

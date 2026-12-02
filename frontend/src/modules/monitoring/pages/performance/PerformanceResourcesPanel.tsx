import React, { useMemo } from 'react';
import { ArrowUpRight, Cpu, TrendingUp } from 'lucide-react';
import { useFormat } from '@core/hooks/useFormat';
import { useLocale } from '@core/i18n/index';
import { cn } from '@core/lib/cn';
import { NO_VALUE } from '@core/lib/format';
import { toneOf } from '@core/theme';
import { Badge, Button, Hint } from '@core/ui/primitives';
import {
  DataTable,
  Panel,
  PanelState,
  StatusDot,
  UsageBar,
  type ColumnDef,
} from '@core/ui/blocks';
import type { RuntimeResourceDto } from '../../types/performance.types';

interface PerformanceResourcesPanelProps {
  resources: RuntimeResourceDto[];
  thresholds?: { cpuPercent: number; memoryPercent: number };
  loading: boolean;
  onNavigate: (target: string) => void;
}

export const PerformanceResourcesPanel: React.FC<PerformanceResourcesPanelProps> = ({
  resources,
  thresholds,
  loading,
  onNavigate,
}) => {
  const { t } = useLocale();
  const f = useFormat();

  const cpuWarn = thresholds?.cpuPercent ?? 75;
  const memWarn = thresholds?.memoryPercent ?? 80;

  const columns = useMemo<ColumnDef<RuntimeResourceDto>[]>(
    () => [
      {
        id: 'runtime',
        header: t('mon.performance.resources.colRuntime'),
        accessorKey: 'name',
        cell: ({ row }) => {
          const r = row.original;
          const sTone = toneOf(r.status);
          return (
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <StatusDot tone={sTone} size="sm" />
                <span className="truncate font-semibold text-fg">{r.name}</span>
              </div>
              <div className="mt-0.5 flex items-center gap-1.5 text-2xs text-muted">
                <span className="font-mono">{r.id}</span>
                <span>·</span>
                <span className="tabular-nums">
                  {t('mon.performance.common.instances', { count: r.instances })}
                </span>
              </div>
            </div>
          );
        },
      },
      {
        id: 'cpu',
        header: t('mon.performance.resources.colCpu'),
        accessorFn: (r) => r.cpuPercent ?? -1,
        meta: { width: '160px' },
        cell: ({ row }) => {
          const r = row.original;
          return (
            <div className="flex flex-col gap-1">
              <UsageBar
                percent={r.cpuPercent}
                thresholds={{ warn: cpuWarn, crit: 90 }}
              />
              <div className="text-2xs tabular-nums text-muted">
                {t('mon.performance.resources.avgPeak', {
                  avg: f.percent(r.cpuAvgPercent),
                  peak: f.percent(r.cpuPeakPercent),
                })}
              </div>
            </div>
          );
        },
      },
      {
        id: 'memory',
        header: t('mon.performance.resources.colMemory'),
        accessorFn: (r) => r.memoryPercent ?? r.rssMb ?? -1,
        meta: { width: '240px' },
        cell: ({ row }) => {
          const r = row.original;
          const growing = Boolean(r.memoryTrend?.growing);
          const changeMb = Math.round(r.memoryTrend?.changeMb ?? 0);
          const windowMin = r.memoryTrend?.windowMin ?? 30;
          const sourceLabel =
            r.memoryLimitSource === 'cgroup'
              ? t('mon.performance.resources.limitCgroup')
              : r.memoryLimitSource === 'v8-heap'
                ? t('mon.performance.resources.limitV8')
                : null;

          return (
            <div className="flex flex-col gap-1">
              <div className="flex flex-wrap items-center justify-between gap-1.5">
                <span className="font-mono text-xs font-semibold tabular-nums text-fg">
                  {f.mb(r.rssMb)}
                </span>
                {growing && (
                  <Hint
                    content={t('mon.performance.resources.memGrowingHint', {
                      mb: changeMb,
                      min: windowMin,
                    })}
                  >
                    <Badge tone="crit" size="xs" className="font-mono font-semibold tabular-nums">
                      <TrendingUp className="size-3" />
                      <span>{t('mon.performance.resources.memGrowing', { mb: changeMb })}</span>
                    </Badge>
                  </Hint>
                )}
              </div>
              {r.memoryPercent !== null && (
                <UsageBar
                  percent={r.memoryPercent}
                  thresholds={{ warn: memWarn, crit: 90 }}
                />
              )}
              <div className="flex flex-wrap items-center gap-1 text-2xs tabular-nums text-muted">
                <span>
                  {t('mon.performance.resources.heapLimit', {
                    heap: f.mb(r.heapUsedMb),
                    limit: f.mb(r.memoryLimitMb),
                  })}
                </span>
                {sourceLabel && (
                  <span className="rounded bg-panel-3 px-1 font-mono text-2xs text-fg-2">
                    {sourceLabel}
                  </span>
                )}
              </div>
            </div>
          );
        },
      },
      {
        id: 'eventLoop',
        header: t('mon.performance.resources.colEventLoop'),
        accessorFn: (r) => r.eventLoopP99Ms ?? -1,
        meta: { align: 'right', width: '115px' },
        cell: ({ row }) => {
          const r = row.original;
          const p99 = r.eventLoopP99Ms;
          const lagClass =
            p99 === null
              ? 'text-muted'
              : p99 >= 250
                ? 'text-crit-fg font-semibold'
                : p99 >= 100
                  ? 'text-warn-fg font-semibold'
                  : 'text-fg';
          return (
            <div className="text-right">
              <div className={cn('font-mono text-xs tabular-nums', lagClass)}>
                {f.duration(p99)}
              </div>
              <div className="mt-0.5 font-mono text-2xs tabular-nums text-muted">
                {r.eventLoopPeakMs !== null
                  ? t('mon.performance.resources.gcMax', { ms: f.duration(r.eventLoopPeakMs) })
                  : NO_VALUE}
              </div>
            </div>
          );
        },
      },
      {
        id: 'gc',
        header: t('mon.performance.resources.colGc'),
        accessorFn: (r) => r.gcPauseMsPerMin ?? -1,
        meta: { align: 'right', width: '130px' },
        cell: ({ row }) => {
          const r = row.original;
          const pause = r.gcPauseMsPerMin;
          const pauseClass =
            pause === null
              ? 'text-muted'
              : pause >= 3000
                ? 'text-crit-fg font-semibold'
                : pause >= 1000
                  ? 'text-warn-fg font-semibold'
                  : 'text-fg';
          return (
            <div className="text-right">
              <div className={cn('font-mono text-xs tabular-nums', pauseClass)}>
                {pause !== null ? f.withUnit(pause, 'ms/min', 1) : NO_VALUE}
              </div>
              <div className="mt-0.5 font-mono text-2xs tabular-nums text-muted">
                {r.gcPerMin !== null
                  ? t('mon.performance.resources.gcPerMin', { count: f.number(r.gcPerMin, 1) })
                  : NO_VALUE}
                {r.gcMaxPauseMs !== null ? ` · ${f.duration(r.gcMaxPauseMs)}` : ''}
              </div>
            </div>
          );
        },
      },
      {
        id: 'actions',
        header: t('mon.performance.resources.colActions'),
        meta: { align: 'right', width: '76px' },
        cell: ({ row }) => (
          <Button
            size="xs"
            variant="ghost"
            onClick={(e) => {
              e.stopPropagation();
              onNavigate(`runtimes/${row.original.id}`);
            }}
            aria-label={row.original.name}
          >
            <ArrowUpRight className="size-3.5" />
          </Button>
        ),
      },
    ],
    [t, f, cpuWarn, memWarn, onNavigate],
  );

  return (
    <Panel
      flush
      title={t('mon.performance.resources.title')}
      icon={<Cpu className="size-4" />}
      hint={t('mon.performance.resources.hint')}
    >
      {loading && resources.length === 0 ? (
        <div className="p-4">
          <PanelState status="loading" skeleton="rows" />
        </div>
      ) : (
        <DataTable
          data={resources}
          columns={columns}
          getRowId={(r) => r.id}
          onRowClick={(r) => onNavigate(`runtimes/${r.id}`)}
          rowTone={(r) => {
            if (
              r.memoryTrend?.growing ||
              (r.gcPauseMsPerMin !== null && r.gcPauseMsPerMin >= 3000) ||
              (r.eventLoopP99Ms !== null && r.eventLoopP99Ms >= 250) ||
              (r.cpuPercent !== null && r.cpuPercent >= 90) ||
              (r.memoryPercent !== null && r.memoryPercent >= 90)
            ) {
              return 'crit';
            }
            if (
              (r.gcPauseMsPerMin !== null && r.gcPauseMsPerMin >= 1000) ||
              (r.eventLoopP99Ms !== null && r.eventLoopP99Ms >= 100) ||
              (r.cpuPercent !== null && r.cpuPercent >= cpuWarn) ||
              (r.memoryPercent !== null && r.memoryPercent >= memWarn)
            ) {
              return 'warn';
            }
            return undefined;
          }}
          emptyMessage={t('mon.performance.resources.empty')}
        />
      )}
    </Panel>
  );
};

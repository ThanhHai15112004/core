import React, { useMemo } from 'react';
import {
  AlertTriangle,
  ArrowUpRight,
  Boxes,
  CheckCircle2,
  CircleAlert,
  ServerCog,
  XCircle,
} from 'lucide-react';
import { useLocale } from '@core/i18n/index';
import { cn } from '@core/lib/cn';
import { formatDuration } from '@core/lib/format';
import { toneOf } from '@core/theme';
import { Badge, Button, Hint } from '@core/ui/primitives';
import { DataTable, Panel, type ColumnDef } from '@core/ui/blocks';
import type { MonitoringPageId } from '../../constants/navigation';
import type {
  DetailedHealthCheckResult,
  QueueHealthItemSummary,
} from '../../types/health.types';

interface HealthDiagnosticsPanelsProps {
  details: DetailedHealthCheckResult;
  onNavigate: (page: MonitoringPageId) => void;
}

export const HealthDiagnosticsPanels: React.FC<HealthDiagnosticsPanelsProps> = ({
  details,
  onNavigate,
}) => {
  const { t } = useLocale();
  const { stateless } = details;
  const rawQueues = details.dependencies.queue.queues;

  const sortedQueues = useMemo(() => {
    if (!rawQueues || rawQueues.length === 0) return [];
    return [...rawQueues].sort((a, b) => {
      const aProblem = a.failed > 0 || a.paused || (a.waiting > 0 && a.workers === 0);
      const bProblem = b.failed > 0 || b.paused || (b.waiting > 0 && b.workers === 0);
      if (aProblem !== bProblem) return aProblem ? -1 : 1;
      if (a.failed !== b.failed) return b.failed - a.failed;
      const aBacklog = a.waiting + a.delayed;
      const bBacklog = b.waiting + b.delayed;
      if (aBacklog !== bBacklog) return bBacklog - aBacklog;
      return a.name.localeCompare(b.name);
    });
  }, [rawQueues]);

  const queueColumns: ColumnDef<QueueHealthItemSummary>[] = useMemo(
    () => [
      {
        accessorKey: 'name',
        header: t('mon.health.queuesTable.colQueue'),
        meta: { mono: true, truncate: true },
        cell: ({ row }) => (
          <span className="font-mono text-xs font-medium text-fg">{row.original.name}</span>
        ),
      },
      {
        accessorKey: 'waiting',
        header: t('mon.health.queuesTable.colWaiting'),
        meta: { align: 'right', mono: true, width: '90px' },
        cell: ({ row }) => (
          <span
            className={cn(
              'tabular-nums',
              row.original.waiting >= details.settings.queueBacklogWarnThreshold
                ? 'font-semibold text-warn-fg'
                : 'text-fg',
            )}
          >
            {row.original.waiting}
          </span>
        ),
      },
      {
        accessorKey: 'active',
        header: t('mon.health.queuesTable.colActive'),
        meta: { align: 'right', mono: true, width: '96px' },
        cell: ({ row }) => <span className="tabular-nums text-fg-2">{row.original.active}</span>,
      },
      {
        accessorKey: 'delayed',
        header: t('mon.health.queuesTable.colDelayed'),
        meta: { align: 'right', mono: true, width: '84px' },
        cell: ({ row }) => <span className="tabular-nums text-muted">{row.original.delayed}</span>,
      },
      {
        accessorKey: 'failed',
        header: t('mon.health.queuesTable.colFailed'),
        meta: { align: 'right', mono: true, width: '90px' },
        cell: ({ row }) => (
          <span
            className={cn(
              'tabular-nums',
              row.original.failed > 0 ? 'font-semibold text-crit-fg' : 'text-fg-2',
            )}
          >
            {row.original.failed}
          </span>
        ),
      },
      {
        accessorKey: 'workers',
        header: t('mon.health.queuesTable.colWorkers'),
        meta: { align: 'right', mono: true, width: '90px' },
        cell: ({ row }) => {
          const missingWorkers = row.original.waiting > 0 && row.original.workers === 0;
          return (
            <span className={cn('tabular-nums', missingWorkers ? 'font-semibold text-warn-fg' : 'text-fg')}>
              {row.original.workers}
            </span>
          );
        },
      },
      {
        id: 'state',
        header: t('mon.health.queuesTable.colState'),
        meta: { align: 'right', width: '124px' },
        cell: ({ row }) => {
          if (row.original.paused) {
            return (
              <Badge tone="warn" size="xs">
                {t('mon.health.queuesTable.statePaused')}
              </Badge>
            );
          }
          if (row.original.waiting > 0 && row.original.workers === 0) {
            return (
              <Badge tone="warn" size="xs">
                {t('mon.health.queuesTable.stateNoWorkers')}
              </Badge>
            );
          }
          return (
            <Badge tone="ok" size="xs">
              {t('mon.health.queuesTable.stateRunning')}
            </Badge>
          );
        },
      },
    ],
    [t, details.settings.queueBacklogWarnThreshold],
  );

  const envKey = stateless?.environment ? `mon.env.${stateless.environment}` : '';
  const envLabel = envKey ? t(envKey) : '';
  const resolvedEnvLabel = envLabel && envLabel !== envKey ? envLabel : stateless?.environment;

  return (
    <>
      {/* 1. Stateless Readiness (2-column grid + runtime metadata) */}
      {stateless && (
        <Panel
          title={t('mon.health.stateless.title')}
          icon={<ServerCog className="size-4" />}
          hint={t('mon.health.stateless.hint')}
          actions={
            <div className="flex flex-wrap items-center gap-1.5">
              <Badge tone="unknown" size="xs">
                {t('mon.health.common.readOnly')}
              </Badge>
              <Badge
                tone={stateless.compliant ? 'ok' : toneOf(stateless.status)}
                size="xs"
              >
                {t(
                  stateless.compliant
                    ? 'mon.health.stateless.compliant'
                    : 'mon.health.stateless.issues',
                )}
              </Badge>
            </div>
          }
        >
          <div className="mb-3 flex flex-wrap items-center gap-x-4 gap-y-1.5 rounded-xl border border-border/70 bg-panel-2/40 px-3 py-2 text-2xs">
            {resolvedEnvLabel && (
              <Badge
                tone={stateless.environment === 'production' ? 'info' : 'unknown'}
                size="xs"
              >
                {resolvedEnvLabel}
              </Badge>
            )}
            <span className="flex items-center gap-1.5 text-muted">
              <span>{t('mon.health.stateless.instance')}</span>
              <code className="rounded bg-panel-3 px-1.5 py-0.5 font-mono text-fg-2">
                {stateless.instanceId}
              </code>
            </span>
            <span className="flex items-center gap-1.5 tabular-nums text-muted">
              <span>{t('mon.health.stateless.drainDelay')}</span>
              <span className="font-mono text-fg-2">{formatDuration(stateless.drainDelayMs)}</span>
            </span>
            <span className="flex items-center gap-1.5 tabular-nums text-muted">
              <span>{t('mon.health.stateless.gracefulTimeout')}</span>
              <span className="font-mono text-fg-2">{formatDuration(stateless.gracefulTimeoutMs)}</span>
            </span>
          </div>

          <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {stateless.checks.map((item) => {
              const Icon =
                item.status === 'pass'
                  ? CheckCircle2
                  : item.status === 'warn'
                    ? AlertTriangle
                    : XCircle;
              const iconColor =
                item.status === 'pass'
                  ? 'text-ok-fg'
                  : item.status === 'warn'
                    ? 'text-warn-fg'
                    : 'text-crit-fg';

              return (
                <li
                  key={item.key}
                  className="flex items-center justify-between gap-2 rounded-lg border border-border/70 bg-panel-2/50 px-3 py-2 text-xs"
                >
                  <span className="flex min-w-0 items-center gap-2">
                    <Icon className={cn('size-3.5 shrink-0', iconColor)} />
                    <span className="truncate font-medium text-fg">
                      {t(`mon.health.stateless.keys.${item.key}`)}
                    </span>
                  </span>
                  <Hint content={item.detail}>
                    <span className="inline-flex shrink-0 cursor-help items-center text-muted transition-colors hover:text-info-fg">
                      <CircleAlert className="size-3.5" />
                    </span>
                  </Hint>
                </li>
              );
            })}
          </ul>
        </Panel>
      )}

      {/* 2. Queue Breakdown Table */}
      {sortedQueues.length > 0 && (
        <Panel
          flush
          title={t('mon.health.queuesTable.title')}
          icon={<Boxes className="size-4" />}
          hint={t('mon.health.queuesTable.hint')}
          actions={
            <div className="flex items-center gap-1.5">
              <Badge tone="unknown" size="xs">
                {t('mon.health.common.readOnly')}
              </Badge>
              <Button size="xs" variant="secondary" onClick={() => onNavigate('workers')}>
                <span>{t('mon.health.queuesTable.openWorkers')}</span>
                <ArrowUpRight className="size-3" />
              </Button>
            </div>
          }
        >
          <DataTable
            data={sortedQueues}
            columns={queueColumns}
            getRowId={(r) => r.name}
            onRowClick={() => onNavigate('workers')}
            maxHeight={280}
          />
        </Panel>
      )}
    </>
  );
};

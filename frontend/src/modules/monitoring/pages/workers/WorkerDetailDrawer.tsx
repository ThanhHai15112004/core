import React from 'react';
import { useLiveQuery } from '@core/data';
import { useFormat } from '@core/hooks/useFormat';
import { useLocale } from '@core/i18n/index';
import { NO_VALUE } from '@core/lib/format';
import {
  Badge,
  Table,
  TableHeader,
  TableBody,
  TableRow,
  TableHead,
  TableCell,
} from '@core/ui/primitives';
import {
  DetailSection,
  DetailSheet,
  KeyValueGrid,
  PanelState,
  RelativeTime,
  UsageBar,
} from '@core/ui/blocks';
import { WORKER_OPS_KEYS, workerOpsApi } from '../../services/worker-ops.api';
import { workerStatusTone } from './worker-format';

interface WorkerDetailDrawerProps {
  workerId: string | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export const WorkerDetailDrawer: React.FC<WorkerDetailDrawerProps> = ({
  workerId,
  open,
  onOpenChange,
}) => {
  const { t } = useLocale();
  const f = useFormat();

  const detailQuery = useLiveQuery(
    WORKER_OPS_KEYS.workerDetail(workerId ?? ''),
    () => workerOpsApi.getWorkerDetail(workerId!),
    { tier: 'live', enabled: open && Boolean(workerId) },
  );

  const detail = detailQuery.data;
  const worker = detail?.worker;

  return (
    <DetailSheet
      open={open}
      onOpenChange={onOpenChange}
      width="lg"
      title={workerId ?? NO_VALUE}
      subtitle={worker ? `${worker.host ?? NO_VALUE} · PID ${worker.pid ?? NO_VALUE}` : undefined}
      status={
        worker
          ? {
              tone: workerStatusTone(worker.status),
              label: t(`mon.workers.workerStatus.${worker.status}`),
            }
          : undefined
      }
    >
      {detailQuery.isPending && !detail ? (
        <PanelState status="loading" skeleton="rows" />
      ) : detailQuery.isError && !detail ? (
        <PanelState
          status="error"
          error={detailQuery.error}
          onRetry={() => void detailQuery.refetch()}
        />
      ) : detail && worker ? (
        <div className="flex flex-col gap-5">
          <DetailSection title={t('mon.workers.workerDrawer.sections.process')}>
            {worker.utilizationPercent !== null && (
              <div className="mb-3 rounded-lg border border-border bg-panel-2/50 p-3">
                <UsageBar
                  label={t('mon.workers.workerDrawer.fields.concurrency')}
                  percent={worker.utilizationPercent}
                  thresholds={{ warn: 75, crit: 90 }}
                />
              </div>
            )}
            <KeyValueGrid
              columns={2}
              items={[
                {
                  label: t('mon.workers.workerDrawer.fields.hostPid'),
                  value: `${worker.host ?? NO_VALUE} / ${worker.pid ?? NO_VALUE}`,
                  mono: true,
                },
                {
                  label: t('mon.workers.workerDrawer.fields.runtime'),
                  value: worker.runtime ?? NO_VALUE,
                  mono: true,
                },
                {
                  label: t('mon.workers.workerDrawer.fields.uptime'),
                  value: f.uptime(worker.uptimeSec),
                  mono: true,
                },
                {
                  label: t('mon.workers.workerDrawer.fields.concurrency'),
                  value: `${worker.active !== null ? worker.active : NO_VALUE} / ${worker.concurrency}`,
                  mono: true,
                },
                {
                  label: t('mon.workers.workerDrawer.fields.cpu'),
                  value: f.percent(worker.cpuPercent),
                  mono: true,
                },
                {
                  label: t('mon.workers.workerDrawer.fields.memory'),
                  value:
                    worker.memoryMb !== null
                      ? worker.memoryLimitMb !== null
                        ? `${f.mb(worker.memoryMb)} / ${f.mb(worker.memoryLimitMb)}`
                        : f.mb(worker.memoryMb)
                      : NO_VALUE,
                  mono: true,
                },
              ]}
            />
          </DetailSection>

          <DetailSection title={t('mon.workers.workerDrawer.sections.runtimeAlerts')}>
            {detail.runtimeAlerts.length === 0 ? (
              <div className="rounded-lg border border-border bg-panel-2/40 px-3 py-2 text-xs text-muted">
                {t('mon.workers.workerDrawer.noAlerts')}
              </div>
            ) : (
              <div className="flex flex-wrap gap-2">
                {detail.runtimeAlerts.map((a) => (
                  <Badge key={a.key} tone="warn" size="sm" className="font-mono">
                    {`${a.key}: ${a.value} (>= ${a.threshold})`}
                  </Badge>
                ))}
              </div>
            )}
          </DetailSection>

          <DetailSection title={t('mon.workers.workerDrawer.sections.distribution')}>
            <div className="overflow-hidden rounded-lg border border-border bg-panel-2/40">
              <Table className="w-full text-left text-xs">
                <TableHeader className="border-b border-border bg-panel text-2xs uppercase text-muted">
                  <TableRow>
                    <TableHead className="px-3 py-1.5 font-semibold">
                      {t('mon.workers.workerDrawer.distCols.queue')}
                    </TableHead>
                    <TableHead className="px-3 py-1.5 text-right font-semibold">
                      {t('mon.workers.workerDrawer.distCols.completed')}
                    </TableHead>
                    <TableHead className="px-3 py-1.5 text-right font-semibold">
                      {t('mon.workers.workerDrawer.distCols.failed')}
                    </TableHead>
                    <TableHead className="px-3 py-1.5 text-right font-semibold">
                      {t('mon.workers.workerDrawer.distCols.share')}
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody className="divide-y divide-border/60 font-mono tabular-nums">
                  {detail.distribution.map((d) => (
                    <TableRow key={d.queue}>
                      <TableCell className="px-3 py-1.5 font-semibold text-fg">{d.queue}</TableCell>
                      <TableCell className="px-3 py-1.5 text-right text-ok-fg">
                        {f.compact(d.completed)}
                      </TableCell>
                      <TableCell className="px-3 py-1.5 text-right text-crit-fg">
                        {f.compact(d.failed)}
                      </TableCell>
                      <TableCell className="px-3 py-1.5 text-right text-fg-2">
                        {f.percent(d.percent)}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          </DetailSection>

          <DetailSection title={t('mon.workers.workerDrawer.sections.processors')}>
            {worker.processors.length === 0 ? (
              <div className="rounded-lg border border-border bg-panel-2/40 px-3 py-2 text-xs text-muted">
                {t('mon.workers.workerDrawer.noProcessors')}
              </div>
            ) : (
              <div className="flex flex-wrap gap-1.5">
                {worker.processors.map((p) => (
                  <Badge key={p} tone="unknown" size="xs" className="font-mono">
                    {p}
                  </Badge>
                ))}
              </div>
            )}
          </DetailSection>

          <DetailSection title={t('mon.workers.workerDrawer.sections.stability')}>
            <KeyValueGrid
              columns={2}
              items={[
                {
                  label: t('mon.workers.workerDrawer.fields.restartsToday'),
                  value: f.number(detail.stability.restartsToday),
                  mono: true,
                },
                {
                  label: t('mon.workers.workerDrawer.fields.crashesToday'),
                  value: f.number(detail.stability.crashesToday),
                  mono: true,
                },
              ]}
            />
            {detail.stability.history.length > 0 && (
              <div className="mt-2 divide-y divide-border/60 rounded-lg border border-border bg-panel-2/40">
                {detail.stability.history.slice(0, 5).map((h) => (
                  <div
                    key={`${h.at}-${h.reasonCode}`}
                    className="flex items-center justify-between gap-2 px-3 py-2 text-xs"
                  >
                    <div className="min-w-0 flex-1">
                      <span className="font-mono font-semibold text-fg">{h.reasonCode}</span>
                      <span className="ml-2 text-fg-2">{h.reason}</span>
                    </div>
                    <RelativeTime value={h.at} className="shrink-0 font-mono text-muted" />
                  </div>
                ))}
              </div>
            )}
          </DetailSection>
        </div>
      ) : null}
    </DetailSheet>
  );
};

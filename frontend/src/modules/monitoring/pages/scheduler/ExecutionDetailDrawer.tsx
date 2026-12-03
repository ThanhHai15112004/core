import React, { useMemo } from 'react';
import { AlertTriangle, ExternalLink, FileText } from 'lucide-react';
import { useLiveQuery } from '@core/data';
import { useFormat } from '@core/hooks/useFormat';
import { useLocale } from '@core/i18n/index';
import { NO_VALUE } from '@core/lib/format';
import { Badge, Button } from '@core/ui/primitives';
import {
  CopyButton,
  DataTable,
  DetailSection,
  DetailSheet,
  KeyValueGrid,
  PanelState,
  RelativeTime,
  type ColumnDef,
} from '@core/ui/blocks';
import { useMonitoring } from '../../context/monitoring-context';
import { SCHEDULER_OPS_KEYS, schedulerOpsApi } from '../../services/scheduler-ops.api';
import type { GeneratedJobRefDto } from '../../types/scheduler-ops.types';
import { executionStatusTone } from './scheduler-format';

interface ExecutionDetailDrawerProps {
  executionId: string | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export const ExecutionDetailDrawer: React.FC<ExecutionDetailDrawerProps> = ({
  executionId,
  open,
  onOpenChange,
}) => {
  const { t } = useLocale();
  const f = useFormat();
  const { navigate } = useMonitoring();

  const detailQuery = useLiveQuery(
    SCHEDULER_OPS_KEYS.executionDetail(executionId ?? ''),
    () => schedulerOpsApi.getExecutionDetail(executionId!),
    { tier: 'live', enabled: open && Boolean(executionId) },
  );

  const detail = detailQuery.data;
  const ex = detail?.execution;

  const jobColumns = useMemo<ColumnDef<GeneratedJobRefDto, unknown>[]>(
    () => [
      {
        id: 'id',
        header: t('mon.scheduler.executionDrawer.jobsCols.id'),
        accessorFn: (row) => row.id,
        meta: { mono: true },
        cell: ({ row }) => (
          <span className="font-mono text-xs font-semibold text-fg">{row.original.id}</span>
        ),
      },
      {
        id: 'queue',
        header: t('mon.scheduler.executionDrawer.jobsCols.queue'),
        accessorFn: (row) => row.queue,
        meta: { mono: true },
        cell: ({ row }) => <span className="font-mono text-xs">{row.original.queue}</span>,
      },
      {
        id: 'topic',
        header: t('mon.scheduler.executionDrawer.jobsCols.topic'),
        accessorFn: (row) => row.topic,
        meta: { mono: true },
        cell: ({ row }) => (
          <span className="font-mono text-xs text-fg-2">{row.original.topic}</span>
        ),
      },
      {
        id: 'action',
        header: t('mon.scheduler.executionDrawer.jobsCols.action'),
        enableSorting: false,
        meta: { align: 'right', width: '95px' },
        cell: ({ row }) => (
          <Button
            size="xs"
            variant="ghost"
            onClick={() =>
              navigate('jobs', { queue: row.original.queue, search: row.original.id })
            }
          >
            <ExternalLink className="size-3" />
            <span>{t('mon.scheduler.common.openInJobs')}</span>
          </Button>
        ),
      },
    ],
    [t, navigate],
  );

  if (!executionId) {
    return (
      <DetailSheet open={open} onOpenChange={onOpenChange} title={NO_VALUE} width="lg">
        {null}
      </DetailSheet>
    );
  }

  return (
    <DetailSheet
      open={open}
      onOpenChange={onOpenChange}
      width="lg"
      title={ex?.taskName ?? executionId}
      subtitle={ex ? `${ex.id} · ${t(`mon.scheduler.trigger.${ex.trigger}`)}` : undefined}
      status={
        ex
          ? {
              tone: executionStatusTone(ex.status),
              label: t(`mon.scheduler.executionStatus.${ex.status}`),
            }
          : undefined
      }
      actions={
        ex && (
          <Button
            size="xs"
            variant="secondary"
            onClick={() => navigate('logs', { search: ex.correlationId })}
          >
            <FileText className="size-3" />
            <span>{t('mon.scheduler.executionDrawer.openLogsBtn')}</span>
          </Button>
        )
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
      ) : detail && ex ? (
        <div className="flex flex-col gap-5">
          <DetailSection title={t('mon.scheduler.executionDrawer.sections.summary')}>
            <KeyValueGrid
              columns={2}
              items={[
                {
                  label: t('mon.scheduler.executionDrawer.fields.task'),
                  value: `${ex.taskName} (${ex.taskId})`,
                  mono: true,
                },
                {
                  label: t('mon.scheduler.executionDrawer.fields.trigger'),
                  value: t(`mon.scheduler.trigger.${ex.trigger}`),
                },
                {
                  label: t('mon.scheduler.executionDrawer.fields.scheduledAt'),
                  value: ex.scheduledAt ? f.dateTime(ex.scheduledAt, true) : NO_VALUE,
                  mono: true,
                },
                {
                  label: t('mon.scheduler.executionDrawer.fields.startedAt'),
                  value: ex.startedAt ? (
                    <RelativeTime value={ex.startedAt} />
                  ) : (
                    NO_VALUE
                  ),
                  mono: true,
                },
                {
                  label: t('mon.scheduler.executionDrawer.fields.finishedAt'),
                  value: ex.finishedAt ? f.dateTime(ex.finishedAt, true) : NO_VALUE,
                  mono: true,
                },
                {
                  label: t('mon.scheduler.executionDrawer.fields.duration'),
                  value: (
                    <span className="inline-flex items-center gap-1.5">
                      <span>{f.duration(ex.durationMs ?? ex.runningMs)}</span>
                      {ex.slow && (
                        <Badge tone="warn" size="xs">
                          {t('mon.scheduler.common.slowTag')}
                        </Badge>
                      )}
                    </span>
                  ),
                  mono: true,
                },
                {
                  label: t('mon.scheduler.executionDrawer.fields.attempts'),
                  value: f.number(ex.attempts),
                  mono: true,
                },
                {
                  label: t('mon.scheduler.executionDrawer.fields.correlationId'),
                  value: (
                    <span className="inline-flex items-center gap-1.5">
                      <span className="truncate">{ex.correlationId}</span>
                      <CopyButton value={ex.correlationId} />
                    </span>
                  ),
                  mono: true,
                },
              ]}
            />
          </DetailSection>

          {ex.error && (
            <DetailSection title={t('mon.scheduler.executionDrawer.sections.error')}>
              <div className="flex items-start gap-2 rounded-lg border border-crit-border/60 bg-crit-bg/50 px-3 py-2.5 text-xs text-crit-fg">
                <AlertTriangle className="mt-0.5 size-4 shrink-0" />
                <div className="min-w-0 flex-1">
                  <div className="font-mono font-semibold">{ex.error.type}</div>
                  <div className="mt-0.5 break-words font-mono text-fg-2">
                    {ex.error.message}
                  </div>
                </div>
              </div>
            </DetailSection>
          )}

          <DetailSection title={t('mon.scheduler.executionDrawer.sections.jobs')}>
            <DataTable
              data={ex.jobs}
              columns={jobColumns}
              getRowId={(row) => `${row.queue}-${row.id}`}
              emptyMessage={t('mon.scheduler.executionDrawer.noJobs')}
            />
          </DetailSection>

          {detail.downstream && (
            <DetailSection title={t('mon.scheduler.executionDrawer.sections.downstream')}>
              {detail.downstream.state ? (
                <KeyValueGrid
                  columns={2}
                  items={[
                    {
                      label: t('mon.scheduler.taskDrawer.fields.queueName'),
                      value: detail.downstream.queue,
                      mono: true,
                    },
                    {
                      label: t('mon.scheduler.taskDrawer.fields.waitingActive'),
                      value: `${detail.downstream.state.waiting} / ${detail.downstream.state.active}`,
                      mono: true,
                    },
                    {
                      label: t('mon.scheduler.taskDrawer.fields.delayedFailed'),
                      value: `${detail.downstream.state.delayed} / ${detail.downstream.state.failed}`,
                      mono: true,
                    },
                    {
                      label: t('mon.scheduler.taskDrawer.fields.workers'),
                      value:
                        detail.downstream.state.workers !== null
                          ? f.number(detail.downstream.state.workers)
                          : NO_VALUE,
                      mono: true,
                    },
                  ]}
                />
              ) : (
                <div className="rounded-lg border border-border bg-panel-2/40 px-3 py-2 text-xs text-muted">
                  {t('mon.scheduler.taskDrawer.downstreamUnavailable', {
                    reason: detail.downstream.reason ?? NO_VALUE,
                  })}
                </div>
              )}
            </DetailSection>
          )}
        </div>
      ) : null}
    </DetailSheet>
  );
};

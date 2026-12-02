import React, { useMemo } from 'react';
import { useLiveQuery } from '@core/data';
import { useFormat } from '@core/hooks/useFormat';
import { useLocale } from '@core/i18n/index';
import { NO_VALUE } from '@core/lib/format';
import { Badge } from '@core/ui/primitives';
import {
  AvailableView,
  DataTable,
  DetailSection,
  DetailSheet,
  KeyValueGrid,
  PanelState,
  RelativeTime,
  type ColumnDef,
} from '@core/ui/blocks';
import { TimeSeriesChart } from '@core/ui/charts';
import { MESSAGING_OPS_KEYS, messagingOpsApi } from '../../services/messaging-ops.api';
import type { MessageRowDto, MessagingRange } from '../../types/messaging-ops.types';
import {
  consumerStatusTone,
  idempotencyTone,
  messageStatusTone,
  toTimeSeries,
} from './messaging-format';

interface ConsumerDetailDrawerProps {
  consumerId: string | null;
  range: MessagingRange;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSelectMessage: (msg: { id: string; queue: string }) => void;
}

export const ConsumerDetailDrawer: React.FC<ConsumerDetailDrawerProps> = ({
  consumerId,
  range,
  open,
  onOpenChange,
  onSelectMessage,
}) => {
  const { t } = useLocale();
  const f = useFormat();

  const detailQuery = useLiveQuery(
    MESSAGING_OPS_KEYS.consumerDetail(consumerId ?? '', range),
    () => messagingOpsApi.getConsumerDetail(consumerId!, range),
    { enabled: Boolean(open && consumerId) },
  );

  const detail = detailQuery.data;

  const msgCols = useMemo<ColumnDef<MessageRowDto, unknown>[]>(
    () => [
      {
        id: 'id',
        header: t('mon.messaging.explorerTab.cols.id'),
        accessorFn: (row) => row.id,
        cell: ({ row }) => (
          <span className="font-mono text-xs font-semibold text-fg">{row.original.id}</span>
        ),
      },
      {
        id: 'status',
        header: t('mon.messaging.explorerTab.cols.status'),
        accessorFn: (row) => row.status,
        cell: ({ row }) => (
          <Badge tone={messageStatusTone(row.original.status)} size="xs">
            {t(`mon.messaging.messageStatus.${row.original.status}`)}
          </Badge>
        ),
      },
      {
        id: 'publishedAt',
        header: t('mon.messaging.explorerTab.cols.publishedAt'),
        accessorFn: (row) => row.publishedAt,
        cell: ({ row }) => <RelativeTime value={row.original.publishedAt} className="text-xs" />,
      },
    ],
    [t],
  );

  return (
    <DetailSheet
      open={open}
      onOpenChange={onOpenChange}
      title={consumerId ? t('mon.messaging.drawers.consumer.title', { id: consumerId }) : NO_VALUE}
      status={
        detail
          ? {
              tone: consumerStatusTone(detail.consumer.status),
              label: t(`mon.messaging.consumerStatus.${detail.consumer.status}`),
            }
          : undefined
      }
      width="xl"
    >
      {detailQuery.isPending && !detail ? (
        <PanelState status="loading" skeleton="rows" />
      ) : detailQuery.error && !detail ? (
        <PanelState
          status="error"
          error={detailQuery.error}
          onRetry={() => void detailQuery.refetch()}
        />
      ) : detail ? (
        <div className="flex flex-col gap-5">
          <DetailSection title={t('mon.messaging.drawers.consumer.summary')}>
            <KeyValueGrid
              columns={3}
              items={[
                {
                  label: t('mon.messaging.drawers.consumer.fields.queue'),
                  value: detail.consumer.queue,
                  mono: true,
                },
                {
                  label: t('mon.messaging.drawers.consumer.fields.runtime'),
                  value: detail.consumer.runtime ?? NO_VALUE,
                  mono: true,
                },
                {
                  label: t('mon.messaging.drawers.consumer.fields.idempotent'),
                  value: (
                    <Badge tone={idempotencyTone(detail.consumer.idempotent)} size="xs">
                      {t(
                        `mon.messaging.idempotency.${
                          detail.consumer.idempotent === null
                            ? 'unknown'
                            : String(detail.consumer.idempotent)
                        }`,
                      )}
                    </Badge>
                  ),
                },
                {
                  label: t('mon.messaging.drawers.consumer.fields.workers'),
                  value: f.number(detail.consumer.brokerWorkers),
                  mono: true,
                },
                {
                  label: t('mon.messaging.drawers.consumer.fields.perSec'),
                  value: f.rate(detail.consumer.perSec),
                  mono: true,
                },
                {
                  label: t('mon.messaging.drawers.consumer.fields.failureRate'),
                  value: f.percent(detail.consumer.failureRatePercent),
                  mono: true,
                },
                {
                  label: t('mon.messaging.drawers.consumer.fields.latency'),
                  value: `${f.duration(detail.consumer.avgMs)} / ${f.duration(detail.consumer.p95Ms)} / ${f.duration(detail.consumer.p99Ms)}`,
                  mono: true,
                },
                {
                  label: t('mon.messaging.drawers.consumer.fields.lag'),
                  value: f.number(detail.consumer.lag),
                  mono: true,
                },
                {
                  label: t('mon.messaging.drawers.consumer.fields.retryStats'),
                  value: detail.retry
                    ? `${f.number(detail.retry.retried)} / ${f.number(detail.retry.recovered)} / ${f.number(detail.retry.deadLettered)}`
                    : NO_VALUE,
                  mono: true,
                },
              ]}
            />
          </DetailSection>

          <DetailSection
            title={t('mon.messaging.drawers.consumer.instancesSection', {
              count: detail.consumer.instances.length,
            })}
          >
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {detail.consumer.instances.map((inst) => (
                <div
                  key={inst.instance}
                  className="flex flex-col gap-1 rounded-lg border border-border/70 bg-panel-2/60 px-3 py-2 text-xs"
                >
                  <div className="truncate font-mono font-semibold text-fg" title={inst.instance}>
                    {inst.instance}
                  </div>
                  <div className="flex items-center justify-between gap-2 text-2xs text-muted">
                    <span>
                      {t('mon.messaging.drawers.consumer.instanceMeta', {
                        concurrency: inst.concurrency,
                        paused: inst.paused
                          ? t('mon.messaging.drawers.consumer.pausedLabel')
                          : t('mon.messaging.drawers.consumer.activeLabel'),
                      })}
                    </span>
                    <RelativeTime value={inst.startedAt} />
                  </div>
                </div>
              ))}
            </div>
          </DetailSection>

          <DetailSection title={t('mon.messaging.drawers.consumer.chartsSection')}>
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
              <TimeSeriesChart
                series={toTimeSeries(detail.throughput, ['series-1', 'series-5'])}
                height="sm"
                format={(v) => f.rate(v, 'min')}
                ariaLabel={t('mon.messaging.drawers.channel.throughputChart')}
              />
              <TimeSeriesChart
                series={toTimeSeries(detail.processing, ['series-2', 'series-4'])}
                height="sm"
                format={(v) => f.duration(v)}
                ariaLabel={t('mon.messaging.drawers.channel.processingChart')}
              />
            </div>
          </DetailSection>

          {detail.recentErrors.length > 0 && (
            <DetailSection
              title={t('mon.messaging.drawers.consumer.errorsSection', {
                count: detail.recentErrors.length,
              })}
            >
              <div className="flex flex-col gap-2">
                {detail.recentErrors.map((err) => (
                  <div
                    key={`${err.messageId}-${err.attempt}-${err.at}`}
                    className="rounded-lg border border-crit-border/70 bg-crit-bg/30 px-3 py-2 text-xs"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono font-semibold text-fg">{err.messageId}</span>
                      <Badge tone="crit" size="xs">
                        {t(`mon.messaging.errorKind.${err.kind}`)}
                      </Badge>
                    </div>
                    <div className="mt-1 font-mono text-2xs text-crit-fg">{err.message}</div>
                  </div>
                ))}
              </div>
            </DetailSection>
          )}

          <DetailSection title={t('mon.messaging.drawers.consumer.messagesSection')}>
            <AvailableView source={detail.recentMessages}>
              {(msgs) => (
                <DataTable
                  data={msgs}
                  columns={msgCols}
                  getRowId={(r) => `${r.queue}-${r.id}`}
                  onRowClick={(r) => onSelectMessage({ id: r.id, queue: r.queue })}
                  emptyMessage={t('mon.messaging.explorerTab.empty')}
                />
              )}
            </AvailableView>
          </DetailSection>
        </div>
      ) : null}
    </DetailSheet>
  );
};

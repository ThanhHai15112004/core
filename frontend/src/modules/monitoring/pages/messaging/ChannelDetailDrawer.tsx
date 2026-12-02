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
import type {
  ConsumerRowDto,
  MessageRowDto,
  MessagingRange,
} from '../../types/messaging-ops.types';
import {
  channelStatusTone,
  consumerStatusTone,
  idempotencyTone,
  messageStatusTone,
  toTimeSeries,
} from './messaging-format';

interface ChannelDetailDrawerProps {
  channelId: string | null;
  range: MessagingRange;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSelectConsumer: (consumerName: string) => void;
  onSelectMessage: (msg: { id: string; queue: string }) => void;
}

export const ChannelDetailDrawer: React.FC<ChannelDetailDrawerProps> = ({
  channelId,
  range,
  open,
  onOpenChange,
  onSelectConsumer,
  onSelectMessage,
}) => {
  const { t } = useLocale();
  const f = useFormat();

  const detailQuery = useLiveQuery(
    MESSAGING_OPS_KEYS.channelDetail(channelId ?? '', range),
    () => messagingOpsApi.getChannelDetail(channelId!, range),
    { enabled: Boolean(open && channelId) },
  );

  const detail = detailQuery.data;

  const consumerCols = useMemo<ColumnDef<ConsumerRowDto, unknown>[]>(
    () => [
      {
        id: 'consumer',
        header: t('mon.messaging.overviewTab.consumerCols.consumer'),
        accessorFn: (row) => row.consumer,
        cell: ({ row }) => (
          <span className="font-mono text-xs font-semibold text-fg">
            {row.original.consumer}
          </span>
        ),
      },
      {
        id: 'status',
        header: t('mon.messaging.overviewTab.consumerCols.status'),
        accessorFn: (row) => row.status,
        cell: ({ row }) => (
          <Badge tone={consumerStatusTone(row.original.status)} size="xs">
            {t(`mon.messaging.consumerStatus.${row.original.status}`)}
          </Badge>
        ),
      },
      {
        id: 'idempotent',
        header: t('mon.messaging.overviewTab.consumerCols.idempotent'),
        accessorFn: (row) => String(row.idempotent),
        cell: ({ row }) => (
          <Badge tone={idempotencyTone(row.original.idempotent)} size="xs">
            {t(
              `mon.messaging.idempotency.${
                row.original.idempotent === null ? 'unknown' : String(row.original.idempotent)
              }`,
            )}
          </Badge>
        ),
      },
      {
        id: 'p95',
        header: t('mon.messaging.overviewTab.consumerCols.latency'),
        accessorFn: (row) => row.p95Ms ?? -1,
        cell: ({ row }) => (
          <span className="font-mono text-xs tabular-nums">
            {f.duration(row.original.p95Ms)}
          </span>
        ),
      },
    ],
    [t, f],
  );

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
      title={channelId ? t('mon.messaging.drawers.channel.title', { id: channelId }) : NO_VALUE}
      status={
        detail
          ? {
              tone: channelStatusTone(detail.channel.status),
              label: t(`mon.messaging.channelStatus.${detail.channel.status}`),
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
          <DetailSection title={t('mon.messaging.drawers.channel.summary')}>
            <KeyValueGrid
              columns={3}
              items={[
                {
                  label: t('mon.messaging.drawers.channel.fields.queue'),
                  value: detail.channel.queue ?? NO_VALUE,
                  mono: true,
                },
                {
                  label: t('mon.messaging.drawers.channel.fields.pubPerSec'),
                  value: f.rate(detail.channel.publishPerSec),
                  mono: true,
                },
                {
                  label: t('mon.messaging.drawers.channel.fields.subPerSec'),
                  value: f.rate(detail.channel.consumePerSec),
                  mono: true,
                },
                {
                  label: t('mon.messaging.drawers.channel.fields.lag'),
                  value: f.number(detail.channel.lag),
                  mono: true,
                },
                {
                  label: t('mon.messaging.drawers.channel.fields.oldestWaiting'),
                  value: f.uptime(detail.channel.oldestWaitingSec),
                  mono: true,
                },
                {
                  label: t('mon.messaging.drawers.channel.fields.failureRate'),
                  value: f.percent(detail.channel.failureRatePercent),
                  mono: true,
                },
                {
                  label: t('mon.messaging.drawers.channel.fields.avgP95'),
                  value: `${f.duration(detail.channel.avgMs)} / ${f.duration(detail.channel.p95Ms)}`,
                  mono: true,
                },
                {
                  label: t('mon.messaging.drawers.channel.fields.failedCount'),
                  value: `${f.number(detail.channel.failed)} / ${f.number(detail.channel.retried)} / ${f.number(detail.channel.deadLettered)}`,
                  mono: true,
                },
              ]}
            />
          </DetailSection>

          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <DetailSection title={t('mon.messaging.drawers.channel.throughputChart')}>
              <TimeSeriesChart
                series={toTimeSeries(detail.throughput, ['series-1', 'series-3'])}
                height="sm"
                format={(v) => f.rate(v, 'min')}
                ariaLabel={t('mon.messaging.drawers.channel.throughputChart')}
              />
            </DetailSection>
            <DetailSection title={t('mon.messaging.drawers.channel.processingChart')}>
              <TimeSeriesChart
                series={toTimeSeries(detail.processing, ['series-2', 'series-4'])}
                height="sm"
                format={(v) => f.duration(v)}
                ariaLabel={t('mon.messaging.drawers.channel.processingChart')}
              />
            </DetailSection>
          </div>

          <DetailSection
            title={t('mon.messaging.drawers.channel.consumersSection', {
              count: detail.consumers.length,
            })}
          >
            <DataTable
              data={detail.consumers}
              columns={consumerCols}
              getRowId={(r) => `${r.consumer}-${r.queue}`}
              onRowClick={(r) => onSelectConsumer(r.consumer)}
              emptyMessage={t('mon.messaging.overviewTab.consumersEmpty')}
            />
          </DetailSection>

          {detail.recentErrors.length > 0 && (
            <DetailSection
              title={t('mon.messaging.drawers.channel.errorsSection', {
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

          <DetailSection title={t('mon.messaging.drawers.channel.messagesSection')}>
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

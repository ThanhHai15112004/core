import React, { useMemo, useState } from 'react';
import {
  AlertOctagon,
  FilterX,
  RotateCcw,
  RotateCw,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import { useAppMutation, useLiveQuery } from '@core/data';
import { useFormat } from '@core/hooks/useFormat';
import { useLocale } from '@core/i18n/index';
import { NO_VALUE } from '@core/lib/format';
import { Badge, Button } from '@core/ui/primitives';
import {
  AvailableView,
  DataTable,
  FilterBar,
  KeyValueGrid,
  Panel,
  PanelState,
  RelativeTime,
  SearchInput,
  type ColumnDef,
} from '@core/ui/blocks';
import { BarList, type BarListItem } from '@core/ui/charts';
import { MESSAGING_OPS_KEYS, messagingOpsApi } from '../../services/messaging-ops.api';
import type { ConsumerRowDto, MessageRowDto } from '../../types/messaging-ops.types';
import { idempotencyTone, resolveQueueIdempotency } from './messaging-format';
import type { MessageTarget } from './MessageDetailDrawer';
import type { ReplayTarget } from './MessagingReplayDialog';

interface MessagingDlqRetriesTabProps {
  product?: string;
  consumers: ConsumerRowDto[];
  onSelectMessage: (target: MessageTarget) => void;
  onRequestReplay: (target: ReplayTarget, idempotent: boolean | null, replayEnabled: boolean) => void;
  onRequestDiscard: (target: ReplayTarget) => void;
}

export const MessagingDlqRetriesTab: React.FC<MessagingDlqRetriesTabProps> = ({
  product,
  consumers,
  onSelectMessage,
  onRequestReplay,
  onRequestDiscard,
}) => {
  const { t } = useLocale();
  const f = useFormat();

  const [channelFilter, setChannelFilter] = useState<string | null>(null);
  const [search, setSearch] = useState('');

  const dlqQuery = useLiveQuery(MESSAGING_OPS_KEYS.deadLetter, messagingOpsApi.getDeadLetter);
  const retriesQuery = useLiveQuery(MESSAGING_OPS_KEYS.retries, messagingOpsApi.getRetries);

  const retryMut = useAppMutation({
    mutationFn: (payload: { id: string; queue: string }) =>
      messagingOpsApi.retryMessage(payload.id, payload.queue),
    invalidate: [MESSAGING_OPS_KEYS.all],
    success: (_res, vars) => t('mon.messaging.dlqTab.retrySuccess', { id: vars.id }),
    error: t('mon.messaging.dlqTab.retryError'),
  });

  const dlq = dlqQuery.data;
  const retries = retriesQuery.data;

  const bySourceBars = useMemo<BarListItem[]>(() => {
    if (!dlq?.bySource.length) return [];
    return dlq.bySource.map((item) => ({
      id: item.channel,
      label: item.channel,
      value: item.count,
      display: f.number(item.count),
      tone: channelFilter === item.channel ? 'info' : 'crit',
      onClick: () =>
        setChannelFilter((prev) => (prev === item.channel ? null : item.channel)),
    }));
  }, [dlq, f, channelFilter]);

  const filteredDlqItems = useMemo(() => {
    if (!dlq?.items.available) return [];
    const q = search.trim().toLowerCase();
    return dlq.items.data.filter((item) => {
      if (channelFilter && item.channel !== channelFilter) return false;
      if (!q) return true;
      return (
        item.id.toLowerCase().includes(q) ||
        item.channel.toLowerCase().includes(q) ||
        item.queue.toLowerCase().includes(q) ||
        (item.error ?? '').toLowerCase().includes(q)
      );
    });
  }, [dlq, channelFilter, search]);

  const dlqColumns = useMemo<ColumnDef<MessageRowDto, unknown>[]>(
    () => [
      {
        id: 'message',
        header: t('mon.messaging.dlqTab.cols.message'),
        accessorFn: (row) => row.id,
        cell: ({ row }) => (
          <div className="min-w-0 max-w-52">
            <div className="truncate font-mono text-xs font-semibold text-fg">
              {row.original.id}
            </div>
            <div className="truncate font-mono text-2xs text-muted">
              {`${row.original.channel} · ${row.original.queue}`}
            </div>
          </div>
        ),
      },
      {
        id: 'attempts',
        header: t('mon.messaging.dlqTab.cols.attempts'),
        accessorFn: (row) => row.attempts,
        cell: ({ row }) => (
          <span className="font-mono text-xs tabular-nums">
            {`${row.original.attempts} / ${row.original.maxAttempts}`}
          </span>
        ),
      },
      {
        id: 'idempotent',
        header: t('mon.messaging.dlqTab.cols.idempotent'),
        accessorFn: (row) => String(resolveQueueIdempotency(row.queue, consumers)),
        cell: ({ row }) => {
          const idem = resolveQueueIdempotency(row.original.queue, consumers);
          return (
            <Badge tone={idempotencyTone(idem)} size="xs">
              {t(`mon.messaging.idempotency.${idem === null ? 'unknown' : String(idem)}`)}
            </Badge>
          );
        },
      },
      {
        id: 'error',
        header: t('mon.messaging.dlqTab.cols.error'),
        accessorFn: (row) => row.error ?? '',
        cell: ({ row }) => (
          <span
            className="block max-w-64 truncate font-mono text-xs text-crit-fg"
            title={row.original.error ?? undefined}
          >
            {row.original.error ?? NO_VALUE}
          </span>
        ),
      },
      {
        id: 'size',
        header: t('mon.messaging.dlqTab.cols.size'),
        accessorFn: (row) => row.size,
        cell: ({ row }) => (
          <div className="flex items-center gap-1 font-mono text-xs tabular-nums">
            <span>{f.bytes(row.original.size)}</span>
            {row.original.large && (
              <Badge tone="warn" size="xs">
                {t('mon.messaging.dlqTab.largeBadge')}
              </Badge>
            )}
          </div>
        ),
      },
      {
        id: 'when',
        header: t('mon.messaging.dlqTab.cols.when'),
        accessorFn: (row) => row.finishedAt ?? row.publishedAt,
        cell: ({ row }) => (
          <RelativeTime
            value={row.original.finishedAt ?? row.original.publishedAt}
            className="text-xs text-fg"
          />
        ),
      },
      {
        id: 'actions',
        header: t('mon.messaging.dlqTab.cols.actions'),
        enableSorting: false,
        cell: ({ row }) => {
          const item = row.original;
          const idem = resolveQueueIdempotency(item.queue, consumers);
          return (
            <div
              className="flex items-center justify-end gap-1.5"
              onClick={(e) => e.stopPropagation()}
            >
              <Button
                size="xs"
                variant="secondary"
                disabled={!dlq?.settings.replay}
                onClick={() =>
                  onRequestReplay(
                    { id: item.id, queue: item.queue, channel: item.channel },
                    idem,
                    Boolean(dlq?.settings.replay),
                  )
                }
              >
                <RotateCcw className="size-3" />
                <span>{t('mon.messaging.dlqTab.replayBtn')}</span>
              </Button>
              <Button
                size="xs"
                variant="destructive"
                disabled={!dlq?.settings.discard}
                onClick={() =>
                  onRequestDiscard({ id: item.id, queue: item.queue, channel: item.channel })
                }
              >
                <Trash2 className="size-3" />
                <span>{t('mon.messaging.dlqTab.discardBtn')}</span>
              </Button>
            </div>
          );
        },
      },
    ],
    [t, f, consumers, dlq, onRequestReplay, onRequestDiscard],
  );

  const retryColumns = useMemo<ColumnDef<MessageRowDto, unknown>[]>(
    () => [
      {
        id: 'message',
        header: t('mon.messaging.dlqTab.cols.message'),
        accessorFn: (row) => row.id,
        cell: ({ row }) => (
          <div className="min-w-0 max-w-52">
            <div className="truncate font-mono text-xs font-semibold text-fg">
              {row.original.id}
            </div>
            <div className="truncate font-mono text-2xs text-muted">
              {`${row.original.channel} · ${row.original.queue}`}
            </div>
          </div>
        ),
      },
      {
        id: 'attempts',
        header: t('mon.messaging.dlqTab.cols.attempts'),
        accessorFn: (row) => row.attempts,
        cell: ({ row }) => (
          <span className="font-mono text-xs tabular-nums">
            {`${row.original.attempts} / ${row.original.maxAttempts}`}
          </span>
        ),
      },
      {
        id: 'nextAttempt',
        header: t('mon.messaging.dlqTab.cols.nextAttempt'),
        accessorFn: (row) => row.nextAttemptAt ?? '',
        cell: ({ row }) => <RelativeTime value={row.original.nextAttemptAt} className="text-xs" />,
      },
      {
        id: 'error',
        header: t('mon.messaging.dlqTab.cols.error'),
        accessorFn: (row) => row.error ?? '',
        cell: ({ row }) => (
          <span
            className="block max-w-64 truncate font-mono text-xs text-warn-fg"
            title={row.original.error ?? undefined}
          >
            {row.original.error ?? NO_VALUE}
          </span>
        ),
      },
      {
        id: 'actions',
        header: t('mon.messaging.dlqTab.cols.actions'),
        enableSorting: false,
        cell: ({ row }) => {
          const item = row.original;
          return (
            <div className="flex justify-end" onClick={(e) => e.stopPropagation()}>
              <Button
                size="xs"
                variant="secondary"
                disabled={!retries?.retryEnabled || retryMut.isPending}
                onClick={() => retryMut.mutate({ id: item.id, queue: item.queue })}
              >
                <RotateCw className="size-3" />
                <span>{t('mon.messaging.dlqTab.retryNowBtn')}</span>
              </Button>
            </div>
          );
        },
      },
    ],
    [t, retries, retryMut],
  );

  return (
    <div className="flex flex-col gap-4">
      {/* Top Bento: DLQ by Source + Retry Policy */}
      <div className="grid grid-cols-1 items-start gap-4 xl:grid-cols-12">
        <Panel
          className="xl:col-span-5"
          title={t('mon.messaging.dlqTab.bySourceTitle')}
          icon={<AlertOctagon className="size-4 text-crit-fg" />}
          actions={
            channelFilter && (
              <Button size="xs" variant="ghost" onClick={() => setChannelFilter(null)}>
                <FilterX className="size-3.5" />
                <span>{t('mon.messaging.dlqTab.clearFilterBtn', { channel: channelFilter })}</span>
              </Button>
            )
          }
        >
          {dlqQuery.isPending && !dlq ? (
            <PanelState status="loading" skeleton="rows" />
          ) : !dlq ? (
            <PanelState
              status="error"
              error={dlqQuery.error}
              onRetry={() => void dlqQuery.refetch()}
            />
          ) : (
            <div className="flex flex-col gap-4">
              <div className="grid grid-cols-3 gap-2">
                <div className="rounded-lg border border-border bg-panel-2/60 p-2.5 text-center">
                  <div className="text-2xs text-muted">
                    {t('mon.messaging.dlqTab.totalLabel')}
                  </div>
                  <div
                    className={`mt-0.5 font-mono text-base font-bold tabular-nums ${
                      (dlq.total ?? 0) > 0 ? 'text-crit-fg' : 'text-ok-fg'
                    }`}
                  >
                    {f.number(dlq.total)}
                  </div>
                </div>
                <div className="rounded-lg border border-border bg-panel-2/60 p-2.5 text-center">
                  <div className="text-2xs text-muted">
                    {t('mon.messaging.dlqTab.addedTodayLabel')}
                  </div>
                  <div className="mt-0.5 font-mono text-base font-bold text-fg tabular-nums">
                    {f.number(dlq.addedToday)}
                  </div>
                </div>
                <div className="rounded-lg border border-border bg-panel-2/60 p-2.5 text-center">
                  <div className="text-2xs text-muted">
                    {t('mon.messaging.dlqTab.oldestLabel')}
                  </div>
                  <div className="mt-0.5 font-mono text-base font-bold text-fg tabular-nums">
                    {f.uptime(dlq.oldestSec)}
                  </div>
                </div>
              </div>

              {bySourceBars.length > 0 ? (
                <BarList items={bySourceBars} />
              ) : (
                <PanelState
                  status="empty"
                  compact
                  message={t('mon.messaging.dlqTab.noBySource')}
                />
              )}
            </div>
          )}
        </Panel>

        <Panel
          className="xl:col-span-7"
          title={t('mon.messaging.dlqTab.policyTitle')}
          icon={<ShieldCheck className="size-4" />}
        >
          {retriesQuery.isPending && !retries ? (
            <PanelState status="loading" skeleton="rows" />
          ) : retries ? (
            <div className="flex flex-col gap-4">
              <KeyValueGrid
                columns={4}
                items={[
                  {
                    label: t('mon.messaging.dlqTab.policyFields.maxAttempts'),
                    value: f.number(retries.policy.maxAttempts),
                    mono: true,
                  },
                  {
                    label: t('mon.messaging.dlqTab.policyFields.backoff'),
                    value: retries.policy.backoff,
                    mono: true,
                  },
                  {
                    label: t('mon.messaging.dlqTab.policyFields.initialDelay'),
                    value: f.duration(retries.policy.initialDelayMs),
                    mono: true,
                  },
                  {
                    label: t('mon.messaging.dlqTab.policyFields.maxDelay'),
                    value: f.duration(retries.policy.maxDelayMs),
                    mono: true,
                  },
                  {
                    label: t('mon.messaging.dlqTab.policyFields.retryingNow'),
                    value: f.number(retries.stats.retryingNow),
                    mono: true,
                  },
                  {
                    label: t('mon.messaging.dlqTab.policyFields.retriedToday'),
                    value: f.number(retries.stats.retriedToday),
                    mono: true,
                  },
                  {
                    label: t('mon.messaging.dlqTab.policyFields.recoveredToday'),
                    value: f.number(retries.stats.recoveredToday),
                    mono: true,
                  },
                  {
                    label: t('mon.messaging.dlqTab.policyFields.deadLetteredToday'),
                    value: f.number(retries.stats.deadLetteredToday),
                    mono: true,
                  },
                ]}
              />

              {dlq && (
                <div className="flex flex-wrap items-center gap-2 border-t border-border/60 pt-3">
                  {(
                    [
                      ['retry', dlq.settings.retry],
                      ['replay', dlq.settings.replay],
                      ['discard', dlq.settings.discard],
                      ['payload', dlq.settings.payload],
                    ] as const
                  ).map(([flag, enabled]) => (
                    <Badge key={flag} tone={enabled ? 'ok' : 'unknown'} size="xs">
                      <span className="font-mono">
                        {`${t(`mon.messaging.dlqTab.envFlags.${flag}`)}: ${
                          enabled
                            ? t('mon.messaging.dlqTab.envFlags.on')
                            : t('mon.messaging.dlqTab.envFlags.off')
                        }`}
                      </span>
                    </Badge>
                  ))}
                </div>
              )}
            </div>
          ) : null}
        </Panel>
      </div>

      {/* Dead Letter Queue Table */}
      <Panel
        title={t('mon.messaging.dlqTab.dlqListTitle')}
        icon={<AlertOctagon className="size-4 text-crit-fg" />}
        flush
      >
        <div className="border-b border-border/60 px-4 py-3">
          <FilterBar>
            <SearchInput
              value={search}
              onChange={setSearch}
              placeholder={t('mon.messaging.dlqTab.dlqSearchPlaceholder')}
              className="w-full sm:w-72"
            />
          </FilterBar>
        </div>

        <AvailableView
          source={dlq?.items}
          product={product}
          skeleton="rows"
          onRetry={() => void dlqQuery.refetch()}
        >
          {() => (
            <DataTable
              data={filteredDlqItems}
              columns={dlqColumns}
              getRowId={(r) => `${r.queue}-${r.id}`}
              onRowClick={(r) => onSelectMessage({ id: r.id, queue: r.queue })}
              rowTone={() => 'crit'}
              emptyMessage={t('mon.messaging.dlqTab.dlqEmpty')}
              maxHeight={420}
              virtual={filteredDlqItems.length > 40}
            />
          )}
        </AvailableView>
      </Panel>

      {/* Retrying Messages Table */}
      <Panel
        title={t('mon.messaging.dlqTab.retryingListTitle')}
        icon={<RotateCw className="size-4 text-warn-fg" />}
        flush
      >
        <AvailableView
          source={retries?.retrying}
          product={product}
          skeleton="rows"
          onRetry={() => void retriesQuery.refetch()}
        >
          {(rows) => (
            <DataTable
              data={rows}
              columns={retryColumns}
              getRowId={(r) => `${r.queue}-${r.id}`}
              onRowClick={(r) => onSelectMessage({ id: r.id, queue: r.queue })}
              rowTone={() => 'warn'}
              emptyMessage={t('mon.messaging.dlqTab.retryingEmpty')}
              maxHeight={360}
              virtual={rows.length > 40}
            />
          )}
        </AvailableView>
      </Panel>
    </div>
  );
};

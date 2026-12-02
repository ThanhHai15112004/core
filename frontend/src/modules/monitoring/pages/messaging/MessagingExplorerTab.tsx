import React, { useMemo, useState } from 'react';
import { FileSearch, Search } from 'lucide-react';
import { useLiveQuery } from '@core/data';
import { useFormat } from '@core/hooks/useFormat';
import { useLocale } from '@core/i18n/index';
import { NO_VALUE } from '@core/lib/format';
import {
  Badge,
  Button,
  Input,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@core/ui/primitives';
import {
  AvailableView,
  DataTable,
  FilterBar,
  Panel,
  RelativeTime,
  SearchInput,
  type ColumnDef,
} from '@core/ui/blocks';
import { useMonitoring } from '../../context/monitoring-context';
import { MESSAGING_OPS_KEYS, messagingOpsApi } from '../../services/messaging-ops.api';
import type {
  ListMessagesParams,
  MessageRowDto,
  MessageStatus,
  MessagingRange,
} from '../../types/messaging-ops.types';
import { messageStatusTone } from './messaging-format';
import type { MessageTarget } from './MessageDetailDrawer';

interface MessagingExplorerTabProps {
  range: MessagingRange;
  product?: string;
  onSelectMessage: (target: MessageTarget) => void;
}

const ALL_STATUSES: readonly MessageStatus[] = [
  'queued',
  'scheduled',
  'processing',
  'retrying',
  'delivered',
  'dead_letter',
];

export const MessagingExplorerTab: React.FC<MessagingExplorerTabProps> = ({
  range,
  product,
  onSelectMessage,
}) => {
  const { t } = useLocale();
  const f = useFormat();
  const { navigate } = useMonitoring();

  const [queueFilter, setQueueFilter] = useState<string>('ALL');
  const [channelFilter, setChannelFilter] = useState<string>('ALL');
  const [statusFilter, setStatusFilter] = useState<'ALL' | MessageStatus>('ALL');
  const [producer, setProducer] = useState('');
  const [search, setSearch] = useState('');
  const [count, setCount] = useState<number>(100);

  const channelsQuery = useLiveQuery(
    MESSAGING_OPS_KEYS.channels(range),
    () => messagingOpsApi.getChannels(range),
    { tier: 'slow' },
  );

  const queueOptions = useMemo(() => {
    const qSet = new Set<string>();
    for (const ch of channelsQuery.data?.channels ?? []) {
      if (ch.queue) qSet.add(ch.queue);
    }
    if (channelsQuery.data?.queues.available) {
      for (const q of channelsQuery.data.queues.data) {
        qSet.add(q.name);
      }
    }
    return [...qSet].sort();
  }, [channelsQuery.data]);

  const channelOptions = useMemo(() => {
    const cSet = new Set<string>();
    for (const ch of channelsQuery.data?.channels ?? []) {
      cSet.add(ch.channel);
    }
    return [...cSet].sort();
  }, [channelsQuery.data]);

  const queryParams = useMemo<ListMessagesParams>(
    () => ({
      queue: queueFilter !== 'ALL' ? queueFilter : undefined,
      channel: channelFilter !== 'ALL' ? channelFilter : undefined,
      status: statusFilter !== 'ALL' ? statusFilter : undefined,
      producer: producer.trim() || undefined,
      search: search.trim() || undefined,
      count,
    }),
    [queueFilter, channelFilter, statusFilter, producer, search, count],
  );

  const messagesQuery = useLiveQuery(
    MESSAGING_OPS_KEYS.messages(queryParams),
    () => messagingOpsApi.getMessages(queryParams),
  );

  const columns = useMemo<ColumnDef<MessageRowDto, unknown>[]>(
    () => [
      {
        id: 'id',
        header: t('mon.messaging.explorerTab.cols.id'),
        accessorFn: (row) => row.id,
        cell: ({ row }) => {
          const item = row.original;
          return (
            <div className="min-w-0 max-w-52">
              <div className="truncate font-mono text-xs font-semibold text-fg">{item.id}</div>
              {item.correlationId && (
                <div className="flex items-center gap-1">
                  <span className="truncate font-mono text-2xs text-muted">
                    {item.correlationId}
                  </span>
                  <Button
                    size="xs"
                    variant="ghost"
                    className="h-5 px-1"
                    title={t('mon.messaging.explorerTab.openLogsTooltip')}
                    onClick={(e) => {
                      e.stopPropagation();
                      navigate('logs', { correlationId: item.correlationId });
                    }}
                  >
                    <FileSearch className="size-3" />
                  </Button>
                </div>
              )}
            </div>
          );
        },
      },
      {
        id: 'route',
        header: t('mon.messaging.explorerTab.cols.route'),
        accessorFn: (row) => row.channel,
        cell: ({ row }) => (
          <div className="min-w-0 max-w-44">
            <div className="truncate font-mono text-xs text-fg">{row.original.channel}</div>
            <div className="truncate font-mono text-2xs text-muted">{row.original.queue}</div>
          </div>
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
        id: 'producer',
        header: t('mon.messaging.explorerTab.cols.producer'),
        accessorFn: (row) => row.producer ?? '',
        cell: ({ row }) => (
          <span className="font-mono text-xs text-fg-2">
            {row.original.producer ?? NO_VALUE}
          </span>
        ),
      },
      {
        id: 'attempts',
        header: t('mon.messaging.explorerTab.cols.attempts'),
        accessorFn: (row) => row.attempts,
        cell: ({ row }) => (
          <span className="font-mono text-xs tabular-nums">
            {`${row.original.attempts} / ${row.original.maxAttempts}`}
          </span>
        ),
      },
      {
        id: 'timing',
        header: t('mon.messaging.explorerTab.cols.timing'),
        accessorFn: (row) => row.durationMs ?? -1,
        cell: ({ row }) => (
          <span className="font-mono text-xs text-fg-2 tabular-nums">
            {`${f.duration(row.original.waitMs)} / ${f.duration(row.original.durationMs)}`}
          </span>
        ),
      },
      {
        id: 'size',
        header: t('mon.messaging.explorerTab.cols.size'),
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
        id: 'publishedAt',
        header: t('mon.messaging.explorerTab.cols.publishedAt'),
        accessorFn: (row) => row.publishedAt,
        cell: ({ row }) => <RelativeTime value={row.original.publishedAt} className="text-xs" />,
      },
      {
        id: 'error',
        header: t('mon.messaging.explorerTab.cols.error'),
        accessorFn: (row) => row.error ?? '',
        cell: ({ row }) => (
          <span
            className="block max-w-44 truncate font-mono text-xs text-crit-fg"
            title={row.original.error ?? undefined}
          >
            {row.original.error ?? NO_VALUE}
          </span>
        ),
      },
    ],
    [t, f, navigate],
  );

  return (
    <Panel
      title={t('mon.messaging.explorerTab.title')}
      icon={<Search className="size-4" />}
      actions={
        messagesQuery.data && (
          <div className="flex items-center gap-1.5">
            <Badge tone="unknown" size="xs">
              {t('mon.messaging.explorerTab.examinedBadge', {
                count: messagesQuery.data.examined,
              })}
            </Badge>
            {messagesQuery.data.truncated && (
              <Badge tone="warn" size="xs">
                {t('mon.messaging.explorerTab.truncatedBadge')}
              </Badge>
            )}
          </div>
        )
      }
      flush
    >
      <div className="border-b border-border/60 px-4 py-3">
        <FilterBar>
          <SearchInput
            value={search}
            onChange={setSearch}
            placeholder={t('mon.messaging.explorerTab.searchPlaceholder')}
            className="w-full sm:w-64"
          />

          <Select value={queueFilter} onValueChange={setQueueFilter}>
            <SelectTrigger className="w-40">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="ALL">{t('mon.messaging.explorerTab.allQueues')}</SelectItem>
              {queueOptions.map((q) => (
                <SelectItem key={q} value={q}>
                  {q}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          <Select value={channelFilter} onValueChange={setChannelFilter}>
            <SelectTrigger className="w-44">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="ALL">{t('mon.messaging.explorerTab.allChannels')}</SelectItem>
              {channelOptions.map((ch) => (
                <SelectItem key={ch} value={ch}>
                  {ch}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          <Select
            value={statusFilter}
            onValueChange={(v) => setStatusFilter(v as 'ALL' | MessageStatus)}
          >
            <SelectTrigger className="w-40">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="ALL">{t('mon.messaging.explorerTab.allStatuses')}</SelectItem>
              {ALL_STATUSES.map((st) => (
                <SelectItem key={st} value={st}>
                  {t(`mon.messaging.messageStatus.${st}`)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          <Input
            value={producer}
            onChange={(e) => setProducer(e.target.value)}
            placeholder={t('mon.messaging.explorerTab.producerPlaceholder')}
            className="w-36"
          />

          <Select value={String(count)} onValueChange={(v) => setCount(Number(v))}>
            <SelectTrigger className="w-28">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {[50, 100, 250, 500].map((n) => (
                <SelectItem key={n} value={String(n)}>
                  {t('mon.messaging.explorerTab.countOption', { count: n })}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </FilterBar>
      </div>

      <AvailableView
        source={messagesQuery.data?.messages}
        product={product}
        skeleton="rows"
        onRetry={() => void messagesQuery.refetch()}
      >
        {(rows) => (
          <DataTable
            data={rows}
            columns={columns}
            getRowId={(r) => `${r.queue}-${r.id}`}
            onRowClick={(r) => onSelectMessage({ id: r.id, queue: r.queue })}
            rowTone={(r) => messageStatusTone(r.status)}
            emptyMessage={t('mon.messaging.explorerTab.empty')}
            maxHeight={540}
            virtual={rows.length > 40}
          />
        )}
      </AvailableView>
    </Panel>
  );
};

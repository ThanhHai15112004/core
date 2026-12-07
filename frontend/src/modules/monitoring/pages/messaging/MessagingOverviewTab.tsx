import React, { useMemo, useState } from 'react';
import {
  Activity,
  AlertOctagon,
  Clock,
  Gauge,
  Layers,
  Radio,
  Users,
} from 'lucide-react';
import { useLiveQuery } from '@core/data';
import { useFormat } from '@core/hooks/useFormat';
import { useLocale } from '@core/i18n/index';
import { NO_VALUE } from '@core/lib/format';
import { Badge } from '@core/ui/primitives';
import {
  AlertList,
  DataTable,
  Panel,
  PanelState,
  StatGrid,
  StatTile,
  StatusBanner,
  type AlertItem,
  type ColumnDef,
  type StatDelta,
} from '@core/ui/blocks';
import { MetricChart, type MetricOption } from '@core/ui/charts';
import { MESSAGING_OPS_KEYS, messagingOpsApi } from '../../services/messaging-ops.api';
import type {
  ChannelRowDto,
  ConsumerRowDto,
  MessagingMetric,
  MessagingOverviewDto,
  MessagingRange,
} from '../../types/messaging-ops.types';
import {
  balanceStateTone,
  channelStatusTone,
  consumerStatusTone,
  idempotencyTone,
  toTimeSeries,
} from './messaging-format';

interface MessagingOverviewTabProps {
  range: MessagingRange;
  overview: MessagingOverviewDto | undefined;
  loading: boolean;
  onJumpToTab: (tab: 'dlq' | 'messages' | 'domain-events') => void;
  onSelectChannel: (channel: string) => void;
  onSelectConsumer: (consumer: string) => void;
}

export const MessagingOverviewTab: React.FC<MessagingOverviewTabProps> = ({
  range,
  overview,
  loading,
  onJumpToTab,
  onSelectChannel,
  onSelectConsumer,
}) => {
  const { t } = useLocale();
  const f = useFormat();

  const [chartMetric, setChartMetric] = useState<MessagingMetric>('throughput');

  const metricsQuery = useLiveQuery(
    MESSAGING_OPS_KEYS.metrics(range, chartMetric),
    () => messagingOpsApi.getMetrics(range, chartMetric),
    { tier: 'live' },
  );

  const channelsQuery = useLiveQuery(
    MESSAGING_OPS_KEYS.channels(range),
    () => messagingOpsApi.getChannels(range),
    { tier: 'live' },
  );

  const consumersQuery = useLiveQuery(
    MESSAGING_OPS_KEYS.consumers(range),
    () => messagingOpsApi.getConsumers(range),
    { tier: 'live' },
  );

  const metricOptions: MetricOption<MessagingMetric>[] = useMemo(
    () => [
      { id: 'throughput', label: t('mon.messaging.overviewTab.metricThroughput') },
      { id: 'lag', label: t('mon.messaging.overviewTab.metricLag') },
      { id: 'failures', label: t('mon.messaging.overviewTab.metricFailures') },
      { id: 'processing', label: t('mon.messaging.overviewTab.metricProcessing') },
    ],
    [t],
  );

  const chartSeries = useMemo(() => {
    const raw = metricsQuery.data?.series;
    if (!raw) return undefined;
    const palette =
      chartMetric === 'failures'
        ? (['series-5', 'series-4'] as const)
        : (['series-1', 'series-3', 'series-2', 'series-4'] as const);
    return toTimeSeries(raw, palette);
  }, [metricsQuery.data, chartMetric]);

  const chartFormat = (v: number | null) => {
    if (chartMetric === 'processing') return f.duration(v);
    if (chartMetric === 'lag') return f.number(v);
    return f.rate(v, 'min');
  };

  const alertItems = useMemo<AlertItem[]>(() => {
    if (!overview?.alerts.length) return [];
    return overview.alerts.map((a) => ({
      id: a.id,
      tone: a.severity === 'critical' ? 'crit' : a.severity === 'warning' ? 'warn' : 'info',
      title: a.title,
      detail: a.message,
      since: a.since,
      onInspect: () => {
        if (a.tab === 'dead-letter' || a.tab === 'retries') {
          onJumpToTab('dlq');
        } else if (a.tab === 'channels' && a.target) {
          onSelectChannel(a.target);
        } else if (a.tab === 'consumers' && a.target) {
          onSelectConsumer(a.target);
        }
      },
    }));
  }, [overview, onJumpToTab, onSelectChannel, onSelectConsumer]);

  const channelColumns = useMemo<ColumnDef<ChannelRowDto, unknown>[]>(
    () => [
      {
        id: 'channel',
        header: t('mon.messaging.overviewTab.channelCols.channel'),
        accessorFn: (row) => row.channel,
        cell: ({ row }) => (
          <div className="min-w-0">
            <div className="truncate font-mono text-xs font-semibold text-fg">
              {row.original.channel}
            </div>
            <div className="truncate font-mono text-2xs text-muted">
              {row.original.queue ?? NO_VALUE}
            </div>
          </div>
        ),
      },
      {
        id: 'status',
        header: t('mon.messaging.overviewTab.channelCols.status'),
        accessorFn: (row) => row.status,
        cell: ({ row }) => (
          <Badge tone={channelStatusTone(row.original.status)} size="xs">
            {t(`mon.messaging.channelStatus.${row.original.status}`)}
          </Badge>
        ),
      },
      {
        id: 'rate',
        header: t('mon.messaging.overviewTab.channelCols.rate'),
        accessorFn: (row) => row.publishPerSec ?? -1,
        cell: ({ row }) => (
          <span className="font-mono text-xs tabular-nums">
            {`${f.rate(row.original.publishPerSec)} / ${f.rate(row.original.consumePerSec)}`}
          </span>
        ),
      },
      {
        id: 'lag',
        header: t('mon.messaging.overviewTab.channelCols.lag'),
        accessorFn: (row) => row.lag ?? -1,
        cell: ({ row }) => (
          <div className="font-mono text-xs tabular-nums">
            <span className={(row.original.lag ?? 0) > 0 ? 'font-semibold text-warn-fg' : 'text-fg'}>
              {f.number(row.original.lag)}
            </span>
            {row.original.oldestWaitingSec !== null && (
              <span className="ml-1.5 text-2xs text-muted">
                {`(${f.uptime(row.original.oldestWaitingSec)})`}
              </span>
            )}
          </div>
        ),
      },
      {
        id: 'failureRate',
        header: t('mon.messaging.overviewTab.channelCols.failureRate'),
        accessorFn: (row) => row.failureRatePercent ?? -1,
        cell: ({ row }) => (
          <span
            className={
              (row.original.failureRatePercent ?? 0) > 0
                ? 'font-mono text-xs font-semibold text-crit-fg tabular-nums'
                : 'font-mono text-xs text-muted tabular-nums'
            }
          >
            {f.percent(row.original.failureRatePercent)}
          </span>
        ),
      },
      {
        id: 'p95',
        header: t('mon.messaging.overviewTab.channelCols.p95'),
        accessorFn: (row) => row.p95Ms ?? -1,
        cell: ({ row }) => (
          <span className="font-mono text-xs text-fg-2 tabular-nums">
            {`${f.duration(row.original.avgMs)} / ${f.duration(row.original.p95Ms)}`}
          </span>
        ),
      },
    ],
    [t, f],
  );

  const consumerColumns = useMemo<ColumnDef<ConsumerRowDto, unknown>[]>(
    () => [
      {
        id: 'consumer',
        header: t('mon.messaging.overviewTab.consumerCols.consumer'),
        accessorFn: (row) => row.consumer,
        cell: ({ row }) => (
          <div className="min-w-0">
            <div className="truncate font-mono text-xs font-semibold text-fg">
              {row.original.consumer}
            </div>
            <div className="truncate font-mono text-2xs text-muted">{row.original.queue}</div>
          </div>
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
        id: 'instances',
        header: t('mon.messaging.overviewTab.consumerCols.instances'),
        accessorFn: (row) => row.instances.length,
        cell: ({ row }) => (
          <span className="font-mono text-xs tabular-nums">
            {`${row.original.instances.length} / ${f.number(row.original.brokerWorkers)}`}
          </span>
        ),
      },
      {
        id: 'perSec',
        header: t('mon.messaging.overviewTab.consumerCols.perSec'),
        accessorFn: (row) => row.perSec ?? -1,
        cell: ({ row }) => (
          <span className="font-mono text-xs tabular-nums">{f.rate(row.original.perSec)}</span>
        ),
      },
      {
        id: 'lag',
        header: t('mon.messaging.overviewTab.consumerCols.lag'),
        accessorFn: (row) => row.lag ?? -1,
        cell: ({ row }) => (
          <span className="font-mono text-xs tabular-nums">{f.number(row.original.lag)}</span>
        ),
      },
      {
        id: 'latency',
        header: t('mon.messaging.overviewTab.consumerCols.latency'),
        accessorFn: (row) => row.p95Ms ?? -1,
        cell: ({ row }) => (
          <span className="font-mono text-xs text-fg-2 tabular-nums">
            {`${f.duration(row.original.p95Ms)} / ${f.duration(row.original.p99Ms)}`}
          </span>
        ),
      },
    ],
    [t, f],
  );

  const kpis = overview?.kpis;
  const balance = overview?.balance;
  const lagTrend = overview?.lagTrend;

  const lagDelta: StatDelta | null = useMemo(() => {
    if (!lagTrend || !lagTrend.direction || lagTrend.changePercent === null) return null;
    const text = f.delta(lagTrend.changePercent);
    if (!text) return null;
    return {
      text,
      direction: lagTrend.direction,
      good: lagTrend.direction === 'down' ? true : lagTrend.direction === 'up' ? false : null,
    };
  }, [lagTrend, f]);

  const dlqCount = kpis?.deadLetter ?? 0;
  const dlqTone = kpis?.deadLetter === null || kpis?.deadLetter === undefined
    ? 'unknown'
    : dlqCount > 0
      ? 'crit'
      : 'ok';

  const unconsumed = consumersQuery.data?.unconsumed ?? [];
  const channels = channelsQuery.data?.channels ?? [];
  const consumers = consumersQuery.data?.consumers ?? [];

  return (
    <div className="flex flex-col gap-4">
      {/* 4 KPI Cards */}
      <StatGrid columns={4}>
        <StatTile
          icon={<Activity className="size-4" />}
          iconTone={balanceStateTone(balance?.state)}
          tone={balanceStateTone(balance?.state)}
          label={t('mon.messaging.kpi.throughput')}
          value={
            kpis
              ? t('mon.messaging.kpi.throughputValue', {
                  pub: f.number(kpis.publishedPerSec, 2),
                  sub: f.number(kpis.consumedPerSec, 2),
                })
              : NO_VALUE
          }
          inlineNote={
            balance?.state === 'growing'
              ? t('mon.messaging.balanceState.growing', {
                  rate: f.compact(balance.growthPerHour),
                })
              : balance?.state
                ? t(`mon.messaging.balanceState.${balance.state}`)
                : undefined
          }
          inlineNoteTone={balanceStateTone(balance?.state)}
          sub={
            overview
              ? `${overview.kpis.channels} ch · ${f.number(overview.kpis.consumers)} workers`
              : NO_VALUE
          }
          loading={loading && !overview}
        />

        <StatTile
          icon={<Clock className="size-4" />}
          iconTone={(kpis?.lag ?? 0) > 0 ? 'warn' : 'ok'}
          tone={(kpis?.lag ?? 0) > 0 ? 'warn' : 'ok'}
          label={t('mon.messaging.kpi.lag')}
          value={f.number(kpis?.lag)}
          delta={lagDelta}
          sub={t('mon.messaging.kpi.lagAgo', { ago: f.number(lagTrend?.ago15m) })}
          loading={loading && !overview}
        />

        <StatTile
          icon={<AlertOctagon className="size-4" />}
          iconTone={dlqTone}
          tone={dlqTone}
          label={t('mon.messaging.kpi.deadLetter')}
          value={f.number(kpis?.deadLetter)}
          sub={t('mon.messaging.kpi.dlqSub', {
            retrying: f.number(kpis?.retrying),
            failed: f.number(kpis?.failed),
          })}
          loading={loading && !overview}
          onClick={() => onJumpToTab('dlq')}
        />

        <StatTile
          icon={<Gauge className="size-4" />}
          iconTone={(overview?.delivery?.failureRatePercent ?? 0) > 0 ? 'warn' : 'ok'}
          tone={(overview?.delivery?.failureRatePercent ?? 0) > 0 ? 'warn' : 'ok'}
          label={t('mon.messaging.kpi.processing')}
          value={f.duration(overview?.processing.p95Ms)}
          inlineNote={
            overview?.delivery?.failureRatePercent !== null &&
            overview?.delivery?.failureRatePercent !== undefined
              ? t('mon.messaging.kpi.failureRateNote', {
                  rate: f.percent(overview.delivery.failureRatePercent),
                })
              : undefined
          }
          inlineNoteTone={
            (overview?.delivery?.failureRatePercent ?? 0) > 0 ? 'warn' : 'ok'
          }
          sub={t('mon.messaging.kpi.processingSub', {
            avg: f.duration(overview?.processing.avgMs),
            p99: f.duration(overview?.processing.p99Ms),
          })}
          loading={loading && !overview}
        />
      </StatGrid>

      {/* 4-Metric Time Series Chart */}
      <MetricChart
        title={t('mon.messaging.overviewTab.chartTitle')}
        icon={<Radio className="size-4" />}
        metrics={metricOptions}
        value={chartMetric}
        onChange={setChartMetric}
        series={chartSeries}
        error={metricsQuery.error}
        onRetry={() => void metricsQuery.refetch()}
        format={chartFormat}
        height="md"
        legend
      />

      {/* Channels & Consumers Tables */}
      <div className="grid grid-cols-1 items-start gap-4 xl:grid-cols-12">
        <Panel
          className="xl:col-span-6"
          title={t('mon.messaging.overviewTab.channelsTitle', { count: channels.length })}
          hint={t('mon.messaging.overviewTab.channelsHint')}
          icon={<Layers className="size-4" />}
          flush
        >
          {channelsQuery.isPending && !channelsQuery.data ? (
            <div className="p-4">
              <PanelState status="loading" skeleton="rows" />
            </div>
          ) : channelsQuery.error && channels.length === 0 ? (
            <div className="p-4">
              <PanelState
                status="error"
                error={channelsQuery.error}
                onRetry={() => void channelsQuery.refetch()}
              />
            </div>
          ) : (
            <DataTable
              data={channels}
              columns={channelColumns}
              getRowId={(r) => `${r.channel}-${r.queue ?? ''}`}
              onRowClick={(r) => onSelectChannel(r.channel)}
              rowTone={(r) => channelStatusTone(r.status)}
              emptyMessage={t('mon.messaging.overviewTab.channelsEmpty')}
              maxHeight={400}
              virtual={channels.length > 40}
            />
          )}
        </Panel>

        <Panel
          className="xl:col-span-6"
          title={t('mon.messaging.overviewTab.consumersTitle', { count: consumers.length })}
          hint={t('mon.messaging.overviewTab.consumersHint')}
          icon={<Users className="size-4" />}
          flush
        >
          {consumersQuery.isPending && !consumersQuery.data ? (
            <div className="p-4">
              <PanelState status="loading" skeleton="rows" />
            </div>
          ) : consumersQuery.error && consumers.length === 0 ? (
            <div className="p-4">
              <PanelState
                status="error"
                error={consumersQuery.error}
                onRetry={() => void consumersQuery.refetch()}
              />
            </div>
          ) : (
            <DataTable
              data={consumers}
              columns={consumerColumns}
              getRowId={(r) => `${r.consumer}-${r.queue}`}
              onRowClick={(r) => onSelectConsumer(r.consumer)}
              rowTone={(r) => consumerStatusTone(r.status)}
              emptyMessage={t('mon.messaging.overviewTab.consumersEmpty')}
              maxHeight={400}
              virtual={consumers.length > 40}
            />
          )}
        </Panel>
      </div>

      {/* Active Alerts */}
      {alertItems.length > 0 && (
        <Panel title={t('mon.messaging.overviewTab.alertsTitle')}>
          <AlertList items={alertItems} />
        </Panel>
      )}

      {/* Unconsumed Queues Red Banner */}
      {unconsumed.length > 0 && (
        <StatusBanner
          tone="crit"
          className="mb-0"
          title={t('mon.messaging.overviewTab.unconsumedTitle', {
            count: unconsumed.length,
          })}
          description={t('mon.messaging.overviewTab.unconsumedDesc')}
          reasons={unconsumed.map((q) => ({
            id: q.name,
            text: t('mon.messaging.overviewTab.unconsumedItem', {
              queue: q.name,
              waiting: q.waiting,
            }),
          }))}
        />
      )}
    </div>
  );
};

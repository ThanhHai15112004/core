import React from 'react';
import { Database, Globe, Layers, Network, SlidersHorizontal } from 'lucide-react';
import { useLiveQuery } from '@core/data';
import { useFormat } from '@core/hooks/useFormat';
import { useLocale } from '@core/i18n/index';
import { cn } from '@core/lib/cn';
import { NO_VALUE } from '@core/lib/format';
import { TONE_CLASS, type Tone } from '@core/theme';
import {
  Badge,
  Button,
  Table,
  TableHeader,
  TableBody,
  TableRow,
  TableHead,
  TableCell,
} from '@core/ui/primitives';
import { Panel, PanelGrid, PanelState, RelativeTime } from '@core/ui/blocks';
import { HTTP_CLIENT_OPS_KEYS, httpClientOpsApi } from '../../services/http-client-ops.api';
import type { ResilienceLayersSummaryDto } from '../../types/http-client-ops.types';

export type ResilienceSettingsTabId = 'api' | 'db' | 'circuit-retry' | 'bulkhead-storm';

interface ResilienceLayersTabProps {
  fallbackResilience: ResilienceLayersSummaryDto | undefined;
  onEditLayer: (tab: ResilienceSettingsTabId) => void;
}

interface MetricRow {
  key: string;
  label: string;
  value: React.ReactNode;
  tone?: Tone;
}

function LayerDualColumn({
  policyTitle,
  metricsTitle,
  policyRows,
  metricRows,
}: {
  policyTitle: string;
  metricsTitle: string;
  policyRows: readonly MetricRow[];
  metricRows: readonly MetricRow[];
}) {
  const renderRows = (rows: readonly MetricRow[]) => (
    <dl className="divide-y divide-border/60 rounded-lg border border-border bg-panel-2/50">
      {rows.map((r) => (
        <div
          key={r.key}
          className="flex items-center justify-between gap-3 px-3 py-2 text-xs"
        >
          <dt className="truncate text-muted">{r.label}</dt>
          <dd
            className={cn(
              'shrink-0 font-mono font-semibold tabular-nums',
              r.tone && r.tone !== 'unknown' ? TONE_CLASS[r.tone].fg : 'text-fg',
            )}
          >
            {r.value}
          </dd>
        </div>
      ))}
    </dl>
  );

  return (
    <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
      <div className="flex flex-col gap-1.5">
        <div className="text-2xs font-semibold uppercase tracking-wide text-muted">
          {policyTitle}
        </div>
        {renderRows(policyRows)}
      </div>
      <div className="flex flex-col gap-1.5">
        <div className="text-2xs font-semibold uppercase tracking-wide text-muted">
          {metricsTitle}
        </div>
        {renderRows(metricRows)}
      </div>
    </div>
  );
}

export const ResilienceLayersTab: React.FC<ResilienceLayersTabProps> = ({
  fallbackResilience,
  onEditLayer,
}) => {
  const { t } = useLocale();
  const f = useFormat();

  const resilienceQuery = useLiveQuery(
    HTTP_CLIENT_OPS_KEYS.resilience,
    httpClientOpsApi.getResilience,
    { tier: 'live' },
  );

  const data = resilienceQuery.data ?? fallbackResilience;

  if (resilienceQuery.isPending && !data) {
    return <PanelState status="loading" skeleton="block" />;
  }

  if (resilienceQuery.isError && !data) {
    return (
      <PanelState
        status="error"
        error={resilienceQuery.error}
        onRetry={() => void resilienceQuery.refetch()}
      />
    );
  }

  if (!data) {
    return <PanelState status="empty" />;
  }

  const policyTitle = t('mon.resilience.layersTab.policyCol');
  const metricsTitle = t('mon.resilience.layersTab.metricsCol');
  const onOff = (enabled: boolean) => (
    <Badge tone={enabled ? 'ok' : 'unknown'} size="xs">
      {t(enabled ? 'mon.resilience.common.enabled' : 'mon.resilience.common.disabled')}
    </Badge>
  );

  return (
    <PanelGrid layout={2} className="mb-0">
      {/* 1. API Layer */}
      <Panel
        title={t('mon.resilience.layersTab.layers.api.title')}
        hint={t('mon.resilience.layersTab.layers.api.subtitle')}
        icon={<Globe className="size-4" />}
        actions={
          <Button size="xs" variant="secondary" onClick={() => onEditLayer('api')}>
            <SlidersHorizontal className="size-3" />
            <span>{t('mon.resilience.layersTab.editLayerBtn')}</span>
          </Button>
        }
      >
        <div className="flex flex-col gap-4">
          <LayerDualColumn
            policyTitle={policyTitle}
            metricsTitle={metricsTitle}
            policyRows={[
              {
                key: 'api-default',
                label: t('mon.resilience.layersTab.layers.api.defaultTimeoutMs'),
                value: f.duration(data.api.defaultTimeoutMs),
              },
              {
                key: 'api-conn',
                label: t('mon.resilience.layersTab.layers.api.connectionTimeoutMs'),
                value: f.duration(data.api.connectionTimeoutMs),
              },
              {
                key: 'api-keepalive',
                label: t('mon.resilience.layersTab.layers.api.keepAliveTimeoutMs'),
                value: f.duration(data.api.keepAliveTimeoutMs),
              },
            ]}
            metricRows={[
              {
                key: 'api-timeouts',
                label: t('mon.resilience.layersTab.layers.api.totalTimeouts'),
                value: f.number(data.api.totalTimeouts),
                tone: data.api.totalTimeouts > 0 ? 'crit' : 'ok',
              },
              {
                key: 'api-last',
                label: t('mon.resilience.layersTab.layers.api.lastTimeoutAt'),
                value: data.api.lastTimeoutAt ? (
                  <RelativeTime value={data.api.lastTimeoutAt} />
                ) : (
                  NO_VALUE
                ),
              },
            ]}
          />

          <div className="flex flex-col gap-1.5">
            <div className="text-2xs font-semibold uppercase tracking-wide text-muted">
              {t('mon.resilience.layersTab.layers.api.recentTimeoutsTitle')}
            </div>
            {data.api.recentTimeouts.length === 0 ? (
              <div className="rounded-lg border border-border bg-panel-2/40 px-3 py-2 text-xs text-muted">
                {t('mon.resilience.layersTab.layers.api.recentTimeoutsEmpty')}
              </div>
            ) : (
              <div className="overflow-hidden rounded-lg border border-border bg-panel-2/40">
                <Table className="w-full text-left text-xs">
                  <TableHeader className="border-b border-border bg-panel text-2xs uppercase tracking-wide text-muted">
                    <TableRow>
                      <TableHead className="px-3 py-1.5 font-semibold">
                        {t('mon.resilience.layersTab.layers.api.colRoute')}
                      </TableHead>
                      <TableHead className="px-3 py-1.5 text-right font-semibold">
                        {t('mon.resilience.layersTab.layers.api.colTimeout')}
                      </TableHead>
                      <TableHead className="px-3 py-1.5 text-right font-semibold">
                        {t('mon.resilience.layersTab.layers.api.colAt')}
                      </TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody className="divide-y divide-border/60">
                    {data.api.recentTimeouts.slice(0, 5).map((item, idx) => (
                      <TableRow key={`${item.route}-${item.at}-${idx}`}>
                        <TableCell className="max-w-52 truncate px-3 py-1.5 font-mono text-fg">
                          {`${item.method} ${item.route}`}
                        </TableCell>
                        <TableCell className="px-3 py-1.5 text-right font-mono tabular-nums text-warn-fg">
                          {f.duration(item.timeoutMs)}
                        </TableCell>
                        <TableCell className="px-3 py-1.5 text-right font-mono text-muted">
                          <RelativeTime value={item.at} />
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            )}
          </div>
        </div>
      </Panel>

      {/* 2. Database Layer */}
      <Panel
        title={t('mon.resilience.layersTab.layers.database.title')}
        hint={t('mon.resilience.layersTab.layers.database.subtitle')}
        icon={<Database className="size-4" />}
        actions={
          <Button size="xs" variant="secondary" onClick={() => onEditLayer('db')}>
            <SlidersHorizontal className="size-3" />
            <span>{t('mon.resilience.layersTab.editLayerBtn')}</span>
          </Button>
        }
      >
        <LayerDualColumn
          policyTitle={policyTitle}
          metricsTitle={metricsTitle}
          policyRows={[
            {
              key: 'db-connect',
              label: t('mon.resilience.layersTab.layers.database.connectTimeoutMs'),
              value: f.duration(data.database.connectTimeoutMs),
            },
            {
              key: 'db-query',
              label: t('mon.resilience.layersTab.layers.database.queryTimeoutMs'),
              value: f.duration(data.database.queryTimeoutMs),
            },
            {
              key: 'db-tx',
              label: t('mon.resilience.layersTab.layers.database.transactionTimeoutMs'),
              value: f.duration(data.database.transactionTimeoutMs),
            },
            {
              key: 'db-retry-max',
              label: t('mon.resilience.layersTab.layers.database.retryMax'),
              value: f.number(data.database.retryMax),
            },
            {
              key: 'db-backoff',
              label: t('mon.resilience.layersTab.layers.database.retryBackoff'),
              value: `${f.duration(data.database.retryBaseDelayMs)} → ${f.duration(data.database.retryMaxDelayMs)}`,
            },
            {
              key: 'db-jitter',
              label: t('mon.resilience.layersTab.layers.database.retryJitter'),
              value: onOff(data.database.retryJitter),
            },
          ]}
          metricRows={[
            {
              key: 'db-timeout-count',
              label: t('mon.resilience.layersTab.layers.database.timeoutCount'),
              value: f.number(data.database.timeoutCount),
              tone: data.database.timeoutCount > 0 ? 'warn' : 'ok',
            },
            {
              key: 'db-retry-count',
              label: t('mon.resilience.layersTab.layers.database.retryCount'),
              value: f.number(data.database.retryCount),
            },
            {
              key: 'db-recovered',
              label: t('mon.resilience.layersTab.layers.database.retryRecoveredCount'),
              value: f.number(data.database.retryRecoveredCount),
              tone: data.database.retryRecoveredCount > 0 ? 'ok' : undefined,
            },
            {
              key: 'db-exhausted',
              label: t('mon.resilience.layersTab.layers.database.retryExhaustedCount'),
              value: f.number(data.database.retryExhaustedCount),
              tone: data.database.retryExhaustedCount > 0 ? 'crit' : 'ok',
            },
          ]}
        />
      </Panel>

      {/* 3. Queue Layer */}
      <Panel
        title={t('mon.resilience.layersTab.layers.queue.title')}
        hint={t('mon.resilience.layersTab.layers.queue.subtitle')}
        icon={<Layers className="size-4" />}
      >
        <div className="flex flex-col gap-4">
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {[
              {
                key: 'q-broker',
                label: t('mon.resilience.layersTab.layers.queue.brokerTimeoutMs'),
                value: f.duration(data.queue.brokerTimeoutMs),
              },
              {
                key: 'q-exec',
                label: t('mon.resilience.layersTab.layers.queue.executionTimeoutMs'),
                value: f.duration(data.queue.defaultExecutionTimeoutMs),
              },
              {
                key: 'q-attempts',
                label: t('mon.resilience.layersTab.layers.queue.attemptsPolicy'),
                value: `${data.queue.maxAttempts} / ${data.queue.maxAttemptsCap}`,
              },
              {
                key: 'q-backoff',
                label: t('mon.resilience.layersTab.layers.queue.backoffPolicy'),
                value: `${data.queue.backoffType} (${f.duration(data.queue.backoffDelayMs)})`,
              },
              {
                key: 'q-jitter',
                label: t('mon.resilience.layersTab.layers.queue.backoffJitter'),
                value: String(data.queue.backoffJitter),
              },
              {
                key: 'q-storm',
                label: t('mon.resilience.layersTab.layers.queue.retryStormPerMin'),
                value: f.rate(data.queue.retryStormPerMin, 'min'),
              },
            ].map((row) => (
              <div
                key={row.key}
                className="flex items-center justify-between gap-2 rounded-lg border border-border bg-panel-2/50 px-3 py-2 text-xs"
              >
                <span className="truncate text-muted">{row.label}</span>
                <span className="shrink-0 font-mono font-semibold text-fg tabular-nums">
                  {row.value}
                </span>
              </div>
            ))}
          </div>

          <div className="flex flex-col gap-1.5">
            <div className="text-2xs font-semibold uppercase tracking-wide text-muted">
              {t('mon.resilience.layersTab.layers.queue.profilesTitle')}
            </div>
            <div className="overflow-x-auto rounded-lg border border-border bg-panel-2/40">
              <Table className="w-full text-left text-xs">
                <TableHeader className="border-b border-border bg-panel text-2xs uppercase tracking-wide text-muted">
                  <TableRow>
                    <TableHead className="px-3 py-1.5 font-semibold">
                      {t('mon.resilience.layersTab.layers.queue.colQueue')}
                    </TableHead>
                    <TableHead className="px-3 py-1.5 text-right font-semibold">
                      {t('mon.resilience.layersTab.layers.queue.colTimeout')}
                    </TableHead>
                    <TableHead className="px-3 py-1.5 text-right font-semibold">
                      {t('mon.resilience.layersTab.layers.queue.colAttempts')}
                    </TableHead>
                    <TableHead className="px-3 py-1.5 text-right font-semibold">
                      {t('mon.resilience.layersTab.layers.queue.colBackoff')}
                    </TableHead>
                    <TableHead className="px-3 py-1.5 text-right font-semibold">
                      {t('mon.resilience.layersTab.layers.queue.colConcurrency')}
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody className="divide-y divide-border/60 font-mono tabular-nums">
                  {data.queue.profiles.map((p) => (
                    <TableRow key={p.queue} className="hover:bg-panel/60">
                      <TableCell className="px-3 py-1.5 font-semibold text-fg">{p.queue}</TableCell>
                      <TableCell className="px-3 py-1.5 text-right text-fg-2">
                        {f.duration(p.defaultTimeoutMs)}
                      </TableCell>
                      <TableCell className="px-3 py-1.5 text-right text-fg-2">{p.defaultAttempts}</TableCell>
                      <TableCell className="px-3 py-1.5 text-right text-fg-2">
                        {`${p.defaultBackoff} · ${f.duration(p.defaultBackoffDelayMs)}`}
                      </TableCell>
                      <TableCell className="px-3 py-1.5 text-right font-semibold text-fg">
                        {p.defaultConcurrency}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          </div>
        </div>
      </Panel>

      {/* 4. Provider / Outbound HTTP Layer */}
      <Panel
        title={t('mon.resilience.layersTab.layers.provider.title')}
        hint={t('mon.resilience.layersTab.layers.provider.subtitle')}
        icon={<Network className="size-4" />}
        actions={
          <Button size="xs" variant="secondary" onClick={() => onEditLayer('circuit-retry')}>
            <SlidersHorizontal className="size-3" />
            <span>{t('mon.resilience.layersTab.editLayerBtn')}</span>
          </Button>
        }
      >
        <LayerDualColumn
          policyTitle={policyTitle}
          metricsTitle={metricsTitle}
          policyRows={[
            {
              key: 'p-timeout',
              label: t('mon.resilience.layersTab.layers.provider.defaultTimeoutMs'),
              value: f.duration(data.provider.defaultTimeoutMs),
            },
            {
              key: 'p-retries',
              label: t('mon.resilience.layersTab.layers.provider.retryPolicy'),
              value: `${data.provider.maxRetries} / ${data.provider.maxRetriesCap}`,
            },
            {
              key: 'p-backoff',
              label: t('mon.resilience.layersTab.layers.provider.backoffPolicy'),
              value: `${f.duration(data.provider.baseDelayMs)} → ${f.duration(data.provider.maxDelayMs)} · ${t(data.provider.jitter ? 'mon.resilience.common.enabled' : 'mon.resilience.common.disabled')}`,
            },
            {
              key: 'p-cb',
              label: t('mon.resilience.layersTab.layers.provider.circuitBreaker'),
              value: onOff(data.provider.circuitBreakerEnabled),
            },
            {
              key: 'p-bulkhead',
              label: t('mon.resilience.layersTab.layers.provider.bulkhead'),
              value: data.provider.concurrencyEnabled
                ? `${data.provider.maxConcurrent} / ${data.provider.maxQueue}`
                : onOff(false),
            },
            {
              key: 'p-storm',
              label: t('mon.resilience.layersTab.layers.provider.retryStormThreshold'),
              value: `${data.provider.retryStormPerMin}/m · ${data.provider.retryStormRatioPercent}%`,
            },
            {
              key: 'p-shedding',
              label: t('mon.resilience.layersTab.layers.provider.retryStormShedding'),
              value: onOff(data.provider.retryStormSheddingEnabled),
            },
          ]}
          metricRows={[
            {
              key: 'm-total',
              label: t('mon.resilience.layersTab.layers.provider.totalRequests'),
              value: f.compact(data.provider.totalRequests),
            },
            {
              key: 'm-retry',
              label: t('mon.resilience.layersTab.layers.provider.retryCount'),
              value: f.compact(data.provider.retryCount),
            },
            {
              key: 'm-timeout',
              label: t('mon.resilience.layersTab.layers.provider.timeoutCount'),
              value: f.compact(data.provider.timeoutCount),
              tone: data.provider.timeoutCount > 0 ? 'warn' : 'ok',
            },
            {
              key: 'm-cb-rej',
              label: t('mon.resilience.layersTab.layers.provider.circuitRejectedCount'),
              value: f.compact(data.provider.circuitRejectedCount),
              tone: data.provider.circuitRejectedCount > 0 ? 'crit' : 'ok',
            },
            {
              key: 'm-bh-rej',
              label: t('mon.resilience.layersTab.layers.provider.concurrencyRejectedCount'),
              value: f.compact(data.provider.concurrencyRejectedCount),
              tone: data.provider.concurrencyRejectedCount > 0 ? 'warn' : 'ok',
            },
            {
              key: 'm-shedded',
              label: t('mon.resilience.layersTab.layers.provider.retryStormSheddedCount'),
              value: f.compact(data.provider.retryStormSheddedCount),
              tone: data.provider.retryStormSheddedCount > 0 ? 'warn' : 'ok',
            },
            {
              key: 'm-storms',
              label: t('mon.resilience.layersTab.layers.provider.activeRetryStorms'),
              value: f.number(data.provider.activeRetryStorms),
              tone: data.provider.activeRetryStorms > 0 ? 'crit' : 'ok',
            },
          ]}
        />
      </Panel>
    </PanelGrid>
  );
};

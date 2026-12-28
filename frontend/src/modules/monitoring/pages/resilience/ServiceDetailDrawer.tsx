import React, { useMemo } from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';
import { useFormat } from '@core/hooks/useFormat';
import { useLocale } from '@core/i18n/index';
import { NO_VALUE } from '@core/lib/format';
import { Badge, Button, Hint } from '@core/ui/primitives';
import {
  DetailSection,
  DetailSheet,
  KeyValueGrid,
  MaskedValue,
  RelativeTime,
  UsageBar,
} from '@core/ui/blocks';
import type {
  HttpClientOpsConfigDto,
  HttpClientServiceOverviewDto,
} from '../../types/http-client-ops.types';
import {
  bulkheadUsagePercent,
  circuitStateTone,
  isMaskedHeaderValue,
  retryStormTone,
} from './resilience-format';

interface ServiceDetailDrawerProps {
  service: HttpClientServiceOverviewDto | null;
  config: HttpClientOpsConfigDto | undefined;
  opsResetEnabled: boolean;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onRequestReset: (serviceName: string) => void;
}

export const ServiceDetailDrawer: React.FC<ServiceDetailDrawerProps> = ({
  service,
  config,
  opsResetEnabled,
  open,
  onOpenChange,
  onRequestReset,
}) => {
  const { t } = useLocale();
  const f = useFormat();

  const configuredInfo = useMemo(() => {
    if (!service || !config) return undefined;
    return config.configuredServices.find((c) => c.name === service.service);
  }, [service, config]);

  if (!service) {
    return (
      <DetailSheet open={open} onOpenChange={onOpenChange} title={NO_VALUE} width="lg">
        {null}
      </DetailSheet>
    );
  }

  const { circuit, concurrency, retryStorm, metrics, policy } = service;
  const cbTone = circuitStateTone(circuit.state);
  const stormTone = retryStormTone(retryStorm);
  const bulkheadPct = bulkheadUsagePercent(concurrency);
  const headersObj = configuredInfo?.defaultHeaders ?? policy.defaultHeaders ?? {};
  const headerEntries = Object.entries(headersObj);
  const canReset = opsResetEnabled && circuit.state !== 'CLOSED';

  const resetBtn = (
    <Button
      size="xs"
      variant={circuit.state === 'OPEN' ? 'destructive' : 'secondary'}
      disabled={!canReset}
      onClick={() => onRequestReset(service.service)}
    >
      <RotateCcw className="size-3.5" />
      <span>{t('mon.resilience.serviceDrawer.resetCircuitBtn')}</span>
    </Button>
  );

  const resetHint = !opsResetEnabled
    ? t('mon.resilience.header.resetLockedHint')
    : circuit.state === 'CLOSED'
      ? t('mon.resilience.header.noOpenCircuitsHint')
      : undefined;

  return (
    <DetailSheet
      open={open}
      onOpenChange={onOpenChange}
      width="lg"
      title={service.service}
      subtitle={configuredInfo?.baseUrl ?? policy.baseUrl ?? NO_VALUE}
      status={{
        tone: cbTone,
        label: t(`mon.resilience.circuitState.${circuit.state}`),
      }}
      actions={
        <div className="flex flex-wrap items-center gap-2">
          <Badge tone={service.configured ? 'info' : 'unknown'} size="xs">
            {t(
              service.configured
                ? 'mon.resilience.common.envConfigured'
                : 'mon.resilience.common.adHocService',
            )}
          </Badge>
          {retryStorm.active && (
            <Badge tone={stormTone} size="xs">
              {t(`mon.resilience.stormSeverity.${retryStorm.severity ?? 'warning'}`)}
            </Badge>
          )}
          {resetHint ? (
            <Hint content={resetHint}>
              <span className="inline-flex">{resetBtn}</span>
            </Hint>
          ) : (
            resetBtn
          )}
        </div>
      }
    >
      <div className="flex flex-col gap-5">
        {/* 1. Circuit Breaker */}
        <DetailSection title={t('mon.resilience.serviceDrawer.sections.circuit')}>
          <KeyValueGrid
            columns={2}
            items={[
              {
                label: t('mon.resilience.serviceDrawer.fields.state'),
                value: (
                  <Badge tone={cbTone} size="xs">
                    {t(`mon.resilience.circuitState.${circuit.state}`)}
                  </Badge>
                ),
              },
              {
                label: t('mon.resilience.serviceDrawer.fields.failuresInWindow'),
                value: `${circuit.failuresInWindow} / ${circuit.failureThreshold}`,
                mono: true,
              },
              {
                label: t('mon.resilience.serviceDrawer.fields.consecutiveFailures'),
                value: f.number(circuit.consecutiveFailures),
                mono: true,
              },
              {
                label: t('mon.resilience.serviceDrawer.fields.totalTrips'),
                value: f.number(circuit.totalTrips),
                mono: true,
              },
              {
                label: t('mon.resilience.serviceDrawer.fields.openedAt'),
                value: circuit.openedAt ? <RelativeTime value={circuit.openedAt} /> : NO_VALUE,
                mono: true,
              },
              {
                label: t('mon.resilience.serviceDrawer.fields.nextAttemptAt'),
                value: circuit.nextAttemptAt ? (
                  <RelativeTime value={circuit.nextAttemptAt} />
                ) : (
                  NO_VALUE
                ),
                mono: true,
              },
              {
                label: t('mon.resilience.serviceDrawer.fields.halfOpenProbes'),
                value: `${circuit.halfOpenInFlight} in-flight · ${circuit.halfOpenSuccesses}/${circuit.halfOpenSuccessThreshold} ok`,
                mono: true,
              },
            ]}
          />
          {circuit.lastFailureReason && (
            <div className="mt-3 flex items-start gap-2 rounded-lg border border-crit-border/60 bg-crit-bg/50 px-3 py-2 text-xs text-crit-fg">
              <AlertTriangle className="mt-0.5 size-3.5 shrink-0" />
              <div className="min-w-0 flex-1">
                <div className="font-semibold">
                  {t('mon.resilience.serviceDrawer.fields.lastFailureReason')}
                </div>
                <div className="mt-0.5 break-words font-mono text-fg-2">
                  {circuit.lastFailureReason}
                </div>
              </div>
            </div>
          )}
        </DetailSection>

        {/* 2. Bulkhead & Retry Storm */}
        <DetailSection title={t('mon.resilience.serviceDrawer.sections.bulkheadStorm')}>
          {concurrency.enabled && (
            <div className="mb-3 rounded-lg border border-border bg-panel-2/50 p-3">
              <UsageBar
                label={`${concurrency.inFlight} / ${concurrency.maxConcurrent}`}
                percent={bulkheadPct}
                thresholds={{ warn: 75, crit: 90 }}
              />
            </div>
          )}
          <KeyValueGrid
            columns={2}
            items={[
              {
                label: t('mon.resilience.serviceDrawer.fields.inFlight'),
                value: concurrency.enabled
                  ? `${concurrency.inFlight} / ${concurrency.maxConcurrent}`
                  : t('mon.resilience.common.disabled'),
                mono: true,
              },
              {
                label: t('mon.resilience.serviceDrawer.fields.queued'),
                value: `${concurrency.queued} / ${concurrency.maxQueue}`,
                mono: true,
              },
              {
                label: t('mon.resilience.serviceDrawer.fields.peakInFlight'),
                value: f.number(concurrency.peakInFlight),
                mono: true,
              },
              {
                label: t('mon.resilience.serviceDrawer.fields.bulkheadRejected'),
                value: f.number(concurrency.totalRejected),
                mono: true,
              },
              {
                label: t('mon.resilience.serviceDrawer.fields.retriesPerMin'),
                value: `${retryStorm.retriesInLastMin} / ${retryStorm.retriesPerMinThreshold}`,
                mono: true,
              },
              {
                label: t('mon.resilience.serviceDrawer.fields.retryRatio'),
                value: `${f.percent(retryStorm.retryRatioPercent)} / ${f.percent(retryStorm.retryRatioThresholdPercent)}`,
                mono: true,
              },
              {
                label: t('mon.resilience.serviceDrawer.fields.sheddingActive'),
                value: (
                  <Badge tone={retryStorm.sheddingActive ? 'warn' : 'unknown'} size="xs">
                    {t(
                      retryStorm.sheddingActive
                        ? 'mon.resilience.common.sheddingActiveTag'
                        : 'mon.resilience.common.no',
                    )}
                  </Badge>
                ),
              },
              {
                label: t('mon.resilience.serviceDrawer.fields.sheddedRetries'),
                value: f.number(retryStorm.sheddedRetriesCount),
                mono: true,
              },
              ...(retryStorm.detectedAt
                ? [
                    {
                      label: t('mon.resilience.serviceDrawer.fields.stormDetectedAt'),
                      value: <RelativeTime value={retryStorm.detectedAt} />,
                      mono: true,
                    },
                  ]
                : []),
              ...(retryStorm.reason
                ? [
                    {
                      label: t('mon.resilience.serviceDrawer.fields.stormReason'),
                      value: retryStorm.reason,
                      mono: true,
                    },
                  ]
                : []),
            ]}
          />
        </DetailSection>

        {/* 3. Runtime Metrics */}
        <DetailSection title={t('mon.resilience.serviceDrawer.sections.metrics')}>
          <KeyValueGrid
            columns={2}
            items={[
              {
                label: t('mon.resilience.serviceDrawer.fields.totalRequests'),
                value: f.compact(metrics.totalRequests),
                mono: true,
              },
              {
                label: t('mon.resilience.serviceDrawer.fields.successFailed'),
                value: `${f.compact(metrics.successRequests)} / ${f.compact(metrics.failedRequests)}`,
                mono: true,
              },
              {
                label: t('mon.resilience.serviceDrawer.fields.errorRate'),
                value: f.percent(metrics.errorRatePercent),
                mono: true,
              },
              {
                label: t('mon.resilience.serviceDrawer.fields.latencyAvgP95'),
                value: `${f.duration(metrics.avgDurationMs)} / ${f.duration(metrics.p95DurationMs)}`,
                mono: true,
              },
              {
                label: t('mon.resilience.serviceDrawer.fields.retryTimeoutCount'),
                value: `${f.compact(metrics.retryCount)} / ${f.compact(metrics.timeoutCount)}`,
                mono: true,
              },
              {
                label: t('mon.resilience.serviceDrawer.fields.rejectedSummary'),
                value: `${metrics.circuitRejectedCount} / ${metrics.concurrencyRejectedCount} / ${metrics.retryStormSheddedCount}`,
                mono: true,
              },
              {
                label: t('mon.resilience.serviceDrawer.fields.lastStatus'),
                value: metrics.lastStatus !== null ? String(metrics.lastStatus) : NO_VALUE,
                mono: true,
              },
              {
                label: t('mon.resilience.serviceDrawer.fields.lastRequestAt'),
                value: metrics.lastRequestAt ? (
                  <RelativeTime value={metrics.lastRequestAt} />
                ) : (
                  NO_VALUE
                ),
                mono: true,
              },
              ...(metrics.lastError
                ? [
                    {
                      label: t('mon.resilience.serviceDrawer.fields.lastError'),
                      value: metrics.lastError,
                      mono: true,
                    },
                  ]
                : []),
            ]}
          />
        </DetailSection>

        {/* 4. Effective Policy & Headers */}
        <DetailSection title={t('mon.resilience.serviceDrawer.sections.policy')}>
          <KeyValueGrid
            columns={2}
            items={[
              {
                label: t('mon.resilience.serviceDrawer.fields.timeoutMs'),
                value: f.duration(policy.timeoutMs),
                mono: true,
              },
              {
                label: t('mon.resilience.serviceDrawer.fields.retryPolicy'),
                value: `${policy.retry.maxRetries}/${policy.retry.maxRetriesCap ?? policy.retry.maxRetries} · ${f.duration(policy.retry.baseDelayMs)}→${f.duration(policy.retry.maxDelayMs)}`,
                mono: true,
              },
              {
                label: t('mon.resilience.serviceDrawer.fields.retryFlags'),
                value: `${policy.retry.jitter ? 'Jitter' : 'No-Jitter'} · ${policy.retry.respectRetryAfter ? 'Retry-After' : 'Ignore-RA'} · ${policy.retry.retryNonIdempotent ? 'Non-Idemp' : 'Idemp-Only'}`,
                mono: true,
              },
              {
                label: t('mon.resilience.serviceDrawer.fields.cbPolicy'),
                value: policy.circuitBreaker.enabled
                  ? `${policy.circuitBreaker.failureThreshold} / ${f.duration(policy.circuitBreaker.failureWindowMs)} · ${f.duration(policy.circuitBreaker.resetTimeoutMs)}`
                  : t('mon.resilience.common.disabled'),
                mono: true,
              },
              {
                label: t('mon.resilience.serviceDrawer.fields.concurrencyPolicy'),
                value: policy.concurrency.enabled
                  ? `${policy.concurrency.maxConcurrent} / q=${policy.concurrency.maxQueue} / ${f.duration(policy.concurrency.queueTimeoutMs)}`
                  : t('mon.resilience.common.disabled'),
                mono: true,
              },
              {
                label: t('mon.resilience.serviceDrawer.fields.retryableCodes'),
                value: policy.retry.retryableStatusCodes.join(', '),
                mono: true,
              },
            ]}
          />

          <div className="mt-4">
            <div className="mb-1.5 text-2xs font-semibold uppercase tracking-wide text-muted">
              {t('mon.resilience.serviceDrawer.fields.defaultHeaders')}
            </div>
            {headerEntries.length === 0 ? (
              <div className="rounded-lg border border-border bg-panel-2/40 px-3 py-2 text-xs text-muted">
                {t('mon.resilience.serviceDrawer.fields.noHeaders')}
              </div>
            ) : (
              <div className="divide-y divide-border/60 overflow-hidden rounded-lg border border-border bg-panel-2/40">
                {headerEntries.map(([k, v]) => (
                  <div
                    key={k}
                    className="flex items-center justify-between gap-3 px-3 py-2 text-xs"
                  >
                    <span className="font-mono font-medium text-fg">{k}</span>
                    <span className="max-w-60 truncate font-mono text-fg-2">
                      {isMaskedHeaderValue(v) ? <MaskedValue /> : v}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </DetailSection>
      </div>
    </DetailSheet>
  );
};

import React, { useMemo } from 'react';
import { Plug, Terminal } from 'lucide-react';
import { useLocale } from '@core/i18n/index';
import { NO_VALUE } from '@core/lib/format';
import { toneOf } from '@core/theme';
import { Badge } from '@core/ui/primitives';
import { CopyButton, Panel, StatusDot } from '@core/ui/blocks';
import { frontendConfig } from '../../../../config/index';
import type {
  DetailedHealthCheckResult,
  ProviderChannelHealthSummary,
} from '../../types/health.types';

export interface ProbeEndpointSnapshot {
  path: string;
  descKey: string;
  httpStatus?: number;
  latencyMs?: number;
}

interface HealthSidePanelsProps {
  details?: DetailedHealthCheckResult;
  probeSnapshots: ProbeEndpointSnapshot[];
}

export const HealthSidePanels: React.FC<HealthSidePanelsProps> = ({
  details,
  probeSnapshots,
}) => {
  const { t } = useLocale();
  const baseUrl = useMemo(() => frontendConfig.apiBaseUrl.replace(/\/+$/, ''), []);

  const providerChannels = useMemo<Array<{ key: string; label: string; channel: ProviderChannelHealthSummary }>>(() => {
    if (!details) return [];
    const { providers } = details.dependencies;
    const seen = new Set<string>();
    const list: Array<{ key: string; label: string; channel: ProviderChannelHealthSummary }> = [];

    const add = (key: string, label: string, channel: ProviderChannelHealthSummary | undefined) => {
      if (!channel || seen.has(key)) return;
      seen.add(key);
      list.push({ key, label, channel });
    };

    add('email', t('mon.health.providers.email'), providers.email);
    add('sms', t('mon.health.providers.sms'), providers.sms);

    for (const [typeKey, ch] of Object.entries(providers.byType ?? {})) {
      if (!seen.has(typeKey) && (ch.total > 0 || ch.configured)) {
        add(typeKey, typeKey.toUpperCase(), ch);
      }
    }
    return list;
  }, [details, t]);

  const hidePublicDetails = details?.settings.hidePublicDetails;

  return (
    <div className="flex flex-col gap-4 xl:col-span-4">
      {/* 1. External Providers */}
      {details && (
        <Panel
          title={t('mon.health.providers.title')}
          icon={<Plug className="size-4" />}
          hint={t('mon.health.providers.hint')}
          actions={
            <div className="flex flex-wrap items-center gap-1.5">
              <Badge
                tone={details.settings.providersActiveProbeEnabled ? 'info' : 'unknown'}
                size="xs"
              >
                {t(
                  details.settings.providersActiveProbeEnabled
                    ? 'mon.health.providers.activeProbeOn'
                    : 'mon.health.providers.activeProbeOff',
                )}
              </Badge>
              <Badge tone={toneOf(details.dependencies.providers.status)} size="xs">
                {t(`mon.health.status.${details.dependencies.providers.status}`)}
              </Badge>
            </div>
          }
        >
          <div className="flex flex-col gap-2.5">
            {providerChannels.map(({ key, label, channel }) => {
              const chTone = channel.configured ? toneOf(channel.status) : 'unknown';
              const primaryEntry =
                channel.providers.find(
                  (p) => p.isPrimary || p.providerCode === channel.resolvedProviderCode,
                ) ?? channel.providers[0];

              return (
                <div
                  key={key}
                  className="flex flex-col gap-2 rounded-xl border border-border bg-panel-2/60 p-3 shadow-sm"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex min-w-0 items-center gap-2">
                      <StatusDot tone={chTone} size="sm" />
                      <span className="truncate text-xs font-semibold text-fg">{label}</span>
                    </div>
                    <div className="flex shrink-0 items-center gap-1.5">
                      {channel.configured ? (
                        <Badge tone={channel.fallbackAvailable ? 'ok' : 'unknown'} size="xs">
                          {t(
                            channel.fallbackAvailable
                              ? 'mon.health.providers.fallbackReady'
                              : 'mon.health.providers.noFallback',
                          )}
                        </Badge>
                      ) : (
                        <Badge tone="unknown" size="xs">
                          {t('mon.health.providers.notConfigured')}
                        </Badge>
                      )}
                    </div>
                  </div>

                  {channel.configured && (
                    <div className="flex flex-wrap items-center justify-between gap-2 text-2xs">
                      <span className="flex min-w-0 items-center gap-1.5 text-muted">
                        <span>{t('mon.health.providers.primary')}</span>
                        <code className="truncate rounded bg-panel-3 px-1.5 py-0.5 font-mono text-fg-2">
                          {channel.resolvedProviderCode ?? primaryEntry?.providerCode ?? NO_VALUE}
                        </code>
                      </span>
                      <div className="flex shrink-0 items-center gap-2 tabular-nums">
                        <span className="text-muted">
                          {t('mon.health.providers.healthyRatio', {
                            healthy: channel.healthyCount,
                            total: channel.total,
                          })}
                        </span>
                        {primaryEntry?.errorCode ? (
                          <span className="font-mono text-crit-fg">{primaryEntry.errorCode}</span>
                        ) : primaryEntry?.latencyMs !== null && primaryEntry?.latencyMs !== undefined ? (
                          <span className="font-mono text-fg-2">{`${Math.round(primaryEntry.latencyMs)} ms`}</span>
                        ) : null}
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </Panel>
      )}

      {/* 2. K8s & Load Balancer Probes */}
      <Panel
        title={t('mon.health.probes.title')}
        icon={<Terminal className="size-4" />}
        hint={t('mon.health.probes.hint')}
        actions={
          hidePublicDetails !== undefined ? (
            <Badge tone={hidePublicDetails ? 'ok' : 'warn'} size="xs">
              {t(
                hidePublicDetails
                  ? 'mon.health.probes.hideDetailsOn'
                  : 'mon.health.probes.hideDetailsOff',
              )}
            </Badge>
          ) : (
            <Badge tone="unknown" size="xs">
              {t('mon.health.common.readOnly')}
            </Badge>
          )
        }
      >
        <div className="flex flex-col gap-2">
          {probeSnapshots.map((probe) => {
            const isOk = probe.httpStatus !== undefined && probe.httpStatus < 400;
            return (
              <div
                key={probe.path}
                className="flex items-center justify-between gap-2 rounded-xl border border-border bg-panel-2/60 px-3 py-2.5"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <code className="truncate font-mono text-xs font-semibold text-fg">
                      {probe.path}
                    </code>
                    {probe.httpStatus !== undefined && (
                      <Badge
                        tone={isOk ? 'ok' : 'crit'}
                        size="xs"
                        className="font-mono tabular-nums"
                      >
                        {probe.httpStatus}
                      </Badge>
                    )}
                    {probe.latencyMs !== undefined && (
                      <span className="font-mono text-2xs tabular-nums text-muted">
                        {`${probe.latencyMs} ms`}
                      </span>
                    )}
                  </div>
                  <div className="mt-0.5 truncate text-2xs text-muted">{t(probe.descKey)}</div>
                </div>
                <CopyButton
                  value={`${baseUrl}${probe.path}`}
                  label={t('mon.health.probes.copyUrl')}
                />
              </div>
            );
          })}
        </div>

        {hidePublicDetails !== undefined && (
          <p className="mt-3 rounded-lg bg-panel-2 px-3 py-2 text-2xs leading-relaxed text-muted">
            {t(
              hidePublicDetails
                ? 'mon.health.probes.hideDetailsNoteOn'
                : 'mon.health.probes.hideDetailsNoteOff',
            )}
          </p>
        )}
      </Panel>
    </div>
  );
};

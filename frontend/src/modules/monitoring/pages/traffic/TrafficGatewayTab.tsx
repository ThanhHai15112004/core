import React, { useMemo } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Network,
  ShieldAlert,
  ShieldCheck,
  SlidersHorizontal,
} from 'lucide-react';
import { useLocale } from '@core/i18n/index';
import { cn } from '@core/lib/cn';
import { formatBytes, formatDuration, NO_VALUE } from '@core/lib/format';
import { type Tone } from '@core/theme';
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
  DataTable,
  KeyValueGrid,
  Panel,
  PanelState,
  StatusDot,
  type ColumnDef,
} from '@core/ui/blocks';
import type {
  GatewayConsistencyCheckDto,
  GatewayServiceDomainDto,
  TrafficGatewayConfigDto,
  TrafficSettingsDto,
} from '../../types/traffic.types';

function checkTone(status: GatewayConsistencyCheckDto['status']): Tone {
  if (status === 'fail') return 'crit';
  if (status === 'warn') return 'warn';
  return 'ok';
}

const CHECK_PRIORITY: Record<GatewayConsistencyCheckDto['status'], number> = {
  fail: 0,
  warn: 1,
  pass: 2,
};

interface ComparisonEntry {
  id: string;
  label: string;
  edge: string;
  backend: string;
  tone: Tone;
}

interface TrafficGatewayTabProps {
  gateway: TrafficGatewayConfigDto | undefined;
  loading: boolean;
  error: unknown;
  onRetry: () => void;
  trafficSettings: TrafficSettingsDto | undefined;
}

export const TrafficGatewayTab: React.FC<TrafficGatewayTabProps> = ({
  gateway,
  loading,
  error,
  onRetry,
  trafficSettings,
}) => {
  const { t } = useLocale();

  const domainColumns = useMemo<ColumnDef<GatewayServiceDomainDto>[]>(
    () => [
      {
        id: 'domain',
        header: t('mon.traffic.gatewayTab.colDomain'),
        accessorKey: 'domain',
        meta: { mono: true, width: '120px' },
        cell: ({ row }) => (
          <span className="font-semibold text-fg">{row.original.domain}</span>
        ),
      },
      {
        id: 'serviceName',
        header: t('mon.traffic.gatewayTab.colService'),
        accessorKey: 'serviceName',
        meta: { mono: true, width: '150px' },
      },
      {
        id: 'upstreamDefault',
        header: t('mon.traffic.gatewayTab.colUpstream'),
        accessorKey: 'upstreamDefault',
        meta: { mono: true, truncate: true },
      },
      {
        id: 'prefixes',
        header: t('mon.traffic.gatewayTab.colPrefixes'),
        accessorFn: (row) => row.prefixes.join(', '),
        cell: ({ row }) => (
          <div className="flex flex-wrap gap-1">
            {row.original.prefixes.map((p) => (
              <Badge key={p} size="xs" className="font-mono">
                {p}
              </Badge>
            ))}
          </div>
        ),
      },
      {
        id: 'stripPrefix',
        header: t('mon.traffic.gatewayTab.colStripPrefix'),
        accessorKey: 'stripPrefix',
        meta: { width: '100px' },
        cell: ({ row }) => (
          <Badge tone={row.original.stripPrefix ? 'info' : undefined} size="xs">
            {t(row.original.stripPrefix ? 'mon.traffic.gatewayTab.yes' : 'mon.traffic.gatewayTab.no')}
          </Badge>
        ),
      },
      {
        id: 'stability',
        header: t('mon.traffic.gatewayTab.colStability'),
        accessorKey: 'stability',
        meta: { mono: true, width: '104px' },
      },
    ],
    [t],
  );

  const sortedChecks = useMemo(() => {
    if (!gateway) return [];
    return [...gateway.checks].sort(
      (a, b) => CHECK_PRIORITY[a.status] - CHECK_PRIORITY[b.status],
    );
  }, [gateway]);

  const comparisonRows: ComparisonEntry[] = useMemo(() => {
    if (!gateway) return [];
    const { timeouts, bodyLimits, rateLimit } = gateway;
    const rlRule = rateLimit.backendDefaultRule;
    return [
      {
        id: 'connect',
        label: t('mon.traffic.gatewayTab.cmpTimeoutConnect'),
        edge: formatDuration(timeouts.lbConnectTimeoutMs),
        backend: formatDuration(timeouts.apiConnectionTimeoutMs),
        tone:
          timeouts.lbConnectTimeoutMs < timeouts.apiConnectionTimeoutMs ? 'warn' : 'ok',
      },
      {
        id: 'read',
        label: t('mon.traffic.gatewayTab.cmpTimeoutRead'),
        edge: formatDuration(timeouts.lbReadTimeoutMs),
        backend: formatDuration(timeouts.apiRequestTimeoutMs),
        tone:
          timeouts.lbReadTimeoutMs <= timeouts.apiRequestTimeoutMs ? 'crit' : 'ok',
      },
      {
        id: 'send',
        label: t('mon.traffic.gatewayTab.cmpTimeoutSend'),
        edge: formatDuration(timeouts.lbSendTimeoutMs),
        backend: formatDuration(timeouts.apiHeadersTimeoutMs),
        tone:
          timeouts.lbSendTimeoutMs < timeouts.apiHeadersTimeoutMs ? 'warn' : 'ok',
      },
      {
        id: 'keepAlive',
        label: t('mon.traffic.gatewayTab.cmpTimeoutKeepAlive'),
        edge: formatDuration(timeouts.lbKeepAliveTimeoutMs),
        backend: formatDuration(timeouts.apiKeepAliveTimeoutMs),
        tone:
          timeouts.lbKeepAliveTimeoutMs < timeouts.apiKeepAliveTimeoutMs ? 'warn' : 'ok',
      },
      {
        id: 'maxBody',
        label: t('mon.traffic.gatewayTab.cmpBodyMax'),
        edge: formatBytes(bodyLimits.gatewayMaxBodySizeBytes),
        backend: formatBytes(bodyLimits.apiMaxBodySizeBytes),
        tone:
          bodyLimits.gatewayMaxBodySizeBytes !== bodyLimits.apiMaxBodySizeBytes
            ? 'warn'
            : 'ok',
      },
      {
        id: 'jsonBody',
        label: t('mon.traffic.gatewayTab.cmpBodyJson'),
        edge: NO_VALUE,
        backend: `${formatBytes(bodyLimits.apiJsonBodyLimitBytes)} · param ${bodyLimits.maxParamLength}`,
        tone: 'info',
      },
      {
        id: 'rlMode',
        label: t('mon.traffic.gatewayTab.cmpRateLayer'),
        edge: rateLimit.layerMode,
        backend: `${rateLimit.gatewaySourceHeader}=${rateLimit.gatewaySourceValue}`,
        tone: 'info',
      },
      {
        id: 'rlEdge',
        label: t('mon.traffic.gatewayTab.cmpRateEdge'),
        edge: `${rateLimit.gatewayEdgeRps} RPS (burst ${rateLimit.gatewayEdgeBurst})`,
        backend: rlRule
          ? `${rlRule.maxRequestsPerIp} IP / ${rlRule.maxRequestsPerUser} user / ${rlRule.windowSeconds}s`
          : NO_VALUE,
        tone: 'info',
      },
      {
        id: 'rlDist',
        label: t('mon.traffic.gatewayTab.cmpRateDistributed'),
        edge: t(
          rateLimit.skipBackendIpWhenEdgeApplied
            ? 'mon.traffic.gatewayTab.yes'
            : 'mon.traffic.gatewayTab.no',
        ),
        backend: t(
          rateLimit.distributedStoreReady
            ? 'mon.traffic.gatewayTab.yes'
            : 'mon.traffic.gatewayTab.no',
        ),
        tone: rateLimit.distributedStoreReady ? 'ok' : 'warn',
      },
    ];
  }, [gateway, t]);

  if (loading && !gateway) {
    return (
      <Panel title={t('mon.traffic.tabs.gateway')} icon={<Network className="size-4" />}>
        <PanelState status="loading" skeleton="block" />
      </Panel>
    );
  }

  if (error && !gateway) {
    return (
      <Panel title={t('mon.traffic.tabs.gateway')} icon={<Network className="size-4" />}>
        <PanelState status="error" error={error} onRetry={onRetry} />
      </Panel>
    );
  }

  if (!gateway) return null;

  const overallTone: Tone =
    gateway.status === 'fail' ? 'crit' : gateway.status === 'warn' ? 'warn' : 'ok';
  const passCount = gateway.checks.filter((c) => c.status === 'pass').length;
  const warnCount = gateway.checks.filter((c) => c.status === 'warn').length;
  const failCount = gateway.checks.filter((c) => c.status === 'fail').length;
  const allPass = failCount === 0 && warnCount === 0;

  return (
    <div className="flex flex-col gap-4">
      {/* Top Status Strip */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border bg-panel px-4 py-2.5 shadow-sm">
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <Badge tone={overallTone} size="xs">
            <StatusDot tone={overallTone} size="xs" />
            <span>
              {t(
                gateway.status === 'fail'
                  ? 'mon.traffic.gatewayTab.overallFail'
                  : gateway.status === 'warn'
                    ? 'mon.traffic.gatewayTab.overallWarn'
                    : 'mon.traffic.gatewayTab.overallOk',
              )}
            </span>
          </Badge>

          <Badge size="xs" className="font-mono">
            {t('mon.traffic.gatewayTab.vendorLabel', { vendor: gateway.gateway.vendor })}
          </Badge>

          <Badge tone={gateway.gateway.sharedSecretConfigured ? 'ok' : 'warn'} size="xs">
            {t(
              gateway.gateway.sharedSecretConfigured
                ? 'mon.traffic.gatewayTab.secretReady'
                : 'mon.traffic.gatewayTab.secretMissing',
            )}
          </Badge>

          <Badge tone={gateway.gateway.strictConsistencyCheck ? 'info' : undefined} size="xs">
            {t(
              gateway.gateway.strictConsistencyCheck
                ? 'mon.traffic.gatewayTab.strictOn'
                : 'mon.traffic.gatewayTab.strictOff',
            )}
          </Badge>
        </div>

        <Badge size="xs">{t('mon.traffic.common.readOnlyEnv')}</Badge>
      </div>

      {/* Collisions Alert Banner */}
      {gateway.serviceRouting.collisions.length > 0 && (
        <div className="rounded-xl border border-crit-border/60 border-l-[3px] border-l-crit bg-crit-bg/60 p-3.5 shadow-sm">
          <div className="flex items-center gap-2 text-xs font-semibold text-crit-fg">
            <ShieldAlert className="size-4 shrink-0" />
            <span>{t('mon.traffic.gatewayTab.collisionTitle')}</span>
          </div>
          <ul className="mt-1.5 flex flex-col gap-1 text-xs text-fg">
            {gateway.serviceRouting.collisions.map((col) => (
              <li key={col.prefix}>
                {t('mon.traffic.gatewayTab.collisionDesc', {
                  prefix: col.prefix,
                  domains: col.domains.join(', '),
                })}
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* Consistency Checks Panel */}
      <Panel
        title={t('mon.traffic.gatewayTab.checksTitle')}
        icon={<ShieldCheck className="size-4" />}
        hint={t('mon.traffic.gatewayTab.checksHint')}
        actions={
          <Badge tone={overallTone} size="xs" className="tabular-nums">
            {t('mon.traffic.gatewayTab.checksSummary', {
              pass: passCount,
              warn: warnCount,
              fail: failCount,
            })}
          </Badge>
        }
      >
        {allPass ? (
          <div className="flex flex-col gap-3">
            <div className="flex items-center gap-2.5 rounded-xl border border-ok-border/60 border-l-[3px] border-l-ok bg-ok-bg/40 px-3.5 py-2.5 text-xs font-medium text-ok-fg">
              <CheckCircle2 className="size-4 shrink-0" />
              <span>{t('mon.traffic.gatewayTab.allChecksPassTitle', { count: passCount })}</span>
            </div>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 xl:grid-cols-3">
              {sortedChecks.map((chk) => (
                <div
                  key={chk.id}
                  className="flex items-center gap-2 rounded-lg border border-border/60 bg-panel-2/50 px-3 py-2 text-xs"
                >
                  <StatusDot tone="ok" size="xs" />
                  <span className="truncate font-mono text-2xs text-fg-2" title={chk.message}>
                    {chk.id}
                  </span>
                </div>
              ))}
            </div>
          </div>
        ) : (
          <ul className="flex flex-col gap-2">
            {sortedChecks.map((chk) => {
              const tone = checkTone(chk.status);
              return (
                <li
                  key={chk.id}
                  className={cn(
                    'flex items-start justify-between gap-3 rounded-xl border border-l-[3px] p-3 text-xs',
                    chk.status === 'fail'
                      ? 'border-crit-border/70 border-l-crit bg-crit-bg/50'
                      : chk.status === 'warn'
                        ? 'border-warn-border/70 border-l-warn bg-warn-bg/40'
                        : 'border-border border-l-ok bg-panel-2/50',
                  )}
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <Badge tone={tone} size="xs" className="font-mono uppercase">
                        {chk.status}
                      </Badge>
                      <span className="font-mono font-semibold text-fg">{chk.id}</span>
                    </div>
                    <p
                      className={cn(
                        'mt-1 leading-relaxed',
                        chk.status === 'fail' ? 'font-medium text-crit-fg' : 'text-fg-2',
                      )}
                    >
                      {chk.message}
                    </p>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </Panel>

      {/* 2-Column Comparison: Edge / LB vs Backend (7) + Proxy & Thresholds (5) */}
      <div className="grid grid-cols-1 items-start gap-4 xl:grid-cols-12">
        <Panel
          title={t('mon.traffic.gatewayTab.comparisonTitle')}
          icon={<SlidersHorizontal className="size-4" />}
          hint={t('mon.traffic.gatewayTab.comparisonHint')}
          className="xl:col-span-7"
        >
          <div className="overflow-x-auto">
            <Table className="w-full text-xs">
              <TableHeader>
                <TableRow className="border-b border-border text-muted">
                  <TableHead className="py-2 pr-3 text-left font-medium">
                    {t('mon.traffic.gatewayTab.colParameter')}
                  </TableHead>
                  <TableHead className="py-2 pr-3 text-left font-medium">
                    {t('mon.traffic.gatewayTab.colEdge')}
                  </TableHead>
                  <TableHead className="py-2 pr-3 text-left font-medium">
                    {t('mon.traffic.gatewayTab.colBackend')}
                  </TableHead>
                  <TableHead className="py-2 text-right font-medium">
                    {t('mon.traffic.gatewayTab.colCheck')}
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody className="divide-y divide-border/60">
                {comparisonRows.map((row) => (
                  <TableRow key={row.id} className={row.tone === 'crit' ? 'bg-crit-bg/30' : undefined}>
                    <TableCell className="py-2 pr-3 font-medium text-fg-2">{row.label}</TableCell>
                    <TableCell className="py-2 pr-3 font-mono tabular-nums text-fg">{row.edge}</TableCell>
                    <TableCell className="py-2 pr-3 font-mono tabular-nums text-fg">{row.backend}</TableCell>
                    <TableCell className="py-2 text-right">
                      <StatusDot tone={row.tone} size="sm" />
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </Panel>

        <Panel
          title={t('mon.traffic.gatewayTab.proxyThresholdsTitle')}
          icon={<AlertTriangle className="size-4" />}
          className="xl:col-span-5"
          actions={<Badge size="xs">{t('mon.traffic.common.readOnlyEnv')}</Badge>}
        >
          <KeyValueGrid
            columns={1}
            items={[
              {
                label: t('mon.traffic.gatewayTab.proxyTrustMode'),
                value: gateway.proxy.trustMode,
                mono: true,
              },
              {
                label: t('mon.traffic.gatewayTab.proxyTrustedCidrs'),
                value:
                  gateway.proxy.trustedCidrs.length > 0
                    ? gateway.proxy.trustedCidrs.join(', ')
                    : t('mon.traffic.gatewayTab.noneConfigured'),
                mono: true,
              },
              {
                label: t('mon.traffic.gatewayTab.proxyMaxHops'),
                value: gateway.proxy.maxHops,
                mono: true,
              },
              {
                label: t('mon.traffic.gatewayTab.proxyIpHeaders'),
                value: gateway.proxy.ipHeaders.join(', '),
                mono: true,
              },
              {
                label: t('mon.traffic.gatewayTab.proxyForwardedPrefix'),
                value: gateway.proxy.forwardedPrefixHeader,
                mono: true,
              },
              {
                label: t('mon.traffic.gatewayTab.thresholdP95'),
                value: trafficSettings
                  ? formatDuration(trafficSettings.endpointP95WarnMs)
                  : NO_VALUE,
                mono: true,
              },
              {
                label: t('mon.traffic.gatewayTab.thresholdErrWarn'),
                value: trafficSettings ? `${trafficSettings.errorRateWarnPercent}%` : NO_VALUE,
                mono: true,
              },
              {
                label: t('mon.traffic.gatewayTab.thresholdErrCrit'),
                value: trafficSettings ? `${trafficSettings.errorRateCritPercent}%` : NO_VALUE,
                mono: true,
              },
            ]}
          />
        </Panel>
      </div>

      {/* Service Routing Domains */}
      <Panel
        title={t('mon.traffic.gatewayTab.domainsTitle')}
        icon={<Network className="size-4" />}
        hint={t('mon.traffic.gatewayTab.domainsHint', {
          prefix: gateway.serviceRouting.apiPrefix,
        })}
        actions={
          <Badge tone={gateway.serviceRouting.valid ? 'ok' : 'crit'} size="xs">
            <StatusDot tone={gateway.serviceRouting.valid ? 'ok' : 'crit'} size="xs" />
            <span>
              {t(
                gateway.serviceRouting.valid
                  ? 'mon.traffic.gatewayTab.domainsValid'
                  : 'mon.traffic.gatewayTab.domainsInvalid',
              )}
            </span>
          </Badge>
        }
      >
        <DataTable
          data={[...gateway.serviceRouting.domains]}
          columns={domainColumns}
          getRowId={(row) => row.domain}
          maxHeight={320}
        />
      </Panel>
    </div>
  );
};

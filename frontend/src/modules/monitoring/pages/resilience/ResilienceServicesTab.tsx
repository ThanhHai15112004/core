import React, { useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  Flame,
  Gauge,
  RotateCcw,
  ShieldAlert,
  Zap,
} from 'lucide-react';
import { useLiveQuery } from '@core/data';
import { useFormat } from '@core/hooks/useFormat';
import { useLocale } from '@core/i18n/index';
import { cn } from '@core/lib/cn';
import { NO_VALUE } from '@core/lib/format';
import { TONE_CLASS } from '@core/theme';
import {
  Badge,
  Button,
  Hint,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  ToggleGroup,
  ToggleGroupItem,
} from '@core/ui/primitives';
import {
  CopyButton,
  DataTable,
  FilterBar,
  Panel,
  PanelState,
  RelativeTime,
  SearchInput,
  StatGrid,
  StatTile,
  StatusBanner,
  StatusDot,
  Truncate,
  UsageBar,
  type BannerReason,
  type ColumnDef,
} from '@core/ui/blocks';
import { HTTP_CLIENT_OPS_KEYS, httpClientOpsApi } from '../../services/http-client-ops.api';
import type {
  HttpClientOpsOverviewDto,
  HttpClientRecentErrorDto,
  HttpClientServiceOverviewDto,
} from '../../types/http-client-ops.types';
import {
  bulkheadUsagePercent,
  circuitStateTone,
  errorRateTone,
  httpStatusTone,
  retryStormTone,
  sortServicesByRisk,
} from './resilience-format';

type ServiceFilterMode = 'all' | 'OPEN' | 'HALF_OPEN' | 'CLOSED' | 'storm';
type ErrorLimitOption = '20' | '50' | '100';

interface ResilienceServicesTabProps {
  overview: HttpClientOpsOverviewDto | undefined;
  loading: boolean;
  opsResetEnabled: boolean;
  selectedServiceName: string | null;
  onSelectService: (service: HttpClientServiceOverviewDto) => void;
  onRequestResetOne: (service: string) => void;
  onRequestResetAll: () => void;
}

export const ResilienceServicesTab: React.FC<ResilienceServicesTabProps> = ({
  overview,
  loading,
  opsResetEnabled,
  selectedServiceName,
  onSelectService,
  onRequestResetOne,
  onRequestResetAll,
}) => {
  const { t } = useLocale();
  const f = useFormat();

  const [search, setSearch] = useState('');
  const [filterMode, setFilterMode] = useState<ServiceFilterMode>('all');
  const [errorLimit, setErrorLimit] = useState<ErrorLimitOption>('20');
  const [errorServiceFilter, setErrorServiceFilter] = useState<string>('__all__');

  const errorsQuery = useLiveQuery(
    HTTP_CLIENT_OPS_KEYS.errors(Number(errorLimit)),
    () => httpClientOpsApi.getErrors(Number(errorLimit)),
    { tier: 'live' },
  );

  const services = useMemo(
    () => sortServicesByRisk(overview?.services ?? []),
    [overview?.services],
  );

  const counts = useMemo(() => {
    let open = 0;
    let halfOpen = 0;
    let closed = 0;
    let storm = 0;
    for (const svc of services) {
      if (svc.circuit.state === 'OPEN') open += 1;
      else if (svc.circuit.state === 'HALF_OPEN') halfOpen += 1;
      else closed += 1;
      if (svc.retryStorm.active) storm += 1;
    }
    return { all: services.length, OPEN: open, HALF_OPEN: halfOpen, CLOSED: closed, storm };
  }, [services]);

  const filteredServices = useMemo(() => {
    const q = search.trim().toLowerCase();
    return services.filter((svc) => {
      if (filterMode === 'storm') {
        if (!svc.retryStorm.active) return false;
      } else if (filterMode !== 'all' && svc.circuit.state !== filterMode) {
        return false;
      }
      if (!q) return true;
      return (
        svc.service.toLowerCase().includes(q) ||
        (svc.policy.baseUrl ?? '').toLowerCase().includes(q)
      );
    });
  }, [services, filterMode, search]);

  const recentErrors = useMemo(() => {
    const base = errorsQuery.data ?? overview?.recentErrors ?? [];
    if (errorServiceFilter === '__all__') return base;
    return base.filter((err) => err.service === errorServiceFilter);
  }, [errorsQuery.data, overview?.recentErrors, errorServiceFilter]);

  const errorServiceNames = useMemo(() => {
    const names = new Set<string>();
    for (const s of services) names.add(s.service);
    for (const e of errorsQuery.data ?? overview?.recentErrors ?? []) names.add(e.service);
    return Array.from(names).sort();
  }, [services, errorsQuery.data, overview?.recentErrors]);

  const bannerInfo = useMemo(() => {
    if (!overview) return null;
    const openSvcs = services.filter((s) => s.circuit.state === 'OPEN');
    const halfSvcs = services.filter((s) => s.circuit.state === 'HALF_OPEN');
    const stormSvcs = services.filter((s) => s.retryStorm.active);

    if (openSvcs.length === 0 && halfSvcs.length === 0 && stormSvcs.length === 0) {
      return null;
    }

    const hasCritStorm = stormSvcs.some((s) => s.retryStorm.severity === 'critical');
    const tone: 'crit' | 'warn' = openSvcs.length > 0 || hasCritStorm ? 'crit' : 'warn';

    let title: string;
    if (openSvcs.length > 0 && stormSvcs.length > 0) {
      title = t('mon.resilience.banner.mixedTitle', {
        open: openSvcs.length,
        storms: stormSvcs.length,
      });
    } else if (openSvcs.length > 0) {
      title = t('mon.resilience.banner.openTitle', { count: openSvcs.length });
    } else if (stormSvcs.length > 0) {
      title = t('mon.resilience.banner.stormTitle', { count: stormSvcs.length });
    } else {
      title = t('mon.resilience.banner.halfOpenTitle', { count: halfSvcs.length });
    }

    const reasons: BannerReason[] = [];
    for (const svc of openSvcs) {
      reasons.push({
        id: `open-${svc.service}`,
        text: t('mon.resilience.banner.openReason', {
          service: svc.service,
          failures: svc.circuit.failuresInWindow,
          threshold: svc.circuit.failureThreshold,
          reason: svc.circuit.lastFailureReason ?? t('mon.resilience.banner.noFailureReason'),
        }),
        onClick: () => onSelectService(svc),
      });
    }
    for (const svc of stormSvcs) {
      reasons.push({
        id: `storm-${svc.service}`,
        text: t('mon.resilience.banner.stormReason', {
          service: svc.service,
          retries: svc.retryStorm.retriesInLastMin,
          ratio: svc.retryStorm.retryRatioPercent.toFixed(1),
          reqs: svc.retryStorm.requestsInLastMin,
          shedding: svc.retryStorm.sheddingActive ? t('mon.resilience.banner.sheddingSuffix') : '',
        }),
        onClick: () => onSelectService(svc),
      });
    }
    for (const svc of halfSvcs) {
      reasons.push({
        id: `half-${svc.service}`,
        text: t('mon.resilience.banner.halfOpenReason', {
          service: svc.service,
          ok: svc.circuit.halfOpenSuccesses,
          threshold: svc.circuit.halfOpenSuccessThreshold,
        }),
        onClick: () => onSelectService(svc),
      });
    }

    return {
      tone,
      title,
      reasons,
      hasResettable: openSvcs.length + halfSvcs.length > 0,
    };
  }, [overview, services, t, onSelectService]);

  const serviceColumns = useMemo<ColumnDef<HttpClientServiceOverviewDto, unknown>[]>(
    () => [
      {
        id: 'service',
        header: t('mon.resilience.servicesTab.cols.service'),
        accessorFn: (row) => row.service,
        cell: ({ row }) => {
          const svc = row.original;
          return (
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <span className="truncate font-mono text-xs font-semibold text-fg">
                  {svc.service}
                </span>
                <Badge tone={svc.configured ? 'info' : 'unknown'} size="xs">
                  {t(
                    svc.configured
                      ? 'mon.resilience.common.envConfigured'
                      : 'mon.resilience.common.adHocService',
                  )}
                </Badge>
              </div>
              <div className="truncate font-mono text-2xs text-muted">
                {svc.policy.baseUrl ?? NO_VALUE}
              </div>
            </div>
          );
        },
      },
      {
        id: 'circuit',
        header: t('mon.resilience.servicesTab.cols.circuit'),
        accessorFn: (row) => row.circuit.state,
        cell: ({ row }) => {
          const svc = row.original;
          const cbTone = circuitStateTone(svc.circuit.state);
          const stormTone = retryStormTone(svc.retryStorm);
          return (
            <div className="flex flex-col gap-0.5">
              <div className="flex flex-wrap items-center gap-1">
                <Badge tone={cbTone} size="xs">
                  <StatusDot tone={cbTone} size="xs" />
                  <span>{t(`mon.resilience.circuitState.${svc.circuit.state}`)}</span>
                </Badge>
                {svc.retryStorm.active && (
                  <Badge tone={stormTone} size="xs">
                    <Flame className="size-3" />
                    <span>{t('mon.resilience.common.stormTag')}</span>
                  </Badge>
                )}
              </div>
              {svc.circuit.state !== 'CLOSED' && (
                <span className="font-mono text-2xs text-muted tabular-nums">
                  {t('mon.resilience.servicesTab.failuresRatio', {
                    current: svc.circuit.failuresInWindow,
                    threshold: svc.circuit.failureThreshold,
                  })}
                </span>
              )}
            </div>
          );
        },
      },
      {
        id: 'p95',
        header: t('mon.resilience.servicesTab.cols.p95'),
        accessorFn: (row) => row.metrics.p95DurationMs,
        meta: { align: 'right', mono: true },
        cell: ({ row }) => (
          <div>
            <div className="font-mono text-xs font-semibold text-fg tabular-nums">
              {f.duration(row.original.metrics.p95DurationMs)}
            </div>
            <div className="font-mono text-2xs text-muted tabular-nums">
              {t('mon.resilience.servicesTab.avgShort', {
                value: f.duration(row.original.metrics.avgDurationMs),
              })}
            </div>
          </div>
        ),
      },
      {
        id: 'errorRate',
        header: t('mon.resilience.servicesTab.cols.errorRate'),
        accessorFn: (row) => row.metrics.errorRatePercent,
        meta: { align: 'right', mono: true },
        cell: ({ row }) => {
          const m = row.original.metrics;
          const tone = errorRateTone(m.errorRatePercent, m.totalRequests);
          return (
            <div>
              <div
                className={cn(
                  'font-mono text-xs font-semibold tabular-nums',
                  tone === 'crit'
                    ? TONE_CLASS.crit.fg
                    : tone === 'warn'
                      ? TONE_CLASS.warn.fg
                      : 'text-fg',
                )}
              >
                {f.percent(m.errorRatePercent)}
              </div>
              <div className="font-mono text-2xs text-muted tabular-nums">
                {t('mon.resilience.servicesTab.reqsShort', {
                  failed: f.compact(m.failedRequests),
                  total: f.compact(m.totalRequests),
                })}
              </div>
            </div>
          );
        },
      },
      {
        id: 'inFlight',
        header: t('mon.resilience.servicesTab.cols.inFlight'),
        accessorFn: (row) => row.concurrency.inFlight,
        meta: { width: '170px' },
        cell: ({ row }) => {
          const c = row.original.concurrency;
          const pct = bulkheadUsagePercent(c);
          if (!c.enabled) {
            return (
              <Badge tone="unknown" size="xs">
                {t('mon.resilience.common.disabled')}
              </Badge>
            );
          }
          return (
            <div className="flex flex-col gap-1">
              <div className="flex items-center justify-between gap-2 font-mono text-xs tabular-nums">
                <span className="font-semibold text-fg">
                  {`${c.inFlight} / ${c.maxConcurrent}`}
                </span>
                {(c.queued > 0 || c.totalRejected > 0) && (
                  <span className="text-2xs text-warn-fg">
                    {c.queued > 0
                      ? t('mon.resilience.servicesTab.queuedCount', { count: c.queued })
                      : t('mon.resilience.servicesTab.bulkheadRejectedShort', {
                          count: c.totalRejected,
                        })}
                  </span>
                )}
              </div>
              <UsageBar
                percent={pct}
                thresholds={{ warn: 75, crit: 90 }}
                showValue={false}
              />
            </div>
          );
        },
      },
      {
        id: 'retriesPerMin',
        header: t('mon.resilience.servicesTab.cols.retriesPerMin'),
        accessorFn: (row) => row.retryStorm.retriesInLastMin,
        meta: { align: 'right', mono: true },
        cell: ({ row }) => {
          const rs = row.original.retryStorm;
          const tone = retryStormTone(rs);
          return (
            <div>
              <div
                className={cn(
                  'font-mono text-xs font-semibold tabular-nums',
                  rs.active ? TONE_CLASS[tone].fg : 'text-fg',
                )}
              >
                {f.rate(rs.retriesInLastMin, 'min')}
              </div>
              {rs.sheddedRetriesCount > 0 && (
                <div className="font-mono text-2xs text-warn-fg tabular-nums">
                  {t('mon.resilience.servicesTab.sheddedShort', {
                    count: rs.sheddedRetriesCount,
                  })}
                </div>
              )}
            </div>
          );
        },
      },
      {
        id: 'action',
        header: t('mon.resilience.servicesTab.cols.action'),
        enableSorting: false,
        meta: { align: 'right', width: '132px' },
        cell: ({ row }) => {
          const svc = row.original;
          const isOpenOrHalf = svc.circuit.state !== 'CLOSED';
          if (!isOpenOrHalf) {
            return (
              <Button
                size="xs"
                variant="ghost"
                onClick={(e) => {
                  e.stopPropagation();
                  onSelectService(svc);
                }}
              >
                <span>{t('mon.resilience.servicesTab.inspectBtn')}</span>
              </Button>
            );
          }

          const btn = (
            <Button
              size="xs"
              variant={svc.circuit.state === 'OPEN' ? 'destructive-outline' : 'secondary'}
              disabled={!opsResetEnabled}
              onClick={(e) => {
                e.stopPropagation();
                onRequestResetOne(svc.service);
              }}
            >
              <RotateCcw className="size-3" />
              <span>{t('mon.resilience.servicesTab.resetBtn')}</span>
            </Button>
          );

          if (!opsResetEnabled) {
            return (
              <Hint content={t('mon.resilience.header.resetLockedHint')}>
                <span className="inline-flex">{btn}</span>
              </Hint>
            );
          }
          return btn;
        },
      },
    ],
    [t, f, opsResetEnabled, onSelectService, onRequestResetOne],
  );

  const errorColumns = useMemo<ColumnDef<HttpClientRecentErrorDto, unknown>[]>(
    () => [
      {
        id: 'time',
        header: t('mon.resilience.servicesTab.errorCols.time'),
        accessorFn: (row) => row.time,
        meta: { width: '110px' },
        cell: ({ row }) => (
          <RelativeTime value={row.original.time} className="font-mono text-xs text-muted" />
        ),
      },
      {
        id: 'service',
        header: t('mon.resilience.servicesTab.errorCols.service'),
        accessorFn: (row) => row.service,
        meta: { mono: true, width: '130px' },
        cell: ({ row }) => (
          <span className="font-mono text-xs font-semibold text-fg">{row.original.service}</span>
        ),
      },
      {
        id: 'request',
        header: t('mon.resilience.servicesTab.errorCols.request'),
        accessorFn: (row) => row.url,
        cell: ({ row }) => (
          <div className="flex min-w-0 items-center gap-1.5">
            <Badge tone="unknown" size="xs" className="font-mono">
              {row.original.method}
            </Badge>
            <Truncate text={row.original.url} lines={1} mono className="min-w-0 flex-1 text-fg-2" />
          </div>
        ),
      },
      {
        id: 'status',
        header: t('mon.resilience.servicesTab.errorCols.status'),
        accessorFn: (row) => row.status ?? 0,
        meta: { width: '150px' },
        cell: ({ row }) => {
          const err = row.original;
          const tone = httpStatusTone(err.status);
          return (
            <div className="flex flex-wrap items-center gap-1.5">
              <Badge tone={tone} size="xs" className="font-mono tabular-nums">
                {err.status !== null ? String(err.status) : NO_VALUE}
              </Badge>
              <span className="truncate font-mono text-2xs text-muted">{err.code}</span>
            </div>
          );
        },
      },
      {
        id: 'duration',
        header: t('mon.resilience.servicesTab.errorCols.duration'),
        accessorFn: (row) => row.durationMs,
        meta: { align: 'right', mono: true, width: '125px' },
        cell: ({ row }) => (
          <div>
            <div className="font-mono text-xs text-fg tabular-nums">
              {f.duration(row.original.durationMs)}
            </div>
            <div className="font-mono text-2xs text-muted tabular-nums">
              {t('mon.resilience.servicesTab.attemptsLabel', { count: row.original.attempts })}
            </div>
          </div>
        ),
      },
      {
        id: 'message',
        header: t('mon.resilience.servicesTab.errorCols.message'),
        accessorFn: (row) => row.message,
        cell: ({ row }) => {
          const err = row.original;
          return (
            <div className="flex min-w-0 items-start justify-between gap-2">
              <div className="min-w-0 flex-1">
                <Truncate text={err.message} lines={1} className="text-xs text-fg-2" />
                {err.traceId && (
                  <div className="mt-0.5 flex items-center gap-1 font-mono text-2xs text-muted">
                    <span className="truncate">
                      {t('mon.resilience.servicesTab.traceIdLabel', { id: err.traceId })}
                    </span>
                    <CopyButton value={err.traceId} />
                  </div>
                )}
              </div>
            </div>
          );
        },
      },
    ],
    [t, f],
  );

  const totals = overview?.totals;
  const errTone = totals
    ? errorRateTone(totals.errorRatePercent, totals.totalRequests)
    : 'unknown';
  const cbTone = totals
    ? totals.openCircuits > 0
      ? 'crit'
      : totals.halfOpenCircuits > 0
        ? 'warn'
        : 'ok'
    : 'unknown';
  const stormKpiTone = totals
    ? totals.activeRetryStorms > 0
      ? overview?.retryStorm.alerts.some((a) => a.active && a.severity === 'critical')
        ? 'crit'
        : 'warn'
      : 'ok'
    : 'unknown';

  return (
    <div className="flex flex-col gap-4">
      {bannerInfo && (
        <StatusBanner
          tone={bannerInfo.tone}
          title={bannerInfo.title}
          reasons={bannerInfo.reasons}
          className="mb-0"
          actions={
            bannerInfo.hasResettable &&
            opsResetEnabled && (
              <Button
                size="sm"
                variant={bannerInfo.tone === 'crit' ? 'destructive' : 'secondary'}
                onClick={onRequestResetAll}
              >
                <RotateCcw className="size-3.5" />
                <span>{t('mon.resilience.banner.resetAllAction')}</span>
              </Button>
            )
          }
        />
      )}

      {/* 4 KPI Cards */}
      <StatGrid columns={4} className="mb-0">
        <StatTile
          loading={loading && !totals}
          icon={<Activity className="size-5" />}
          iconTone="info"
          label={t('mon.resilience.kpi.requests')}
          hint={t('mon.resilience.kpi.requestsHint')}
          value={f.compact(totals?.totalRequests)}
          inlineNote={
            totals
              ? t('mon.resilience.kpi.requestsInFlight', { count: totals.totalInFlight })
              : undefined
          }
          inlineNoteTone={totals && totals.totalInFlight > 0 ? 'info' : 'unknown'}
          sub={
            totals
              ? t('mon.resilience.kpi.requestsSub', {
                  ok: f.compact(totals.successRequests),
                  failed: f.compact(totals.failedRequests),
                  services: totals.serviceCount,
                })
              : undefined
          }
        />

        <StatTile
          loading={loading && !totals}
          icon={<Gauge className="size-5" />}
          iconTone={errTone}
          tone={errTone}
          label={t('mon.resilience.kpi.errorLatency')}
          hint={t('mon.resilience.kpi.errorLatencyHint')}
          value={f.percent(totals?.errorRatePercent)}
          inlineNote={
            totals
              ? t('mon.resilience.kpi.latencyP95', { value: f.duration(totals.p95DurationMs) })
              : undefined
          }
          sub={
            totals
              ? t('mon.resilience.kpi.errorLatencySub', {
                  avg: f.duration(totals.avgDurationMs),
                  timeouts: totals.timeoutCount,
                })
              : undefined
          }
        />

        <StatTile
          loading={loading && !totals}
          icon={<ShieldAlert className="size-5" />}
          iconTone={cbTone}
          tone={cbTone}
          label={t('mon.resilience.kpi.circuits')}
          hint={t('mon.resilience.kpi.circuitsHint')}
          value={
            totals
              ? t('mon.resilience.kpi.circuitsValue', {
                  open: totals.openCircuits,
                  total: totals.serviceCount,
                })
              : NO_VALUE
          }
          inlineNote={
            totals && totals.halfOpenCircuits > 0
              ? t('mon.resilience.kpi.circuitsHalfOpen', { count: totals.halfOpenCircuits })
              : undefined
          }
          inlineNoteTone="warn"
          sub={
            totals
              ? t('mon.resilience.kpi.circuitsSub', {
                  rejected: f.compact(totals.circuitRejectedCount),
                })
              : undefined
          }
        />

        <StatTile
          loading={loading && !totals}
          icon={<Zap className="size-5" />}
          iconTone={stormKpiTone}
          tone={stormKpiTone}
          label={t('mon.resilience.kpi.stormBulkhead')}
          hint={t('mon.resilience.kpi.stormHint')}
          value={
            totals
              ? t('mon.resilience.kpi.stormValue', { retries: totals.retriesInLastMin })
              : NO_VALUE
          }
          inlineNote={
            totals
              ? t('mon.resilience.kpi.stormCount', { count: totals.activeRetryStorms })
              : undefined
          }
          inlineNoteTone={stormKpiTone}
          sub={
            totals
              ? t('mon.resilience.kpi.stormSub', {
                  shedded: f.compact(totals.retryStormSheddedCount),
                  bulkhead: f.compact(totals.concurrencyRejectedCount),
                })
              : undefined
          }
        />
      </StatGrid>

      {/* External Services & Circuit Breakers */}
      <Panel
        title={t('mon.resilience.servicesTab.panelTitle')}
        hint={t('mon.resilience.servicesTab.panelHint')}
        icon={<ShieldAlert className="size-4" />}
        flush
        expandable
      >
        <div className="border-b border-border/60 px-4 py-3">
          <FilterBar
            className="mb-0"
            active={Boolean(search) || filterMode !== 'all'}
            onClear={() => {
              setSearch('');
              setFilterMode('all');
            }}
          >
            <SearchInput
              value={search}
              onChange={setSearch}
              placeholder={t('mon.resilience.servicesTab.searchPlaceholder')}
              className="w-64"
            />
            <ToggleGroup
              type="single"
              value={filterMode}
              onValueChange={(v) => {
                if (v) setFilterMode(v as ServiceFilterMode);
              }}
            >
              <ToggleGroupItem value="all">
                {t('mon.resilience.servicesTab.filters.all', { count: counts.all })}
              </ToggleGroupItem>
              <ToggleGroupItem value="OPEN">
                {t('mon.resilience.servicesTab.filters.OPEN', { count: counts.OPEN })}
              </ToggleGroupItem>
              <ToggleGroupItem value="HALF_OPEN">
                {t('mon.resilience.servicesTab.filters.HALF_OPEN', { count: counts.HALF_OPEN })}
              </ToggleGroupItem>
              <ToggleGroupItem value="CLOSED">
                {t('mon.resilience.servicesTab.filters.CLOSED', { count: counts.CLOSED })}
              </ToggleGroupItem>
              <ToggleGroupItem value="storm">
                {t('mon.resilience.servicesTab.filters.storm', { count: counts.storm })}
              </ToggleGroupItem>
            </ToggleGroup>
          </FilterBar>
        </div>

        {loading && !overview ? (
          <div className="p-4">
            <PanelState status="loading" skeleton="rows" />
          </div>
        ) : (
          <DataTable
            data={filteredServices}
            columns={serviceColumns}
            getRowId={(row) => row.service}
            activeRowId={selectedServiceName}
            onRowClick={onSelectService}
            rowTone={(row) => {
              if (row.circuit.state === 'OPEN') return 'crit';
              if (row.circuit.state === 'HALF_OPEN' || row.retryStorm.active) return 'warn';
              return undefined;
            }}
            emptyMessage={t('mon.resilience.servicesTab.empty')}
          />
        )}
      </Panel>

      {/* Recent Outbound Errors */}
      <Panel
        title={t('mon.resilience.servicesTab.errorsTitle')}
        hint={t('mon.resilience.servicesTab.errorsHint')}
        icon={<AlertTriangle className="size-4" />}
        flush
        expandable
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Select value={errorServiceFilter} onValueChange={setErrorServiceFilter}>
              <SelectTrigger size="sm" className="w-40">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="__all__">
                  {t('mon.resilience.servicesTab.allServicesFilter')}
                </SelectItem>
                {errorServiceNames.map((name) => (
                  <SelectItem key={name} value={name}>
                    {name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            <Select value={errorLimit} onValueChange={(v) => setErrorLimit(v as ErrorLimitOption)}>
              <SelectTrigger size="sm" className="w-28">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {(['20', '50', '100'] as const).map((lim) => (
                  <SelectItem key={lim} value={lim}>
                    {t('mon.resilience.servicesTab.errorLimitOption', { count: lim })}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        }
      >
        {errorsQuery.isPending && !errorsQuery.data && !overview ? (
          <div className="p-4">
            <PanelState status="loading" skeleton="rows" />
          </div>
        ) : errorsQuery.isError && !overview?.recentErrors ? (
          <div className="p-4">
            <PanelState
              status="error"
              error={errorsQuery.error}
              onRetry={() => void errorsQuery.refetch()}
            />
          </div>
        ) : (
          <DataTable
            data={recentErrors}
            columns={errorColumns}
            getRowId={(row) => row.id}
            maxHeight={340}
            rowTone={(row) => httpStatusTone(row.status)}
            emptyMessage={t('mon.resilience.servicesTab.errorsEmpty')}
          />
        )}
      </Panel>
    </div>
  );
};

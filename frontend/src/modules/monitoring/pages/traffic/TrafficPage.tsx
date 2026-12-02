import React, { useCallback, useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  Clock,
  Globe,
  Network,
  ShieldAlert,
} from 'lucide-react';
import { TIME_RANGES } from '@core/constants/ui.constants';
import { useLiveQuery, useTimeRange } from '@core/data';
import { useFormat } from '@core/hooks/useFormat';
import { useLocale } from '@core/i18n/index';
import { NO_VALUE } from '@core/lib/format';
import type { Tone } from '@core/theme';
import { Badge, Hint, Switch } from '@core/ui/primitives';
import {
  PageTabs,
  StatGrid,
  StatTile,
  type PageTab,
  type StatDelta,
} from '@core/ui/blocks';
import { useMonitoring } from '../../context/monitoring-context';
import { buildTrafficLogsQuery, TRAFFIC_KEYS, trafficApi } from '../../services/traffic.api';
import { EndpointDetailDrawer } from './EndpointDetailDrawer';
import { TrafficErrorsSecurityTab } from './TrafficErrorsSecurityTab';
import { TrafficGatewayTab } from './TrafficGatewayTab';
import { TrafficOverviewTab } from './TrafficOverviewTab';

type TrafficTabId = 'overview' | 'errors' | 'gateway';

function buildDelta(
  value: number | null | undefined,
  lowerIsBetter: boolean,
  suffix = '%',
): StatDelta | null {
  if (value === null || value === undefined || !Number.isFinite(value) || value === 0) return null;
  const rounded = Math.abs(value) >= 10 ? Math.round(value) : Number(value.toFixed(1));
  const good = lowerIsBetter ? rounded < 0 : rounded > 0;
  return {
    text: `${rounded > 0 ? '+' : ''}${rounded}${suffix}`,
    direction: rounded > 0 ? 'up' : 'down',
    good,
  };
}

export const TrafficPage: React.FC = () => {
  const { t } = useLocale();
  const f = useFormat();
  const { includeInternal, setIncludeInternal, navigate } = useMonitoring();
  const range = useTimeRange(TIME_RANGES);

  const [tab, setTab] = useState<TrafficTabId>('overview');
  const [drawerRouteId, setDrawerRouteId] = useState<string | null>(null);

  const summaryQuery = useLiveQuery(
    TRAFFIC_KEYS.summary(range, includeInternal),
    () => trafficApi.getSummary({ range, includeInternal }),
    { tier: 'live' },
  );

  const insightsQuery = useLiveQuery(
    TRAFFIC_KEYS.insights(range, includeInternal),
    () => trafficApi.getInsights({ range, includeInternal }),
    { tier: 'live' },
  );

  const errorsQuery = useLiveQuery(
    TRAFFIC_KEYS.errors(range, includeInternal),
    () => trafficApi.getErrors({ range, includeInternal }),
    { tier: 'live', enabled: tab === 'errors' },
  );

  const gatewayQuery = useLiveQuery(
    TRAFFIC_KEYS.gateway,
    trafficApi.getGatewayConfig,
    { tier: 'slow', enabled: tab === 'gateway' },
  );

  const handleOpenLogs = useCallback(
    (route?: string, statusFilter?: string) => {
      const q = buildTrafficLogsQuery(route, statusFilter);
      setDrawerRouteId(null);
      navigate('logs', q ? { q } : undefined);
    },
    [navigate],
  );

  const summary = summaryQuery.data;
  const insights = insightsQuery.data;
  const gateway = gatewayQuery.data;

  const stats = summary?.stats;
  const settings = summary?.settings;
  const errRate = stats?.errorRatePercent ?? null;
  const errTone: Tone =
    errRate === null
      ? 'unknown'
      : settings && errRate >= settings.errorRateCritPercent
        ? 'crit'
        : settings && errRate >= settings.errorRateWarnPercent
          ? 'warn'
          : 'ok';

  const secCounts = useMemo(() => {
    const map = new Map((insights?.security ?? []).map((s) => [s.status, s.count]));
    const c401 = map.get(401) ?? 0;
    const c403 = map.get(403) ?? 0;
    const c429 = map.get(429) ?? 0;
    return { c401, c403, c429, total: c401 + c403 + c429 };
  }, [insights?.security]);

  const secTone: Tone = !insights
    ? 'unknown'
    : secCounts.c429 > 0 || secCounts.total >= 50
      ? 'crit'
      : secCounts.total > 0
        ? 'warn'
        : 'ok';

  const p95Tone: Tone =
    stats?.p95LatencyMs === null || stats?.p95LatencyMs === undefined
      ? 'unknown'
      : settings && stats.p95LatencyMs >= settings.endpointP95WarnMs
        ? 'warn'
        : 'ok';

  const problemsCount = insights?.problems.length ?? 0;
  const gwFailCount = gateway
    ? gateway.checks.filter((c) => c.status === 'fail').length +
      gateway.serviceRouting.collisions.length
    : 0;

  const tabs: PageTab<TrafficTabId>[] = useMemo(
    () => [
      {
        id: 'overview',
        label: t('mon.traffic.tabs.overview'),
        icon: Globe,
        count: problemsCount || null,
        countTone: insights?.problems.some((p) => p.severity === 'critical') ? 'crit' : 'warn',
      },
      {
        id: 'errors',
        label: t('mon.traffic.tabs.errors'),
        icon: ShieldAlert,
        count: secCounts.total > 0 ? secCounts.total : null,
        countTone: secCounts.c429 > 0 ? 'crit' : 'warn',
      },
      {
        id: 'gateway',
        label: t('mon.traffic.tabs.gateway'),
        icon: Network,
        count: gwFailCount || null,
        countTone: 'crit',
      },
    ],
    [t, problemsCount, insights?.problems, secCounts.total, secCounts.c429, gwFailCount],
  );

  return (
    <div className="mx-auto w-full max-w-[1600px]">
      {/* 1. Fixed Top 4 KPI Cards */}
      <StatGrid
        columns={4}
        className="mb-4 grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-2 xl:grid-cols-4"
      >
        <StatTile
          icon={<Activity className="size-5" />}
          iconTone="info"
          tone="info"
          label={t('mon.traffic.kpi.rps')}
          value={stats ? f.rate(stats.requestsPerSecond) : NO_VALUE}
          delta={buildDelta(summary?.comparison.requestsPercent, false)}
          sub={
            summary?.requestsToday !== null && summary?.requestsToday !== undefined
              ? t('mon.traffic.common.todayCount', { count: f.compact(summary.requestsToday) })
              : NO_VALUE
          }
          loading={summaryQuery.isPending && !summary}
          onClick={() => setTab('overview')}
        />

        <StatTile
          icon={<Clock className="size-5" />}
          iconTone={p95Tone === 'unknown' ? 'info' : p95Tone}
          tone={p95Tone}
          label={t('mon.traffic.kpi.p95')}
          value={stats ? f.duration(stats.p95LatencyMs) : NO_VALUE}
          delta={buildDelta(summary?.comparison.p95Percent, true)}
          sub={
            stats
              ? t('mon.traffic.kpi.p50p99', {
                  p50: f.duration(stats.p50LatencyMs),
                  p99: f.duration(stats.p99LatencyMs),
                })
              : NO_VALUE
          }
          loading={summaryQuery.isPending && !summary}
          onClick={() => setTab('overview')}
        />

        <StatTile
          icon={<AlertTriangle className="size-5" />}
          iconTone={errTone === 'unknown' ? 'ok' : errTone}
          tone={errTone}
          label={t('mon.traffic.kpi.errorRate5xx')}
          value={errRate !== null ? f.percent(errRate) : NO_VALUE}
          delta={buildDelta(summary?.comparison.errorRateDelta, true, 'pp')}
          sub={
            stats && settings
              ? t('mon.traffic.kpi.errorRateSub', {
                  count: f.compact(stats.serverErrors),
                  warn: settings.errorRateWarnPercent,
                })
              : NO_VALUE
          }
          loading={summaryQuery.isPending && !summary}
          className={errTone === 'crit' ? 'border-crit-border/60' : undefined}
          onClick={() => setTab('errors')}
        />

        <StatTile
          icon={<ShieldAlert className="size-5" />}
          iconTone={secTone === 'unknown' ? 'ok' : secTone}
          tone={secTone}
          label={t('mon.traffic.kpi.authSignals')}
          value={insights ? f.compact(secCounts.total) : NO_VALUE}
          sub={
            insights
              ? t('mon.traffic.kpi.authSignalsSub', {
                  c401: f.compact(secCounts.c401),
                  c403: f.compact(secCounts.c403),
                  c429: f.compact(secCounts.c429),
                })
              : NO_VALUE
          }
          loading={insightsQuery.isPending && !insights}
          className={secTone === 'crit' ? 'border-crit-border/60' : undefined}
          onClick={() => setTab('errors')}
        />
      </StatGrid>

      {/* 2. 3 Flat Tabs + Read-only Badge & Hide Internal Switch */}
      <PageTabs
        tabs={tabs}
        value={tab}
        onChange={setTab}
        trailing={
          <div className="flex flex-wrap items-center gap-2">
            <Hint content={t('mon.traffic.common.hideInternalHint')}>
              <label
                htmlFor="traffic-top-hide-internal"
                className="flex cursor-pointer items-center gap-2 rounded-lg border border-border bg-panel px-2.5 py-1 text-xs font-medium text-fg shadow-sm"
              >
                <span>{t('mon.traffic.common.hideInternal')}</span>
                <Switch
                  id="traffic-top-hide-internal"
                  checked={!includeInternal}
                  onCheckedChange={(checked) => setIncludeInternal(!checked)}
                />
              </label>
            </Hint>
            <Badge size="xs">{t('mon.traffic.common.readOnlyEnv')}</Badge>
          </div>
        }
      />

      {/* 3. Tab Views */}
      {tab === 'overview' && (
        <TrafficOverviewTab
          range={range}
          includeInternal={includeInternal}
          onIncludeInternalChange={setIncludeInternal}
          summary={summary}
          insights={insights}
          onSelectEndpoint={setDrawerRouteId}
          onOpenLogs={handleOpenLogs}
        />
      )}

      {tab === 'errors' && (
        <TrafficErrorsSecurityTab
          errors={errorsQuery.data}
          errorsLoading={errorsQuery.isPending}
          errorsError={errorsQuery.error}
          onRetryErrors={() => void errorsQuery.refetch()}
          insights={insights}
          insightsLoading={insightsQuery.isPending}
          onSelectEndpoint={setDrawerRouteId}
          onOpenLogs={handleOpenLogs}
        />
      )}

      {tab === 'gateway' && (
        <TrafficGatewayTab
          gateway={gateway}
          loading={gatewayQuery.isPending}
          error={gatewayQuery.error}
          onRetry={() => void gatewayQuery.refetch()}
          trafficSettings={settings}
        />
      )}

      {/* 4. Slide-over Endpoint Drawer */}
      <EndpointDetailDrawer
        open={Boolean(drawerRouteId)}
        onOpenChange={(o) => {
          if (!o) setDrawerRouteId(null);
        }}
        routeId={drawerRouteId}
        range={range}
        onOpenLogs={handleOpenLogs}
      />
    </div>
  );
};

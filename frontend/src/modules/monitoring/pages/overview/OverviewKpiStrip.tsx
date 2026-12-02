import React, { useMemo } from 'react';
import { Activity, AlertTriangle, Clock, Server } from 'lucide-react';
import { useLocale } from '@core/i18n/index';
import { useFormat } from '@core/hooks/useFormat';
import { NO_VALUE } from '@core/lib/format';
import { toneOf, type Tone } from '@core/theme';
import { Skeleton } from '@core/ui/primitives';
import { StatGrid, StatTile, type StatDelta } from '@core/ui/blocks';
import { useMonitoring } from '../../context/monitoring-context';
import type {
  PerformanceOverviewDto,
  RuntimeSeriesDto,
  TrafficSummaryDto,
} from '../../types/monitoring.types';

interface OverviewKpiStripProps {
  traffic?: TrafficSummaryDto;
  perf?: PerformanceOverviewDto;
  runtimeMetrics?: RuntimeSeriesDto;
}

function buildStatDelta(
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

/** 4 thẻ KPI chính dùng StatTile + StatGrid, chỉ vẽ sparkline khi có dữ liệu chuỗi thời gian thực. */
export const OverviewKpiStrip: React.FC<OverviewKpiStripProps> = ({
  traffic,
  perf,
  runtimeMetrics,
}) => {
  const { t } = useLocale();
  const f = useFormat();
  const { overview, overviewLoading, navigate } = useMonitoring();

  const cpuSpark = useMemo(() => {
    const apiSamples = runtimeMetrics?.['api'] ?? Object.values(runtimeMetrics ?? {})[0];
    if (apiSamples && apiSamples.length >= 2) {
      return apiSamples.slice(-14).map((s) => s.cpu);
    }
    return undefined;
  }, [runtimeMetrics]);

  const latencySpark = useMemo(() => {
    const apiSamples = runtimeMetrics?.['api'] ?? Object.values(runtimeMetrics ?? {})[0];
    if (apiSamples && apiSamples.length >= 2) {
      const vals = apiSamples.slice(-14).map((s) => s.elp99);
      if (vals.filter((v) => v !== null).length >= 2) return vals;
    }
    return undefined;
  }, [runtimeMetrics]);

  if (overviewLoading && !overview && !traffic && !perf) {
    return (
      <div className="mb-5 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {[0, 1, 2, 3].map((i) => (
          <Skeleton key={i} className="h-[92px] rounded-xl" />
        ))}
      </div>
    );
  }

  // 1. Services Healthy
  const totalServices = overview?.overallHealth.totalServices ?? null;
  const healthyServices = overview?.overallHealth.healthyServices ?? null;
  const healthRatio =
    totalServices && totalServices > 0 && healthyServices !== null
      ? Math.round((healthyServices / totalServices) * 100)
      : null;
  const healthTone: Tone = toneOf(overview?.overallHealth.status);
  const resolvedHealthTone: Tone = healthTone === 'unknown' ? 'ok' : healthTone;

  // 2. Active Alerts / Incidents
  const incidents = overview?.incidents ?? [];
  const critCount = incidents.filter((i) => i.severity === 'critical').length;
  const errRate = traffic?.stats.errorRatePercent ?? perf?.kpis.errorRatePercent.value ?? null;
  const alertTone: Tone =
    critCount > 0 || (errRate !== null && errRate >= 5)
      ? 'crit'
      : incidents.length > 0 || (errRate !== null && errRate >= 1)
        ? 'warn'
        : 'ok';

  // 3. Total Requests / Throughput
  const rps = traffic?.stats.requestsPerSecond ?? perf?.kpis.throughputPerSec.value ?? null;
  const rpsDelta = buildStatDelta(
    traffic?.comparison.requestsPercent ?? perf?.kpis.throughputPerSec.changePercent,
    false,
  );

  // 4. API Latency (P95)
  const p95 = traffic?.stats.p95LatencyMs ?? perf?.kpis.apiP95Ms.value ?? null;
  const p95Delta = buildStatDelta(
    traffic?.comparison.p95Percent ?? perf?.kpis.apiP95Ms.changePercent,
    true,
  );
  const p95Budget = perf?.budgets.find((b) => b.key === 'apiP95Ms');
  const p95Tone: Tone = p95Budget?.met === false ? 'warn' : 'ok';

  return (
    <StatGrid columns={4} className="mb-5 grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-2 xl:grid-cols-4">
      <StatTile
        icon={<Server className="size-5" />}
        iconTone={healthTone === 'ok' ? 'info' : resolvedHealthTone}
        label={t('mon.overview.kpi.servicesHealthy')}
        value={
          healthyServices !== null && totalServices !== null
            ? `${healthyServices} / ${totalServices}`
            : NO_VALUE
        }
        inlineNote={healthRatio !== null ? `${healthRatio}%` : undefined}
        inlineNoteTone={resolvedHealthTone}
        onClick={() => navigate('health')}
      />

      <StatTile
        icon={<AlertTriangle className="size-5" />}
        iconTone={alertTone === 'ok' ? 'ok' : alertTone}
        label={t('mon.overview.kpi.activeAlerts')}
        value={String(incidents.length)}
        inlineNote={
          incidents.length > 0
            ? t('mon.overview.kpi.criticalCount', { count: critCount })
            : t('mon.overview.kpi.allClear')
        }
        inlineNoteTone={critCount > 0 ? 'crit' : incidents.length > 0 ? 'warn' : 'ok'}
        onClick={() => navigate(incidents.length > 0 ? 'incidents' : 'alerts')}
      />

      <StatTile
        icon={<Activity className="size-5" />}
        iconTone="info"
        label={t('mon.overview.kpi.throughput')}
        value={rps !== null ? f.rate(rps) : NO_VALUE}
        delta={rpsDelta}
        inlineNote={
          !rpsDelta && traffic?.requestsToday !== null && traffic?.requestsToday !== undefined
            ? t('mon.overview.kpi.today', { value: f.compact(traffic.requestsToday) })
            : undefined
        }
        trend={cpuSpark}
        trendTone="info"
        trendArea={Boolean(cpuSpark)}
        onClick={() => navigate('traffic')}
      />

      <StatTile
        icon={<Clock className="size-5" />}
        iconTone={p95Tone}
        label={t('mon.overview.kpi.latency')}
        value={p95 !== null ? f.duration(p95) : NO_VALUE}
        delta={p95Delta}
        inlineNote={
          !p95Delta && p95Budget
            ? t('mon.overview.charts.sloTarget', { value: f.duration(p95Budget.target) })
            : undefined
        }
        trend={latencySpark}
        trendTone={p95Tone}
        trendArea={Boolean(latencySpark)}
        onClick={() => navigate('performance')}
      />
    </StatGrid>
  );
};

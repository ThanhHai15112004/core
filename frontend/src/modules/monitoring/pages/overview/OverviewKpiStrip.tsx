import React from 'react';
import { useLocale } from '@core/i18n/index';
import { useFormat } from '@core/hooks/useFormat';
import { NO_VALUE } from '@core/lib/format';
import { cn } from '@core/lib/cn';
import { TONE_CLASS, toneOf, type Tone } from '@core/theme';
import { Badge, Skeleton } from '@core/ui/primitives';
import { useMonitoring } from '../../context/monitoring-context';
import type { PerformanceOverviewDto, TrafficSummaryDto } from '../../types/monitoring.types';

interface OverviewKpiStripProps {
  traffic?: TrafficSummaryDto;
  perf?: PerformanceOverviewDto;
}

const CARD_CLASS =
  'flex min-w-0 flex-col justify-between gap-2.5 rounded-lg border border-border bg-panel p-3.5 text-left transition-colors hover:border-border-strong hover:bg-panel-2';

function formatSignedDelta(value: number | null | undefined, suffix = '%'): string | null {
  if (value === null || value === undefined || !Number.isFinite(value) || value === 0) return null;
  const rounded = Math.abs(value) >= 10 ? Math.round(value) : Number(value.toFixed(1));
  return `${rounded > 0 ? '+' : ''}${rounded}${suffix}`;
}

function deltaClass(value: number | null | undefined, lowerIsBetter: boolean): string {
  if (value === null || value === undefined || value === 0) return 'text-faint';
  const bad = lowerIsBetter ? value > 0 : value < 0;
  return bad ? 'text-crit-fg' : 'text-ok-fg';
}

function satTone(pct: number | null): Tone {
  if (pct === null) return 'unknown';
  if (pct >= 85) return 'crit';
  if (pct >= 70) return 'warn';
  return 'ok';
}

function formatMemShort(mb: number): string {
  return mb >= 1024 ? `${(mb / 1024).toFixed(2)} GB` : `${Math.round(mb)} MB`;
}

/** 4 KPI cốt lõi (RED + Compute/Saturation) — hiện rõ số tuyệt đối, giới hạn, delta theo hướng tốt/xấu. */
export const OverviewKpiStrip: React.FC<OverviewKpiStripProps> = ({ traffic, perf }) => {
  const { t } = useLocale();
  const f = useFormat();
  const { overview, overviewLoading, runtimes, navigate } = useMonitoring();

  if (overviewLoading && !overview && !traffic && !perf) {
    return (
      <div className="mb-4 grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {[0, 1, 2, 3].map((i) => (
          <Skeleton key={i} className="h-[116px] rounded-lg" />
        ))}
      </div>
    );
  }

  // 1. HTTP Throughput + status ratio strip
  const rps = traffic?.stats.requestsPerSecond ?? perf?.kpis.throughputPerSec.value ?? null;
  const rpsDelta = traffic?.comparison.requestsPercent ?? perf?.kpis.throughputPerSec.changePercent ?? null;
  const rpsDeltaText = formatSignedDelta(rpsDelta);
  const statusClasses = traffic?.statusClasses ?? [];
  const p2xx = statusClasses.find((c) => c.class === '2xx')?.percent ?? 0;
  const p3xx = statusClasses.find((c) => c.class === '3xx')?.percent ?? 0;
  const p4xx = statusClasses.find((c) => c.class === '4xx')?.percent ?? 0;
  const p5xx = statusClasses.find((c) => c.class === '5xx')?.percent ?? 0;
  const hasStatusBar = p2xx + p3xx + p4xx + p5xx > 0;

  // 2. API Latency P95 + P50 / P99
  const p95 = traffic?.stats.p95LatencyMs ?? perf?.kpis.apiP95Ms.value ?? null;
  const p50 = traffic?.stats.p50LatencyMs ?? null;
  const p99 = traffic?.stats.p99LatencyMs ?? null;
  const p95Delta = traffic?.comparison.p95Percent ?? perf?.kpis.apiP95Ms.changePercent ?? null;
  const p95DeltaText = formatSignedDelta(p95Delta);
  const p95Budget = perf?.budgets.find((b) => b.key === 'apiP95Ms');
  const p95Tone: Tone = p95Budget?.met === false ? 'warn' : 'ok';

  // 3. 5xx Error Rate + Active Incidents
  const errRate = traffic?.stats.errorRatePercent ?? perf?.kpis.errorRatePercent.value ?? null;
  const clientErrRate = traffic?.stats.clientErrorRatePercent ?? null;
  const incidents = overview?.incidents ?? [];
  const critCount = incidents.filter((i) => i.severity === 'critical').length;
  const errTone: Tone =
    critCount > 0 || (errRate !== null && errRate >= 5)
      ? 'crit'
      : incidents.length > 0 || (errRate !== null && errRate >= 1)
        ? 'warn'
        : toneOf(overview?.keyMetrics.find((m) => m.id === 'err_rate')?.status);

  // 4. Compute & Saturation (tổng MB dùng / giới hạn cgroup + CPU tổng + đỉnh runtime căng nhất)
  const capacities = (perf?.capacity ?? []).filter((c) => c.percent !== null);
  const peakCap = capacities.reduce<(typeof capacities)[number] | null>(
    (best, cur) => (!best || (cur.percent ?? -1) > (best.percent ?? -1) ? cur : best),
    null,
  );
  const cpuPct = runtimes?.summary.totalCpuPercent ?? perf?.kpis.cpuPercent.value ?? null;
  const memMb = runtimes?.summary.totalMemoryMb ?? perf?.kpis.memoryMb.value ?? null;
  const memLimit = runtimes?.summary.totalMemoryLimitMb ?? perf?.kpis.memoryMb.limitMb ?? null;
  const ramPct =
    memMb !== null && memLimit !== null && memLimit > 0
      ? Math.min(100, (memMb / memLimit) * 100)
      : (perf?.kpis.memoryMb.percent ?? null);
  const peakPct = peakCap?.percent ?? (cpuPct !== null || ramPct !== null ? Math.max(cpuPct ?? 0, ramPct ?? 0) : null);
  const peakTone = satTone(peakPct);
  const runningRt = runtimes?.summary.running ?? null;
  const totalRt = runtimes?.summary.total ?? null;

  return (
    <div className="mb-4 grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
      {/* 1. HTTP Throughput */}
      <button type="button" onClick={() => navigate('traffic')} className={CARD_CLASS}>
        <div className="flex items-center justify-between gap-2">
          <span className="truncate text-xs font-medium text-muted">{t('mon.overview.kpi.throughput')}</span>
          {rpsDeltaText && (
            <span className={cn('font-mono text-2xs tabular-nums', deltaClass(rpsDelta, false))}>
              {rpsDeltaText}
            </span>
          )}
        </div>
        <div className="flex items-baseline justify-between gap-2">
          <span className="font-mono text-xl font-semibold tabular-nums text-fg">
            {rps !== null ? f.rate(rps) : NO_VALUE}
          </span>
          {traffic?.requestsToday !== null && traffic?.requestsToday !== undefined && (
            <span className="truncate font-mono text-2xs tabular-nums text-faint">
              {t('mon.overview.kpi.today', { value: f.compact(traffic.requestsToday) })}
            </span>
          )}
        </div>
        <div className="flex h-1.5 w-full overflow-hidden rounded-full bg-panel-3">
          {hasStatusBar && (
            <>
              {p2xx > 0 && <div className="bg-ok" style={{ width: `${p2xx}%` }} />}
              {p3xx > 0 && <div className="bg-info" style={{ width: `${p3xx}%` }} />}
              {p4xx > 0 && <div className="bg-warn" style={{ width: `${p4xx}%` }} />}
              {p5xx > 0 && <div className="bg-crit" style={{ width: `${p5xx}%` }} />}
            </>
          )}
        </div>
      </button>

      {/* 2. API Latency P95 */}
      <button type="button" onClick={() => navigate('traffic')} className={CARD_CLASS}>
        <div className="flex items-center justify-between gap-2">
          <span className="truncate text-xs font-medium text-muted">{t('mon.overview.kpi.latency')}</span>
          {p95DeltaText && (
            <span className={cn('font-mono text-2xs tabular-nums', deltaClass(p95Delta, true))}>
              {p95DeltaText}
            </span>
          )}
        </div>
        <div className="flex items-baseline justify-between gap-2">
          <span
            className={cn(
              'font-mono text-xl font-semibold tabular-nums',
              p95Tone === 'warn' ? 'text-warn-fg' : 'text-fg',
            )}
          >
            {p95 !== null ? f.duration(p95) : NO_VALUE}
          </span>
          {p95Budget && (
            <span className="font-mono text-2xs tabular-nums text-faint">
              {t('mon.overview.charts.sloTarget', { value: f.duration(p95Budget.target) })}
            </span>
          )}
        </div>
        <div className="truncate border-t border-border pt-1.5 font-mono text-2xs tabular-nums text-muted">
          {t('mon.overview.kpi.p50p99', {
            p50: p50 !== null ? f.duration(p50) : NO_VALUE,
            p99: p99 !== null ? f.duration(p99) : NO_VALUE,
          })}
        </div>
      </button>

      {/* 3. 5xx Error Rate & Active Incidents */}
      <button type="button" onClick={() => navigate(incidents.length > 0 ? 'incidents' : 'alerts')} className={CARD_CLASS}>
        <div className="flex items-center justify-between gap-2">
          <span className="truncate text-xs font-medium text-muted">{t('mon.overview.kpi.errors')}</span>
          <Badge tone={errTone} size="xs" className="font-mono tabular-nums">
            {t('mon.overview.kpi.activeIssues', { count: incidents.length })}
          </Badge>
        </div>
        <div className="flex items-baseline justify-between gap-2">
          <span
            className={cn(
              'font-mono text-xl font-semibold tabular-nums',
              errTone === 'crit' ? 'text-crit-fg' : errTone === 'warn' ? 'text-warn-fg' : 'text-fg',
            )}
          >
            {errRate !== null ? f.percent(errRate) : NO_VALUE}
          </span>
          <span className={cn('font-mono text-2xs tabular-nums', critCount > 0 ? 'text-crit-fg' : 'text-faint')}>
            {t('mon.overview.kpi.criticalCount', { count: critCount })}
          </span>
        </div>
        <div className="truncate border-t border-border pt-1.5 font-mono text-2xs tabular-nums text-muted">
          {t('mon.overview.kpi.clientErrors', {
            value: clientErrRate !== null ? f.percent(clientErrRate) : NO_VALUE,
          })}
        </div>
      </button>

      {/* 4. Compute & Saturation (hiện rõ RAM MB/Limit, số tiến trình & CPU%) */}
      <button type="button" onClick={() => navigate('runtimes')} className={CARD_CLASS}>
        <div className="flex items-center justify-between gap-2">
          <span className="truncate text-xs font-medium text-muted">{t('mon.overview.kpi.saturation')}</span>
          {peakCap && peakCap.percent !== null && (
            <span className={cn('truncate font-mono text-2xs tabular-nums', peakTone === 'ok' ? 'text-faint' : TONE_CLASS[peakTone].fg)}>
              {t('mon.overview.kpi.peakCap', {
                runtime: peakCap.runtime ?? peakCap.key,
                pct: Math.round(peakCap.percent),
              })}
            </span>
          )}
        </div>
        <div className="flex items-baseline justify-between gap-2">
          <span className="font-mono text-lg font-semibold tabular-nums text-fg">
            {memMb !== null && memLimit !== null
              ? `${formatMemShort(memMb)} / ${formatMemShort(memLimit)}`
              : memMb !== null
                ? formatMemShort(memMb)
                : NO_VALUE}
          </span>
          {runningRt !== null && totalRt !== null && (
            <span className="shrink-0 font-mono text-2xs tabular-nums text-faint">
              {t('mon.overview.kpi.runtimesUp', { running: runningRt, total: totalRt })}
            </span>
          )}
        </div>
        <div className="grid grid-cols-2 gap-2 border-t border-border pt-1.5">
          <div className="flex items-center gap-1.5">
            <span className="text-2xs text-muted">{t('mon.overview.kpi.cpu')}</span>
            <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-panel-3">
              <div
                className={cn('h-full rounded-full', TONE_CLASS[satTone(cpuPct)].bg)}
                style={{ width: `${Math.min(100, Math.max(0, cpuPct ?? 0))}%` }}
              />
            </div>
            <span className="font-mono text-2xs tabular-nums text-fg-2">
              {cpuPct !== null ? `${cpuPct.toFixed(1)}%` : NO_VALUE}
            </span>
          </div>
          <div className="flex items-center gap-1.5">
            <span className="text-2xs text-muted">{t('mon.overview.kpi.ram')}</span>
            <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-panel-3">
              <div
                className={cn('h-full rounded-full', TONE_CLASS[satTone(ramPct)].bg)}
                style={{ width: `${Math.min(100, Math.max(0, ramPct ?? 0))}%` }}
              />
            </div>
            <span className="font-mono text-2xs tabular-nums text-fg-2">
              {ramPct !== null ? `${Math.round(ramPct)}%` : NO_VALUE}
            </span>
          </div>
        </div>
      </button>
    </div>
  );
};

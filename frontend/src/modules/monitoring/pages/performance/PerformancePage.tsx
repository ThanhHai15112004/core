import React, { useCallback, useMemo, useState } from 'react';
import {
  Activity,
  CheckCircle2,
  Database,
  HelpCircle,
  History,
  Settings2,
  XCircle,
} from 'lucide-react';
import { TIME_RANGES } from '@core/constants/ui.constants';
import { useLiveQuery, useTimeRange } from '@core/data';
import { useFormat } from '@core/hooks/useFormat';
import { useLocale } from '@core/i18n/index';
import { cn } from '@core/lib/cn';
import { NO_VALUE } from '@core/lib/format';
import { toneOf, type Tone } from '@core/theme';
import { Badge, Button, Hint } from '@core/ui/primitives';
import { PageTabs, PanelState, StatusDot, type PageTab } from '@core/ui/blocks';
import { useMonitoring } from '../../context/monitoring-context';
import { PERFORMANCE_KEYS, performanceApi } from '../../services/performance.api';
import type {
  BaselineMode,
  BudgetDto,
  BudgetKey,
  ComponentId,
  TimeseriesMetric,
} from '../../types/performance.types';
import { ComponentDetailDrawer } from './ComponentDetailDrawer';
import { PerformanceConfigDrawer } from './PerformanceConfigDrawer';
import { PerformanceEventsTab } from './PerformanceEventsTab';
import { PerformanceOverviewTab } from './PerformanceOverviewTab';
import { formatUnitValue } from './performance-format';

type PerfTabId = 'overview' | 'events';

const BUDGET_CHART_METRIC: Record<BudgetKey, TimeseriesMetric> = {
  apiP95Ms: 'latency',
  apiP99Ms: 'latency',
  errorRatePercent: 'errors',
  cpuPercent: 'cpu',
  memoryPercent: 'memory',
};

const DEFAULT_BUDGETS: readonly BudgetDto[] = [
  { key: 'apiP95Ms', target: 200, current: null, unit: 'ms', met: null },
  { key: 'apiP99Ms', target: 500, current: null, unit: 'ms', met: null },
  { key: 'errorRatePercent', target: 1, current: null, unit: '%', met: null },
  { key: 'cpuPercent', target: 75, current: null, unit: '%', met: null },
  { key: 'memoryPercent', target: 80, current: null, unit: '%', met: null },
];

export const PerformancePage: React.FC = () => {
  const { t } = useLocale();
  const f = useFormat();
  const { navigate } = useMonitoring();
  const range = useTimeRange(TIME_RANGES);

  const [tab, setTab] = useState<PerfTabId>('overview');
  const [metric, setMetric] = useState<TimeseriesMetric>('latency');
  const [compare, setCompare] = useState<TimeseriesMetric | null>('dbLatency');
  const [baseline, setBaseline] = useState<BaselineMode | null>(null);
  const [selectedComponentId, setSelectedComponentId] = useState<ComponentId | null>(null);
  const [configOpen, setConfigOpen] = useState(false);

  const overviewQuery = useLiveQuery(
    PERFORMANCE_KEYS.overview(range),
    () => performanceApi.getOverview(range),
    { tier: 'live' },
  );

  const eventsQuery = useLiveQuery(
    PERFORMANCE_KEYS.events(range),
    () => performanceApi.getEvents(range),
    { tier: 'live', enabled: tab === 'events' },
  );

  const overview = overviewQuery.data;
  const statusLevel = overview?.status.level ?? 'unknown';
  const statusTone: Tone = toneOf(statusLevel);
  const bottlenecksCount = overview?.bottlenecks.length ?? 0;
  const hasCriticalBottleneck =
    overview?.bottlenecks.some((b) => b.severity === 'critical') ?? false;
  const budgets = overview?.budgets ?? DEFAULT_BUDGETS;

  const handleBudgetClick = useCallback((key: BudgetKey) => {
    const mapped = BUDGET_CHART_METRIC[key];
    setMetric(mapped);
    setCompare((prev) => (prev === mapped ? null : prev));
    setTab('overview');
  }, []);

  const tabs: PageTab<PerfTabId>[] = useMemo(
    () => [
      {
        id: 'overview',
        label: t('mon.performance.tabs.overview'),
        icon: Activity,
        count: bottlenecksCount || null,
        countTone: hasCriticalBottleneck ? 'crit' : 'warn',
      },
      {
        id: 'events',
        label: t('mon.performance.tabs.events'),
        icon: History,
        count: eventsQuery.data?.length || null,
        countTone: eventsQuery.data?.some((e) => e.severity === 'critical')
          ? 'crit'
          : eventsQuery.data?.some((e) => e.severity === 'warning')
            ? 'warn'
            : 'neutral',
      },
    ],
    [t, bottlenecksCount, hasCriticalBottleneck, eventsQuery.data],
  );

  return (
    <div className="mx-auto w-full max-w-[1600px]">
      {/* 1. Header Strip: Overall Status + 5 SLO Budget Pills + Config Gear */}
      <div className="mb-4 flex flex-col gap-3 rounded-xl border border-border bg-panel p-3.5 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex flex-wrap items-center gap-2.5">
            <Badge tone={statusTone} size="sm">
              <StatusDot tone={statusTone} size="xs" />
              <span>{t(`mon.performance.status.${statusLevel}`)}</span>
            </Badge>

            <span className="text-xs font-medium text-fg-2">
              {bottlenecksCount > 0
                ? t('mon.performance.header.bottlenecksActive', { count: bottlenecksCount })
                : overview
                  ? t('mon.performance.header.allHealthy')
                  : t('mon.performance.header.statusTitle')}
            </span>

            {overview?.telemetry.database === 'unavailable' && (
              <Badge tone="warn" size="xs">
                <Database className="size-3" />
                <span>{t('mon.performance.common.dbUnavailable')}</span>
              </Badge>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {overview && (
              <Badge tone="unknown" size="xs" className="font-mono tabular-nums">
                {t('mon.performance.common.windowMin', { min: overview.settings.windowMin })}
              </Badge>
            )}
            <Badge tone="unknown" size="xs">
              {t('mon.performance.common.readOnlyEnv')}
            </Badge>
            <Button size="xs" variant="secondary" onClick={() => setConfigOpen(true)}>
              <Settings2 className="size-3.5" />
              <span>{t('mon.performance.common.configBtn')}</span>
            </Button>
          </div>
        </div>

        {/* 5 Interactive SLO Budget Pills */}
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5">
          {budgets.map((b) => {
            const pillTone: Tone = b.met === null ? 'unknown' : b.met ? 'ok' : 'crit';
            const isActiveMetric = tab === 'overview' && metric === BUDGET_CHART_METRIC[b.key];
            const stateLabel =
              b.met === null
                ? t('mon.performance.header.sloNoData')
                : b.met
                  ? t('mon.performance.header.sloPass')
                  : t('mon.performance.header.sloBreach');

            return (
              <Hint
                key={b.key}
                content={`${t(`mon.performance.budgets.${b.key}.label`)} — ${t('mon.performance.header.sloClickHint')}`}
              >
                <button
                  type="button"
                  onClick={() => handleBudgetClick(b.key)}
                  className={cn(
                    'flex items-center justify-between gap-2 rounded-xl border px-3 py-2 text-left transition-all',
                    b.met === false
                      ? 'border-crit-border/70 bg-crit-bg/40 hover:bg-crit-bg/60'
                      : b.met === true
                        ? 'border-border bg-panel-2/70 hover:border-border-strong hover:bg-panel-2'
                        : 'border-border/70 bg-panel-2/40 hover:border-border-strong',
                    isActiveMetric && 'ring-1 ring-primary/60',
                  )}
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      {b.met === true ? (
                        <CheckCircle2 className="size-3.5 shrink-0 text-ok-fg" />
                      ) : b.met === false ? (
                        <XCircle className="size-3.5 shrink-0 text-crit-fg" />
                      ) : (
                        <HelpCircle className="size-3.5 shrink-0 text-muted" />
                      )}
                      <span className="truncate text-xs font-semibold text-fg">
                        {t(`mon.performance.budgets.${b.key}.short`)}
                      </span>
                    </div>
                    <div className="mt-1 flex items-baseline gap-1.5 font-mono tabular-nums">
                      <span
                        className={cn(
                          'text-xs font-semibold',
                          b.met === false
                            ? 'text-crit-fg'
                            : b.met === true
                              ? 'text-fg'
                              : 'text-muted',
                        )}
                      >
                        {b.current !== null ? formatUnitValue(b.current, b.unit, f) : NO_VALUE}
                      </span>
                      <span className="text-2xs text-muted">
                        {t(`mon.performance.budgets.${b.key}.target`, {
                          target: b.target,
                          unit: b.unit,
                        })}
                      </span>
                    </div>
                  </div>

                  <Badge tone={pillTone} size="xs" className="shrink-0">
                    {stateLabel}
                  </Badge>
                </button>
              </Hint>
            );
          })}
        </div>
      </div>

      {/* 2. Flat 2 Tabs */}
      <PageTabs tabs={tabs} value={tab} onChange={setTab} />

      {/* 3. Tab Views */}
      {overviewQuery.error && !overview && tab === 'overview' ? (
        <div className="rounded-xl border border-border bg-panel p-4">
          <PanelState
            status="error"
            error={overviewQuery.error}
            onRetry={() => void overviewQuery.refetch()}
          />
        </div>
      ) : (
        <>
          {tab === 'overview' && (
            <PerformanceOverviewTab
              range={range}
              overview={overview}
              loading={overviewQuery.isPending && !overview}
              metric={metric}
              compare={compare}
              baseline={baseline}
              onMetricChange={setMetric}
              onCompareChange={setCompare}
              onBaselineChange={setBaseline}
              onSelectComponent={setSelectedComponentId}
              onNavigate={navigate}
            />
          )}

          {tab === 'events' && (
            <PerformanceEventsTab
              events={eventsQuery.data}
              loading={eventsQuery.isPending}
              error={eventsQuery.error}
              onRetry={() => void eventsQuery.refetch()}
              onNavigate={navigate}
            />
          )}
        </>
      )}

      {/* 4. Slide-over Component Detail Drawer */}
      <ComponentDetailDrawer
        open={Boolean(selectedComponentId)}
        onOpenChange={(o) => {
          if (!o) setSelectedComponentId(null);
        }}
        componentId={selectedComponentId}
        range={range}
        onNavigate={navigate}
      />

      {/* 5. Read-only Env Configuration Drawer (12 PERF_* vars) */}
      <PerformanceConfigDrawer
        open={configOpen}
        onOpenChange={setConfigOpen}
        overview={overview}
      />
    </div>
  );
};

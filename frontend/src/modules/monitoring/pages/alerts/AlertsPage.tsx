import React, { useMemo, useState } from 'react';
import {
  Activity,
  BellRing,
  Layers,
  ListChecks,
  Play,
  Plus,
  Settings2,
} from 'lucide-react';
import { toast } from 'sonner';
import { useAppMutation, useLiveQuery, useTimeRange } from '@core/data';
import { useFormat } from '@core/hooks/useFormat';
import { useLocale } from '@core/i18n/index';
import { cn } from '@core/lib/cn';
import { NO_VALUE } from '@core/lib/format';
import { Badge, Button } from '@core/ui/primitives';
import { PageTabs, StatusDot, type PageTab } from '@core/ui/blocks';
import { METRICS_RANGES } from '../../constants/navigation';
import { METRICS_OPS_KEYS, metricsOpsApi } from '../../services/metrics-ops.api';
import type { AlertEventView, AlertRuleView } from '../../types/metrics-ops.types';
import { AlertEventDetailDrawer } from './AlertEventDetailDrawer';
import { AlertEventsTab } from './AlertEventsTab';
import { AlertRuleFormDrawer } from './AlertRuleFormDrawer';
import { AlertRulesTab } from './AlertRulesTab';
import { AlertRuleTestDrawer } from './AlertRuleTestDrawer';
import { DiagnosticsTab } from './DiagnosticsTab';
import { MetricsConfigDrawer } from './MetricsConfigDrawer';

type AlertsTabId = 'events' | 'rules' | 'diagnostics';

export const AlertsPage: React.FC = () => {
  const { t } = useLocale();
  const f = useFormat();
  const range = useTimeRange(METRICS_RANGES);

  const [tab, setTab] = useState<AlertsTabId>('events');
  const [selectedEvent, setSelectedEvent] = useState<AlertEventView | null>(null);
  const [formRule, setFormRule] = useState<AlertRuleView | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [testingRule, setTestingRule] = useState<AlertRuleView | null>(null);
  const [configOpen, setConfigOpen] = useState(false);

  const overviewQuery = useLiveQuery(
    METRICS_OPS_KEYS.overview(range),
    () => metricsOpsApi.getOverview(range),
    { tier: 'live' },
  );

  const allRulesSummaryQuery = useLiveQuery(
    METRICS_OPS_KEYS.rules({ page: 1, limit: 1 }),
    () => metricsOpsApi.listRules({ page: 1, limit: 1 }),
    { tier: 'slow' },
  );

  const enabledRulesSummaryQuery = useLiveQuery(
    METRICS_OPS_KEYS.rules({ page: 1, limit: 1, isEnabled: true }),
    () => metricsOpsApi.listRules({ page: 1, limit: 1, isEnabled: true }),
    { tier: 'slow' },
  );

  const evaluateMut = useAppMutation({
    mutationFn: metricsOpsApi.evaluateNow,
    invalidate: [METRICS_OPS_KEYS.all],
    success: false,
    error: t('mon.alerts.header.evaluateError'),
    onSuccess: (res) => {
      toast.success(
        t('mon.alerts.header.evaluateSuccess', {
          rules: res.evaluatedRules,
          firing: res.firingCount,
          firedNew: res.firedNew,
          resolved: res.autoResolved,
        }),
      );
    },
  });

  const overview = overviewQuery.data;
  const activeAlerts = overview?.activeAlerts;
  const totalFiring = activeAlerts?.total ?? 0;
  const critCount = activeAlerts?.critical ?? 0;
  const warnCount = activeAlerts?.warning ?? 0;
  const infoCount = activeAlerts?.info ?? 0;

  const totalRules = allRulesSummaryQuery.data?.meta?.total ?? null;
  const enabledRules = enabledRulesSummaryQuery.data?.meta?.total ?? null;

  const firingTone = critCount > 0 ? 'crit' : warnCount > 0 ? 'warn' : infoCount > 0 ? 'info' : 'ok';

  const tabs: PageTab<AlertsTabId>[] = useMemo(
    () => [
      {
        id: 'events',
        label: t('mon.alerts.tabs.events'),
        icon: BellRing,
        count: totalFiring || null,
        countTone: critCount > 0 ? 'crit' : warnCount > 0 ? 'warn' : 'neutral',
      },
      {
        id: 'rules',
        label: t('mon.alerts.tabs.rules'),
        icon: ListChecks,
        count: totalRules,
        countTone: 'neutral',
      },
      {
        id: 'diagnostics',
        label: t('mon.alerts.tabs.diagnostics'),
        icon: Layers,
      },
    ],
    [t, totalFiring, critCount, warnCount, totalRules],
  );

  const openCreateRule = () => {
    setFormRule(null);
    setFormOpen(true);
  };

  const openEditRule = (rule: AlertRuleView) => {
    setFormRule(rule);
    setFormOpen(true);
  };

  return (
    <div className="mx-auto w-full max-w-[1600px]">
      {/* 1. Compact Header Strip: Firing KPI + Active Rules + Telemetry Source + Actions */}
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-panel p-3.5 shadow-sm">
        <div className="grid flex-1 grid-cols-1 gap-3 sm:grid-cols-3">
          {/* Firing (Crit / Warn / Info) */}
          <button
            type="button"
            onClick={() => setTab('events')}
            className={cn(
              'flex items-center justify-between gap-3 rounded-xl border px-3.5 py-2.5 text-left transition-colors',
              critCount > 0
                ? 'border-crit-border/70 bg-crit-bg/40 hover:bg-crit-bg/60'
                : warnCount > 0
                  ? 'border-warn-border/70 bg-warn-bg/40 hover:bg-warn-bg/60'
                  : 'border-border bg-panel-2/70 hover:border-border-strong',
            )}
          >
            <div className="min-w-0">
              <div className="text-2xs font-medium uppercase tracking-wide text-muted">
                {t('mon.alerts.header.firingTitle')}
              </div>
              <div className="mt-1 flex items-center gap-2">
                <span className="font-mono text-md font-semibold tabular-nums text-fg">
                  {overview ? f.compact(totalFiring) : NO_VALUE}
                </span>
                <Badge tone={firingTone} size="xs">
                  <StatusDot tone={firingTone} size="xs" />
                  <span className="tabular-nums">
                    {totalFiring > 0
                      ? t('mon.alerts.header.firingBreakdown', {
                          crit: critCount,
                          warn: warnCount,
                          info: infoCount,
                        })
                      : t('mon.alerts.header.firingHealthy')}
                  </span>
                </Badge>
              </div>
            </div>
            <BellRing className="size-5 shrink-0 text-muted" />
          </button>

          {/* Active Rules */}
          <button
            type="button"
            onClick={() => setTab('rules')}
            className="flex items-center justify-between gap-3 rounded-xl border border-border bg-panel-2/70 px-3.5 py-2.5 text-left transition-colors hover:border-border-strong"
          >
            <div className="min-w-0">
              <div className="text-2xs font-medium uppercase tracking-wide text-muted">
                {t('mon.alerts.header.rulesTitle')}
              </div>
              <div className="mt-1 font-mono text-md font-semibold tabular-nums text-fg">
                {enabledRules !== null ? f.compact(enabledRules) : NO_VALUE}
              </div>
              <div className="mt-0.5 text-2xs tabular-nums text-muted">
                {enabledRules !== null && totalRules !== null
                  ? t('mon.alerts.header.rulesSub', {
                      enabled: enabledRules,
                      total: totalRules,
                    })
                  : NO_VALUE}
              </div>
            </div>
            <ListChecks className="size-5 shrink-0 text-muted" />
          </button>

          {/* Telemetry Source */}
          <div className="flex items-center justify-between gap-3 rounded-xl border border-border bg-panel-2/70 px-3.5 py-2.5">
            <div className="min-w-0">
              <div className="text-2xs font-medium uppercase tracking-wide text-muted">
                {t('mon.alerts.header.sourceTitle')}
              </div>
              <div className="mt-1 flex items-center gap-2">
                <Badge tone={overview?.source === 'prometheus' ? 'ok' : 'info'} size="xs">
                  <StatusDot tone={overview?.source === 'prometheus' ? 'ok' : 'info'} size="xs" />
                  <span>
                    {overview
                      ? t(
                          overview.source === 'prometheus'
                            ? 'mon.alerts.header.sourcePrometheus'
                            : 'mon.alerts.header.sourceLocal',
                        )
                      : NO_VALUE}
                  </span>
                </Badge>
              </div>
              <div className="mt-1 text-2xs tabular-nums text-muted">
                {overview
                  ? t('mon.alerts.header.sourceHint', { min: overview.rangeMinutes })
                  : NO_VALUE}
              </div>
            </div>
            <Activity className="size-5 shrink-0 text-muted" />
          </div>
        </div>

        {/* Right Actions */}
        <div className="flex flex-wrap items-center gap-2">
          <Button size="sm" variant="ghost" onClick={() => setConfigOpen(true)}>
            <Settings2 className="size-4" />
            <span>{t('mon.alerts.common.configBtn')}</span>
          </Button>
          <Button
            size="sm"
            variant="secondary"
            disabled={evaluateMut.isPending}
            onClick={() => evaluateMut.mutate()}
          >
            <Play className="size-3.5" />
            <span>
              {t(
                evaluateMut.isPending
                  ? 'mon.alerts.common.evaluating'
                  : 'mon.alerts.common.evaluateNow',
              )}
            </span>
          </Button>
          <Button size="sm" variant="primary" onClick={openCreateRule}>
            <Plus className="size-4" />
            <span>{t('mon.alerts.common.newRule')}</span>
          </Button>
        </div>
      </div>

      {/* 2. Flat 3 Tabs */}
      <PageTabs tabs={tabs} value={tab} onChange={setTab} />

      {/* 3. Active Tab Content */}
      {tab === 'events' && <AlertEventsTab onSelectEvent={setSelectedEvent} />}

      {tab === 'rules' && (
        <AlertRulesTab
          onCreateRule={openCreateRule}
          onEditRule={openEditRule}
          onTestRule={setTestingRule}
        />
      )}

      {tab === 'diagnostics' && (
        <DiagnosticsTab
          range={range}
          active={tab === 'diagnostics'}
          overview={overview}
        />
      )}

      {/* 4. Slide-over Drawers */}
      <AlertEventDetailDrawer
        event={selectedEvent}
        open={Boolean(selectedEvent)}
        onOpenChange={(o) => {
          if (!o) setSelectedEvent(null);
        }}
      />

      <AlertRuleFormDrawer
        open={formOpen}
        onOpenChange={(o) => {
          setFormOpen(o);
          if (!o) setFormRule(null);
        }}
        rule={formRule}
      />

      <AlertRuleTestDrawer
        rule={testingRule}
        open={Boolean(testingRule)}
        onOpenChange={(o) => {
          if (!o) setTestingRule(null);
        }}
      />

      <MetricsConfigDrawer open={configOpen} onOpenChange={setConfigOpen} />
    </div>
  );
};

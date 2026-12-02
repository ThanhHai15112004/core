import React, { useMemo, useState } from 'react';
import {
  Activity,
  Cpu,
  HardDrive,
  RefreshCw,
  RotateCcw,
  Server,
  Sliders,
  SlidersHorizontal,
} from 'lucide-react';
import { useLiveQuery, useTimeRange } from '@core/data';
import { useFormat } from '@core/hooks/useFormat';
import { useLocale } from '@core/i18n/index';
import { NO_VALUE } from '@core/lib/format';
import { type Tone } from '@core/theme';
import { Badge, Button } from '@core/ui/primitives';
import {
  ConfirmDialog,
  PageTabs,
  StatGrid,
  StatTile,
  type PageTab,
} from '@core/ui/blocks';
import { OVERVIEW_RANGES } from '../../constants/navigation';
import { useMonitoring } from '../../context/monitoring-context';
import { RUNTIMES_KEYS, runtimesApi } from '../../services/runtimes.api';
import type { AutoscalingTarget, RuntimeSummaryDto } from '../../types/runtimes.types';
import { AutoscalingHpaDrawer } from './AutoscalingHpaDrawer';
import { AutoscalingTab } from './AutoscalingTab';
import { RuntimeDetailDrawer, type RuntimeDrawerTab } from './RuntimeDetailDrawer';
import { RuntimeProcessesTab } from './RuntimeProcessesTab';
import { ScalingSettingsDrawer } from './ScalingSettingsDrawer';
import { useRuntimeCommand } from './useRuntimeCommand';

type RuntimesTabId = 'processes' | 'autoscaling';

export const RuntimesPage: React.FC = () => {
  const { t } = useLocale();
  const f = useFormat();
  const { navigate } = useMonitoring();
  const range = useTimeRange(OVERVIEW_RANGES);

  const [tab, setTab] = useState<RuntimesTabId>('processes');
  const [drawerRuntimeId, setDrawerRuntimeId] = useState<string | null>(null);
  const [drawerTab, setDrawerTab] = useState<RuntimeDrawerTab>('overview');
  const [stopTarget, setStopTarget] = useState<RuntimeSummaryDto | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [hpaOpen, setHpaOpen] = useState(false);
  const [hpaTarget, setHpaTarget] = useState<AutoscalingTarget>('api');

  const overviewQuery = useLiveQuery(RUNTIMES_KEYS.overview, runtimesApi.getOverview, {
    tier: 'live',
  });
  const metricsQuery = useLiveQuery(
    RUNTIMES_KEYS.metricsAll(range),
    () => runtimesApi.getAllMetrics(range),
    { tier: 'live', enabled: tab === 'processes' },
  );
  const autoscalingQuery = useLiveQuery(
    RUNTIMES_KEYS.autoscaling,
    runtimesApi.getAutoscaling,
    { tier: 'slow', enabled: tab === 'autoscaling' || settingsOpen },
  );

  const { activeCommand, isDispatching, startRuntime, stopRuntime } = useRuntimeCommand();

  const overview = overviewQuery.data;
  const summary = overview?.summary;
  const cli = overview?.cli;
  const autoscaling = autoscalingQuery.data;

  const runningTone: Tone = !summary
    ? 'unknown'
    : summary.down > 0
      ? 'crit'
      : summary.warnings > 0
        ? 'warn'
        : 'ok';

  const runningSub = !summary
    ? NO_VALUE
    : summary.down > 0
      ? t('mon.runtimes.kpi.runningSubDown', { down: summary.down })
      : summary.warnings > 0
        ? t('mon.runtimes.kpi.runningSubWarn', { warnings: summary.warnings })
        : t('mon.runtimes.kpi.runningSubOk');

  const drawerSummary = useMemo(
    () => overview?.runtimes.find((r) => r.id === drawerRuntimeId),
    [overview?.runtimes, drawerRuntimeId],
  );

  const tabs: PageTab<RuntimesTabId>[] = useMemo(
    () => [
      {
        id: 'processes',
        label: t('mon.runtimes.tabs.processes'),
        icon: Server,
        count: summary && summary.down + summary.warnings > 0 ? summary.down + summary.warnings : null,
        countTone: summary && summary.down > 0 ? 'crit' : 'warn',
      },
      {
        id: 'autoscaling',
        label: t('mon.runtimes.tabs.autoscaling'),
        icon: Sliders,
      },
    ],
    [t, summary],
  );

  const handleOpenDrawer = (runtimeId: string, nextTab: RuntimeDrawerTab = 'overview') => {
    setDrawerRuntimeId(runtimeId);
    setDrawerTab(nextTab);
  };

  const handleOpenHpa = (target: AutoscalingTarget) => {
    setHpaTarget(target);
    setHpaOpen(true);
  };

  const overriddenCount = autoscaling?.overriddenKeys.length ?? 0;

  return (
    <div className="mx-auto w-full max-w-[1600px]">
      {/* 1. Top 4 KPI Cards */}
      <StatGrid
        columns={4}
        className="mb-4 grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-2 xl:grid-cols-4"
      >
        <StatTile
          icon={<Activity className="size-5" />}
          iconTone={runningTone}
          tone={runningTone}
          label={t('mon.runtimes.kpi.running')}
          value={summary ? `${summary.running} / ${summary.total}` : NO_VALUE}
          sub={runningSub}
          loading={overviewQuery.isPending && !overview}
          className={runningTone === 'crit' ? 'border-crit-border/60' : undefined}
          onClick={() => setTab('processes')}
        />

        <StatTile
          icon={<RotateCcw className="size-5" />}
          iconTone={summary && summary.restartsToday > 0 ? 'warn' : 'ok'}
          tone={summary && summary.restartsToday > 0 ? 'warn' : 'ok'}
          label={t('mon.runtimes.kpi.restartsToday')}
          value={summary ? String(summary.restartsToday) : NO_VALUE}
          sub={
            cli
              ? t('mon.runtimes.kpi.restartsSubCli', {
                  executions: cli.executionsToday,
                  failures: cli.failuresToday,
                })
              : NO_VALUE
          }
          loading={overviewQuery.isPending && !overview}
          onClick={() => setTab('processes')}
        />

        <StatTile
          icon={<Cpu className="size-5" />}
          iconTone="info"
          tone="info"
          label={t('mon.runtimes.kpi.totalCpu')}
          value={summary ? f.percent(summary.totalCpuPercent) : NO_VALUE}
          sub={
            overview?.thresholds
              ? t('mon.runtimes.kpi.totalCpuSub', { threshold: overview.thresholds.cpuPercent })
              : NO_VALUE
          }
          loading={overviewQuery.isPending && !overview}
        />

        <StatTile
          icon={<HardDrive className="size-5" />}
          iconTone="info"
          tone="info"
          label={t('mon.runtimes.kpi.totalRam')}
          value={
            summary?.totalMemoryMb !== null && summary?.totalMemoryMb !== undefined
              ? t('mon.runtimes.common.mbValue', { mb: Math.round(summary.totalMemoryMb) })
              : NO_VALUE
          }
          inlineNote={
            summary?.totalMemoryLimitMb
              ? t('mon.runtimes.kpi.totalRamLimit', { limit: Math.round(summary.totalMemoryLimitMb) })
              : undefined
          }
          inlineNoteTone="unknown"
          sub={t('mon.runtimes.kpi.totalRamSubSettings', { count: 22 })}
          loading={overviewQuery.isPending && !overview}
          onClick={() => setSettingsOpen(true)}
        />
      </StatGrid>

      {/* 2. Active Command Progress Banner */}
      {activeCommand && (
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-info-border bg-info-bg/50 px-4 py-2.5 text-xs text-info-fg shadow-sm">
          <div className="flex items-center gap-2">
            <RefreshCw className="size-3.5 animate-spin" />
            <span className="font-semibold">
              {t(
                activeCommand.action === 'start'
                  ? 'mon.runtimes.command.startingLabel'
                  : 'mon.runtimes.command.stoppingLabel',
                { name: activeCommand.runtimeName },
              )}
            </span>
          </div>
          <Badge tone="info" size="xs">
            {t(
              activeCommand.status === 'accepted'
                ? 'mon.runtimes.command.statusAccepted'
                : 'mon.runtimes.command.statusPending',
            )}
          </Badge>
        </div>
      )}

      {/* 3. 2 Flat Tabs + Scaling Settings (22) */}
      <PageTabs
        tabs={tabs}
        value={tab}
        onChange={setTab}
        trailing={
          <div className="flex items-center gap-2">
            {overriddenCount > 0 && (
              <Badge tone="warn" size="xs" className="hidden sm:inline-flex">
                {t('mon.runtimes.common.overriddenCount', { count: overriddenCount })}
              </Badge>
            )}
            <Button size="xs" variant="secondary" onClick={() => setSettingsOpen(true)}>
              <SlidersHorizontal />
              <span>{t('mon.runtimes.common.scalingSettings', { count: 22 })}</span>
            </Button>
          </div>
        }
      />

      {/* 4. Tab Content */}
      {tab === 'processes' && (
        <RuntimeProcessesTab
          overview={overview}
          overviewLoading={overviewQuery.isPending}
          overviewError={overviewQuery.error}
          onRetryOverview={() => void overviewQuery.refetch()}
          range={range}
          metrics={metricsQuery.data}
          metricsError={metricsQuery.error}
          onRetryMetrics={() => void metricsQuery.refetch()}
          activeCommandRuntimeId={activeCommand?.runtimeId ?? null}
          isBusy={isDispatching}
          onOpenDrawer={handleOpenDrawer}
          onStartRuntime={(rt) => startRuntime(rt.id, rt.name)}
          onRequestStopRuntime={(rt) => setStopTarget(rt)}
        />
      )}

      {tab === 'autoscaling' && (
        <AutoscalingTab
          autoscaling={autoscaling}
          loading={autoscalingQuery.isPending}
          error={autoscalingQuery.error}
          onRetry={() => void autoscalingQuery.refetch()}
          onOpenSettings={() => setSettingsOpen(true)}
          onOpenHpa={handleOpenHpa}
          onNavigate={navigate}
        />
      )}

      {/* 5. Slide-over Drawers & Stop Safety Dialog */}
      <RuntimeDetailDrawer
        open={Boolean(drawerRuntimeId)}
        onOpenChange={(o) => {
          if (!o) setDrawerRuntimeId(null);
        }}
        runtimeId={drawerRuntimeId}
        summaryFallback={drawerSummary}
        activeTab={drawerTab}
        onTabChange={setDrawerTab}
        isBusy={isDispatching || activeCommand?.runtimeId === drawerRuntimeId}
        onStartRuntime={(rt) => startRuntime(rt.id, rt.name)}
        onRequestStopRuntime={(rt) => setStopTarget(rt)}
        onOpenFullLogs={() => {
          setDrawerRuntimeId(null);
          navigate('logs');
        }}
      />

      <AutoscalingHpaDrawer
        open={hpaOpen}
        onOpenChange={setHpaOpen}
        target={hpaTarget}
        onTargetChange={setHpaTarget}
      />

      <ScalingSettingsDrawer
        open={settingsOpen}
        onOpenChange={setSettingsOpen}
        autoscaling={autoscaling}
      />

      <ConfirmDialog
        open={Boolean(stopTarget)}
        onOpenChange={(o) => {
          if (!o) setStopTarget(null);
        }}
        tone="danger"
        typeToConfirm="STOP"
        title={t('mon.runtimes.stopDialog.title', { name: stopTarget?.name ?? NO_VALUE })}
        description={t('mon.runtimes.stopDialog.description')}
        impact={[
          t('mon.runtimes.stopDialog.impact1', { name: stopTarget?.name ?? NO_VALUE }),
          t('mon.runtimes.stopDialog.impact2'),
        ]}
        confirmLabel={t('mon.runtimes.stopDialog.confirmLabel')}
        loading={isDispatching}
        onConfirm={() => {
          if (!stopTarget) return;
          const target = stopTarget;
          setStopTarget(null);
          void stopRuntime(target.id, target.name);
        }}
      />
    </div>
  );
};

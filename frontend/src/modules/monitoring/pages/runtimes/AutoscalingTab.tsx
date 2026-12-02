import React, { useMemo } from 'react';
import {
  Activity,
  ArrowRight,
  ArrowUpRight,
  Boxes,
  Database,
  FileCode2,
  Globe,
  SlidersHorizontal,
} from 'lucide-react';
import { useFormat } from '@core/hooks/useFormat';
import { useLocale } from '@core/i18n/index';
import { cn } from '@core/lib/cn';
import { formatUptime, NO_VALUE } from '@core/lib/format';
import { TONE_CLASS, type Tone } from '@core/theme';
import { Badge, Button } from '@core/ui/primitives';
import {
  DataTable,
  Panel,
  PanelState,
  RelativeTime,
  StatusDot,
  UsageBar,
  type ColumnDef,
} from '@core/ui/blocks';
import type { MonitoringPageId } from '../../constants/navigation';
import type {
  AutoscalingAction,
  AutoscalingOverviewDto,
  AutoscalingQueueBacklogItemDto,
  AutoscalingSignalEvaluationDto,
  AutoscalingTarget,
  AutoscalingWorkloadStatusDto,
} from '../../types/runtimes.types';
import { AutoscalingSimulatorPanel } from './AutoscalingSimulatorPanel';

function actionTone(action: AutoscalingAction): Tone {
  if (action === 'scale_up') return 'warn';
  if (action === 'scale_down') return 'info';
  return 'ok';
}

function signalUtilizationPercent(
  sig: AutoscalingSignalEvaluationDto,
  currentReplicas: number,
): number | null {
  if (sig.currentValue === null) return null;
  if (sig.signal === 'cpu' || sig.signal === 'memory') {
    return Math.min(100, sig.currentValue);
  }
  if (sig.utilizationRatio !== null) {
    return Math.min(100, Math.round(sig.utilizationRatio * 100));
  }
  const denom = sig.targetPerInstance * Math.max(1, currentReplicas);
  if (denom <= 0) return null;
  return Math.min(100, Math.round((sig.currentValue / denom) * 100));
}

const DB_RISK_BORDER: Record<'ok' | 'warn' | 'crit', string> = {
  ok: 'border-l-ok',
  warn: 'border-l-warn',
  crit: 'border-l-crit border-crit-border/60',
};

interface AutoscalingTabProps {
  autoscaling: AutoscalingOverviewDto | undefined;
  loading: boolean;
  error: unknown;
  onRetry: () => void;
  onOpenSettings: () => void;
  onOpenHpa: (target: AutoscalingTarget) => void;
  onNavigate: (page: MonitoringPageId) => void;
}

export const AutoscalingTab: React.FC<AutoscalingTabProps> = ({
  autoscaling,
  loading,
  error,
  onRetry,
  onOpenSettings,
  onOpenHpa,
  onNavigate,
}) => {
  const { t } = useLocale();
  const f = useFormat();

  const queueColumns = useMemo<ColumnDef<AutoscalingQueueBacklogItemDto>[]>(
    () => [
      {
        id: 'queue',
        header: t('mon.health.queuesTable.colQueue'),
        accessorKey: 'queue',
        meta: { mono: true, truncate: true },
      },
      {
        id: 'waiting',
        header: t('mon.runtimes.autoscaling.queueWaiting'),
        accessorKey: 'waiting',
        meta: { align: 'right', mono: true },
      },
      {
        id: 'delayed',
        header: t('mon.runtimes.autoscaling.queueDelayed'),
        accessorKey: 'delayed',
        meta: { align: 'right', mono: true },
      },
      {
        id: 'active',
        header: t('mon.runtimes.autoscaling.queueActive'),
        accessorKey: 'active',
        meta: { align: 'right', mono: true },
      },
      {
        id: 'backlog',
        header: t('mon.runtimes.autoscaling.queueBacklog'),
        accessorKey: 'backlog',
        meta: { align: 'right', mono: true },
        cell: ({ row }) => (
          <span className={cn('font-semibold', row.original.backlog > 0 ? 'text-warn-fg' : 'text-fg')}>
            {row.original.backlog}
          </span>
        ),
      },
      {
        id: 'workers',
        header: t('mon.runtimes.autoscaling.queueWorkers'),
        accessorKey: 'workers',
        meta: { align: 'right', mono: true },
      },
    ],
    [t],
  );

  if (loading && !autoscaling) {
    return (
      <Panel title={t('mon.runtimes.tabs.autoscaling')} icon={<Activity className="size-4" />}>
        <PanelState status="loading" skeleton="block" />
      </Panel>
    );
  }

  if (error && !autoscaling) {
    return (
      <Panel title={t('mon.runtimes.tabs.autoscaling')} icon={<Activity className="size-4" />}>
        <PanelState status="error" error={error} onRetry={onRetry} />
      </Panel>
    );
  }

  if (!autoscaling) return null;

  const db = autoscaling.databaseImpact;
  const dbTone: Tone = db.risk;
  const isOverride = autoscaling.configSource === 'settings_override';

  return (
    <div className="flex flex-col gap-4">
      {/* Top Status Strip */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border bg-panel px-4 py-2.5 shadow-sm">
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <Badge tone={autoscaling.enabled ? 'ok' : 'warn'} size="xs">
            <StatusDot tone={autoscaling.enabled ? 'ok' : 'warn'} size="xs" />
            <span>
              {t(
                autoscaling.enabled
                  ? 'mon.runtimes.autoscaling.enabledBadge'
                  : 'mon.runtimes.autoscaling.disabledBadge',
              )}
            </span>
          </Badge>

          <Badge tone={isOverride ? 'info' : undefined} size="xs">
            {isOverride
              ? t('mon.runtimes.autoscaling.sourceOverride', {
                  count: autoscaling.overriddenKeys.length,
                })
              : t('mon.runtimes.autoscaling.sourceEnv')}
          </Badge>

          <Badge size="xs" className="tabular-nums">
            {t('mon.runtimes.autoscaling.toleranceLabel', { value: autoscaling.tolerancePercent })}
          </Badge>

          <span className="flex items-center gap-1.5 text-muted">
            <span>{t('mon.runtimes.autoscaling.collectedAt')}</span>
            <RelativeTime value={autoscaling.collectedAt} className="text-fg-2" />
          </span>
        </div>

        <Button size="xs" variant="primary" onClick={onOpenSettings}>
          <SlidersHorizontal />
          <span>{t('mon.runtimes.common.scalingSettings', { count: 22 })}</span>
        </Button>
      </div>

      {/* DB Connection Pool Impact Alert & Budget Bar */}
      <Panel
        title={t('mon.runtimes.autoscaling.dbImpactTitle')}
        icon={<Database className="size-4" />}
        hint={t('mon.runtimes.autoscaling.dbImpactHint')}
        className={cn('border-l-[3px]', DB_RISK_BORDER[db.risk])}
        actions={
          <Badge tone={dbTone} size="xs">
            <StatusDot tone={dbTone} size="xs" />
            <span>
              {t(
                db.risk === 'crit'
                  ? 'mon.runtimes.autoscaling.dbRiskCrit'
                  : db.risk === 'warn'
                    ? 'mon.runtimes.autoscaling.dbRiskWarn'
                    : 'mon.runtimes.autoscaling.dbRiskOk',
              )}
            </span>
          </Badge>
        }
      >
        <div className="flex flex-col gap-3">
          <p className={cn('text-xs leading-relaxed', db.risk === 'ok' ? 'text-fg-2' : TONE_CLASS[dbTone].fg)}>
            {db.message}
          </p>

          <UsageBar
            percent={db.maxBudgetPercent}
            tone={dbTone}
            label={t('mon.runtimes.autoscaling.dbMaxProjected', {
              used: db.maxProjectedConnections,
              budget: db.maxConnectionsBudget,
              pct: Math.round(db.maxBudgetPercent),
            }).split(':')[0]}
          />

          <div className="flex flex-wrap items-center gap-2 text-xs">
            <Badge size="xs" className="font-mono tabular-nums">
              {t('mon.runtimes.autoscaling.dbPerInstance', { limit: db.perInstancePoolLimit })}
            </Badge>
            <Badge size="xs" className="font-mono tabular-nums">
              {t('mon.runtimes.autoscaling.dbCurrentProjected', {
                used: db.currentProjectedConnections,
              })}
            </Badge>
            <Badge tone="info" size="xs" className="font-mono tabular-nums">
              {t('mon.runtimes.autoscaling.dbRecommendedProjected', {
                used: db.recommendedProjectedConnections,
                pct: Math.round(db.recommendedBudgetPercent),
              })}
            </Badge>
            <Badge tone={dbTone} size="xs" className="font-mono tabular-nums">
              {t('mon.runtimes.autoscaling.dbMaxProjected', {
                used: db.maxProjectedConnections,
                budget: db.maxConnectionsBudget,
                pct: Math.round(db.maxBudgetPercent),
              })}
            </Badge>
          </div>

          {(db.observedPoolUsed !== null ||
            db.observedPoolWaiting !== null ||
            db.observedDbSessions !== null) && (
            <div className="text-2xs tabular-nums text-muted">
              {t('mon.runtimes.autoscaling.dbObservedPool', {
                used: db.observedPoolUsed ?? NO_VALUE,
                waiting: db.observedPoolWaiting ?? NO_VALUE,
                sessions: db.observedDbSessions ?? NO_VALUE,
              })}
            </div>
          )}
        </div>
      </Panel>

      {/* 2 Workload Cards: API & Worker */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <WorkloadCard
          workload={autoscaling.workloads.api}
          onExportHpa={() => onOpenHpa('api')}
          formatPercent={(v) => f.percent(v)}
        />
        <WorkloadCard
          workload={autoscaling.workloads.worker}
          onExportHpa={() => onOpenHpa('worker')}
          formatPercent={(v) => f.percent(v)}
        />
      </div>

      {/* Bottom Bento Row: What-If Simulator (7) + Queues & Metrics Catalog (5) */}
      <div className="grid grid-cols-1 items-start gap-4 xl:grid-cols-12">
        <AutoscalingSimulatorPanel autoscaling={autoscaling} className="xl:col-span-7" />

        <div className="flex flex-col gap-4 xl:col-span-5">
          <Panel
            title={t('mon.runtimes.autoscaling.queuesTitle')}
            icon={<Boxes className="size-4" />}
            hint={t('mon.runtimes.autoscaling.queuesHint')}
            actions={
              <Button size="xs" variant="ghost" onClick={() => onNavigate('workers')}>
                <span>{t('mon.runtimes.autoscaling.openWorkersPage')}</span>
                <ArrowUpRight />
              </Button>
            }
          >
            <DataTable
              data={[...autoscaling.queues]}
              columns={queueColumns}
              getRowId={(row) => row.queue}
              maxHeight={220}
              emptyMessage={t('mon.runtimes.autoscaling.queuesEmpty')}
            />
          </Panel>

          <Panel
            title={t('mon.runtimes.autoscaling.metricsCatalogTitle')}
            icon={<Activity className="size-4" />}
            hint={t('mon.runtimes.autoscaling.metricsCatalogHint')}
          >
            <ul className="flex max-h-[240px] flex-col divide-y divide-border/60 overflow-y-auto pr-1">
              {autoscaling.publishedMetrics.map((m) => (
                <li key={m.name} className="flex items-start justify-between gap-2 py-2 first:pt-0 last:pb-0">
                  <div className="min-w-0 flex-1">
                    <div className="truncate font-mono text-xs font-semibold text-fg">{m.name}</div>
                    <div className="mt-0.5 text-2xs text-muted">{m.purpose}</div>
                  </div>
                  <Badge size="xs" className="shrink-0 font-mono uppercase">
                    {m.target}
                  </Badge>
                </li>
              ))}
            </ul>
          </Panel>
        </div>
      </div>
    </div>
  );
};

interface WorkloadCardProps {
  workload: AutoscalingWorkloadStatusDto;
  onExportHpa: () => void;
  formatPercent: (val: number | null) => string;
}

const WorkloadCard: React.FC<WorkloadCardProps> = ({ workload, onExportHpa, formatPercent }) => {
  const { t } = useLocale();
  const isApi = workload.target === 'api';
  const Icon = isApi ? Globe : Boxes;
  const { decision, policy, instances } = workload;
  const tone = actionTone(decision.action);

  return (
    <Panel
      title={t(
        isApi
          ? 'mon.runtimes.autoscaling.workloadApiTitle'
          : 'mon.runtimes.autoscaling.workloadWorkerTitle',
      )}
      icon={<Icon className="size-4" />}
      actions={
        <div className="flex flex-wrap items-center gap-1.5">
          <Badge size="xs" className="tabular-nums">
            {t('mon.runtimes.autoscaling.activeInstances', { count: workload.activeInstances })}
          </Badge>
          <Button size="xs" variant="secondary" onClick={onExportHpa}>
            <FileCode2 />
            <span>{t('mon.runtimes.autoscaling.exportHpaYaml')}</span>
          </Button>
        </div>
      }
    >
      <div className="flex flex-col gap-3.5">
        {/* Current -> Desired Replicas */}
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-panel-2/70 px-4 py-3">
          <div className="flex items-center gap-3">
            <div>
              <div className="text-2xs text-muted">{t('mon.runtimes.autoscaling.currentReplicas')}</div>
              <div className="font-mono text-2xl font-bold tabular-nums text-fg">
                {decision.currentReplicas}
              </div>
            </div>
            <ArrowRight className="size-5 text-muted" />
            <div>
              <div className="text-2xs text-muted">{t('mon.runtimes.autoscaling.desiredReplicas')}</div>
              <div className={cn('font-mono text-2xl font-bold tabular-nums', TONE_CLASS[tone].fg)}>
                {decision.recommendedReplicas}
              </div>
            </div>
          </div>

          <div className="flex flex-col items-end gap-1">
            <Badge tone={tone} size="sm">
              <StatusDot tone={tone} size="xs" />
              <span>{t(`mon.runtimes.autoscaling.actions.${decision.action}`)}</span>
            </Badge>
            <span className="font-mono text-2xs tabular-nums text-muted">
              {t('mon.runtimes.autoscaling.rawDesiredNote', {
                raw: decision.rawDesiredReplicas,
                clamped: decision.clampedDesiredReplicas,
              })}
            </span>
          </div>
        </div>

        {/* Decision Context Tags */}
        <div className="flex flex-wrap items-center gap-1.5">
          {decision.dominantSignal && (
            <Badge tone="info" size="xs">
              {t('mon.runtimes.autoscaling.dominantSignal', {
                signal: t(`mon.runtimes.autoscaling.signals.${decision.dominantSignal}`),
              })}
            </Badge>
          )}
          {decision.clampedBy && (
            <Badge tone="warn" size="xs">
              {t(
                decision.clampedBy === 'min'
                  ? 'mon.runtimes.autoscaling.clampedByMin'
                  : 'mon.runtimes.autoscaling.clampedByMax',
              )}
            </Badge>
          )}
          {decision.blockedReason && (
            <Badge size="xs">
              {t(`mon.runtimes.autoscaling.blockedReasons.${decision.blockedReason}`)}
            </Badge>
          )}
          {decision.cooldownActive && decision.cooldownRemainingSec > 0 && (
            <Badge tone="warn" size="xs" className="tabular-nums">
              {t('mon.runtimes.autoscaling.cooldownRemaining', { sec: decision.cooldownRemainingSec })}
            </Badge>
          )}
        </div>

        {/* Signals Breakdown */}
        <div className="flex flex-col gap-2.5">
          {decision.signals.map((sig) => {
            const pct = signalUtilizationPercent(sig, decision.currentReplicas);
            const sigValue =
              sig.currentValue === null
                ? NO_VALUE
                : sig.signal === 'cpu' || sig.signal === 'memory'
                  ? formatPercent(sig.currentValue)
                  : String(sig.currentValue);
            const targetDisplay =
              sig.signal === 'cpu' || sig.signal === 'memory'
                ? `${sig.targetPerInstance}%`
                : String(sig.targetPerInstance);

            return (
              <div key={sig.signal} className="rounded-lg border border-border/60 bg-panel-2/40 p-2.5">
                <div className="mb-1 flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span className="font-medium text-fg">
                    {t(`mon.runtimes.autoscaling.signals.${sig.signal}`)}
                  </span>
                  <span className="font-mono text-2xs tabular-nums text-muted">
                    {`${sigValue} · ${t('mon.runtimes.autoscaling.signalTarget', {
                      target: targetDisplay,
                      desired: sig.desiredReplicas ?? NO_VALUE,
                    })}`}
                  </span>
                </div>
                <UsageBar
                  percent={pct}
                  showValue={false}
                  thresholds={{ warn: 85, crit: 100 }}
                />
              </div>
            );
          })}
        </div>

        {/* Policy Summary */}
        <div className="rounded-lg bg-panel-2 px-3 py-2 font-mono text-2xs tabular-nums text-muted">
          {t('mon.runtimes.autoscaling.policySummary', {
            min: policy.minReplicas,
            max: policy.maxReplicas,
            up: policy.scaleUpMaxStep,
            down: policy.scaleDownMaxStep,
            upCd: policy.scaleUpCooldownSec,
            downCd: policy.scaleDownCooldownSec,
          })}
        </div>

        {/* Active Instances */}
        <div>
          <div className="mb-1.5 text-xs font-semibold text-muted">
            {t('mon.runtimes.autoscaling.instancesTitle')}
          </div>
          {instances.length === 0 ? (
            <p className="text-xs text-faint">{t('mon.runtimes.autoscaling.noInstances')}</p>
          ) : (
            <ul className="flex max-h-[150px] flex-col divide-y divide-border/60 overflow-y-auto rounded-lg border border-border bg-panel-2/40">
              {instances.map((inst) => (
                <li
                  key={inst.instance}
                  className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 text-xs"
                >
                  <div className="flex min-w-0 items-center gap-2">
                    <StatusDot tone={inst.state === 'running' ? 'ok' : 'warn'} size="xs" />
                    <span className="truncate font-mono font-medium text-fg">{inst.instance}</span>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 font-mono text-2xs tabular-nums text-muted">
                    <span>
                      {t('mon.runtimes.autoscaling.instanceCpu', { val: formatPercent(inst.cpuPercent) })}
                    </span>
                    <span>·</span>
                    <span>
                      {t('mon.runtimes.autoscaling.instanceRam', { val: formatPercent(inst.memoryPercent) })}
                    </span>
                    {inst.inFlightRequests !== undefined && (
                      <>
                        <span>·</span>
                        <span>
                          {t('mon.runtimes.autoscaling.instanceInFlight', {
                            val: inst.inFlightRequests ?? NO_VALUE,
                          })}
                        </span>
                      </>
                    )}
                    <span>·</span>
                    <span>{formatUptime(inst.uptimeSec)}</span>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </Panel>
  );
};

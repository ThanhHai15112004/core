import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowRight, Play, RotateCcw, Sliders } from 'lucide-react';
import { useAppMutation } from '@core/data';
import { useLocale } from '@core/i18n/index';
import { cn } from '@core/lib/cn';
import { NO_VALUE } from '@core/lib/format';
import type { Tone } from '@core/theme';
import { Badge, Button, Input } from '@core/ui/primitives';
import { Panel, StatusDot } from '@core/ui/blocks';
import { runtimesApi } from '../../services/runtimes.api';
import type {
  AutoscalingAction,
  AutoscalingOverviewDto,
  AutoscalingSimulateInput,
  AutoscalingSimulateResultDto,
  AutoscalingTarget,
} from '../../types/runtimes.types';

function actionTone(action: AutoscalingAction): Tone {
  if (action === 'scale_up') return 'warn';
  if (action === 'scale_down') return 'info';
  return 'ok';
}

interface SimulatorDraft {
  currentReplicas: number;
  cpuPercent: number;
  memoryPercent: number;
  inFlightRequests: number;
  queueBacklog: number;
  tolerancePercent: number;
}

function buildLiveDraft(
  target: AutoscalingTarget,
  autoscaling: AutoscalingOverviewDto | undefined,
): SimulatorDraft {
  const workload = autoscaling?.workloads[target];
  return {
    currentReplicas: Math.max(0, workload?.decision.currentReplicas ?? workload?.activeInstances ?? 1),
    cpuPercent: Math.round(workload?.metrics.avgCpuPercent ?? 45),
    memoryPercent: Math.round(workload?.metrics.avgMemoryPercent ?? 50),
    inFlightRequests: Math.round(autoscaling?.workloads.api.metrics.inFlightRequests ?? 40),
    queueBacklog: Math.round(autoscaling?.workloads.worker.metrics.queueBacklogTotal ?? 20),
    tolerancePercent: autoscaling?.tolerancePercent ?? 10,
  };
}

interface AutoscalingSimulatorPanelProps {
  autoscaling: AutoscalingOverviewDto | undefined;
  className?: string;
}

export const AutoscalingSimulatorPanel: React.FC<AutoscalingSimulatorPanelProps> = ({
  autoscaling,
  className,
}) => {
  const { t } = useLocale();
  const [target, setTarget] = useState<AutoscalingTarget>('api');
  const [draft, setDraft] = useState<SimulatorDraft>(() => buildLiveDraft('api', autoscaling));
  const [result, setResult] = useState<AutoscalingSimulateResultDto | null>(null);
  const seededRef = useRef(false);

  const simulateMut = useAppMutation<AutoscalingSimulateInput, AutoscalingSimulateResultDto>({
    mutationFn: runtimesApi.simulateAutoscaling,
    success: false,
    onSuccess: (data) => {
      setResult(data);
    },
  });

  const buildPayload = useCallback(
    (nextTarget: AutoscalingTarget, nextDraft: SimulatorDraft): AutoscalingSimulateInput => ({
      target: nextTarget,
      currentReplicas: nextDraft.currentReplicas,
      signals: {
        cpuPercent: nextDraft.cpuPercent,
        memoryPercent: nextDraft.memoryPercent,
        ...(nextTarget === 'api'
          ? { inFlightRequests: nextDraft.inFlightRequests }
          : { queueBacklog: nextDraft.queueBacklog }),
      },
      tolerancePercent: nextDraft.tolerancePercent,
    }),
    [],
  );

  // Đồng bộ giá trị khởi tạo từ tải thật lần đầu khi dữ liệu autoscaling về tới
  useEffect(() => {
    if (!seededRef.current && autoscaling) {
      seededRef.current = true;
      setDraft(buildLiveDraft(target, autoscaling));
    }
  }, [autoscaling, target]);

  // Chạy giả lập tự động có debounce khi kéo slider
  useEffect(() => {
    const timer = window.setTimeout(() => {
      simulateMut.mutate(buildPayload(target, draft));
    }, 200);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [target, draft]);

  const handleTargetChange = (next: AutoscalingTarget) => {
    setTarget(next);
    setDraft(buildLiveDraft(next, autoscaling));
  };

  const handleReset = () => {
    setDraft(buildLiveDraft(target, autoscaling));
  };

  const updateField = (field: keyof SimulatorDraft, rawValue: number, min: number, max: number) => {
    const safe = Number.isFinite(rawValue) ? Math.max(min, Math.min(max, rawValue)) : min;
    setDraft((prev) => ({ ...prev, [field]: safe }));
  };

  const decision = result?.decision;
  const resTone = decision ? actionTone(decision.action) : 'unknown';

  return (
    <Panel
      title={t('mon.runtimes.simulator.title')}
      icon={<Sliders className="size-4" />}
      hint={t('mon.runtimes.simulator.hint')}
      className={className}
      actions={
        <div className="flex flex-wrap items-center gap-2">
          <Badge tone="info" size="xs">
            {t('mon.runtimes.simulator.readOnlyBadge')}
          </Badge>
          <div className="inline-flex rounded-lg border border-border bg-panel-2 p-0.5">
            {(['api', 'worker'] as const).map((item) => (
              <button
                key={item}
                type="button"
                onClick={() => handleTargetChange(item)}
                className={cn(
                  'rounded-md px-2.5 py-1 text-xs font-medium transition-colors',
                  target === item
                    ? 'bg-primary text-primary-fg shadow-sm'
                    : 'text-muted hover:text-fg',
                )}
              >
                {t(item === 'api' ? 'mon.runtimes.common.apiTarget' : 'mon.runtimes.common.workerTarget')}
              </button>
            ))}
          </div>
          <Button size="xs" variant="ghost" onClick={handleReset}>
            <RotateCcw />
            <span>{t('mon.runtimes.simulator.resetToLive')}</span>
          </Button>
          <Button
            size="xs"
            variant="secondary"
            disabled={simulateMut.isPending}
            onClick={() => simulateMut.mutate(buildPayload(target, draft))}
          >
            <Play />
            <span>{t('mon.runtimes.simulator.runButton')}</span>
          </Button>
        </div>
      }
    >
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        {/* Left: Sliders */}
        <div className="flex flex-col gap-3 lg:col-span-6">
          <SliderField
            label={t('mon.runtimes.simulator.fieldCurrentReplicas')}
            value={draft.currentReplicas}
            min={0}
            max={50}
            step={1}
            onChange={(v) => updateField('currentReplicas', v, 0, 50)}
          />
          <SliderField
            label={t('mon.runtimes.simulator.fieldCpu')}
            value={draft.cpuPercent}
            min={0}
            max={150}
            step={1}
            unit="%"
            onChange={(v) => updateField('cpuPercent', v, 0, 150)}
          />
          <SliderField
            label={t('mon.runtimes.simulator.fieldMemory')}
            value={draft.memoryPercent}
            min={0}
            max={100}
            step={1}
            unit="%"
            onChange={(v) => updateField('memoryPercent', v, 0, 100)}
          />
          {target === 'api' ? (
            <SliderField
              label={t('mon.runtimes.simulator.fieldInFlight')}
              value={draft.inFlightRequests}
              min={0}
              max={2000}
              step={10}
              onChange={(v) => updateField('inFlightRequests', v, 0, 100_000)}
            />
          ) : (
            <SliderField
              label={t('mon.runtimes.simulator.fieldBacklog')}
              value={draft.queueBacklog}
              min={0}
              max={2000}
              step={10}
              onChange={(v) => updateField('queueBacklog', v, 0, 1_000_000)}
            />
          )}
          <SliderField
            label={t('mon.runtimes.simulator.fieldTolerance')}
            value={draft.tolerancePercent}
            min={0}
            max={50}
            step={1}
            unit="%"
            onChange={(v) => updateField('tolerancePercent', v, 0, 50)}
          />
        </div>

        {/* Right: Simulated Decision */}
        <div className="flex flex-col gap-3 rounded-xl border border-border bg-panel-2/70 p-3.5 lg:col-span-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-semibold uppercase tracking-wide text-muted">
              {t('mon.runtimes.simulator.resultHeader')}
            </span>
            {decision && (
              <Badge tone={resTone} size="xs">
                <StatusDot tone={resTone} size="xs" />
                <span>{t(`mon.runtimes.autoscaling.actions.${decision.action}`)}</span>
              </Badge>
            )}
          </div>

          <div className="flex items-center gap-3 rounded-lg border border-border bg-panel px-3.5 py-2.5">
            <div>
              <div className="text-2xs text-muted">{t('mon.runtimes.autoscaling.currentReplicas')}</div>
              <div className="font-mono text-xl font-bold tabular-nums text-fg">
                {decision ? decision.currentReplicas : draft.currentReplicas}
              </div>
            </div>
            <ArrowRight className="size-4 text-muted" />
            <div>
              <div className="text-2xs text-muted">{t('mon.runtimes.autoscaling.desiredReplicas')}</div>
              <div className="font-mono text-xl font-bold tabular-nums text-primary-hover">
                {decision ? decision.recommendedReplicas : NO_VALUE}
              </div>
            </div>
            {decision && (
              <div className="ml-auto text-right text-2xs tabular-nums text-muted">
                <div>
                  {t('mon.runtimes.autoscaling.rawDesiredNote', {
                    raw: decision.rawDesiredReplicas,
                    clamped: decision.clampedDesiredReplicas,
                  })}
                </div>
                {decision.dominantSignal && (
                  <div className="mt-0.5 text-fg-2">
                    {t('mon.runtimes.autoscaling.dominantSignal', {
                      signal: t(`mon.runtimes.autoscaling.signals.${decision.dominantSignal}`),
                    })}
                  </div>
                )}
              </div>
            )}
          </div>

          {decision && (decision.clampedBy || decision.blockedReason) && (
            <div className="flex flex-wrap gap-1.5">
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
            </div>
          )}

          {decision && (
            <div className="mt-1">
              <div className="mb-1.5 text-2xs font-semibold text-muted">
                {t('mon.runtimes.simulator.signalBreakdownTitle')}
              </div>
              <div className="divide-y divide-border/60 overflow-hidden rounded-lg border border-border bg-panel">
                {decision.signals.map((sig) => (
                  <div
                    key={sig.signal}
                    className="flex items-center justify-between gap-2 px-2.5 py-1.5 text-xs"
                  >
                    <span className="truncate font-medium text-fg">
                      {t(`mon.runtimes.autoscaling.signals.${sig.signal}`)}
                    </span>
                    <div className="flex shrink-0 items-center gap-3 font-mono text-2xs tabular-nums">
                      <span className="text-muted">
                        {`${sig.currentValue ?? NO_VALUE} / ${sig.targetPerInstance}`}
                      </span>
                      <Badge
                        tone={sig.signal === decision.dominantSignal ? 'info' : undefined}
                        size="xs"
                      >
                        {sig.desiredReplicas ?? NO_VALUE}
                      </Badge>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </Panel>
  );
};

interface SliderFieldProps {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  unit?: string;
  onChange: (value: number) => void;
}

const SliderField: React.FC<SliderFieldProps> = ({
  label,
  value,
  min,
  max,
  step,
  unit,
  onChange,
}) => (
  <div className="flex flex-col gap-1">
    <div className="flex items-center justify-between gap-2 text-xs">
      <span className="font-medium text-fg-2">{label}</span>
      <div className="flex items-center gap-1">
        <Input
          type="number"
          aria-label={label}
          value={String(value)}
          min={min}
          max={max}
          step={step}
          onChange={(e) => onChange(Number(e.target.value))}
          className="h-7 w-20 text-right font-mono text-xs tabular-nums"
        />
        {unit && <span className="text-2xs text-muted">{unit}</span>}
      </div>
    </div>
    <input
      type="range"
      aria-label={label}
      min={min}
      max={max}
      step={step}
      value={Math.min(max, Math.max(min, value))}
      onChange={(e) => onChange(Number(e.target.value))}
      className="h-1.5 w-full cursor-pointer accent-primary"
    />
  </div>
);

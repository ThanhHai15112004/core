import React from 'react';
import type { LucideIcon } from 'lucide-react';
import {
  Boxes,
  ChevronRight,
  Database,
  Gauge,
  Globe,
  Layers,
  Radio,
  Zap,
} from 'lucide-react';
import { useFormat } from '@core/hooks/useFormat';
import { useLocale } from '@core/i18n/index';
import { cn } from '@core/lib/cn';
import { toneOf } from '@core/theme';
import { Badge } from '@core/ui/primitives';
import { Panel, PanelState, StatusDot, UsageBar } from '@core/ui/blocks';
import type {
  CapacityDto,
  ComponentId,
  ComponentRowDto,
  ThroughputDto,
} from '../../types/performance.types';
import { formatUnitValue } from './performance-format';

const COMPONENT_ICON: Record<ComponentId, LucideIcon> = {
  api: Globe,
  database: Database,
  cache: Zap,
  worker: Boxes,
  messaging: Radio,
};

interface PerformanceSidePanelsProps {
  components: ComponentRowDto[];
  capacity: CapacityDto[];
  throughput?: ThroughputDto;
  thresholds?: { cpuPercent: number; memoryPercent: number };
  loading: boolean;
  onSelectComponent: (id: ComponentId) => void;
}

export const PerformanceSidePanels: React.FC<PerformanceSidePanelsProps> = ({
  components,
  capacity,
  throughput,
  thresholds,
  loading,
  onSelectComponent,
}) => {
  const { t } = useLocale();
  const f = useFormat();

  const cpuWarn = thresholds?.cpuPercent ?? 75;
  const memWarn = thresholds?.memoryPercent ?? 80;

  return (
    <div className="flex flex-col gap-4">
      {/* 5 Components Health */}
      <Panel
        title={t('mon.performance.components.title')}
        icon={<Layers className="size-4" />}
        hint={t('mon.performance.components.hint')}
      >
        {loading && components.length === 0 ? (
          <PanelState status="loading" skeleton="rows" />
        ) : components.length === 0 ? (
          <PanelState status="empty" compact message={t('mon.performance.components.empty')} />
        ) : (
          <div className="flex flex-col gap-2">
            {components.map((c) => {
              const Icon = COMPONENT_ICON[c.id];
              const cTone = toneOf(c.status);
              const isAlert = cTone === 'crit' || cTone === 'warn';

              return (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => onSelectComponent(c.id)}
                  className={cn(
                    'group flex w-full items-center justify-between gap-3 rounded-xl border border-border bg-panel-2/70 px-3 py-2.5 text-left transition-all hover:border-border-strong hover:bg-panel',
                    isAlert &&
                      (cTone === 'crit'
                        ? 'border-l-[3px] border-l-crit'
                        : 'border-l-[3px] border-l-warn'),
                  )}
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <Icon className="size-4 shrink-0 text-muted group-hover:text-fg" />
                      <span className="truncate text-xs font-semibold text-fg">
                        {t(`mon.performance.components.names.${c.id}`)}
                      </span>
                      <Badge tone={cTone} size="xs" className="ml-auto shrink-0">
                        <StatusDot tone={cTone} size="xs" />
                        <span>{t(`mon.performance.status.${c.status}`)}</span>
                      </Badge>
                    </div>

                    <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-0.5 font-mono text-2xs tabular-nums text-fg-2">
                      <span>
                        {`${t('mon.performance.components.load')}: ${formatUnitValue(c.load, c.loadUnit, f)}`}
                      </span>
                      {c.latencyMs !== null && (
                        <span>
                          {`${c.latencyKind.toUpperCase()}: ${f.duration(c.latencyMs)}`}
                        </span>
                      )}
                      {c.errorPercent !== null && (
                        <span className={c.errorPercent > 0 ? 'text-crit-fg' : undefined}>
                          {`${t('mon.performance.components.errors')}: ${f.percent(c.errorPercent)}`}
                        </span>
                      )}
                    </div>

                    {c.note && (
                      <div className="mt-1 truncate text-2xs text-muted" title={c.note}>
                        {c.note}
                      </div>
                    )}
                  </div>

                  <ChevronRight className="size-4 shrink-0 text-faint transition-transform group-hover:translate-x-0.5 group-hover:text-fg" />
                </button>
              );
            })}
          </div>
        )}
      </Panel>

      {/* 4 Capacity Saturation Bars */}
      <Panel
        title={t('mon.performance.capacity.title')}
        icon={<Gauge className="size-4" />}
        hint={t('mon.performance.capacity.hint')}
      >
        {loading && capacity.length === 0 ? (
          <PanelState status="loading" skeleton="rows" />
        ) : capacity.length === 0 ? (
          <PanelState status="empty" compact message={t('mon.performance.capacity.empty')} />
        ) : (
          <div className="flex flex-col gap-3">
            {capacity.map((cap) => {
              const barThresholds =
                cap.key === 'cpu'
                  ? { warn: cpuWarn, crit: 90 }
                  : cap.key === 'memory'
                    ? { warn: memWarn, crit: 90 }
                    : cap.key === 'dbPool'
                      ? { warn: 85, crit: 95 }
                      : { warn: 80, crit: 95 };

              const usedText = formatUnitValue(cap.used, cap.unit, f);
              const limitText = formatUnitValue(cap.limit, cap.unit, f);

              return (
                <div
                  key={cap.key}
                  className="rounded-xl border border-border/70 bg-panel-2/50 px-3 py-2.5"
                >
                  <div className="mb-1.5 flex items-center justify-between gap-2 text-xs">
                    <div className="flex min-w-0 items-center gap-1.5">
                      <span className="truncate font-medium text-fg">
                        {t(`mon.performance.capacity.names.${cap.key}`)}
                      </span>
                      {cap.runtime && (
                        <Badge tone="unknown" size="xs" className="font-mono">
                          {cap.runtime}
                        </Badge>
                      )}
                    </div>
                    <span className="shrink-0 font-mono text-2xs tabular-nums text-muted">
                      {`${usedText} / ${limitText}`}
                    </span>
                  </div>
                  <UsageBar percent={cap.percent} thresholds={barThresholds} />
                </div>
              );
            })}

            {throughput?.queueWaiting !== null &&
              throughput?.queueWaiting !== undefined &&
              throughput.queueWaiting > 0 && (
                <div className="flex items-center justify-between rounded-lg border border-warn-border/50 bg-warn-bg/40 px-3 py-1.5 text-2xs font-medium text-warn-fg">
                  <span>
                    {t('mon.performance.capacity.queueWaiting', {
                      count: f.compact(throughput.queueWaiting),
                    })}
                  </span>
                </div>
              )}
          </div>
        )}
      </Panel>
    </div>
  );
};

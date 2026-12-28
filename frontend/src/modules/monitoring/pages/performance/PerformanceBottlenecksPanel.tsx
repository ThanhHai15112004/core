import React from 'react';
import { AlertTriangle, ArrowUpRight, CheckCircle2, Flame } from 'lucide-react';
import { useFormat } from '@core/hooks/useFormat';
import { useLocale } from '@core/i18n/index';
import { cn } from '@core/lib/cn';
import { TONE_CLASS } from '@core/theme';
import { Badge, Button } from '@core/ui/primitives';
import { Panel, PanelState, RelativeTime } from '@core/ui/blocks';
import type { BottleneckResponseDto } from '../../types/performance.types';
import { formatUnitValue } from './performance-format';

interface PerformanceBottlenecksPanelProps {
  bottlenecks: BottleneckResponseDto[];
  loading: boolean;
  onNavigate: (target: string) => void;
}

export const PerformanceBottlenecksPanel: React.FC<PerformanceBottlenecksPanelProps> = ({
  bottlenecks,
  loading,
  onNavigate,
}) => {
  const { t } = useLocale();
  const f = useFormat();

  const hasCritical = bottlenecks.some((b) => b.severity === 'critical');

  return (
    <Panel
      title={t('mon.performance.bottlenecks.title')}
      icon={<Flame className={cn('size-4', hasCritical ? 'text-crit-fg' : 'text-warn-fg')} />}
      hint={t('mon.performance.bottlenecks.hint')}
      actions={
        <Badge
          tone={bottlenecks.length === 0 ? 'ok' : hasCritical ? 'crit' : 'warn'}
          size="xs"
          className="tabular-nums"
        >
          {bottlenecks.length}
        </Badge>
      }
    >
      {loading && bottlenecks.length === 0 ? (
        <PanelState status="loading" skeleton="rows" />
      ) : bottlenecks.length === 0 ? (
        <div className="flex flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-border bg-panel-2/60 px-4 py-7 text-center">
          <CheckCircle2 className="size-6 text-ok-fg" />
          <p className="text-xs text-muted">{t('mon.performance.bottlenecks.empty')}</p>
        </div>
      ) : (
        <div className="flex flex-col gap-3">
          {bottlenecks.map((b) => {
            const isCrit = b.severity === 'critical';
            const tone = isCrit ? 'crit' : 'warn';

            return (
              <div
                key={b.id}
                className={cn(
                  'rounded-xl border border-border border-l-[3px] bg-panel-2 p-3.5 transition-colors hover:border-border-strong',
                  isCrit ? 'border-l-crit' : 'border-l-warn',
                )}
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge tone={tone} size="xs">
                        <AlertTriangle className="size-3" />
                        <span>
                          {t(
                            isCrit
                              ? 'mon.performance.bottlenecks.severityCritical'
                              : 'mon.performance.bottlenecks.severityWarning',
                          )}
                        </span>
                      </Badge>
                      <Badge tone="unknown" size="xs" className="font-mono">
                        {b.rule}
                      </Badge>
                      {b.since && (
                        <span className="flex items-center gap-1 text-2xs text-faint">
                          <span>{t('mon.performance.bottlenecks.since')}</span>
                          <RelativeTime value={b.since} className="tabular-nums" />
                        </span>
                      )}
                    </div>
                    <h4 className={cn('mt-1.5 text-sm font-semibold', TONE_CLASS[tone].fg)}>
                      {b.title}
                    </h4>
                    <p className="mt-0.5 text-xs leading-relaxed text-fg-2">{b.message}</p>
                  </div>

                  <Button
                    size="xs"
                    variant={isCrit ? 'destructive-outline' : 'secondary'}
                    onClick={() => onNavigate(b.target)}
                  >
                    <span>{t('mon.performance.common.jumpToTarget')}</span>
                    <ArrowUpRight className="size-3.5" />
                  </Button>
                </div>

                {/* Current vs Threshold vs Baseline */}
                <div className="mt-3 grid grid-cols-3 gap-2">
                  <div className="rounded-lg border border-border/60 bg-panel px-2.5 py-1.5">
                    <div className="text-2xs text-muted">
                      {t('mon.performance.bottlenecks.current')}
                    </div>
                    <div
                      className={cn(
                        'mt-0.5 font-mono text-xs font-semibold tabular-nums',
                        TONE_CLASS[tone].fg,
                      )}
                    >
                      {formatUnitValue(b.value, b.unit, f)}
                    </div>
                  </div>

                  <div className="rounded-lg border border-border/60 bg-panel px-2.5 py-1.5">
                    <div className="text-2xs text-muted">
                      {t('mon.performance.bottlenecks.threshold')}
                    </div>
                    <div className="mt-0.5 font-mono text-xs font-medium tabular-nums text-fg">
                      {formatUnitValue(b.threshold, b.unit, f)}
                    </div>
                  </div>

                  <div className="rounded-lg border border-border/60 bg-panel px-2.5 py-1.5">
                    <div className="text-2xs text-muted">
                      {t('mon.performance.bottlenecks.baseline')}
                    </div>
                    <div className="mt-0.5 font-mono text-xs font-medium tabular-nums text-fg-2">
                      {formatUnitValue(b.baseline, b.unit, f)}
                    </div>
                  </div>
                </div>

                {/* Impacted Endpoints */}
                {b.impact.length > 0 && (
                  <div className="mt-3 border-t border-border/60 pt-2.5">
                    <div className="mb-1.5 text-2xs font-medium text-muted">
                      {t('mon.performance.bottlenecks.impactedEndpoints')}
                    </div>
                    <div className="flex flex-col gap-1">
                      {b.impact.map((ep) => (
                        <button
                          key={ep.routeId}
                          type="button"
                          onClick={() => onNavigate(b.target)}
                          className="flex items-center justify-between gap-2 rounded-lg border border-border/50 bg-panel/70 px-2.5 py-1 text-left text-xs transition-colors hover:border-border-strong hover:bg-panel"
                        >
                          <div className="flex min-w-0 items-center gap-2">
                            <Badge tone="info" size="xs" className="font-mono font-semibold">
                              {ep.method}
                            </Badge>
                            <span className="truncate font-mono text-fg" title={ep.route}>
                              {ep.route}
                            </span>
                          </div>
                          <span className="shrink-0 font-mono font-semibold tabular-nums text-warn-fg">
                            {f.duration(ep.valueMs)}
                          </span>
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </Panel>
  );
};

import React, { useMemo } from 'react';
import { Zap } from 'lucide-react';
import { useLiveQuery } from '@core/data';
import { useFormat } from '@core/hooks/useFormat';
import { useLocale } from '@core/i18n/index';
import { cn } from '@core/lib/cn';
import { Badge, Hint } from '@core/ui/primitives';
import { PanelState } from '@core/ui/blocks';
import { TimeSeriesChart, type TimeSeries } from '@core/ui/charts';
import { LOGS_OPS_KEYS, logsOpsApi } from '../../services/logs-ops.api';
import type { LogEntryLevel, LogsRange } from '../../types/logs-ops.types';

interface LogLevelHistogramProps {
  range: LogsRange;
  selectedLevels: readonly LogEntryLevel[];
  onToggleLevel: (level: LogEntryLevel) => void;
}

const HIST_LEVELS: readonly LogEntryLevel[] = ['fatal', 'error', 'warn', 'info', 'debug'];

const LEVEL_COLORS: Record<
  'fatal' | 'error' | 'warn' | 'info' | 'debug',
  `level-${'fatal' | 'error' | 'warn' | 'info' | 'debug'}`
> = {
  fatal: 'level-fatal',
  error: 'level-error',
  warn: 'level-warn',
  info: 'level-info',
  debug: 'level-debug',
};

export const LogLevelHistogram: React.FC<LogLevelHistogramProps> = ({
  range,
  selectedLevels,
  onToggleLevel,
}) => {
  const { t } = useLocale();
  const f = useFormat();

  const metricsQuery = useLiveQuery(
    LOGS_OPS_KEYS.metrics(range),
    () => logsOpsApi.getMetrics(range),
    { tier: 'live' },
  );

  const data = metricsQuery.data;

  const series = useMemo<TimeSeries[]>(() => {
    const pts = data?.points ?? [];
    if (pts.length === 0) return [];
    const active = selectedLevels.length > 0 ? new Set(selectedLevels) : null;
    const levelsToShow = HIST_LEVELS.filter((lvl) => !active || active.has(lvl));

    return levelsToShow.map((lvl) => {
      const key = lvl as keyof typeof LEVEL_COLORS;
      return {
        id: lvl,
        label: t(`mon.logs.level.${lvl}`),
        color: LEVEL_COLORS[key],
        points: pts.map((p) => ({ t: Date.parse(p.t), v: p[key] })),
      };
    });
  }, [data?.points, selectedLevels, t]);

  const totals = useMemo(() => {
    const out: Record<'fatal' | 'error' | 'warn' | 'info' | 'debug', number> = {
      fatal: 0,
      error: 0,
      warn: 0,
      info: 0,
      debug: 0,
    };
    for (const p of data?.points ?? []) {
      out.fatal += p.fatal;
      out.error += p.error;
      out.warn += p.warn;
      out.info += p.info;
      out.debug += p.debug;
    }
    return out;
  }, [data?.points]);

  return (
    <div className="flex flex-col gap-2 rounded-xl border border-border bg-panel p-3 shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          {HIST_LEVELS.map((lvl) => {
            const active = selectedLevels.includes(lvl);
            const count = totals[lvl as keyof typeof totals];
            const pillTone =
              lvl === 'fatal' || lvl === 'error'
                ? 'crit'
                : lvl === 'warn'
                  ? 'warn'
                  : lvl === 'info'
                    ? 'info'
                    : 'unknown';
            return (
              <Hint
                key={lvl}
                content={t('mon.logs.histogram.toggleHint', {
                  level: t(`mon.logs.level.${lvl}`),
                })}
              >
                <button
                  type="button"
                  onClick={() => onToggleLevel(lvl)}
                  className={cn(
                    'inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-2xs font-medium transition-colors',
                    active
                      ? 'border-primary-bg bg-primary-bg/15 text-fg'
                      : 'border-border bg-panel-2 text-muted hover:border-border-strong hover:text-fg',
                  )}
                >
                  <Badge tone={pillTone} size="xs">
                    <span>{t(`mon.logs.level.${lvl}`)}</span>
                  </Badge>
                  <span className="font-mono tabular-nums">{f.compact(count)}</span>
                </button>
              </Hint>
            );
          })}
        </div>

        {data?.spike && (
          <Badge tone="crit" size="xs">
            <Zap className="size-3" />
            <span>
              {t('mon.logs.histogram.spikeBadge', {
                at: f.dateTime(data.spike.at, true),
                before: f.number(data.spike.beforePerMin),
                after: f.number(data.spike.afterPerMin),
              })}
            </span>
          </Badge>
        )}
      </div>

      {metricsQuery.isPending && !data ? (
        <PanelState status="loading" skeleton="chart" compact />
      ) : (
        <TimeSeriesChart
          series={series}
          kind="bar"
          stacked
          height={76}
          format={(v) => f.number(v)}
          legend={false}
          emptyMessage={t('mon.logs.histogram.empty')}
          ariaLabel={t('mon.logs.histogram.ariaLabel')}
        />
      )}
    </div>
  );
};

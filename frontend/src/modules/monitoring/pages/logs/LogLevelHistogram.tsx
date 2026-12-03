import React, { useMemo } from 'react';
import { Zap } from 'lucide-react';
import { useLiveQuery } from '@core/data';
import { useFormat } from '@core/hooks/useFormat';
import { useLocale } from '@core/i18n/index';
import { cn } from '@core/lib/cn';
import { Badge, Hint } from '@core/ui/primitives';
import { Panel, PanelState } from '@core/ui/blocks';
import { TimeSeriesChart, type TimeSeries } from '@core/ui/charts';
import { LOGS_OPS_KEYS, logsOpsApi } from '../../services/logs-ops.api';
import type { LogEntryLevel, LogsRange, LogsSeriesDto } from '../../types/logs-ops.types';

interface LogLevelHistogramProps {
  range: LogsRange;
  selectedLevels: readonly LogEntryLevel[];
  onToggleLevel: (level: LogEntryLevel) => void;
  seriesData?: LogsSeriesDto;
  loading?: boolean;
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

const LEVEL_DOT_CLASS: Record<'fatal' | 'error' | 'warn' | 'info' | 'debug', string> = {
  fatal: 'bg-crit',
  error: 'bg-crit',
  warn: 'bg-warn',
  info: 'bg-info',
  debug: 'bg-muted',
};

const LEVEL_TEXT_CLASS: Record<'fatal' | 'error' | 'warn' | 'info' | 'debug', string> = {
  fatal: 'text-crit-fg',
  error: 'text-crit-fg',
  warn: 'text-warn-fg',
  info: 'text-info-fg',
  debug: 'text-muted',
};

export const LogLevelHistogram: React.FC<LogLevelHistogramProps> = ({
  range,
  selectedLevels,
  onToggleLevel,
  seriesData,
  loading,
}) => {
  const { t } = useLocale();
  const f = useFormat();

  const metricsQuery = useLiveQuery(
    LOGS_OPS_KEYS.metrics(range),
    () => logsOpsApi.getMetrics(range),
    { tier: 'live', enabled: seriesData === undefined },
  );

  const data = seriesData ?? metricsQuery.data;
  const isLoading = loading ?? (metricsQuery.isPending && !data);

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

  const legendControls = (
    <div className="flex flex-wrap items-center gap-1">
      {data?.spike && (
        <Badge tone="crit" size="xs" className="mr-1">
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
      {HIST_LEVELS.map((lvl) => {
        const key = lvl as 'fatal' | 'error' | 'warn' | 'info' | 'debug';
        const active = selectedLevels.includes(lvl);
        const dimmed = selectedLevels.length > 0 && !active;
        const count = totals[key];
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
                'inline-flex items-center gap-1.5 rounded-md px-2 py-1 text-2xs font-medium transition-colors',
                active
                  ? 'bg-panel-2 text-fg ring-1 ring-primary-bg'
                  : 'text-fg-2 hover:bg-panel-2',
                dimmed && 'opacity-45',
              )}
            >
              <span className={cn('size-2 rounded-full', LEVEL_DOT_CLASS[key])} />
              <span className={cn('font-mono font-semibold', active && LEVEL_TEXT_CLASS[key])}>
                {t(`mon.logs.level.${lvl}`)}
              </span>
              <span className="font-mono text-muted tabular-nums">{f.compact(count)}</span>
            </button>
          </Hint>
        );
      })}
    </div>
  );

  return (
    <Panel title={t('mon.logs.charts.volumeTitle')} actions={legendControls}>
      {isLoading ? (
        <PanelState status="loading" skeleton="chart" compact />
      ) : (
        <TimeSeriesChart
          series={series}
          kind="bar"
          stacked
          height={148}
          format={(v) => f.number(v)}
          legend={false}
          emptyMessage={t('mon.logs.histogram.empty')}
          ariaLabel={t('mon.logs.histogram.ariaLabel')}
        />
      )}
    </Panel>
  );
};

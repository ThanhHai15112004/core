import React, { useMemo } from 'react';
import { Activity, AlertOctagon, AlertTriangle, Layers } from 'lucide-react';
import { useLiveQuery } from '@core/data';
import { useFormat } from '@core/hooks/useFormat';
import { useLocale } from '@core/i18n/index';
import { NO_VALUE } from '@core/lib/format';
import { Panel, PanelState, StatGrid, StatTile } from '@core/ui/blocks';
import { BarList, type BarListItem } from '@core/ui/charts';
import { LOGS_OPS_KEYS, logsOpsApi } from '../../services/logs-ops.api';
import type { LogEntryLevel, LogsOverviewDto, LogsRange } from '../../types/logs-ops.types';
import { LogLevelHistogram } from './LogLevelHistogram';

interface LogsAnalyticsRowProps {
  range: LogsRange;
  overview: LogsOverviewDto | undefined;
  overviewLoading: boolean;
  selectedLevels: readonly LogEntryLevel[];
  selectedModule: string;
  selectedRuntime: string;
  onClearAll: () => void;
  onFilterLevels: (levels: LogEntryLevel[]) => void;
  onToggleLevel: (level: LogEntryLevel) => void;
  onSelectModule: (moduleName: string) => void;
  onSelectRuntime: (runtime: string) => void;
  onOpenErrorsTab: () => void;
}

export const LogsAnalyticsRow: React.FC<LogsAnalyticsRowProps> = ({
  range,
  overview,
  overviewLoading,
  selectedLevels,
  selectedModule,
  selectedRuntime,
  onClearAll,
  onFilterLevels,
  onToggleLevel,
  onSelectModule,
  onSelectRuntime,
  onOpenErrorsTab,
}) => {
  const { t } = useLocale();
  const f = useFormat();

  const metricsQuery = useLiveQuery(
    LOGS_OPS_KEYS.metrics(range),
    () => logsOpsApi.getMetrics(range),
    { tier: 'live' },
  );

  const seriesData = metricsQuery.data;

  const spark = useMemo(() => {
    const pts = seriesData?.points ?? [];
    return {
      total: pts.map((p) => p.debug + p.info + p.warn + p.error + p.fatal),
      errors: pts.map((p) => p.error + p.fatal),
      warnings: pts.map((p) => p.warn),
    };
  }, [seriesData?.points]);

  const kpis = overview?.kpis;
  const errTotal =
    kpis && (kpis.errors !== null || kpis.fatal !== null)
      ? (kpis.errors ?? 0) + (kpis.fatal ?? 0)
      : null;
  const warnings = kpis?.warnings ?? null;
  const uniqueErrors = kpis?.uniqueErrors ?? null;
  const dropped = kpis?.dropped ?? 0;

  const modulesList = useMemo(() => overview?.modules ?? [], [overview?.modules]);
  const sourcesList = useMemo(() => overview?.sources ?? [], [overview?.sources]);

  const showModules = modulesList.length > 0;
  const barItems = useMemo<BarListItem[]>(() => {
    if (showModules) {
      return modulesList.slice(0, 6).map((m) => ({
        id: m.module,
        label: (
          <span
            className={
              selectedModule === m.module
                ? 'font-mono font-semibold text-primary-hover'
                : 'font-mono'
            }
          >
            {m.module}
          </span>
        ),
        value: m.total,
        display: f.compact(m.total),
        sub:
          m.errors > 0
            ? t('mon.logs.charts.moduleErrorsTag', { count: f.compact(m.errors) })
            : undefined,
        tone: m.errors > 0 ? 'crit' : 'info',
        onClick: () => onSelectModule(selectedModule === m.module ? '' : m.module),
      }));
    }

    return sourcesList.slice(0, 6).map((s) => ({
      id: s.runtime,
      label: (
        <span
          className={
            selectedRuntime === s.runtime
              ? 'font-mono font-semibold text-primary-hover'
              : 'font-mono'
          }
        >
          {s.runtime}
        </span>
      ),
      value: s.perMin ?? s.errors + s.warnings,
      display: s.perMin !== null ? `${f.number(s.perMin)}${t('mon.logs.kpi.perMinUnit')}` : NO_VALUE,
      sub:
        s.errors > 0
          ? t('mon.logs.charts.moduleErrorsTag', { count: f.compact(s.errors) })
          : undefined,
      tone: s.errors > 0 ? 'crit' : s.warnings > 0 ? 'warn' : 'info',
      onClick: () => onSelectRuntime(selectedRuntime === s.runtime ? '' : s.runtime),
    }));
  }, [
    f,
    modulesList,
    onSelectModule,
    onSelectRuntime,
    selectedModule,
    selectedRuntime,
    showModules,
    sourcesList,
    t,
  ]);

  const isFilteringErrors =
    selectedLevels.length === 2 &&
    selectedLevels.includes('error') &&
    selectedLevels.includes('fatal');
  const isFilteringWarn =
    selectedLevels.length === 1 && selectedLevels.includes('warn');

  return (
    <div className="flex flex-col gap-3">
      {/* Tầng 1: 4 KPI gọn + sparkline */}
      <StatGrid columns={4}>
        <StatTile
          icon={<Activity className="size-4" />}
          iconTone="info"
          label={t('mon.logs.kpi.throughput')}
          value={kpis?.logsPerMin !== null && kpis?.logsPerMin !== undefined ? f.compact(kpis.logsPerMin) : NO_VALUE}
          unit={t('mon.logs.kpi.perMinUnit')}
          trend={spark.total}
          trendTone="info"
          trendArea
          loading={overviewLoading}
          onClick={onClearAll}
        />

        <StatTile
          icon={<AlertOctagon className="size-4" />}
          iconTone={errTotal && errTotal > 0 ? 'crit' : 'ok'}
          tone={errTotal && errTotal > 0 ? 'crit' : 'ok'}
          label={t('mon.logs.kpi.errors')}
          value={errTotal !== null ? f.compact(errTotal) : NO_VALUE}
          inlineNote={
            kpis?.errorRatePercent !== null && kpis?.errorRatePercent !== undefined
              ? f.percent(kpis.errorRatePercent)
              : undefined
          }
          inlineNoteTone={errTotal && errTotal > 0 ? 'crit' : 'ok'}
          trend={spark.errors}
          trendTone="crit"
          trendArea
          loading={overviewLoading}
          onClick={() =>
            onFilterLevels(isFilteringErrors ? [] : ['error', 'fatal'])
          }
        />

        <StatTile
          icon={<AlertTriangle className="size-4" />}
          iconTone={warnings && warnings > 0 ? 'warn' : 'ok'}
          tone={warnings && warnings > 0 ? 'warn' : 'ok'}
          label={t('mon.logs.kpi.warnings')}
          value={warnings !== null ? f.compact(warnings) : NO_VALUE}
          trend={spark.warnings}
          trendTone="warn"
          trendArea
          loading={overviewLoading}
          onClick={() => onFilterLevels(isFilteringWarn ? [] : ['warn'])}
        />

        <StatTile
          icon={<Layers className="size-4" />}
          iconTone={uniqueErrors && uniqueErrors > 0 ? 'crit' : 'ok'}
          tone={uniqueErrors && uniqueErrors > 0 ? 'crit' : 'ok'}
          label={t('mon.logs.kpi.uniqueErrors')}
          value={uniqueErrors !== null ? f.number(uniqueErrors) : NO_VALUE}
          inlineNote={
            dropped > 0
              ? t('mon.logs.kpi.droppedNote', { count: f.compact(dropped) })
              : undefined
          }
          inlineNoteTone="warn"
          loading={overviewLoading}
          onClick={onOpenErrorsTab}
        />
      </StatGrid>

      {/* Tầng 2: 2 Biểu đồ trực quan (Lưu lượng theo mức + Top Module phát sinh) */}
      <div className="grid grid-cols-1 gap-3 lg:grid-cols-12">
        <div className="lg:col-span-8">
          <LogLevelHistogram
            range={range}
            selectedLevels={selectedLevels}
            onToggleLevel={onToggleLevel}
            seriesData={seriesData}
            loading={metricsQuery.isPending && !seriesData}
          />
        </div>

        <div className="lg:col-span-4">
          <Panel
            title={
              showModules
                ? t('mon.logs.charts.topModulesTitle')
                : t('mon.logs.charts.topSourcesTitle')
            }
          >
            {overviewLoading ? (
              <PanelState status="loading" skeleton="rows" compact />
            ) : barItems.length === 0 ? (
              <PanelState
                status="empty"
                compact
                message={t('mon.logs.charts.modulesEmpty')}
              />
            ) : (
              <BarList items={barItems} />
            )}
          </Panel>
        </div>
      </div>
    </div>
  );
};

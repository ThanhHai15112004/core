import React, { useMemo } from 'react';
import { CircleAlert, Lock } from 'lucide-react';
import { useLiveQuery } from '@core/data';
import { useLocale } from '@core/i18n/index';
import { NO_VALUE } from '@core/lib/format';
import {
  Badge,
  Hint,
  Table,
  TableHeader,
  TableBody,
  TableRow,
  TableHead,
  TableCell,
} from '@core/ui/primitives';
import { CopyButton, DetailSection, DetailSheet, PanelState } from '@core/ui/blocks';
import { SYSTEM_OPS_KEYS, systemOpsApi } from '../../services/system-ops.api';
import type { BudgetKey, PerformanceOverviewDto } from '../../types/performance.types';
import type { ConfigItemDto } from '../../types/system-ops.types';

interface EnvVarSpec {
  envVar: string;
  configKey: string;
  unit: string;
  defaultValue: number;
  budgetKey?: BudgetKey;
}

const BUDGET_ENV_SPECS: readonly EnvVarSpec[] = [
  { envVar: 'PERF_BUDGET_API_P95_MS', configKey: 'budgets.apiP95Ms', unit: 'ms', defaultValue: 200, budgetKey: 'apiP95Ms' },
  { envVar: 'PERF_BUDGET_API_P99_MS', configKey: 'budgets.apiP99Ms', unit: 'ms', defaultValue: 500, budgetKey: 'apiP99Ms' },
  { envVar: 'PERF_BUDGET_ERROR_RATE_PERCENT', configKey: 'budgets.errorRatePercent', unit: '%', defaultValue: 1, budgetKey: 'errorRatePercent' },
  { envVar: 'PERF_BUDGET_CPU_PERCENT', configKey: 'budgets.cpuPercent', unit: '%', defaultValue: 75, budgetKey: 'cpuPercent' },
  { envVar: 'PERF_BUDGET_MEMORY_PERCENT', configKey: 'budgets.memoryPercent', unit: '%', defaultValue: 80, budgetKey: 'memoryPercent' },
];

const DETECTION_ENV_SPECS: readonly EnvVarSpec[] = [
  { envVar: 'PERF_CPU_SUSTAIN_MIN', configKey: 'rules.cpuSustainMin', unit: 'min', defaultValue: 2 },
  { envVar: 'PERF_MEMORY_GROWTH_MB', configKey: 'rules.memoryGrowthMinMb', unit: 'MB', defaultValue: 100 },
  { envVar: 'PERF_MEMORY_GROWTH_WINDOW_MIN', configKey: 'rules.memoryGrowthWindowMin', unit: 'min', defaultValue: 30 },
  { envVar: 'PERF_MIN_REQUESTS', configKey: 'rules.minRequests', unit: 'req', defaultValue: 20 },
  { envVar: 'PERF_MIN_QUERIES', configKey: 'rules.minQueries', unit: 'queries', defaultValue: 20 },
  { envVar: 'PERF_EVALUATE_MS', configKey: 'evaluateMs', unit: 'ms', defaultValue: 30000 },
  { envVar: 'PERF_EVENT_LOG_SIZE', configKey: 'eventLogSize', unit: 'events', defaultValue: 1000 },
];

const RULE_KEYS = [
  { key: 'apiP95Ms', unit: 'ms' },
  { key: 'apiP99Ms', unit: 'ms' },
  { key: 'errorRatePercent', unit: '%' },
  { key: 'cpuPercent', unit: '%' },
  { key: 'memoryPercent', unit: '%' },
  { key: 'eventLoopP99Ms', unit: 'ms' },
  { key: 'gcPauseMsPerMin', unit: 'ms/min' },
  { key: 'dbAvgMs', unit: 'ms' },
  { key: 'dbPoolPercent', unit: '%' },
  { key: 'queueWaiting', unit: 'jobs' },
  { key: 'workerFailedPercent', unit: '%' },
] as const;

interface PerformanceConfigDrawerProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  overview?: PerformanceOverviewDto;
}

export const PerformanceConfigDrawer: React.FC<PerformanceConfigDrawerProps> = ({
  open,
  onOpenChange,
  overview,
}) => {
  const { t } = useLocale();

  const configQuery = useLiveQuery(
    SYSTEM_OPS_KEYS.configuration,
    systemOpsApi.getConfiguration,
    { tier: 'slow', enabled: open },
  );

  const perfMap = useMemo(() => {
    const map = new Map<string, ConfigItemDto>();
    for (const item of configQuery.data ?? []) {
      if (item.domain === 'performance') {
        map.set(item.key, item);
      }
    }
    return map;
  }, [configQuery.data]);

  const budgetTargetMap = useMemo(() => {
    const map = new Map<BudgetKey, number>();
    for (const b of overview?.budgets ?? []) {
      map.set(b.key, b.target);
    }
    return map;
  }, [overview?.budgets]);

  const resolveSpecRow = (spec: EnvVarSpec) => {
    const remote = perfMap.get(spec.configKey);
    const overviewFallback =
      spec.budgetKey !== undefined
        ? budgetTargetMap.get(spec.budgetKey)
        : spec.configKey === 'evaluateMs' && overview
          ? overview.settings.evaluateSec * 1000
          : undefined;
    const rawVal = remote?.value ?? overviewFallback ?? spec.defaultValue;
    const displayVal = rawVal !== undefined && rawVal !== null ? `${rawVal} ${spec.unit}`.trim() : NO_VALUE;
    const source = remote?.source ?? 'default';
    return { displayVal, source };
  };

  const renderEnvTable = (specs: readonly EnvVarSpec[]) => (
    <div className="overflow-hidden rounded-xl border border-border bg-panel-2/50">
      <Table className="w-full text-left text-xs">
        <TableHeader className="border-b border-border bg-panel text-2xs uppercase tracking-wide text-muted">
          <TableRow>
            <TableHead className="px-3.5 py-2 font-semibold">
              {t('mon.performance.configDrawer.colEnvVar')}
            </TableHead>
            <TableHead className="px-3.5 py-2 text-right font-semibold">
              {t('mon.performance.configDrawer.colValue')}
            </TableHead>
            <TableHead className="px-3.5 py-2 text-right font-semibold">
              {t('mon.performance.configDrawer.colSource')}
            </TableHead>
          </TableRow>
        </TableHeader>
        <TableBody className="divide-y divide-border/60">
          {specs.map((spec) => {
            const { displayVal, source } = resolveSpecRow(spec);
            return (
              <TableRow key={spec.envVar} className="hover:bg-panel/60">
                <TableCell className="px-3.5 py-2.5">
                  <div className="flex items-center gap-1.5">
                    <span className="font-mono text-xs font-semibold text-fg">{spec.envVar}</span>
                    <CopyButton value={spec.envVar} />
                    <Hint content={t(`mon.performance.configDrawer.vars.${spec.envVar}`)}>
                      <span className="inline-flex cursor-help text-muted hover:text-info-fg">
                        <CircleAlert className="size-3.5" />
                      </span>
                    </Hint>
                  </div>
                </TableCell>
                <TableCell className="px-3.5 py-2.5 text-right font-mono font-semibold tabular-nums text-fg">
                  {displayVal}
                </TableCell>
                <TableCell className="px-3.5 py-2.5 text-right">
                  <Badge tone={source === 'env' ? 'info' : 'unknown'} size="xs">
                    {t(
                      source === 'env'
                        ? 'mon.performance.configDrawer.sourceEnv'
                        : 'mon.performance.configDrawer.sourceDefault',
                    )}
                  </Badge>
                </TableCell>
              </TableRow>
            );
          })}
        </TableBody>
      </Table>
    </div>
  );

  return (
    <DetailSheet
      open={open}
      onOpenChange={onOpenChange}
      width="lg"
      title={t('mon.performance.configDrawer.title')}
      subtitle={t('mon.performance.configDrawer.subtitle')}
      status={{ tone: 'unknown', label: t('mon.performance.common.readOnlyEnv') }}
    >
      <div className="flex flex-col gap-5">
        <div className="flex items-start gap-2.5 rounded-xl border border-border border-l-[3px] border-l-info bg-panel-2 p-3 text-xs leading-relaxed text-fg-2">
          <Lock className="mt-0.5 size-4 shrink-0 text-info-fg" />
          <span>{t('mon.performance.configDrawer.notice')}</span>
        </div>

        {configQuery.isPending && !configQuery.data && !overview ? (
          <PanelState status="loading" skeleton="rows" />
        ) : (
          <>
            <DetailSection title={t('mon.performance.configDrawer.groupBudgets')}>
              {renderEnvTable(BUDGET_ENV_SPECS)}
            </DetailSection>

            <DetailSection title={t('mon.performance.configDrawer.groupDetection')}>
              {renderEnvTable(DETECTION_ENV_SPECS)}
            </DetailSection>

            {perfMap.size > 0 && (
              <DetailSection title={t('mon.performance.configDrawer.groupRules')}>
                <div className="overflow-hidden rounded-xl border border-border bg-panel-2/50">
                  <Table className="w-full text-left text-xs">
                    <TableHeader className="border-b border-border bg-panel text-2xs uppercase tracking-wide text-muted">
                      <TableRow>
                        <TableHead className="px-3.5 py-2 font-semibold">
                          {t('mon.performance.configDrawer.colRule')}
                        </TableHead>
                        <TableHead className="px-3.5 py-2 text-right font-semibold">
                          {t('mon.performance.configDrawer.colWarn')}
                        </TableHead>
                        <TableHead className="px-3.5 py-2 text-right font-semibold">
                          {t('mon.performance.configDrawer.colCrit')}
                        </TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody className="divide-y divide-border/60">
                      {RULE_KEYS.map((rule) => {
                        const warnVal = perfMap.get(`rules.${rule.key}.warn`)?.value;
                        const critVal = perfMap.get(`rules.${rule.key}.crit`)?.value;
                        return (
                          <TableRow key={rule.key} className="hover:bg-panel/60">
                            <TableCell className="px-3.5 py-2 font-medium text-fg">
                              {t(`mon.performance.configDrawer.rules.${rule.key}`)}
                            </TableCell>
                            <TableCell className="px-3.5 py-2 text-right font-mono tabular-nums text-warn-fg">
                              {warnVal !== undefined && warnVal !== null
                                ? `${warnVal} ${rule.unit}`
                                : NO_VALUE}
                            </TableCell>
                            <TableCell className="px-3.5 py-2 text-right font-mono font-semibold tabular-nums text-crit-fg">
                              {critVal !== undefined && critVal !== null
                                ? `${critVal} ${rule.unit}`
                                : NO_VALUE}
                            </TableCell>
                          </TableRow>
                        );
                      })}
                    </TableBody>
                  </Table>
                </div>
              </DetailSection>
            )}
          </>
        )}
      </div>
    </DetailSheet>
  );
};

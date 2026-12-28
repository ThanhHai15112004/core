import React from 'react';
import { RefreshCw } from 'lucide-react';
import { useLocale } from '@core/i18n/index';
import { errorMessage } from '@core/data';
import { Button } from '@core/ui/primitives';
import { StatusBanner } from '@core/ui/blocks';
import { useMonitoring } from '../../context/monitoring-context';
import { useOverviewTelemetry } from '../../hooks/useOverviewTelemetry';
import { OverviewStatusStrip } from './OverviewStatusStrip';
import { OverviewKpiStrip } from './OverviewKpiStrip';
import { OverviewChartsGrid } from './OverviewChartsGrid';
import { OverviewDiagnosticsRow } from './OverviewDiagnosticsRow';

/**
 * Trang Tổng quan (Bento Command Center):
 *  Hero Header → 4 KPI Sparkline → Bento Row (System Overview + Services Status + Recent Alerts) → Diagnostics Row.
 */
export const OverviewPage: React.FC = () => {
  const { t } = useLocale();
  const { overview, isOffline, overviewError, refetchOverview, includeInternal } = useMonitoring();
  const { range, trafficSummary, runtimeMetrics, perfOverview, slowEndpoints } =
    useOverviewTelemetry(includeInternal);

  return (
    <div className="mx-auto w-full max-w-[1600px]">
      {Boolean(overviewError) && !overview && (
        <StatusBanner
          tone="crit"
          title={t(isOffline ? 'mon.overview.offline.title' : 'ui.state.error')}
          description={errorMessage(overviewError)}
          actions={
            <Button size="xs" onClick={refetchOverview}>
              <RefreshCw />
              <span>{t('mon.overview.offline.retry')}</span>
            </Button>
          }
        />
      )}

      <OverviewStatusStrip />

      <OverviewKpiStrip
        traffic={trafficSummary.data}
        perf={perfOverview.data}
        runtimeMetrics={runtimeMetrics.data}
      />

      <OverviewChartsGrid
        range={range}
        includeInternal={includeInternal}
        runtimeMetrics={runtimeMetrics.data}
        runtimeMetricsError={runtimeMetrics.error}
        onRetryRuntimeMetrics={() => void runtimeMetrics.refetch()}
        perf={perfOverview.data}
      />

      <OverviewDiagnosticsRow
        range={range}
        includeInternal={includeInternal}
        traffic={trafficSummary.data}
        slowEndpoints={slowEndpoints.data}
        slowEndpointsLoading={slowEndpoints.isPending}
        slowEndpointsError={slowEndpoints.error}
        onRetrySlowEndpoints={() => void slowEndpoints.refetch()}
        perf={perfOverview.data}
      />
    </div>
  );
};

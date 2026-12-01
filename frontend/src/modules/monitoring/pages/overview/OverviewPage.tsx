import React, { useState } from 'react';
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
 * Trang Tổng quan (Chart-First Command Center):
 *  Status Bar → 4 KPI (RED + Saturation) → Lưới 2×2 Biểu đồ đồng bộ trục thời gian → 3 Khối chẩn đoán trực quan.
 */
export const OverviewPage: React.FC = () => {
  const { t } = useLocale();
  const [includeInternal, setIncludeInternal] = useState(false);
  const { isOffline, overviewError, refetchOverview } = useMonitoring();
  const { range, trafficSummary, runtimeMetrics, perfOverview, slowEndpoints } =
    useOverviewTelemetry(includeInternal);

  return (
    <div className="mx-auto w-full max-w-[1600px]">
      {isOffline && (
        <StatusBanner
          tone="crit"
          title={t('mon.overview.offline.title')}
          description={errorMessage(overviewError)}
          actions={
            <Button size="xs" onClick={refetchOverview}>
              <RefreshCw />
              <span>{t('mon.overview.offline.retry')}</span>
            </Button>
          }
        />
      )}

      <OverviewStatusStrip
        includeInternal={includeInternal}
        onToggleInternal={() => setIncludeInternal((v) => !v)}
      />

      <OverviewKpiStrip traffic={trafficSummary.data} perf={perfOverview.data} />

      <OverviewChartsGrid
        range={range}
        includeInternal={includeInternal}
        runtimeMetrics={runtimeMetrics.data}
        runtimeMetricsError={runtimeMetrics.error}
        onRetryRuntimeMetrics={() => void runtimeMetrics.refetch()}
        perf={perfOverview.data}
      />

      <OverviewDiagnosticsRow
        slowEndpoints={slowEndpoints.data}
        slowEndpointsLoading={slowEndpoints.isPending}
        slowEndpointsError={slowEndpoints.error}
        onRetrySlowEndpoints={() => void slowEndpoints.refetch()}
        perf={perfOverview.data}
      />
    </div>
  );
};

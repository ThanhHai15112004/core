import React from 'react';
import type {
  BaselineMode,
  ComponentId,
  PerformanceOverviewDto,
  TimeseriesMetric,
} from '../../types/performance.types';
import { PerformanceBottlenecksPanel } from './PerformanceBottlenecksPanel';
import { PerformanceCorrelationChart } from './PerformanceCorrelationChart';
import { PerformanceResourcesPanel } from './PerformanceResourcesPanel';
import { PerformanceSidePanels } from './PerformanceSidePanels';

interface PerformanceOverviewTabProps {
  range: string;
  overview: PerformanceOverviewDto | undefined;
  loading: boolean;
  metric: TimeseriesMetric;
  compare: TimeseriesMetric | null;
  baseline: BaselineMode | null;
  onMetricChange: (metric: TimeseriesMetric) => void;
  onCompareChange: (compare: TimeseriesMetric | null) => void;
  onBaselineChange: (baseline: BaselineMode | null) => void;
  onSelectComponent: (id: ComponentId) => void;
  onNavigate: (target: string) => void;
}

export const PerformanceOverviewTab: React.FC<PerformanceOverviewTabProps> = ({
  range,
  overview,
  loading,
  metric,
  compare,
  baseline,
  onMetricChange,
  onCompareChange,
  onBaselineChange,
  onSelectComponent,
  onNavigate,
}) => {
  return (
    <div className="flex flex-col gap-4">
      <PerformanceCorrelationChart
        range={range}
        metric={metric}
        compare={compare}
        baseline={baseline}
        onMetricChange={onMetricChange}
        onCompareChange={onCompareChange}
        onBaselineChange={onBaselineChange}
        budgets={overview?.budgets}
      />

      {/* 2-Column Bento (~67% / ~33%) */}
      <div className="grid grid-cols-1 items-start gap-4 xl:grid-cols-12">
        <div className="flex flex-col gap-4 xl:col-span-8">
          <PerformanceBottlenecksPanel
            bottlenecks={overview?.bottlenecks ?? []}
            loading={loading}
            onNavigate={onNavigate}
          />
          <PerformanceResourcesPanel
            resources={overview?.resources ?? []}
            thresholds={overview?.settings.thresholds}
            loading={loading}
            onNavigate={onNavigate}
          />
        </div>

        <div className="xl:col-span-4">
          <PerformanceSidePanels
            components={overview?.components ?? []}
            capacity={overview?.capacity ?? []}
            throughput={overview?.throughput}
            thresholds={overview?.settings.thresholds}
            loading={loading}
            onSelectComponent={onSelectComponent}
          />
        </div>
      </div>
    </div>
  );
};

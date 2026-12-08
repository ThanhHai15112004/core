import React, { useMemo } from 'react';
import { useThemeTokens } from '@core/theme';
import { EChart } from '@core/ui/charts';
import type { EChartsCoreOption } from '@core/ui/charts/echarts';
import type { AdminDailyActivityPoint } from '../../services/admin-dashboard.api';

interface MiniBarsProps {
  values: readonly number[];
}

/** Mini biểu đồ cột chồng kiểu Bento KPI (dùng token màu động). */
export const MiniStackedBars: React.FC<MiniBarsProps> = ({ values }) => {
  const max = Math.max(1, ...values);
  return (
    <svg viewBox="0 0 112 34" className="h-8 w-24 shrink-0" aria-hidden="true">
      {values.slice(0, 6).map((v, idx) => {
        const h = Math.max(6, Math.round((v / max) * 32));
        const inner = Math.max(4, Math.round(h * 0.65));
        const x = idx * 18 + 2;
        return (
          <g key={idx}>
            <rect x={x} y={34 - h} width="10" height={h} rx="3" fill="currentColor" className="text-chart-soft" />
            <rect x={x} y={34 - inner} width="10" height={inner} rx="3" fill="currentColor" className="text-chart-main" />
          </g>
        );
      })}
    </svg>
  );
};

/** Mini biểu đồ cột đơn (accent cam ấm). */
export const MiniVerticalBars: React.FC<MiniBarsProps> = ({ values }) => {
  const max = Math.max(1, ...values);
  return (
    <svg viewBox="0 0 112 34" className="h-8 w-24 shrink-0" aria-hidden="true">
      {values.slice(0, 6).map((v, idx) => {
        const h = Math.max(6, Math.round((v / max) * 32));
        const x = idx * 18 + 2;
        return (
          <rect
            key={idx}
            x={x}
            y={34 - h}
            width="10"
            height={h}
            rx="3"
            fill="currentColor"
            className={idx === values.length - 1 ? 'text-warn' : 'text-chart-soft'}
          />
        );
      })}
    </svg>
  );
};

interface ActivityBarChartProps {
  points: readonly AdminDailyActivityPoint[];
  okLabel: string;
  auditLabel: string;
  ariaLabel: string;
}

/** Biểu đồ cột bo góc + đường xu hướng Audit theo chủ đề Sáng/Tối & Accent Preset. */
export const ActivityBarChart: React.FC<ActivityBarChartProps> = ({
  points,
  okLabel,
  auditLabel,
  ariaLabel,
}) => {
  const tokens = useThemeTokens();

  const option = useMemo<EChartsCoreOption>(() => {
    const maxLogin = Math.max(1, ...points.map((p) => p.loginsOk));
    return {
      grid: { left: 28, right: 16, top: 18, bottom: 26, containLabel: false },
      tooltip: {
        trigger: 'axis',
        backgroundColor: tokens.chart.tooltipBg,
        borderColor: tokens.chart.tooltipBorder,
        borderWidth: 1,
        textStyle: { color: tokens.chart.tooltipText, fontSize: 12, fontFamily: tokens.fontSans },
      },
      xAxis: {
        type: 'category',
        data: points.map((p) => p.label),
        axisLine: { show: false },
        axisTick: { show: false },
        axisLabel: { color: tokens.chart.axis, fontSize: 12 },
      },
      yAxis: {
        type: 'value',
        splitNumber: 3,
        axisLabel: { color: tokens.chart.axis, fontSize: 12 },
        splitLine: { lineStyle: { color: tokens.chart.grid, type: 'dashed' } },
      },
      series: [
        {
          name: okLabel,
          type: 'bar',
          barMaxWidth: 26,
          data: points.map((p) => ({
            value: p.loginsOk,
            itemStyle: {
              color: p.loginsOk === maxLogin && p.loginsOk > 0 ? tokens.chartMain : tokens.chartSoft,
              borderRadius: [8, 8, 2, 2],
            },
          })),
        },
        {
          name: auditLabel,
          type: 'line',
          smooth: true,
          symbol: 'circle',
          symbolSize: 5,
          lineStyle: { width: 2, color: tokens.series[2] ?? tokens.chartMain },
          itemStyle: { color: tokens.series[2] ?? tokens.chartMain },
          data: points.map((p) => p.auditCount),
        },
      ],
    };
  }, [points, okLabel, auditLabel, tokens]);

  return <EChart option={option} height={210} ariaLabel={ariaLabel} />;
};

interface SessionAreaChartProps {
  points: readonly AdminDailyActivityPoint[];
  seriesLabel: string;
  ariaLabel: string;
}

/** Biểu đồ vùng mượt hiển thị nhịp hoạt động gần đây. */
export const SessionAreaChart: React.FC<SessionAreaChartProps> = ({
  points,
  seriesLabel,
  ariaLabel,
}) => {
  const tokens = useThemeTokens();

  const option = useMemo<EChartsCoreOption>(() => {
    return {
      grid: { left: 8, right: 8, top: 10, bottom: 22, containLabel: false },
      tooltip: {
        trigger: 'axis',
        backgroundColor: tokens.chart.tooltipBg,
        borderColor: tokens.chart.tooltipBorder,
        borderWidth: 1,
        textStyle: { color: tokens.chart.tooltipText, fontSize: 12, fontFamily: tokens.fontSans },
      },
      xAxis: {
        type: 'category',
        boundaryGap: false,
        data: points.map((p) => p.label),
        axisLine: { show: false },
        axisTick: { show: false },
        axisLabel: { color: tokens.chart.axis, fontSize: 12 },
      },
      yAxis: {
        type: 'value',
        show: false,
      },
      series: [
        {
          name: seriesLabel,
          type: 'line',
          smooth: true,
          showSymbol: false,
          lineStyle: { width: 2.2, color: tokens.chartMain },
          areaStyle: { color: tokens.chartSoft },
          data: points.map((p) => p.loginsOk + p.auditCount),
        },
      ],
    };
  }, [points, seriesLabel, tokens]);

  return <EChart option={option} height={124} ariaLabel={ariaLabel} />;
};

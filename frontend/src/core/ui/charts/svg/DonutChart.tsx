import React, { useContext, useMemo, useState } from 'react';
import { cn } from '../../../lib/cn';
import { LocaleContext } from '../../../i18n/locale-context';
import {
  CHART_TONE_BG,
  CHART_TONE_TEXT,
  pickSeriesTone,
  type ChartSeriesTone,
} from './helpers';

export interface DonutChartSegment {
  id: string;
  label: string;
  value: number;
  tone?: ChartSeriesTone;
}

export interface DonutChartProps {
  segments: readonly DonutChartSegment[];
  /** Kiểu vòng: `'rounded'` (đầu bo tròn gối nhẹ + danh sách phân rã) hoặc `'segmented'` (cắt khe gọn + legend ngang). */
  variant?: 'rounded' | 'segmented';
  /** Nhãn nhỏ hiển thị cùng tổng ở tâm vòng. */
  centerLabel?: React.ReactNode;
  /** Giá trị tổng tuỳ biến (mặc định tính tổng các `segments`). */
  centerValue?: React.ReactNode;
  /** Hàm format số hiển thị ở tâm và danh sách. */
  formatValue?: (value: number) => string;
  /** Vị trí nhãn tâm: `'label-top'` (nhãn trên số dưới) hoặc `'value-top'` (số trên nhãn dưới). */
  centerOrder?: 'label-top' | 'value-top';
  /** Kiểu chú giải: `'list'` (dọc có số bên phải), `'inline'` (ngang gọn) hoặc `'none'`. */
  legend?: 'list' | 'inline' | 'none';
  size?: number;
  strokeWidth?: number;
  ariaLabel?: string;
  className?: string;
}

/**
 * Biểu đồ Donut đa phân khúc tương tác:
 * - Hỗ trợ 2 phong cách: `'rounded'` (đầu bo tròn) và `'segmented'` (cắt khe sắc nét).
 * - Rê chuột lên cung hoặc mục chú giải để phóng nhẹ cung tương ứng và cập nhật số liệu trực tiếp tại tâm vòng.
 */
export function DonutChart({
  segments,
  variant = 'rounded',
  centerLabel,
  centerValue,
  formatValue = (v) => v.toLocaleString(),
  centerOrder,
  legend,
  size = 216,
  strokeWidth,
  ariaLabel,
  className,
}: DonutChartProps) {
  const localeCtx = useContext(LocaleContext);
  const [activeId, setActiveId] = useState<string | null>(null);

  const resolvedOrder = centerOrder ?? (variant === 'rounded' ? 'label-top' : 'value-top');
  const resolvedLegend = legend ?? (variant === 'rounded' ? 'list' : 'inline');
  const ringStroke = strokeWidth ?? (variant === 'rounded' ? 18 : 22);

  const total = useMemo(() => segments.reduce((sum, s) => sum + Math.max(0, s.value), 0), [segments]);
  const activeSegment = activeId ? segments.find((s) => s.id === activeId) ?? null : null;

  const radius = 84;
  const circumference = 2 * Math.PI * radius;
  const gapPx = variant === 'segmented' ? 4 : 0;

  const arcs = useMemo(() => {
    const safeTotal = total > 0 ? total : 1;
    let cursor = 0;
    return segments.map((seg, idx) => {
      const share = Math.max(0, seg.value) / safeTotal;
      const rawLen = share * circumference;
      const arcLen = Math.max(0.01, rawLen - gapPx);
      const offset = -cursor;
      cursor += rawLen;
      return {
        seg,
        tone: pickSeriesTone(seg.tone, idx),
        share,
        arcLen,
        offset,
      };
    });
  }, [segments, total, circumference, gapPx]);

  const shownValue = activeSegment
    ? formatValue(activeSegment.value)
    : centerValue ?? formatValue(total);
  const shownLabel = activeSegment
    ? `${activeSegment.label} · ${Math.round((activeSegment.value / (total || 1)) * 100)}%`
    : centerLabel ?? localeCtx?.t('ui.chart.total');

  return (
    <div data-slot="donut-chart" className={cn('flex flex-col items-center gap-5', className)}>
      {/* SVG Ring */}
      <div
        role="img"
        aria-label={ariaLabel ?? String(centerLabel ?? localeCtx?.t('ui.chart.total') ?? '')}
        style={{ width: size, height: size }}
        className="relative shrink-0"
      >
        <svg viewBox="0 0 216 216" className="size-full -rotate-90 overflow-visible">
          <circle
            cx="108"
            cy="108"
            r={radius}
            fill="none"
            stroke="currentColor"
            strokeWidth={ringStroke}
            className="text-panel-2"
          />
          {arcs.map(({ seg, tone, arcLen, offset }) => {
            const isActive = activeId === seg.id;
            const isDimmed = activeId !== null && !isActive;
            return (
              <circle
                key={seg.id}
                cx="108"
                cy="108"
                r={radius}
                fill="none"
                stroke="currentColor"
                strokeWidth={isActive ? ringStroke + 4 : ringStroke}
                strokeLinecap={variant === 'rounded' ? 'round' : 'butt'}
                strokeDasharray={`${arcLen} ${circumference}`}
                strokeDashoffset={offset}
                onMouseEnter={() => setActiveId(seg.id)}
                onMouseLeave={() => setActiveId(null)}
                className={cn(
                  'cursor-pointer transition-[stroke-width,opacity,stroke-dashoffset] duration-300 ease-[var(--ease-spring-smooth)] motion-reduce:transition-none',
                  CHART_TONE_TEXT[tone],
                  isDimmed && 'opacity-30',
                )}
              />
            );
          })}
        </svg>

        {/* Center Readout */}
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center px-6 text-center">
          {resolvedOrder === 'label-top' ? (
            <>
              <span className="max-w-full truncate text-xs text-muted transition-opacity duration-200">
                {shownLabel}
              </span>
              <span
                key={String(shownValue)}
                className="mt-0.5 font-mono text-2xl font-bold tracking-tight tabular-nums text-fg animate-enter-up"
              >
                {shownValue}
              </span>
            </>
          ) : (
            <>
              <span
                key={String(shownValue)}
                className="font-mono text-2xl font-bold tracking-tight tabular-nums text-fg animate-enter-up"
              >
                {shownValue}
              </span>
              <span className="mt-0.5 max-w-full truncate text-xs text-muted transition-opacity duration-200">
                {shownLabel}
              </span>
            </>
          )}
        </div>
      </div>

      {/* Breakdown List Legend (Screenshot 1) */}
      {resolvedLegend === 'list' && (
        <div className="w-full space-y-1 border-t border-border pt-4">
          {arcs.map(({ seg, tone }) => {
            const isActive = activeId === seg.id;
            const isDimmed = activeId !== null && !isActive;
            return (
              <button
                key={seg.id}
                type="button"
                onMouseEnter={() => setActiveId(seg.id)}
                onMouseLeave={() => setActiveId(null)}
                onFocus={() => setActiveId(seg.id)}
                onBlur={() => setActiveId(null)}
                className={cn(
                  'flex w-full items-center justify-between gap-3 rounded-lg px-2 py-1.5 text-left text-xs transition-[background-color,opacity] duration-150',
                  isActive ? 'bg-panel-2 text-fg' : 'hover:bg-panel-2/60',
                  isDimmed && 'opacity-45',
                )}
              >
                <span className="flex min-w-0 items-center gap-2.5">
                  <span className={cn('size-2.5 shrink-0 rounded-full', CHART_TONE_BG[tone])} />
                  <span className="truncate font-medium text-fg">{seg.label}</span>
                </span>
                <span className="shrink-0 font-mono text-xs tabular-nums text-muted">
                  {formatValue(seg.value)}
                </span>
              </button>
            );
          })}
        </div>
      )}

      {/* Horizontal Inline Legend (Screenshot 2) */}
      {resolvedLegend === 'inline' && (
        <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-2">
          {arcs.map(({ seg, tone }) => {
            const isActive = activeId === seg.id;
            const isDimmed = activeId !== null && !isActive;
            return (
              <button
                key={seg.id}
                type="button"
                onMouseEnter={() => setActiveId(seg.id)}
                onMouseLeave={() => setActiveId(null)}
                onFocus={() => setActiveId(seg.id)}
                onBlur={() => setActiveId(null)}
                className={cn(
                  'inline-flex items-center gap-1.5 rounded-md px-1.5 py-0.5 text-xs font-medium text-fg transition-opacity duration-150',
                  isDimmed && 'opacity-40',
                )}
              >
                <span className={cn('size-2.5 shrink-0 rounded-[3px]', CHART_TONE_BG[tone])} />
                <span>{seg.label}</span>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

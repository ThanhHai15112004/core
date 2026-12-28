import { useContext, useMemo, useState } from 'react';
import { cn } from '../../../lib/cn';
import { LocaleContext } from '../../../i18n/locale-context';
import {
  CHART_TONE_BG,
  computeNiceTicks,
  pickSeriesTone,
  type ChartSeriesTone,
} from './helpers';

export interface StackedColumnSeries {
  id: string;
  label: string;
  tone?: ChartSeriesTone;
  /** Mức độ đậm nhạt tùy chọn cho dải cùng màu đơn sắc (ví dụ `opacity-100`, `opacity-65`, `opacity-35`). */
  opacityClass?: string;
}

export interface StackedColumnDatum {
  label: string;
  values: Record<string, number>;
}

export interface StackedColumnChartProps {
  series: readonly StackedColumnSeries[];
  data: readonly StackedColumnDatum[];
  legendTitle?: string;
  yAxisLabel?: string;
  formatValue?: (v: number) => string;
  height?: number;
  ariaLabel?: string;
  className?: string;
}

/**
 * Biểu đồ cột xếp chồng có con trỏ băng dọc tiêu điểm (`Dynamic Focus X-Band Cursor`):
 * - Rê chuột lên bất kỳ cột nào để chiếu dải nền nổi suốt chiều cao cột,
 *   làm dịu các cột xung quanh và hiện thẻ phân rã tổng + từng phân khúc.
 */
export function StackedColumnChart({
  series,
  data,
  legendTitle,
  yAxisLabel,
  formatValue = (v) => v.toLocaleString(),
  height = 220,
  ariaLabel,
  className,
}: StackedColumnChartProps) {
  const localeCtx = useContext(LocaleContext);
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  const totals = useMemo(
    () =>
      data.map((d) =>
        series.reduce((sum, s) => sum + Math.max(0, d.values[s.id] ?? 0), 0),
      ),
    [data, series],
  );

  const ticks = useMemo(() => computeNiceTicks(Math.max(1, ...totals), 3), [totals]);
  const maxVal = ticks[ticks.length - 1] ?? 100;

  const activeDatum = hoveredIdx !== null ? data[hoveredIdx] : null;
  const activeTotal = hoveredIdx !== null ? totals[hoveredIdx] ?? 0 : 0;

  return (
    <div data-slot="stacked-column-chart" className={cn('space-y-4', className)}>
      {/* Legend Header */}
      <div className="space-y-1.5">
        {legendTitle && <div className="text-xs font-medium text-muted">{legendTitle}</div>}
        <div className="flex flex-wrap items-center gap-x-6 gap-y-1.5">
          {series.map((s, idx) => {
            const tone = pickSeriesTone(s.tone, idx);
            return (
              <span key={s.id} className="inline-flex items-center gap-2 text-xs text-muted">
                <span className={cn('size-2.5 rounded-full', CHART_TONE_BG[tone], s.opacityClass)} />
                <span>{s.label}</span>
              </span>
            );
          })}
        </div>
      </div>

      {/* Chart Area */}
      <div
        role="img"
        aria-label={ariaLabel ?? legendTitle ?? ''}
        onMouseLeave={() => setHoveredIdx(null)}
        className="relative flex items-stretch gap-3"
      >
        {yAxisLabel && (
          <div className="hidden items-center justify-center sm:flex">
            <span className="-rotate-90 whitespace-nowrap text-2xs font-medium text-muted">
              {yAxisLabel}
            </span>
          </div>
        )}

        <div className="relative min-w-0 flex-1 pl-9">
          {/* Y-axis ticks & dashed horizontal rules */}
          <div style={{ height }} className="relative">
            {ticks.map((t) => {
              const bottomPct = (t / maxVal) * 100;
              return (
                <div
                  key={t}
                  style={{ bottom: `${bottomPct}%` }}
                  className="pointer-events-none absolute inset-x-0 flex items-center"
                >
                  <span className="absolute right-full mr-2.5 font-mono text-2xs tabular-nums text-muted">
                    {formatValue(t)}
                  </span>
                  <span className="h-px w-full bg-border/60" />
                </div>
              );
            })}

            {/* Dynamic Focus Hover Horizontal Segment Rule */}
            {hoveredIdx !== null && (
              <div
                aria-hidden="true"
                style={{ bottom: `${(activeTotal / maxVal) * 100}%` }}
                className="pointer-events-none absolute inset-x-0 z-10 border-t border-dashed border-primary/50 transition-[bottom] duration-200"
              />
            )}

            {/* Columns with X-Band Focus Cursor */}
            <div className="relative z-10 flex h-full items-end gap-2 sm:gap-3">
              {data.map((d, colIdx) => {
                const isHovered = hoveredIdx === colIdx;
                const isDimmed = hoveredIdx !== null && !isHovered;
                return (
                  <button
                    key={d.label}
                    type="button"
                    onMouseEnter={() => setHoveredIdx(colIdx)}
                    onFocus={() => setHoveredIdx(colIdx)}
                    onBlur={() => setHoveredIdx(null)}
                    aria-label={`${d.label}: ${formatValue(totals[colIdx] ?? 0)}`}
                    className="relative flex h-full min-w-0 flex-1 flex-col items-center justify-end px-1 outline-none"
                  >
                    {/* Dynamic Focus X-Band Highlight */}
                    <span
                      aria-hidden="true"
                      className={cn(
                        'pointer-events-none absolute inset-0 rounded-lg bg-accent-soft/50 transition-opacity duration-200',
                        isHovered ? 'opacity-100' : 'opacity-0',
                      )}
                    />

                    {/* Stacked Segments (bottom → top) */}
                    <div
                      className={cn(
                        'relative z-10 flex h-full w-full flex-col-reverse justify-start gap-px transition-opacity duration-200',
                        isDimmed && 'opacity-50',
                      )}
                    >
                      {series.map((s, sIdx) => {
                        const val = Math.max(0, d.values[s.id] ?? 0);
                        const hPct = (val / maxVal) * 100;
                        const tone = pickSeriesTone(s.tone, sIdx);
                        const isTop = sIdx === series.length - 1;
                        return (
                          <span
                            key={s.id}
                            style={{ height: `${hPct}%` }}
                            className={cn(
                              'w-full transition-[transform,filter] duration-200',
                              CHART_TONE_BG[tone],
                              s.opacityClass,
                              isTop ? 'rounded-t-md' : 'rounded-xs',
                              isHovered && 'brightness-105',
                            )}
                          />
                        );
                      })}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* X-axis Labels */}
          <div className="mt-2 flex items-center gap-2 sm:gap-3">
            {data.map((d, idx) => (
              <span
                key={d.label}
                className={cn(
                  'min-w-0 flex-1 truncate text-center text-2xs transition-colors',
                  hoveredIdx === idx ? 'font-semibold text-fg' : 'text-muted',
                )}
              >
                {d.label}
              </span>
            ))}
          </div>

          {/* Floating Breakdown Card on Hover */}
          {activeDatum && hoveredIdx !== null && (
            <div
              style={{
                left: `${Math.min(82, Math.max(12, ((hoveredIdx + 0.5) / data.length) * 100))}%`,
              }}
              className="pointer-events-none absolute top-1 z-30 min-w-40 -translate-x-1/2 rounded-xl border border-border bg-panel/95 px-3 py-2.5 shadow-md backdrop-blur-sm animate-zoom-in"
            >
              <div className="mb-1.5 flex items-center justify-between gap-3 border-b border-border pb-1 text-xs">
                <span className="font-semibold text-fg">{activeDatum.label}</span>
                <span className="font-mono font-semibold tabular-nums text-fg">
                  {`${localeCtx?.t('ui.chart.total') ?? 'Total'}: ${formatValue(activeTotal)}`}
                </span>
              </div>
              <div className="space-y-1">
                {[...series].reverse().map((s, revIdx) => {
                  const origIdx = series.length - 1 - revIdx;
                  const tone = pickSeriesTone(s.tone, origIdx);
                  return (
                    <div key={s.id} className="flex items-center justify-between gap-3 text-xs">
                      <span className="inline-flex items-center gap-1.5 text-muted">
                        <span className={cn('size-2 rounded-full', CHART_TONE_BG[tone], s.opacityClass)} />
                        <span>{s.label}</span>
                      </span>
                      <span className="font-mono font-medium tabular-nums text-fg">
                        {formatValue(activeDatum.values[s.id] ?? 0)}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

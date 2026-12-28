import { useMemo, useState } from 'react';
import { cn } from '../../../lib/cn';

export interface InteractiveBarDatum {
  id: string;
  shortLabel: string;
  fullLabel?: string;
  value: number;
}

export interface InteractiveBarChartProps {
  data: readonly InteractiveBarDatum[];
  /** Nhãn nhóm chỉ số bên góc trái trên (ví dụ `[desktop] Value`). */
  metricLabel?: string;
  /** Nhãn kỳ bên góc phải trên (ví dụ `[month]`). */
  periodLabel?: string;
  /** Chỉ mục cột được chọn mặc định. */
  defaultActiveIndex?: number;
  formatDisplay?: (value: number) => string;
  formatBadge?: (value: number) => string;
  height?: number;
  ariaLabel?: string;
  className?: string;
}

/**
 * Biểu đồ cột tiêu điểm tương tác:
 * - Cột đang trỏ/chọn bật tông tương phản `bg-fg`, các cột còn lại nền dịu `bg-panel-3`.
 * - Đường tham chiếu nét đứt ngang + nhãn pill giá trị + chấm cuối đường trượt mượt GPU (`translate3d`) theo đúng đỉnh cột đang chọn.
 */
export function InteractiveBarChart({
  data,
  metricLabel,
  periodLabel,
  defaultActiveIndex,
  formatDisplay = (v) => v.toLocaleString(),
  formatBadge = (v) => String(Math.round(v)),
  height = 220,
  ariaLabel,
  className,
}: InteractiveBarChartProps) {
  const safeDefault = Math.min(Math.max(0, defaultActiveIndex ?? Math.max(0, data.length - 1)), Math.max(0, data.length - 1));
  const [selectedIdx, setSelectedIdx] = useState(safeDefault);
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  const activeIdx = hoveredIdx ?? selectedIdx;
  const activeItem = data[activeIdx] ?? data[0];

  const maxValue = useMemo(
    () => Math.max(1, ...data.map((d) => d.value)),
    [data],
  );

  const barAreaHeight = height;
  const activePct = activeItem ? Math.min(1, Math.max(0, activeItem.value / maxValue)) : 0;
  const lineTopPx = Math.round((1 - activePct) * barAreaHeight);

  return (
    <div data-slot="interactive-bar-chart" className={cn('space-y-5', className)}>
      {/* Top KPI Readout */}
      <div className="flex items-end justify-between gap-4">
        <div>
          {metricLabel && (
            <div className="font-mono text-2xs text-muted">{metricLabel}</div>
          )}
          <div className="mt-1 font-mono text-2xl font-bold tracking-tight tabular-nums text-fg sm:text-3xl">
            {activeItem ? formatDisplay(activeItem.value) : '—'}
          </div>
        </div>
        <div className="text-right">
          {periodLabel && (
            <div className="font-mono text-2xs text-muted">{periodLabel}</div>
          )}
          <div className="mt-1 font-mono text-xs font-semibold text-fg">
            {activeItem?.fullLabel ?? activeItem?.shortLabel ?? '—'}
          </div>
        </div>
      </div>

      {/* Bar Stage with Floating GPU Reference Line */}
      <div
        role="img"
        aria-label={ariaLabel ?? metricLabel ?? ''}
        onMouseLeave={() => setHoveredIdx(null)}
        className="relative pt-4"
      >
        <div style={{ height: barAreaHeight }} className="relative flex items-end gap-1.5 pl-12 pr-3 sm:gap-2">
          {/* Animated GPU Horizontal Dashed Reference Line */}
          {activeItem && (
            <div
              aria-hidden="true"
              style={{ transform: `translate3d(0, ${lineTopPx}px, 0)` }}
              className="pointer-events-none absolute inset-x-0 top-0 z-20 flex -translate-y-1/2 items-center transition-transform duration-300 ease-[var(--ease-spring-smooth)] motion-reduce:transition-none"
            >
              <span className="inline-flex min-w-10 items-center justify-center rounded-md bg-fg px-2 py-0.5 font-mono text-[11px] font-semibold tabular-nums text-inverse shadow-sm">
                {formatBadge(activeItem.value)}
              </span>
              <span className="mx-1 h-px flex-1 border-t border-dashed border-fg/75" />
              <span className="size-1.5 shrink-0 rounded-full bg-fg" />
            </div>
          )}

          {/* Bars */}
          {data.map((item, idx) => {
            const isActive = idx === activeIdx;
            const pct = Math.max(4, Math.round((item.value / maxValue) * 100));
            return (
              <button
                key={item.id}
                type="button"
                onMouseEnter={() => setHoveredIdx(idx)}
                onFocus={() => setHoveredIdx(idx)}
                onBlur={() => setHoveredIdx(null)}
                onClick={() => setSelectedIdx(idx)}
                aria-label={`${item.fullLabel ?? item.shortLabel}: ${formatDisplay(item.value)}`}
                aria-pressed={idx === selectedIdx}
                className="group/bar relative flex h-full min-w-0 flex-1 flex-col items-center justify-end outline-none"
              >
                <span
                  style={{ height: `${pct}%` }}
                  className={cn(
                    'w-full rounded-t-md transition-[background-color,opacity,transform] duration-200 ease-[var(--ease-spring-smooth)]',
                    isActive
                      ? 'bg-fg shadow-sm'
                      : 'bg-panel-3 hover:bg-border-strong',
                  )}
                />
              </button>
            );
          })}
        </div>

        {/* X Axis Labels */}
        <div className="mt-2.5 flex items-center gap-1.5 pl-12 pr-3 sm:gap-2">
          {data.map((item, idx) => {
            const isActive = idx === activeIdx;
            return (
              <span
                key={item.id}
                className={cn(
                  'min-w-0 flex-1 truncate text-center text-[11px] transition-colors',
                  isActive ? 'font-semibold text-fg' : 'text-muted',
                )}
              >
                {item.shortLabel}
              </span>
            );
          })}
        </div>
      </div>
    </div>
  );
}

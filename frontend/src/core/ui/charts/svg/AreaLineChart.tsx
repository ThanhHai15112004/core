import { useId, useMemo, useState } from 'react';
import { cn } from '../../../lib/cn';
import {
  buildAreaPath,
  buildLinePath,
  CHART_TONE_BG,
  CHART_TONE_TEXT,
  computeNiceTicks,
  pickSeriesTone,
  type ChartSeriesTone,
} from './helpers';

export interface AreaLineSeries {
  id: string;
  label: string;
  values: readonly number[];
  tone?: ChartSeriesTone;
}

export interface AreaLineRangeOption {
  id: string;
  label: string;
  labels: readonly string[];
  series: readonly AreaLineSeries[];
}

export interface AreaLineChartProps {
  /** Nhãn trục X (bỏ qua nếu dùng `ranges`). */
  labels?: readonly string[];
  /** Các chuỗi dữ liệu (bỏ qua nếu dùng `ranges`). */
  series?: readonly AreaLineSeries[];
  /** Bộ nút chọn khoảng thời gian (`1H · 24H · 1W · 1M · 1Y · All`). */
  ranges?: readonly AreaLineRangeOption[];
  defaultRangeId?: string;
  /** Đường cong mượt Bézier (`'smooth'`) hay gấp khúc tài chính (`'linear'`). */
  curve?: 'smooth' | 'linear';
  /** Tô dải gradient mờ dưới đường biểu đồ. */
  showArea?: boolean;
  /** Luôn hiện chấm tròn trên các điểm dữ liệu. */
  showDots?: boolean;
  /** Hiện trục Y và lưới ngang nét đứt (mặc định `true`). */
  showYAxis?: boolean;
  /** Hiện nhãn giá trị đầu & cuối trực tiếp trên đường biểu đồ (như biểu đồ giá `$45,333` → `$48,900`). */
  showEndpointCallouts?: boolean;
  /** Vị trí đường gióng dọc tham chiếu cố định (tuỳ chọn). */
  referenceIndex?: number;
  /** Bật chú giải có thể bấm bật/tắt từng chuỗi dữ liệu. */
  legend?: boolean;
  formatY?: (value: number) => string;
  formatTooltipValue?: (value: number, seriesId: string) => string;
  height?: number;
  ariaLabel?: string;
  className?: string;
}

/**
 * Biểu đồ Đường & Vùng SVG đa chuỗi mượt mà:
 * - Hỗ trợ đường cong Bézier hoặc gấp khúc, gradient area mềm bằng `currentColor` (tự ăn Light/Dark & Accent Presets).
 * - Tích hợp hover crosshair dọc, tooltip card tự tránh mép, chú giải bật/tắt chuỗi và thanh chuyển kỳ (`1H..All`).
 */
export function AreaLineChart({
  labels: propLabels = [],
  series: propSeries = [],
  ranges,
  defaultRangeId,
  curve = 'smooth',
  showArea = true,
  showDots = false,
  showYAxis = true,
  showEndpointCallouts = false,
  referenceIndex,
  legend = false,
  formatY = (v) => v.toLocaleString(),
  formatTooltipValue,
  height = 240,
  ariaLabel,
  className,
}: AreaLineChartProps) {
  const uid = useId().replace(/:/g, '');
  const [rangeId, setRangeId] = useState(defaultRangeId ?? ranges?.[0]?.id ?? '');
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);
  const [hiddenSeries, setHiddenSeries] = useState<Record<string, boolean>>({});

  const activeRange = ranges?.find((r) => r.id === rangeId) ?? ranges?.[0];
  const labels = activeRange ? activeRange.labels : propLabels;
  const allSeries = activeRange ? activeRange.series : propSeries;
  const visibleSeries = useMemo(
    () => allSeries.filter((s) => !hiddenSeries[s.id]),
    [allSeries, hiddenSeries],
  );

  const count = Math.max(labels.length, ...allSeries.map((s) => s.values.length), 1);

  const vbW = 720;
  const vbH = Math.max(180, height);
  const padL = showYAxis ? 56 : 16;
  const padR = 18;
  const padT = showEndpointCallouts ? 28 : 16;
  const padB = 30;
  const plotW = vbW - padL - padR;
  const plotH = vbH - padT - padB;

  const { minVal, maxVal, ticks } = useMemo(() => {
    const vals = visibleSeries.flatMap((s) => s.values);
    if (vals.length === 0) return { minVal: 0, maxVal: 100, ticks: [0, 25, 50, 75, 100] };
    const rawMin = Math.min(...vals);
    const rawMax = Math.max(...vals);
    if (!showYAxis) {
      const span = Math.max(1, rawMax - rawMin);
      return { minVal: rawMin - span * 0.12, maxVal: rawMax + span * 0.12, ticks: [] };
    }
    const nice = computeNiceTicks(rawMax, 4);
    return { minVal: 0, maxVal: nice[nice.length - 1] ?? 100, ticks: nice };
  }, [visibleSeries, showYAxis]);

  const xOf = (idx: number) => padL + (count <= 1 ? plotW / 2 : (idx / (count - 1)) * plotW);
  const yOf = (val: number) => {
    const span = Math.max(0.0001, maxVal - minVal);
    return padT + plotH - ((val - minVal) / span) * plotH;
  };

  const smooth = curve === 'smooth';

  // Pick evenly spaced X-axis labels so long series stay clean
  const xTickIndices = useMemo(() => {
    if (count <= 8) return Array.from({ length: count }, (_, i) => i);
    const step = Math.ceil((count - 1) / 6);
    const out: number[] = [];
    for (let i = 0; i < count; i += step) out.push(i);
    if (out[out.length - 1] !== count - 1) out.push(count - 1);
    return out;
  }, [count]);

  const handlePointerMove = (e: React.MouseEvent<SVGSVGElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const relX = ((e.clientX - rect.left) / Math.max(1, rect.width)) * vbW;
    const clamped = Math.min(padL + plotW, Math.max(padL, relX));
    const idx = count <= 1 ? 0 : Math.round(((clamped - padL) / plotW) * (count - 1));
    setHoverIdx(idx);
  };

  const primarySeries = visibleSeries[0];
  const primaryStartVal = primarySeries?.values[0];
  const primaryEndVal = primarySeries?.values[primarySeries.values.length - 1];

  const activeX = hoverIdx !== null ? xOf(hoverIdx) : null;
  const tooltipLeftPct = activeX !== null ? (activeX / vbW) * 100 : 50;
  const flipTooltipLeft = tooltipLeftPct > 65;

  return (
    <div data-slot="area-line-chart" className={cn('space-y-3', className)}>
      <div className="relative w-full select-none">
        <svg
          role="img"
          aria-label={ariaLabel ?? ''}
          viewBox={`0 0 ${vbW} ${vbH}`}
          onMouseMove={handlePointerMove}
          onMouseLeave={() => setHoverIdx(null)}
          className="h-auto w-full overflow-visible"
        >
          <defs>
            {visibleSeries.map((s, sIdx) => {
              const tone = pickSeriesTone(s.tone, sIdx);
              return (
                <linearGradient
                  key={s.id}
                  id={`${uid}-grad-${s.id}`}
                  x1="0"
                  y1="0"
                  x2="0"
                  y2="1"
                  className={CHART_TONE_TEXT[tone]}
                >
                  <stop offset="0%" stopColor="currentColor" stopOpacity="0.22" />
                  <stop offset="100%" stopColor="currentColor" stopOpacity="0" />
                </linearGradient>
              );
            })}
          </defs>

          {/* Horizontal dashed gridlines & Y-axis labels */}
          {showYAxis &&
            ticks.map((tick) => {
              const y = yOf(tick);
              return (
                <g key={tick}>
                  <line
                    x1={padL}
                    x2={padL + plotW}
                    y1={y}
                    y2={y}
                    stroke="currentColor"
                    strokeDasharray="4 4"
                    className="text-border"
                  />
                  <text
                    x={padL - 10}
                    y={y + 4}
                    textAnchor="end"
                    className="fill-muted font-mono text-[11px] tabular-nums"
                  >
                    {formatY(tick)}
                  </text>
                </g>
              );
            })}

          {/* Optional fixed reference vertical rule (e.g. Jan 17 baseline) */}
          {referenceIndex !== undefined && referenceIndex >= 0 && referenceIndex < count && (
            <line
              x1={xOf(referenceIndex)}
              x2={xOf(referenceIndex)}
              y1={padT}
              y2={padT + plotH}
              stroke="currentColor"
              strokeDasharray="4 4"
              strokeWidth="1.25"
              className="text-primary/60"
            />
          )}

          {/* Hover vertical crosshair */}
          {activeX !== null && (
            <line
              x1={activeX}
              x2={activeX}
              y1={padT}
              y2={padT + plotH}
              stroke="currentColor"
              strokeDasharray="3 3"
              strokeWidth="1.25"
              className="text-border-strong"
            />
          )}

          {/* Series Areas & Strokes */}
          {visibleSeries.map((s, sIdx) => {
            const tone = pickSeriesTone(s.tone, sIdx);
            const pts = s.values.map((v, i) => ({ x: xOf(i), y: yOf(v) }));
            const linePath = buildLinePath(pts, smooth);
            const areaPath = showArea ? buildAreaPath(pts, padT + plotH, smooth) : '';

            return (
              <g key={s.id} className={CHART_TONE_TEXT[tone]}>
                {showArea && areaPath && (
                  <path d={areaPath} fill={`url(#${uid}-grad-${s.id})`} />
                )}
                <path
                  d={linePath}
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.4"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />

                {/* Static node dots (e.g. Weekly Activity) */}
                {showDots &&
                  pts.map((pt, i) => (
                    <circle
                      key={i}
                      cx={pt.x}
                      cy={pt.y}
                      r={hoverIdx === i ? 5 : 3.5}
                      fill="currentColor"
                      stroke="var(--ui-panel)"
                      strokeWidth="2"
                      className="transition-[r] duration-150"
                    />
                  ))}

                {/* Key highlight dot on referenceIndex */}
                {!showDots && referenceIndex !== undefined && pts[referenceIndex] && (
                  <circle
                    cx={pts[referenceIndex]!.x}
                    cy={pts[referenceIndex]!.y}
                    r="5"
                    fill="currentColor"
                    stroke="var(--ui-panel)"
                    strokeWidth="2.5"
                  />
                )}

                {/* Active hover glowing node */}
                {hoverIdx !== null && pts[hoverIdx] && (
                  <>
                    <circle
                      cx={pts[hoverIdx]!.x}
                      cy={pts[hoverIdx]!.y}
                      r="9"
                      fill="currentColor"
                      opacity="0.16"
                    />
                    <circle
                      cx={pts[hoverIdx]!.x}
                      cy={pts[hoverIdx]!.y}
                      r="4.5"
                      fill="currentColor"
                      stroke="var(--ui-panel)"
                      strokeWidth="2.2"
                    />
                  </>
                )}
              </g>
            );
          })}

          {/* Optional Start & End Value Callouts (Screenshot 7) */}
          {showEndpointCallouts && primarySeries && primaryStartVal !== undefined && primaryEndVal !== undefined && (
            <>
              <text
                x={padL}
                y={Math.min(padT + plotH - 4, yOf(primaryStartVal) + 18)}
                textAnchor="start"
                className="fill-muted font-mono text-[11px] font-medium tabular-nums"
              >
                {formatY(primaryStartVal)}
              </text>
              <text
                x={padL + plotW}
                y={Math.max(14, yOf(primaryEndVal) - 10)}
                textAnchor="end"
                className="fill-fg font-mono text-[11px] font-semibold tabular-nums"
              >
                {formatY(primaryEndVal)}
              </text>
            </>
          )}

          {/* X-axis tick labels */}
          {xTickIndices.map((idx) => (
            <text
              key={idx}
              x={xOf(idx)}
              y={vbH - 6}
              textAnchor={idx === 0 ? 'start' : idx === count - 1 ? 'end' : 'middle'}
              className={cn(
                'font-mono text-[11px] transition-colors',
                hoverIdx === idx ? 'fill-fg font-semibold' : 'fill-muted',
              )}
            >
              {labels[idx] ?? ''}
            </text>
          ))}
        </svg>

        {/* Floating Interactive Tooltip Card */}
        {hoverIdx !== null && visibleSeries.length > 0 && (
          <div
            style={{
              left: `${Math.min(92, Math.max(8, tooltipLeftPct))}%`,
              transform: flipTooltipLeft ? 'translate3d(calc(-100% - 12px), 0, 0)' : 'translate3d(12px, 0, 0)',
            }}
            className="pointer-events-none absolute top-4 z-20 min-w-36 rounded-xl border border-border bg-panel/95 px-3 py-2.5 shadow-md backdrop-blur-sm transition-transform duration-150 ease-out"
          >
            <div className="mb-1.5 text-xs font-semibold text-fg">
              {labels[hoverIdx] ?? ''}
            </div>
            <div className="space-y-1">
              {visibleSeries.map((s, sIdx) => {
                const val = s.values[hoverIdx];
                if (val === undefined) return null;
                const tone = pickSeriesTone(s.tone, sIdx);
                return (
                  <div key={s.id} className="flex items-center justify-between gap-4 text-xs">
                    <span className="inline-flex items-center gap-1.5 text-muted">
                      <span className={cn('size-2 rounded-full', CHART_TONE_BG[tone])} />
                      <span>{s.label}</span>
                    </span>
                    <span className="font-mono font-semibold tabular-nums text-fg">
                      {formatTooltipValue ? formatTooltipValue(val, s.id) : formatY(val)}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>

      {/* Optional Range Pill Selector (1H · 24H · 1W · 1M · 1Y · All) */}
      {ranges && ranges.length > 0 && (
        <div className="flex flex-wrap items-center justify-center gap-1 pt-1">
          {ranges.map((r) => {
            const active = r.id === activeRange?.id;
            return (
              <button
                key={r.id}
                type="button"
                aria-pressed={active}
                onClick={() => {
                  setRangeId(r.id);
                  setHoverIdx(null);
                }}
                className={cn(
                  'h-7 rounded-full px-3 font-mono text-xs font-medium transition-[background-color,color,scale] duration-150 active:scale-95',
                  active
                    ? 'bg-panel-2 font-semibold text-fg shadow-sm'
                    : 'text-muted hover:bg-panel-2/60 hover:text-fg',
                )}
              >
                {r.label}
              </button>
            );
          })}
        </div>
      )}

      {/* Optional Interactive Legend Toggles (Screenshot 8) */}
      {legend && allSeries.length > 0 && (
        <div className="flex flex-wrap items-center justify-center gap-4 pt-1">
          {allSeries.map((s, sIdx) => {
            const tone = pickSeriesTone(s.tone, sIdx);
            const hidden = Boolean(hiddenSeries[s.id]);
            return (
              <button
                key={s.id}
                type="button"
                aria-pressed={!hidden}
                onClick={() => setHiddenSeries((prev) => ({ ...prev, [s.id]: !prev[s.id] }))}
                className={cn(
                  'inline-flex items-center gap-1.5 rounded-md px-1.5 py-0.5 text-xs font-medium text-fg transition-opacity',
                  hidden && 'opacity-35 line-through',
                )}
              >
                <span className={cn('size-2.5 rounded-[3px]', CHART_TONE_BG[tone])} />
                <span>{s.label}</span>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

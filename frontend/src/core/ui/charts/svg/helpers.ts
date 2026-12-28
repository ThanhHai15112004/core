export type ChartSeriesTone =
  | 'series-1'
  | 'series-2'
  | 'series-3'
  | 'series-4'
  | 'series-5'
  | 'series-6'
  | 'series-7'
  | 'series-8'
  | 'primary'
  | 'ok'
  | 'warn'
  | 'crit'
  | 'info'
  | 'muted';

/** Map tông ngữ nghĩa sang Tailwind text/bg utility (không chứa mã màu thô). */
export const CHART_TONE_TEXT: Record<ChartSeriesTone, string> = {
  'series-1': 'text-series-1',
  'series-2': 'text-series-2',
  'series-3': 'text-series-3',
  'series-4': 'text-series-4',
  'series-5': 'text-series-5',
  'series-6': 'text-series-6',
  'series-7': 'text-series-7',
  'series-8': 'text-series-8',
  primary: 'text-primary',
  ok: 'text-ok',
  warn: 'text-warn',
  crit: 'text-crit',
  info: 'text-info',
  muted: 'text-muted',
};

export const CHART_TONE_BG: Record<ChartSeriesTone, string> = {
  'series-1': 'bg-series-1',
  'series-2': 'bg-series-2',
  'series-3': 'bg-series-3',
  'series-4': 'bg-series-4',
  'series-5': 'bg-series-5',
  'series-6': 'bg-series-6',
  'series-7': 'bg-series-7',
  'series-8': 'bg-series-8',
  primary: 'bg-primary',
  ok: 'bg-ok',
  warn: 'bg-warn',
  crit: 'bg-crit',
  info: 'bg-info',
  muted: 'bg-muted',
};

const SERIES_ORDER: readonly ChartSeriesTone[] = [
  'series-1',
  'series-2',
  'series-3',
  'series-4',
  'series-5',
  'series-6',
  'series-7',
  'series-8',
];

export function pickSeriesTone(tone: ChartSeriesTone | undefined, index: number): ChartSeriesTone {
  return tone ?? SERIES_ORDER[index % SERIES_ORDER.length]!;
}

export interface SvgPoint {
  x: number;
  y: number;
}

/** Tạo chuỗi SVG path mượt (Catmull-Rom → Cubic Bézier) hoặc đường gấp khúc tuyến tính. */
export function buildLinePath(points: readonly SvgPoint[], smooth: boolean): string {
  if (points.length === 0) return '';
  if (points.length === 1) return `M ${points[0]!.x.toFixed(2)} ${points[0]!.y.toFixed(2)}`;
  if (!smooth || points.length === 2) {
    return points
      .map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x.toFixed(2)} ${p.y.toFixed(2)}`)
      .join(' ');
  }

  let d = `M ${points[0]!.x.toFixed(2)} ${points[0]!.y.toFixed(2)}`;
  const tension = 0.2;
  for (let i = 0; i < points.length - 1; i++) {
    const p0 = points[Math.max(0, i - 1)]!;
    const p1 = points[i]!;
    const p2 = points[i + 1]!;
    const p3 = points[Math.min(points.length - 1, i + 2)]!;

    const cp1x = p1.x + (p2.x - p0.x) * tension;
    const cp1y = p1.y + (p2.y - p0.y) * tension;
    const cp2x = p2.x - (p3.x - p1.x) * tension;
    const cp2y = p2.y - (p3.y - p1.y) * tension;

    d += ` C ${cp1x.toFixed(2)} ${cp1y.toFixed(2)}, ${cp2x.toFixed(2)} ${cp2y.toFixed(2)}, ${p2.x.toFixed(2)} ${p2.y.toFixed(2)}`;
  }
  return d;
}

export function buildAreaPath(points: readonly SvgPoint[], baseY: number, smooth: boolean): string {
  if (points.length < 2) return '';
  const line = buildLinePath(points, smooth);
  const last = points[points.length - 1]!;
  const first = points[0]!;
  return `${line} L ${last.x.toFixed(2)} ${baseY.toFixed(2)} L ${first.x.toFixed(2)} ${baseY.toFixed(2)} Z`;
}

export function computeNiceTicks(maxValue: number, tickCount = 4): number[] {
  const safeMax = maxValue <= 0 ? 10 : maxValue;
  const roughStep = safeMax / tickCount;
  const pow = Math.pow(10, Math.floor(Math.log10(roughStep)));
  const norm = roughStep / pow;
  const niceNorm = norm <= 1 ? 1 : norm <= 2 ? 2 : norm <= 5 ? 5 : 10;
  const step = niceNorm * pow;
  const top = Math.ceil(safeMax / step) * step;
  const ticks: number[] = [];
  for (let v = 0; v <= top + step * 0.001; v += step) {
    ticks.push(Math.round(v * 1000) / 1000);
  }
  return ticks;
}

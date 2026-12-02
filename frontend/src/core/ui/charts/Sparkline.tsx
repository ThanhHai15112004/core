import { useId, useMemo } from 'react';
import { cn } from '../../lib/cn';
import { TONE_CLASS, type Tone } from '../../theme/tone';
import { SPARKLINE_HEIGHT_PX } from '../../constants/ui.constants';

interface SparklineProps {
  values: (number | null)[];
  tone?: Tone;
  height?: number;
  /** Tô vùng gradient nhạt bên dưới đường xu hướng. */
  area?: boolean;
  /** Làm mượt đường cong thay vì nối gấp khúc. */
  smooth?: boolean;
  className?: string;
}

const VIEW_W = 100;

interface PointXY {
  x: number;
  y: number;
}

function buildSmoothPath(pts: PointXY[]): string {
  if (pts.length === 0) return '';
  if (pts.length === 1) return `M${pts[0]!.x.toFixed(2)},${pts[0]!.y.toFixed(2)}`;
  let d = `M${pts[0]!.x.toFixed(2)},${pts[0]!.y.toFixed(2)}`;
  for (let i = 0; i < pts.length - 1; i += 1) {
    const p0 = pts[i]!;
    const p1 = pts[i + 1]!;
    const cx = ((p0.x + p1.x) / 2).toFixed(2);
    d += ` C${cx},${p0.y.toFixed(2)} ${cx},${p1.y.toFixed(2)} ${p1.x.toFixed(2)},${p1.y.toFixed(2)}`;
  }
  return d;
}

function buildLinearPath(pts: PointXY[]): string {
  return pts
    .map((p, idx) => `${idx === 0 ? 'M' : 'L'}${p.x.toFixed(2)},${p.y.toFixed(2)}`)
    .join('');
}

/** Đường xu hướng nhỏ (SVG thuần, nhẹ — dùng trong ô số liệu / hàng bảng). Null = đứt đoạn. */
export function Sparkline({
  values,
  tone,
  height = SPARKLINE_HEIGHT_PX,
  area = false,
  smooth = false,
  className,
}: SparklineProps) {
  const rawGradId = useId();
  const gradId = `spark-grad-${rawGradId.replace(/:/g, '')}`;

  const segments = useMemo(() => {
    const nums = values.filter((v): v is number => v !== null && Number.isFinite(v));
    if (nums.length < 2) return [];
    const min = Math.min(...nums);
    const max = Math.max(...nums);
    const span = max - min || 1;
    const step = VIEW_W / Math.max(1, values.length - 1);
    const groups: PointXY[][] = [];
    let current: PointXY[] = [];

    values.forEach((v, i) => {
      if (v === null || !Number.isFinite(v)) {
        if (current.length > 0) groups.push(current);
        current = [];
        return;
      }
      const x = i * step;
      const y = height - 2 - ((v - min) / span) * (height - 5);
      current.push({ x, y });
    });
    if (current.length > 0) groups.push(current);

    return groups
      .filter((pts) => pts.length >= 2)
      .map((pts) => {
        const line = smooth ? buildSmoothPath(pts) : buildLinearPath(pts);
        const first = pts[0]!;
        const last = pts[pts.length - 1]!;
        const fill = `${line} L${last.x.toFixed(2)},${height} L${first.x.toFixed(2)},${height} Z`;
        return { line, fill };
      });
  }, [values, height, smooth]);

  if (segments.length === 0) return null;
  const color = tone && tone !== 'unknown' ? TONE_CLASS[tone].text : 'text-series-1';
  return (
    <svg
      viewBox={`0 0 ${VIEW_W} ${height}`}
      preserveAspectRatio="none"
      className={cn('block w-full', color, className)}
      style={{ height }}
      aria-hidden="true"
    >
      {area && (
        <defs>
          <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="currentColor" stopOpacity={0.28} />
            <stop offset="100%" stopColor="currentColor" stopOpacity={0.01} />
          </linearGradient>
        </defs>
      )}
      {area &&
        segments.map((seg, i) => <path key={`fill-${i}`} d={seg.fill} fill={`url(#${gradId})`} />)}
      {segments.map((seg, i) => (
        <path
          key={`line-${i}`}
          d={seg.line}
          fill="none"
          stroke="currentColor"
          strokeWidth={area || smooth ? 1.8 : 1.5}
          vectorEffect="non-scaling-stroke"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      ))}
    </svg>
  );
}

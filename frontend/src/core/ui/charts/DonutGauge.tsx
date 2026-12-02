import React from 'react';
import { cn } from '../../lib/cn';
import { NO_VALUE } from '../../lib/format';
import { TONE_CLASS, type Tone } from '../../theme/tone';

export interface DonutGaugeProps {
  /** Giá trị phần trăm 0..100; null để hiển thị trạng thái rỗng. */
  percent: number | null;
  /** Chuỗi hiển thị ở giữa vòng (mặc định `${Math.round(percent)}%`). */
  displayValue?: React.ReactNode;
  /** Nhãn phụ nhỏ bên dưới giá trị trung tâm. */
  label?: React.ReactNode;
  /** Ngữ nghĩa màu của cung tiến trình. */
  tone?: Tone;
  /** Kích thước vòng tròn. */
  size?: 'sm' | 'md' | 'lg';
  /** Độ dày nét SVG (theo hệ tọa độ viewBox 96x96). */
  strokeWidth?: number;
  className?: string;
}

const SIZE_CLASS: Record<'sm' | 'md' | 'lg', string> = {
  sm: 'size-20',
  md: 'size-28',
  lg: 'size-32',
};

const VALUE_CLASS: Record<'sm' | 'md' | 'lg', string> = {
  sm: 'text-sm',
  md: 'text-lg',
  lg: 'text-xl',
};

const RADIUS = 38;
const CIRCUMFERENCE = 2 * Math.PI * RADIUS;

/** Biểu đồ vòng Donut SVG dùng chung cho thẻ sức khỏe / tỷ lệ tài nguyên. */
export const DonutGauge: React.FC<DonutGaugeProps> = ({
  percent,
  displayValue,
  label,
  tone = 'ok',
  size = 'md',
  strokeWidth = 8,
  className,
}) => {
  const clamped = percent === null ? 0 : Math.min(100, Math.max(0, percent));
  const dashOffset = CIRCUMFERENCE * (1 - clamped / 100);
  const resolvedTone = tone === 'unknown' ? 'ok' : tone;
  const centerText =
    displayValue ?? (percent !== null ? `${Math.round(clamped)}%` : NO_VALUE);

  return (
    <div className={cn('relative flex shrink-0 items-center justify-center', SIZE_CLASS[size], className)}>
      <svg viewBox="0 0 96 96" className="size-full -rotate-90" aria-hidden="true">
        <circle
          cx="48"
          cy="48"
          r={RADIUS}
          fill="none"
          stroke="currentColor"
          strokeWidth={strokeWidth}
          className="text-panel-3"
        />
        <circle
          cx="48"
          cy="48"
          r={RADIUS}
          fill="none"
          stroke="currentColor"
          strokeWidth={strokeWidth}
          strokeLinecap="round"
          strokeDasharray={CIRCUMFERENCE}
          strokeDashoffset={dashOffset}
          className={cn(
            'transition-[stroke-dashoffset] duration-500',
            percent !== null ? TONE_CLASS[resolvedTone].text : 'text-panel-3',
          )}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center px-2 text-center">
        <span className={cn('font-mono font-bold tabular-nums text-fg', VALUE_CLASS[size])}>
          {centerText}
        </span>
        {label && (
          <span className="max-w-16 truncate text-2xs text-muted">{label}</span>
        )}
      </div>
    </div>
  );
};

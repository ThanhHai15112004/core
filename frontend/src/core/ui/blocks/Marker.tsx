import React from 'react';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from '../../lib/cn';
import { TONE_CLASS, type Tone } from '../../theme/tone';

const PASTEL_CLASS = {
  mint: 'bg-pastel-mint-bg text-pastel-mint-fg border-ok-border',
  sky: 'bg-pastel-sky-bg text-pastel-sky-fg border-info-border',
  amber: 'bg-pastel-amber-bg text-pastel-amber-fg border-warn-border',
  rose: 'bg-pastel-rose-bg text-pastel-rose-fg border-crit-border',
  violet: 'bg-pastel-violet-bg text-pastel-violet-fg border-border-strong',
} as const;

export type MarkerPastel = keyof typeof PASTEL_CLASS;

const markerVariants = cva(
  'inline-flex shrink-0 items-center justify-center gap-1.5 font-medium transition-colors',
  {
    variants: {
      variant: {
        pill: 'rounded-full border px-2 py-0.5 text-2xs',
        pin: 'size-5 rounded-full border font-mono text-[10px] font-semibold tabular-nums',
        dot: 'gap-1.5 text-xs',
        line: 'border-l-2 pl-2 text-xs',
      },
    },
    defaultVariants: {
      variant: 'pill',
    },
  },
);

export type MarkerProps = React.ComponentProps<'span'> &
  VariantProps<typeof markerVariants> & {
    tone?: Tone;
    pastel?: MarkerPastel;
    /** Số thứ tự trích dẫn / mốc (dùng cho variant="pin" hoặc citation). */
    index?: number | string;
    pulse?: boolean;
  };

/**
 * Marker đánh dấu mốc / trích dẫn / trạng thái trên dòng thời gian, bản đồ nội dung hoặc hội thoại AI.
 */
export function Marker({
  className,
  variant = 'pill',
  tone,
  pastel,
  index,
  pulse = false,
  children,
  ...props
}: MarkerProps) {
  const colorClass = pastel
    ? PASTEL_CLASS[pastel]
    : tone
      ? variant === 'dot'
        ? TONE_CLASS[tone].fg
        : variant === 'line'
          ? cn(TONE_CLASS[tone].border, TONE_CLASS[tone].fg)
          : TONE_CLASS[tone].soft
      : variant === 'dot'
        ? 'text-fg-2'
        : variant === 'line'
          ? 'border-primary text-fg'
          : 'border-border-strong bg-accent-soft text-accent-soft-fg';

  const dotColor = tone ? TONE_CLASS[tone].bg : 'bg-primary';

  return (
    <span
      data-slot="marker"
      data-variant={variant}
      className={cn(markerVariants({ variant }), colorClass, className)}
      {...props}
    >
      {variant === 'dot' && (
        <span className="relative inline-flex size-2 shrink-0">
          {pulse && <span className={cn('absolute inline-flex size-full animate-ping rounded-full opacity-60', dotColor)} />}
          <span className={cn('relative inline-flex size-2 rounded-full', dotColor)} />
        </span>
      )}
      {index !== undefined && <span className="font-mono tabular-nums">{index}</span>}
      {children}
    </span>
  );
}

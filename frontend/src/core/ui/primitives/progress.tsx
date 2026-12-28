import React from 'react';
import { Progress as ProgressPrimitive } from 'radix-ui';
import { cn } from '../../lib/cn';
import { TONE_CLASS, type Tone } from '../../theme/tone';

export interface ProgressProps extends React.ComponentProps<typeof ProgressPrimitive.Root> {
  tone?: Tone;
  size?: 'xs' | 'sm' | 'md';
  indicatorClassName?: string;
}

const SIZE = {
  xs: 'h-1',
  sm: 'h-2',
  md: 'h-2.5',
} as const;

export function Progress({
  className,
  value = 0,
  max = 100,
  tone,
  size = 'sm',
  indicatorClassName,
  ...props
}: ProgressProps) {
  const safeMax = max > 0 ? max : 100;
  const pct = Math.min(100, Math.max(0, ((value ?? 0) / safeMax) * 100));

  return (
    <ProgressPrimitive.Root
      data-slot="progress"
      value={value}
      max={safeMax}
      className={cn('relative w-full overflow-hidden rounded-full bg-panel-3', SIZE[size], className)}
      {...props}
    >
      <ProgressPrimitive.Indicator
        data-slot="progress-indicator"
        className={cn(
          'size-full flex-1 rounded-full transition-transform duration-[var(--duration-slow)] ease-[var(--ease-standard)]',
          tone ? TONE_CLASS[tone].bg : 'bg-primary',
          indicatorClassName,
        )}
        style={{ transform: `translateX(-${100 - pct}%)` }}
      />
    </ProgressPrimitive.Root>
  );
}

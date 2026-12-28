import type React from 'react';
import { Slot } from 'radix-ui';
import type { VariantProps } from 'class-variance-authority';
import { cn } from '../../../lib/cn';
import { TONE_CLASS, type Tone } from '../../../theme/tone';
import { BADGE_PASTEL_CLASS, type BadgePastel } from './status';
import { badgeVariants } from '../variants';

export type BadgeProps = React.ComponentProps<'span'> &
  VariantProps<typeof badgeVariants> & {
    /** Tông ngữ nghĩa (ok/warn/crit/info/unknown); bỏ trống = dùng theo variant chuẩn shadcn. */
    tone?: Tone;
    /** Tông pastel mềm không viền (mint/sky/amber/orange/rose/violet/neutral). */
    pastel?: BadgePastel;
    asChild?: boolean;
  };

export function Badge({ tone, pastel, variant = 'soft', size = 'sm', asChild = false, className, ...props }: BadgeProps) {
  const Comp = asChild ? Slot.Root : 'span';
  const colorClass = pastel
    ? BADGE_PASTEL_CLASS[pastel]
    : tone
      ? variant === 'solid' || variant === 'default'
        ? cn(TONE_CLASS[tone].bg, 'border-transparent text-inverse')
        : variant === 'outline'
          ? cn(TONE_CLASS[tone].border, TONE_CLASS[tone].fg, 'bg-transparent')
          : TONE_CLASS[tone].soft
      : undefined;

  return (
    <Comp
      data-slot="badge"
      className={cn(badgeVariants({ variant: colorClass ? undefined : variant, size }), colorClass, className)}
      {...props}
    />
  );
}

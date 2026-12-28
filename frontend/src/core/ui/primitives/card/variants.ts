import { cva } from 'class-variance-authority';

export const cardVariants = cva(
  'group/card relative flex flex-col overflow-hidden text-fg transition-[border-color,background-color,box-shadow,transform,translate,scale] duration-[var(--duration-normal)] ease-[var(--ease-spring-smooth)]',
  {
    variants: {
      variant: {
        default: 'rounded-bento border border-border bg-panel shadow-sm',
        elevated: 'rounded-2xl border border-border/80 bg-elevated shadow-md',
        muted: 'rounded-bento border border-border/70 bg-panel-2/60 shadow-none',
        outline: 'rounded-bento border border-border-strong/70 bg-transparent shadow-none',
        dashed:
          'rounded-bento border border-dashed border-border-strong bg-panel-2/25 shadow-none hover:border-primary/50 hover:bg-accent-soft/20',
      },
      size: {
        sm: 'gap-3 py-3',
        default: 'gap-4 py-4',
        lg: 'gap-5 py-5',
      },
    },
    defaultVariants: {
      variant: 'default',
      size: 'default',
    },
  },
);

export type CardIconTone = 'accent' | 'neutral' | 'mint' | 'sky' | 'amber' | 'orange' | 'rose' | 'violet';

export const CARD_ICON_TONES: Record<CardIconTone, string> = {
  accent: 'border-primary/15 bg-accent-soft text-accent-soft-fg',
  neutral: 'border-border bg-panel-2 text-fg-2',
  mint: 'border-ok-border/50 bg-pastel-mint-bg text-pastel-mint-fg',
  sky: 'border-info-border/50 bg-pastel-sky-bg text-pastel-sky-fg',
  amber: 'border-warn-border/50 bg-pastel-amber-bg text-pastel-amber-fg',
  orange: 'border-warn-border/50 bg-pastel-orange-bg text-pastel-orange-fg',
  rose: 'border-crit-border/50 bg-pastel-rose-bg text-pastel-rose-fg',
  violet: 'border-border-strong/40 bg-pastel-violet-bg text-pastel-violet-fg',
};

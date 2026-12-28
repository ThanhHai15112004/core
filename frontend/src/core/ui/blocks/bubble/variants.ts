import { cva } from 'class-variance-authority';

export const bubbleVariants = cva(
  'relative max-w-full rounded-2xl px-3.5 py-2.5 text-sm leading-relaxed animate-enter-up',
  {
    variants: {
      role: {
        user: 'rounded-br-sm bg-primary text-primary-fg',
        assistant: 'rounded-bl-sm border border-border bg-panel text-fg shadow-sm',
        system: 'rounded-xl border border-dashed border-border-strong bg-panel-2/70 text-xs text-muted',
      },
      variant: {
        filled: '',
        outlined: 'border border-border-strong bg-transparent text-fg shadow-none',
        ghost: 'border-transparent bg-transparent px-0 py-0.5 text-fg shadow-none',
      },
    },
    defaultVariants: {
      role: 'assistant',
      variant: 'filled',
    },
  },
);

export type VoiceBubbleTone = 'light' | 'dark' | 'primary';

export const voiceBubbleVariants = cva(
  'group/voice relative inline-flex w-full max-w-md items-center gap-3.5 rounded-2xl px-3.5 py-3 animate-enter-up transition-[border-color,box-shadow,transform] duration-[var(--duration-normal)] ease-[var(--ease-spring-smooth)]',
  {
    variants: {
      tone: {
        light: 'border border-border/80 bg-panel text-fg shadow-sm hover:border-border-strong hover:shadow-md',
        dark: 'border border-transparent bg-fg text-inverse shadow-md',
        primary: 'border border-transparent bg-primary text-primary-fg shadow-md',
      },
    },
    defaultVariants: {
      tone: 'light',
    },
  },
);

export const VOICE_WAVEFORM_PRESETS: readonly (readonly number[])[] = [
  [0.45, 0.55, 0.62, 0.28, 0.85, 0.42, 0.56, 0.78, 0.3, 0.48, 0.42, 0.58, 0.72, 0.52, 0.44, 0.68, 0.52, 0.82, 0.48, 0.88, 0.65, 0.32, 0.72, 0.9, 0.58, 0.66, 0.44, 0.56, 0.68, 0.84],
  [0.82, 0.3, 0.74, 0.52, 0.58, 0.72, 0.72, 0.44, 0.84, 0.52, 0.78, 0.42, 0.88, 0.5, 0.44, 0.66, 0.52, 0.52, 0.68, 0.94, 0.32, 0.48, 0.34, 0.74, 0.36, 0.86, 0.38, 0.46, 0.42, 0.54],
  [0.88, 0.68, 0.84, 0.34, 0.48, 0.58, 0.38, 0.84, 0.76, 0.58, 0.78, 0.52, 0.52, 0.78, 0.9, 0.66, 0.82, 0.58, 0.74, 0.5, 0.62, 0.72, 0.48, 0.62, 0.84, 0.42, 0.68, 0.42, 0.54, 0.34],
  [0.36, 0.44, 0.84, 0.62, 0.34, 0.68, 0.52, 0.76, 0.66, 0.46, 0.72, 0.58, 0.34, 0.88, 0.48, 0.38, 0.64, 0.82, 0.74, 0.56, 0.48, 0.58, 0.68, 0.42, 0.58, 0.86, 0.92, 0.72, 0.52, 0.44],
];

export const VOICE_SPEEDS = [1, 1.5, 2] as const;

export function formatVoiceDuration(seconds: number): string {
  const safe = Math.max(0, Math.round(seconds));
  if (safe < 60) return `${safe}s`;
  const m = Math.floor(safe / 60);
  const s = safe % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

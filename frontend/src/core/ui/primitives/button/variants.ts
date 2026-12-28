import { cva } from 'class-variance-authority';

export const buttonVariants = cva(
  'inline-flex shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-lg font-medium transition-[color,background-color,border-color,opacity,transform,scale,box-shadow] duration-[var(--duration-fast)] ease-[var(--ease-standard)] active:scale-[0.98] disabled:pointer-events-none disabled:opacity-50 [&_svg]:pointer-events-none [&_svg]:shrink-0',
  {
    variants: {
      variant: {
        default: 'bg-primary text-primary-fg hover:bg-primary-hover',
        secondary: 'border border-border-strong bg-panel-2 text-fg hover:bg-panel-3',
        outline: 'border border-border-strong bg-transparent text-fg hover:bg-panel-2',
        ghost: 'text-fg-2 hover:bg-panel-2 hover:text-fg',
        destructive: 'bg-crit text-inverse hover:opacity-90',
        'destructive-soft': 'bg-crit-bg text-crit-fg hover:bg-crit/20',
        'destructive-outline': 'border border-crit-border text-crit-fg hover:bg-crit-bg',
        link: 'h-auto px-0 text-info-fg hover:text-primary-hover active:scale-100',
      },
      size: {
        default: 'h-9 px-3.5 text-sm [&_svg]:size-4',
        xs: 'h-6 px-2 text-xs [&_svg]:size-3.5',
        sm: 'h-7 px-2.5 text-sm [&_svg]:size-3.5',
        lg: 'h-10 px-5 text-sm [&_svg]:size-4',
        icon: 'size-8 [&_svg]:size-4',
        'icon-xs': 'size-6 [&_svg]:size-3.5',
        'icon-sm': 'size-7 [&_svg]:size-3.5',
        'icon-lg': 'size-10 [&_svg]:size-4',
      },
    },
    defaultVariants: { variant: 'default', size: 'default' },
  },
);

export type SendButtonTone = 'brand' | 'primary' | 'dark';
export type SendButtonStatus = 'idle' | 'launching' | 'pending' | 'success' | 'error';

import { cva } from 'class-variance-authority';

export const alertVariants = cva(
  'relative grid w-full grid-cols-[0_1fr] items-start gap-y-0.5 overflow-hidden rounded-bento border border-border bg-panel py-3.5 pl-5 pr-4 text-sm text-fg shadow-sm before:pointer-events-none before:absolute before:inset-y-0 before:left-0 before:w-1 has-[>svg]:grid-cols-[calc(var(--spacing)*5)_1fr] has-[>svg]:gap-x-3 [&>svg]:size-4 [&>svg]:translate-y-0.5',
  {
    variants: {
      variant: {
        default: 'before:bg-border-strong [&>svg]:text-muted',
        destructive: 'border-crit-border/60 bg-crit-bg/35 before:bg-crit [&>svg]:text-crit-fg',
        ok: 'border-ok-border/60 bg-ok-bg/35 before:bg-ok [&>svg]:text-ok-fg',
        warn: 'border-warn-border/60 bg-warn-bg/35 before:bg-warn [&>svg]:text-warn-fg',
        info: 'border-info-border/60 bg-info-bg/35 before:bg-info [&>svg]:text-info-fg',
      },
    },
    defaultVariants: {
      variant: 'default',
    },
  },
);

export const badgeVariants = cva(
  'inline-flex shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-full border font-medium transition-[color,background-color,border-color,transform,box-shadow] duration-[var(--duration-fast)] [&_svg]:pointer-events-none [&_svg]:size-3.5',
  {
    variants: {
      variant: {
        default: 'border-transparent bg-primary text-primary-fg',
        secondary: 'border-border-strong bg-panel-2 text-fg-2',
        destructive: 'border-transparent bg-crit text-inverse',
        outline: 'border-border-strong bg-transparent text-fg',
        soft: 'border-border-strong bg-panel-2 text-fg-2',
        pastel: 'border-transparent bg-panel-2 text-fg-2',
        solid: 'border-transparent bg-panel-3 text-fg',
        ghost: 'border-transparent bg-transparent text-fg-2',
      },
      size: {
        xs: 'h-4 gap-1 px-1.5 text-2xs [&_svg]:size-2.5',
        sm: 'h-5 gap-1 px-2 text-xs [&_svg]:size-3',
        md: 'h-6 gap-1.5 px-2.5 text-xs [&_svg]:size-3.5',
        lg: 'h-8 gap-2 px-4 text-sm [&_svg]:size-4',
      },
    },
    defaultVariants: {
      variant: 'soft',
      size: 'sm',
    },
  },
);

export const buttonGroupVariants = cva(
  'flex w-fit items-stretch has-[>[data-slot=button-group]]:gap-2 [&>*]:focus-visible:relative [&>*]:focus-visible:z-10',
  {
    variants: {
      orientation: {
        horizontal:
          '[&>*:not(:first-child)]:rounded-l-none [&>*:not(:first-child)]:border-l-0 [&>*:not(:last-child)]:rounded-r-none',
        vertical:
          'flex-col [&>*:not(:first-child)]:rounded-t-none [&>*:not(:first-child)]:border-t-0 [&>*:not(:last-child)]:rounded-b-none',
      },
    },
    defaultVariants: {
      orientation: 'horizontal',
    },
  },
);

export const navigationMenuTriggerStyle = cva(
  'group inline-flex h-9 w-max items-center justify-center gap-1 rounded-lg bg-transparent px-3 text-xs font-medium text-fg transition-colors hover:bg-panel-2 hover:text-fg focus:bg-panel-2 focus:outline-none disabled:pointer-events-none disabled:opacity-50 data-[state=open]:bg-accent-soft data-[state=open]:text-accent-soft-fg',
);

export const tabsListVariants = cva('inline-flex max-w-full items-center overflow-x-auto', {
  variants: {
    variant: {
      default: 'gap-1 rounded-xl border border-border bg-panel p-1 shadow-sm',
      line: 'gap-1 rounded-none border-b border-border bg-transparent p-0',
    },
  },
  defaultVariants: {
    variant: 'default',
  },
});

export const toggleVariants = cva(
  'inline-flex shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-lg text-xs font-medium text-muted transition-[color,background-color,border-color] duration-[var(--duration-fast)] hover:bg-panel-2 hover:text-fg focus-visible:outline-none disabled:pointer-events-none disabled:opacity-50 data-[state=on]:bg-accent-soft data-[state=on]:text-accent-soft-fg [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg]:size-3.5',
  {
    variants: {
      variant: {
        default: 'bg-transparent',
        outline: 'border border-border-strong bg-transparent hover:bg-panel-2 data-[state=on]:border-primary/40',
        segmented: 'rounded-sm hover:bg-transparent data-[state=on]:bg-panel-3 data-[state=on]:text-fg',
      },
      size: {
        default: 'h-8 min-w-8 px-2.5',
        sm: 'h-6 min-w-6 px-2',
        lg: 'h-9 min-w-9 px-3',
      },
    },
    defaultVariants: {
      variant: 'default',
      size: 'default',
    },
  },
);

import React from 'react';
import { Slot } from 'radix-ui';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from '../../lib/cn';
import { Separator } from './separator';

export function ItemGroup({ className, ...props }: React.ComponentProps<'div'>) {
  return <div role="list" data-slot="item-group" className={cn('group/item-group flex flex-col gap-1.5', className)} {...props} />;
}

export function ItemSeparator({ className, ...props }: React.ComponentProps<typeof Separator>) {
  return <Separator data-slot="item-separator" orientation="horizontal" className={cn('my-0.5', className)} {...props} />;
}

const itemVariants = cva(
  'group/item flex flex-wrap items-center rounded-xl border border-transparent text-sm transition-colors duration-[var(--duration-fast)] outline-none [a&]:hover:bg-panel-2 [button&]:hover:bg-panel-2',
  {
    variants: {
      variant: {
        default: 'bg-transparent',
        outline: 'border-border bg-panel',
        muted: 'border-border bg-panel-2/70',
      },
      size: {
        default: 'gap-3 px-3.5 py-2.5',
        sm: 'gap-2.5 px-3 py-2',
        xs: 'gap-2 px-2.5 py-1.5',
      },
    },
    defaultVariants: {
      variant: 'default',
      size: 'default',
    },
  },
);

export function Item({
  className,
  variant = 'default',
  size = 'default',
  asChild = false,
  ...props
}: React.ComponentProps<'div'> & VariantProps<typeof itemVariants> & { asChild?: boolean }) {
  const Comp = asChild ? Slot.Root : 'div';
  return (
    <Comp
      data-slot="item"
      data-variant={variant}
      data-size={size}
      className={cn(itemVariants({ variant, size }), className)}
      {...props}
    />
  );
}

const itemMediaVariants = cva('flex shrink-0 items-center justify-center gap-2 [&_svg]:pointer-events-none', {
  variants: {
    variant: {
      default: 'bg-transparent text-muted [&_svg]:size-4',
      icon: 'size-8 rounded-lg border border-border bg-panel-2 text-fg [&_svg]:size-4',
      image: 'size-10 overflow-hidden rounded-lg border border-border [&_img]:size-full [&_img]:object-cover',
    },
  },
  defaultVariants: {
    variant: 'default',
  },
});

export function ItemMedia({
  className,
  variant = 'default',
  ...props
}: React.ComponentProps<'div'> & VariantProps<typeof itemMediaVariants>) {
  return <div data-slot="item-media" data-variant={variant} className={cn(itemMediaVariants({ variant }), className)} {...props} />;
}

export function ItemContent({ className, ...props }: React.ComponentProps<'div'>) {
  return <div data-slot="item-content" className={cn('flex min-w-0 flex-1 flex-col gap-0.5', className)} {...props} />;
}

export function ItemTitle({ className, ...props }: React.ComponentProps<'div'>) {
  return <div data-slot="item-title" className={cn('flex items-center gap-2 truncate text-sm font-medium text-fg', className)} {...props} />;
}

export function ItemDescription({ className, ...props }: React.ComponentProps<'p'>) {
  return <p data-slot="item-description" className={cn('line-clamp-2 text-xs leading-relaxed text-muted', className)} {...props} />;
}

export function ItemActions({ className, ...props }: React.ComponentProps<'div'>) {
  return <div data-slot="item-actions" className={cn('ml-auto flex shrink-0 items-center gap-1.5', className)} {...props} />;
}

export function ItemHeader({ className, ...props }: React.ComponentProps<'div'>) {
  return <div data-slot="item-header" className={cn('flex basis-full items-center justify-between gap-2', className)} {...props} />;
}

export function ItemFooter({ className, ...props }: React.ComponentProps<'div'>) {
  return <div data-slot="item-footer" className={cn('flex basis-full items-center justify-between gap-2', className)} {...props} />;
}

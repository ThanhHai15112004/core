import React from 'react';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from '../../lib/cn';
import { Button, type ButtonProps } from './button';
import { Input } from './input';
import { Textarea } from './textarea';

export function InputGroup({ className, ...props }: React.ComponentProps<'div'>) {
  return (
    <div
      data-slot="input-group"
      role="group"
      className={cn(
        'group/input-group relative flex w-full items-center rounded-lg border border-border-strong bg-panel-2 text-sm text-fg transition-colors hover:border-primary/60 has-[[data-slot=input-group-control]:focus-visible]:border-primary has-[[data-slot=input-group-control][aria-invalid=true]]:border-crit has-[>[data-align=block-start]]:flex-col has-[>[data-align=block-end]]:flex-col',
        className,
      )}
      {...props}
    />
  );
}

const inputGroupAddonVariants = cva(
  'flex shrink-0 cursor-text select-none items-center justify-center gap-1.5 text-xs font-medium text-muted [&_svg]:size-4',
  {
    variants: {
      align: {
        'inline-start': 'order-first pl-2.5',
        'inline-end': 'order-last pr-2.5',
        'block-start': 'order-first w-full justify-start border-b border-border px-3 py-1.5',
        'block-end': 'order-last w-full justify-between border-t border-border px-3 py-1.5',
      },
    },
    defaultVariants: {
      align: 'inline-start',
    },
  },
);

export function InputGroupAddon({
  className,
  align = 'inline-start',
  ...props
}: React.ComponentProps<'div'> & VariantProps<typeof inputGroupAddonVariants>) {
  return (
    <div
      data-slot="input-group-addon"
      data-align={align}
      className={cn(inputGroupAddonVariants({ align }), className)}
      onClick={(e) => {
        if ((e.target as HTMLElement).closest('button')) return;
        e.currentTarget.parentElement?.querySelector<HTMLElement>('[data-slot=input-group-control]')?.focus();
      }}
      {...props}
    />
  );
}

export function InputGroupButton({
  className,
  variant = 'ghost',
  size = 'xs',
  ...props
}: ButtonProps) {
  return <Button data-slot="input-group-button" variant={variant} size={size} className={cn('shadow-none', className)} {...props} />;
}

export function InputGroupText({ className, ...props }: React.ComponentProps<'span'>) {
  return (
    <span
      data-slot="input-group-text"
      className={cn('inline-flex items-center gap-1 text-xs text-muted [&_svg]:pointer-events-none [&_svg]:size-3.5', className)}
      {...props}
    />
  );
}

export function InputGroupInput({ className, ...props }: React.ComponentProps<typeof Input>) {
  return (
    <Input
      data-slot="input-group-control"
      className={cn('flex-1 rounded-none border-0 bg-transparent shadow-none focus-visible:ring-0', className)}
      {...props}
    />
  );
}

export function InputGroupTextarea({ className, ...props }: React.ComponentProps<typeof Textarea>) {
  return (
    <Textarea
      data-slot="input-group-control"
      className={cn('flex-1 resize-none rounded-none border-0 bg-transparent shadow-none focus-visible:ring-0', className)}
      {...props}
    />
  );
}

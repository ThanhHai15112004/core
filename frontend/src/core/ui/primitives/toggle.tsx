import React from 'react';
import { Toggle as TogglePrimitive } from 'radix-ui';
import type { VariantProps } from 'class-variance-authority';
import { cn } from '../../lib/cn';
import { toggleVariants } from './variants';

export type ToggleProps = React.ComponentProps<typeof TogglePrimitive.Root> & VariantProps<typeof toggleVariants>;

export function Toggle({ className, variant, size, ...props }: ToggleProps) {
  return (
    <TogglePrimitive.Root
      data-slot="toggle"
      className={cn(toggleVariants({ variant, size }), className)}
      {...props}
    />
  );
}

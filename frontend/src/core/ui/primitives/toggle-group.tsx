import React, { createContext, useContext } from 'react';
import { ToggleGroup as ToggleGroupPrimitive } from 'radix-ui';
import type { VariantProps } from 'class-variance-authority';
import { cn } from '../../lib/cn';
import { toggleVariants } from './variants';

const ToggleGroupContext = createContext<VariantProps<typeof toggleVariants>>({
  size: 'sm',
  variant: 'segmented',
});

export type ToggleGroupProps = React.ComponentProps<typeof ToggleGroupPrimitive.Root> &
  VariantProps<typeof toggleVariants>;

/** Nhóm nút bật/tắt chọn một hoặc nhiều (`segmented`, `outline`, `default`). */
export function ToggleGroup({
  className,
  variant = 'segmented',
  size = 'sm',
  children,
  ...props
}: ToggleGroupProps) {
  return (
    <ToggleGroupPrimitive.Root
      data-slot="toggle-group"
      data-variant={variant}
      data-size={size}
      className={cn(
        'inline-flex items-center',
        variant === 'segmented' && 'rounded-md border border-border-strong bg-bg p-0.5',
        variant !== 'segmented' && 'gap-1',
        className,
      )}
      {...props}
    >
      <ToggleGroupContext.Provider value={{ variant, size }}>{children}</ToggleGroupContext.Provider>
    </ToggleGroupPrimitive.Root>
  );
}

export function ToggleGroupItem({
  className,
  variant,
  size,
  ...props
}: React.ComponentProps<typeof ToggleGroupPrimitive.Item> & VariantProps<typeof toggleVariants>) {
  const ctx = useContext(ToggleGroupContext);
  return (
    <ToggleGroupPrimitive.Item
      data-slot="toggle-group-item"
      className={cn(
        toggleVariants({
          variant: variant ?? ctx.variant,
          size: size ?? ctx.size,
        }),
        className,
      )}
      {...props}
    />
  );
}

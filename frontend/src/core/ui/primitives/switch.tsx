import React from 'react';
import { Switch as SwitchPrimitive } from 'radix-ui';
import { cn } from '../../lib/cn';

export interface SwitchProps extends React.ComponentProps<typeof SwitchPrimitive.Root> {
  size?: 'sm' | 'default';
}

export function Switch({ className, size = 'sm', ...props }: SwitchProps) {
  const isDefault = size === 'default';
  return (
    <SwitchPrimitive.Root
      data-slot="switch"
      data-size={size}
      className={cn(
        'inline-flex shrink-0 items-center rounded-full border border-border-strong bg-panel-3 transition-colors duration-[var(--duration-fast)] data-[state=checked]:border-primary data-[state=checked]:bg-primary disabled:cursor-not-allowed disabled:opacity-50',
        isDefault ? 'h-5 w-9' : 'h-4 w-7',
        className,
      )}
      {...props}
    >
      <SwitchPrimitive.Thumb
        data-slot="switch-thumb"
        className={cn(
          'block rounded-full bg-fg transition-transform duration-[var(--duration-fast)] ease-[var(--ease-standard)] data-[state=checked]:bg-primary-fg',
          isDefault
            ? 'size-4 translate-x-0.5 data-[state=checked]:translate-x-4'
            : 'size-3 translate-x-0.5 data-[state=checked]:translate-x-3.5',
        )}
      />
    </SwitchPrimitive.Root>
  );
}

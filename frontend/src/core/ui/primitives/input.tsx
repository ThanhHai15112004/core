import React from 'react';
import { cn } from '../../lib/cn';

export const inputClass =
  'h-9 w-full min-w-0 rounded-lg border border-border-strong bg-panel-2 px-3 text-sm text-fg placeholder:text-faint transition-colors hover:border-primary/60 focus-visible:border-primary focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-50 aria-invalid:border-crit aria-invalid:focus-visible:border-crit';

export function Input({ className, type = 'text', ...props }: React.ComponentProps<'input'>) {
  return <input data-slot="input" type={type} className={cn(inputClass, className)} {...props} />;
}

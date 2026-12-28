import React from 'react';
import { ChevronDown } from 'lucide-react';
import { cn } from '../../lib/cn';

export interface NativeSelectProps extends Omit<React.ComponentProps<'select'>, 'size'> {
  size?: 'sm' | 'default';
}

export function NativeSelect({ className, size = 'default', ...props }: NativeSelectProps) {
  return (
    <div data-slot="native-select-wrapper" className="group/native-select relative w-full min-w-0">
      <select
        data-slot="native-select"
        data-size={size}
        className={cn(
          'w-full min-w-0 appearance-none rounded-lg border border-border-strong bg-panel-2 pl-3 pr-8 text-sm text-fg transition-colors hover:border-primary/60 focus-visible:border-primary focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-50 aria-invalid:border-crit',
          size === 'sm' ? 'h-8 text-xs' : 'h-9 text-sm',
          className,
        )}
        {...props}
      />
      <ChevronDown
        aria-hidden="true"
        className="pointer-events-none absolute right-2.5 top-1/2 size-4 -translate-y-1/2 text-muted"
      />
    </div>
  );
}

export function NativeSelectOption(props: React.ComponentProps<'option'>) {
  return <option data-slot="native-select-option" {...props} />;
}

export function NativeSelectOptGroup(props: React.ComponentProps<'optgroup'>) {
  return <optgroup data-slot="native-select-optgroup" {...props} />;
}

import React, { useContext } from 'react';
import { Loader2 } from 'lucide-react';
import { cn } from '../../lib/cn';
import { LocaleContext } from '../../i18n/locale-context';

export interface SpinnerProps extends React.ComponentProps<'svg'> {
  size?: 'xs' | 'sm' | 'md' | 'lg';
  label?: string;
}

const SIZE = {
  xs: 'size-3',
  sm: 'size-4',
  md: 'size-5',
  lg: 'size-6',
} as const;

export function Spinner({ className, size = 'sm', label, ...props }: SpinnerProps) {
  const localeCtx = useContext(LocaleContext);
  const resolvedLabel = label ?? localeCtx?.t('ui.spinner.loading');
  return (
    <Loader2
      data-slot="spinner"
      role="status"
      aria-label={resolvedLabel}
      aria-hidden={resolvedLabel ? undefined : true}
      className={cn('animate-spin text-current', SIZE[size], className)}
      {...props}
    />
  );
}

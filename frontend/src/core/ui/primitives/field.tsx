import React, { useMemo } from 'react';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from '../../lib/cn';
import { Label } from './label';
import { Separator } from './separator';

export function FieldSet({ className, ...props }: React.ComponentProps<'fieldset'>) {
  return <fieldset data-slot="field-set" className={cn('flex flex-col gap-4', className)} {...props} />;
}

export function FieldLegend({
  className,
  variant = 'legend',
  ...props
}: React.ComponentProps<'legend'> & { variant?: 'legend' | 'label' }) {
  return (
    <legend
      data-slot="field-legend"
      data-variant={variant}
      className={cn('mb-2 font-semibold text-fg', variant === 'legend' ? 'text-sm' : 'text-xs', className)}
      {...props}
    />
  );
}

export function FieldGroup({ className, ...props }: React.ComponentProps<'div'>) {
  return <div data-slot="field-group" className={cn('group/field-group flex w-full flex-col gap-4', className)} {...props} />;
}

const fieldVariants = cva('group/field flex w-full gap-1.5 data-[invalid=true]:text-crit-fg', {
  variants: {
    orientation: {
      vertical: 'flex-col',
      horizontal: 'flex-row items-center justify-between gap-3',
      responsive: 'flex-col sm:flex-row sm:items-center sm:justify-between sm:gap-3',
    },
  },
  defaultVariants: {
    orientation: 'vertical',
  },
});

export function Field({
  className,
  orientation = 'vertical',
  ...props
}: React.ComponentProps<'div'> & VariantProps<typeof fieldVariants>) {
  return (
    <div
      role="group"
      data-slot="field"
      data-orientation={orientation}
      className={cn(fieldVariants({ orientation }), className)}
      {...props}
    />
  );
}

export function FieldContent({ className, ...props }: React.ComponentProps<'div'>) {
  return <div data-slot="field-content" className={cn('flex flex-1 flex-col gap-1 leading-snug', className)} {...props} />;
}

export function FieldLabel({ className, ...props }: React.ComponentProps<typeof Label>) {
  return (
    <Label
      data-slot="field-label"
      className={cn('group-data-[disabled=true]/field:opacity-50', className)}
      {...props}
    />
  );
}

export function FieldTitle({ className, ...props }: React.ComponentProps<'div'>) {
  return <div data-slot="field-title" className={cn('flex items-center gap-1.5 text-xs font-medium text-fg', className)} {...props} />;
}

export function FieldDescription({ className, ...props }: React.ComponentProps<'p'>) {
  return <p data-slot="field-description" className={cn('text-xs leading-relaxed text-muted', className)} {...props} />;
}

export function FieldSeparator({
  children,
  className,
  ...props
}: React.ComponentProps<'div'> & { children?: React.ReactNode }) {
  return (
    <div data-slot="field-separator" className={cn('relative my-1 flex items-center gap-3', className)} {...props}>
      <Separator className="flex-1" />
      {children && <span className="shrink-0 text-2xs font-medium text-muted">{children}</span>}
      {children && <Separator className="flex-1" />}
    </div>
  );
}

export interface FieldErrorProps extends React.ComponentProps<'div'> {
  errors?: Array<{ message?: string } | undefined>;
}

export function FieldError({ className, children, errors, ...props }: FieldErrorProps) {
  const content = useMemo(() => {
    if (children) return children;
    const msgs = (errors ?? []).map((e) => e?.message).filter((m): m is string => Boolean(m));
    if (msgs.length === 0) return null;
    if (msgs.length === 1) return msgs[0];
    return (
      <ul className="ml-4 flex list-disc flex-col gap-0.5">
        {msgs.map((m, i) => (
          <li key={i}>{m}</li>
        ))}
      </ul>
    );
  }, [children, errors]);

  if (!content) return null;

  return (
    <div data-slot="field-error" role="alert" className={cn('text-xs font-medium text-crit-fg', className)} {...props}>
      {content}
    </div>
  );
}

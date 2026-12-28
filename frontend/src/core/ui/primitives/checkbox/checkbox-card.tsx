import type React from 'react';
import { cn } from '../../../lib/cn';
import { Checkbox, type CheckboxProps } from './checkbox';

export interface CheckboxCardProps extends Omit<CheckboxProps, 'children' | 'title'> {
  title: React.ReactNode;
  description?: React.ReactNode;
  trailing?: React.ReactNode;
  containerClassName?: string;
}

/** Thẻ tuỳ chọn kèm Checkbox cho màn hình phân quyền, cấu hình thông báo và bộ lọc. */
export function CheckboxCard({
  id,
  title,
  description,
  trailing,
  disabled,
  containerClassName,
  className,
  ...checkboxProps
}: CheckboxCardProps) {
  return (
    <label
      htmlFor={id}
      data-slot="checkbox-card"
      className={cn(
        'flex cursor-pointer items-start gap-3 rounded-xl border border-border bg-panel p-3.5 transition-[border-color,background-color,box-shadow] duration-[var(--duration-fast)] hover:border-border-strong has-[[data-state=checked]]:border-primary/45 has-[[data-state=checked]]:bg-accent-soft/25 has-[[data-state=indeterminate]]:border-primary/45 has-[[data-state=indeterminate]]:bg-accent-soft/20',
        disabled && 'cursor-not-allowed opacity-50',
        containerClassName,
      )}
    >
      <Checkbox id={id} disabled={disabled} className={cn('mt-0.5', className)} {...checkboxProps} />
      <span className="min-w-0 flex-1">
        <span className="block text-sm font-medium leading-snug text-fg">{title}</span>
        {description && <span className="mt-0.5 block text-xs leading-relaxed text-muted">{description}</span>}
      </span>
      {trailing && <span className="shrink-0">{trailing}</span>}
    </label>
  );
}

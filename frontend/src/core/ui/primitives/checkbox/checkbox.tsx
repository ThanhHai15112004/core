import React from 'react';
import { Checkbox as CheckboxPrimitive } from 'radix-ui';
import { cn } from '../../../lib/cn';

export type CheckboxSize = 'sm' | 'default' | 'lg';
export type CheckedState = CheckboxPrimitive.CheckedState;

const CHECKBOX_SIZE_CLS: Record<CheckboxSize, { box: string; icon: string }> = {
  sm: { box: 'size-4 rounded-[4.5px]', icon: 'size-3' },
  default: { box: 'size-[18px] rounded-[5.5px]', icon: 'size-3.5' },
  lg: { box: 'size-5 rounded-[6px]', icon: 'size-4' },
};

export type CheckboxProps = React.ComponentProps<typeof CheckboxPrimitive.Root> & {
  size?: CheckboxSize;
};

/**
 * Ô chọn 3 trạng thái chuẩn (`unchecked` · `checked` · `indeterminate`)
 * với nét vẽ SVG tự động (`ui-check-draw` / `ui-dash-draw`), phản hồi nhấn GPU `active:scale-90`
 * và hoạt động nhất quán cả ở chế độ controlled lẫn uncontrolled (`defaultChecked="indeterminate"`).
 */
export function Checkbox({ className, size = 'default', ...props }: CheckboxProps) {
  const sz = CHECKBOX_SIZE_CLS[size];

  return (
    <CheckboxPrimitive.Root
      data-slot="checkbox"
      data-size={size}
      className={cn(
        'group/chk peer inline-flex shrink-0 cursor-pointer items-center justify-center border border-border-strong bg-panel text-primary-fg shadow-xs outline-none transition-[color,background-color,border-color,box-shadow,scale] duration-[var(--duration-fast)] ease-[var(--ease-spring)] hover:border-fg/45 active:scale-90 focus-visible:ring-2 focus-visible:ring-focus focus-visible:ring-offset-2 focus-visible:ring-offset-panel disabled:cursor-not-allowed disabled:opacity-45 aria-invalid:border-crit data-[state=checked]:border-primary data-[state=checked]:bg-primary data-[state=checked]:shadow-sm data-[state=indeterminate]:border-primary data-[state=indeterminate]:bg-primary data-[state=indeterminate]:shadow-sm',
        sz.box,
        className,
      )}
      {...props}
    >
      <CheckboxPrimitive.Indicator
        data-slot="checkbox-indicator"
        className="grid place-content-center text-current"
      >
        {/* Animated Checkmark (checked) */}
        <svg
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.8"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
          className={cn('hidden group-data-[state=checked]/chk:block', sz.icon)}
        >
          <path
            d="M5 12.5 L9.5 17 L19 7.5"
            strokeDasharray="24"
            className="animate-check-draw motion-reduce:animate-none"
          />
        </svg>

        {/* Animated Horizontal Dash (indeterminate) */}
        <svg
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="3"
          strokeLinecap="round"
          aria-hidden="true"
          className={cn('hidden group-data-[state=indeterminate]/chk:block', sz.icon)}
        >
          <path
            d="M6 12 H18"
            strokeDasharray="14"
            className="animate-dash-draw motion-reduce:animate-none"
          />
        </svg>
      </CheckboxPrimitive.Indicator>
    </CheckboxPrimitive.Root>
  );
}

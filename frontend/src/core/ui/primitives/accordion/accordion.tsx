import React, { createContext, useContext } from 'react';
import { Accordion as AccordionPrimitive } from 'radix-ui';
import { ChevronDown, Plus } from 'lucide-react';
import { cn } from '../../../lib/cn';

type AccordionVariant = 'interactive' | 'faq';
export type AccordionSize = 'default' | 'lg';

interface AccordionContextValue {
  variant: AccordionVariant;
  size: AccordionSize;
}

const AccordionContext = createContext<AccordionContextValue>({
  variant: 'interactive',
  size: 'default',
});

export type AccordionProps = React.ComponentProps<typeof AccordionPrimitive.Root> & {
  /**
   * - `interactive`: số thứ tự trong vòng tròn bung spring, dấu `+` xoay `45°`, gạch chân chạy ngang.
   * - `faq`: kiểu FAQ tối giản (Help Scout / Slite), câu hỏi đậm rõ, mũi tên `ChevronDown` xoay `180°`, đường kẻ nằm dưới câu trả lời.
   */
  variant?: AccordionVariant;
  /** `default` cho panel/drawer quản trị gọn gàng; `lg` cho khu vực editorial/FAQ rộng rãi. */
  size?: AccordionSize;
};

export function Accordion({
  className,
  variant = 'interactive',
  size = 'default',
  children,
  ...props
}: AccordionProps) {
  return (
    <AccordionContext.Provider value={{ variant, size }}>
      <AccordionPrimitive.Root
        data-slot="accordion"
        data-variant={variant}
        data-size={size}
        className={cn('w-full', className)}
        {...props}
      >
        {children}
      </AccordionPrimitive.Root>
    </AccordionContext.Provider>
  );
}

export function AccordionItem({ className, ...props }: React.ComponentProps<typeof AccordionPrimitive.Item>) {
  const { variant } = useContext(AccordionContext);
  return (
    <AccordionPrimitive.Item
      data-slot="accordion-item"
      className={cn(
        'group/item',
        variant === 'faq' && 'border-b border-border last:border-b-0',
        className,
      )}
      {...props}
    />
  );
}

export interface AccordionTriggerProps extends React.ComponentProps<typeof AccordionPrimitive.Trigger> {
  /** Số thứ tự hiển thị trong vòng tròn hoạt ảnh (vd. `"01"`, `"02"`). */
  number?: string;
}

export function AccordionTrigger({
  className,
  children,
  number,
  ...props
}: AccordionTriggerProps) {
  const { variant, size } = useContext(AccordionContext);
  const isLg = size === 'lg';

  if (variant === 'faq') {
    return (
      <AccordionPrimitive.Header className="flex">
        <AccordionPrimitive.Trigger
          data-slot="accordion-trigger"
          className={cn(
            'group/trigger flex w-full flex-1 items-center justify-between gap-4 text-left font-semibold tracking-tight text-fg outline-none transition-colors duration-[var(--duration-fast)] hover:text-primary focus-visible:rounded-md disabled:pointer-events-none disabled:opacity-50',
            isLg ? 'py-5 text-base' : 'py-3.5 text-sm',
            className,
          )}
          {...props}
        >
          <span className="min-w-0 flex-1">{children}</span>
          <ChevronDown
            aria-hidden="true"
            strokeWidth={1.75}
            className={cn(
              'shrink-0 text-muted transition-[transform,color] duration-300 ease-[var(--ease-spring)] group-hover/trigger:translate-y-0.5 group-hover/trigger:text-fg group-data-[state=open]/trigger:translate-y-0 group-data-[state=open]/trigger:rotate-180 group-data-[state=open]/trigger:text-fg',
              isLg ? 'size-4.5' : 'size-4',
            )}
          />
        </AccordionPrimitive.Trigger>
      </AccordionPrimitive.Header>
    );
  }

  return (
    <AccordionPrimitive.Header className="flex">
      <AccordionPrimitive.Trigger
        data-slot="accordion-trigger"
        className={cn(
          'group/trigger relative flex w-full flex-1 items-center text-left outline-none transition-colors focus-visible:rounded-md disabled:pointer-events-none disabled:opacity-50',
          isLg ? 'gap-5 px-1 py-5' : 'gap-3.5 px-1 py-3.5',
          className,
        )}
        {...props}
      >
        {number !== undefined && (
          <span
            aria-hidden="true"
            className={cn('relative flex shrink-0 items-center justify-center', isLg ? 'size-10' : 'size-7')}
          >
            <span className="absolute inset-0 scale-0 rounded-full bg-primary opacity-0 transition-[transform,opacity] duration-300 ease-[var(--ease-spring)] group-hover/trigger:scale-[0.85] group-hover/trigger:opacity-15 group-data-[state=open]/trigger:scale-100 group-data-[state=open]/trigger:opacity-100" />
            <span
              className={cn(
                'relative z-10 font-mono font-medium tabular-nums tracking-wide text-muted transition-colors duration-[var(--duration-normal)] group-hover/trigger:text-fg group-data-[state=open]/trigger:text-primary-fg',
                isLg ? 'text-sm' : 'text-2xs',
              )}
            >
              {number}
            </span>
          </span>
        )}

        <span
          className={cn(
            'min-w-0 flex-1 font-medium tracking-tight text-muted transition-[transform,color] duration-300 ease-[var(--ease-spring)] group-hover/trigger:translate-x-1 group-hover/trigger:text-fg group-data-[state=open]/trigger:translate-x-1 group-data-[state=open]/trigger:text-fg',
            isLg ? 'text-lg sm:text-xl' : 'text-sm',
          )}
        >
          {children}
        </span>

        <span
          aria-hidden="true"
          className={cn(
            'ml-auto flex shrink-0 items-center justify-center text-fg/40 transition-[transform,color] duration-300 ease-[var(--ease-spring)] group-hover/trigger:text-fg group-data-[state=open]/trigger:rotate-45 group-data-[state=open]/trigger:text-fg',
            isLg ? 'size-8' : 'size-6',
          )}
        >
          <Plus strokeWidth={1.6} className={isLg ? 'size-4' : 'size-3.5'} />
        </span>

        {/* Đường gạch chân tĩnh + đường gạch chân động chạy từ trái sang phải */}
        <span aria-hidden="true" className="pointer-events-none absolute inset-x-0 bottom-0 h-px bg-border" />
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 bottom-0 h-px origin-left scale-x-0 bg-primary transition-transform duration-300 ease-[var(--ease-spring-smooth)] group-hover/trigger:scale-x-[0.3] group-data-[state=open]/trigger:scale-x-100"
        />
      </AccordionPrimitive.Trigger>
    </AccordionPrimitive.Header>
  );
}

export interface AccordionContentProps extends React.ComponentProps<typeof AccordionPrimitive.Content> {
  /** Canh lề thẳng hàng với tiêu đề khi dùng `AccordionTrigger` có `number`. */
  inset?: boolean;
}

export function AccordionContent({
  className,
  children,
  inset = false,
  ...props
}: AccordionContentProps) {
  const { variant, size } = useContext(AccordionContext);
  const isLg = size === 'lg';

  return (
    <AccordionPrimitive.Content
      data-slot="accordion-content"
      className="group/content overflow-hidden text-muted data-[state=closed]:animate-accordion-up data-[state=open]:animate-accordion-down"
      {...props}
    >
      <div
        className={cn(
          'leading-relaxed group-data-[state=open]/content:animate-accordion-content-in',
          variant === 'faq'
            ? isLg
              ? 'pb-5 pr-8 pt-0 text-sm'
              : 'pb-3.5 pr-6 pt-0 text-xs'
            : inset
              ? isLg
                ? 'py-5 pl-16 pr-10 text-sm'
                : 'py-3.5 pl-11.5 pr-8 text-xs'
              : isLg
                ? 'px-1 py-5 text-sm'
                : 'px-1 py-3 text-xs',
          className,
        )}
      >
        {children}
      </div>
    </AccordionPrimitive.Content>
  );
}

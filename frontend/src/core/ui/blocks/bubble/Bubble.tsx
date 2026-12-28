import type React from 'react';
import type { VariantProps } from 'class-variance-authority';
import { cn } from '../../../lib/cn';
import { bubbleVariants } from './variants';

export interface BubbleProps
  extends Omit<React.ComponentProps<'div'>, 'role'>,
    VariantProps<typeof bubbleVariants> {
  /** Hiển thị dấu đang phản hồi / streaming. */
  streaming?: boolean;
}

/** Bong bóng hội thoại chuẩn dùng cho Chat, AI Assistant, Ticket & Timeline ghi chú. */
export function Bubble({ className, role = 'assistant', variant = 'filled', streaming = false, children, ...props }: BubbleProps) {
  return (
    <div
      data-slot="bubble"
      data-role={role}
      data-streaming={streaming ? 'true' : undefined}
      className={cn(bubbleVariants({ role, variant }), className)}
      {...props}
    >
      {children}
      {streaming && (
        <span aria-hidden="true" className="ml-1.5 inline-flex items-center gap-0.5 align-middle">
          <span className="size-1.5 animate-pulse rounded-full bg-current opacity-70" />
          <span className="size-1.5 animate-pulse rounded-full bg-current opacity-70 [animation-delay:150ms]" />
          <span className="size-1.5 animate-pulse rounded-full bg-current opacity-70 [animation-delay:300ms]" />
        </span>
      )}
    </div>
  );
}

export function BubbleHeader({ className, ...props }: React.ComponentProps<'div'>) {
  return <div data-slot="bubble-header" className={cn('mb-1 flex items-center justify-between gap-2 text-2xs opacity-80', className)} {...props} />;
}

export function BubbleContent({ className, ...props }: React.ComponentProps<'div'>) {
  return <div data-slot="bubble-content" className={cn('min-w-0 break-words whitespace-pre-wrap', className)} {...props} />;
}

export function BubbleFooter({ className, ...props }: React.ComponentProps<'div'>) {
  return <div data-slot="bubble-footer" className={cn('mt-2 flex flex-wrap items-center gap-1.5 text-2xs opacity-80', className)} {...props} />;
}

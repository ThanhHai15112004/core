import type React from 'react';
import { AspectRatio as AspectRatioPrimitive } from 'radix-ui';
import { cn } from '../../../lib/cn';

export function AspectRatio({
  className,
  ...props
}: React.ComponentProps<typeof AspectRatioPrimitive.Root>) {
  return (
    <AspectRatioPrimitive.Root
      data-slot="aspect-ratio"
      className={cn('overflow-hidden', className)}
      {...props}
    />
  );
}

export interface AspectRatioFrameProps extends React.ComponentProps<'figure'> {
  ratio: number;
  caption?: React.ReactNode;
  frameClassName?: string;
}

/** Khung media bo góc chuẩn kèm nhãn tỉ lệ bên dưới (dùng cho ảnh/video gallery). */
export function AspectRatioFrame({
  ratio,
  caption,
  frameClassName,
  className,
  children,
  ...props
}: AspectRatioFrameProps) {
  return (
    <figure data-slot="aspect-ratio-frame" className={cn('group/frame flex flex-col items-center gap-2', className)} {...props}>
      <div className="w-full">
        <AspectRatio
          ratio={ratio}
          className={cn(
            'rounded-2xl border border-border/70 bg-panel-2 shadow-sm transition-shadow duration-[var(--duration-normal)] group-hover/frame:shadow-md [&>img]:size-full [&>img]:object-cover [&>img]:transition-transform [&>img]:duration-500 [&>img]:ease-[var(--ease-spring-smooth)] group-hover/frame:[&>img]:scale-[1.03]',
            frameClassName,
          )}
        >
          {children}
        </AspectRatio>
      </div>
      {caption !== undefined && (
        <figcaption className="font-mono text-xs tabular-nums text-muted">{caption}</figcaption>
      )}
    </figure>
  );
}

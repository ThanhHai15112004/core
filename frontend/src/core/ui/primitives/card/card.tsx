import React from 'react';
import type { VariantProps } from 'class-variance-authority';
import { cn } from '../../../lib/cn';
import { CARD_ICON_TONES, cardVariants, type CardIconTone } from './variants';

export type { CardIconTone };

export type CardProps = React.ComponentProps<'div'> &
  VariantProps<typeof cardVariants> & {
    /** Bật phản hồi nâng nhẹ bằng GPU khi hover và nhấn (`active:scale`). */
    interactive?: boolean;
    /** Đánh dấu thẻ đang được chọn (viền `primary` + vòng ring nhẹ). */
    selected?: boolean;
    /** Bật ánh sáng dịu theo vị trí con trỏ chuột (CSS custom property, 0 React re-render). */
    spotlight?: boolean;
    /** Hiện thanh tiến trình vô định chạy mượt ở mép trên thẻ khi đang lưu / đồng bộ. */
    loading?: boolean;
  };

/**
 * Thẻ Bento nền tảng (`default` · `elevated` · `muted` · `outline` · `dashed`),
 * hỗ trợ `interactive` nâng mượt GPU, `selected` ring, `spotlight` theo trỏ chuột và `loading` sweep.
 */
export function Card({
  className,
  variant = 'default',
  size = 'default',
  interactive = false,
  selected = false,
  spotlight = false,
  loading = false,
  onMouseMove,
  children,
  ...props
}: CardProps) {
  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    if (spotlight) {
      const rect = e.currentTarget.getBoundingClientRect();
      e.currentTarget.style.setProperty('--card-x', `${Math.round(e.clientX - rect.left)}px`);
      e.currentTarget.style.setProperty('--card-y', `${Math.round(e.clientY - rect.top)}px`);
    }
    onMouseMove?.(e);
  };

  return (
    <div
      data-slot="card"
      data-variant={variant}
      data-size={size}
      data-selected={selected ? 'true' : undefined}
      data-loading={loading ? 'true' : undefined}
      onMouseMove={spotlight || onMouseMove ? handleMouseMove : undefined}
      className={cn(
        cardVariants({ variant, size }),
        interactive &&
          'cursor-pointer hover:-translate-y-0.5 hover:border-border-strong hover:shadow-md active:translate-y-0 active:scale-[0.995]',
        selected && 'border-primary ring-2 ring-primary/20 shadow-sm',
        className,
      )}
      {...props}
    >
      {spotlight && (
        <span
          aria-hidden="true"
          className="ui-card-spotlight pointer-events-none absolute inset-0 z-0 opacity-0 transition-opacity duration-300 group-hover/card:opacity-100 motion-reduce:hidden"
        />
      )}

      {loading && (
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 z-20 h-0.5 overflow-hidden bg-panel-2"
        >
          <span className="block h-full w-1/2 rounded-full bg-primary animate-progress-indeterminate" />
        </span>
      )}

      {children}
    </div>
  );
}

export function CardMedia({ className, ...props }: React.ComponentProps<'div'>) {
  return (
    <div
      data-slot="card-media"
      className={cn(
        'relative z-10 -mt-4 overflow-hidden border-b border-border bg-panel-2 group-data-[size=sm]/card:-mt-3 group-data-[size=lg]/card:-mt-5 [&_img]:size-full [&_img]:object-cover [&_img]:transition-[scale,transform] [&_img]:duration-300 [&_img]:ease-[var(--ease-spring-smooth)] group-hover/card:[&_img]:scale-[1.03]',
        className,
      )}
      {...props}
    />
  );
}

export interface CardIconProps extends React.ComponentProps<'span'> {
  tone?: CardIconTone;
}

export function CardIcon({ className, tone = 'accent', ...props }: CardIconProps) {
  return (
    <span
      data-slot="card-icon"
      className={cn(
        'inline-flex size-10 shrink-0 items-center justify-center rounded-xl border transition-[scale,transform] duration-200 ease-[var(--ease-spring)] group-hover/card:scale-105 [&_svg]:size-5',
        CARD_ICON_TONES[tone],
        className,
      )}
      {...props}
    />
  );
}

export function CardHeader({ className, ...props }: React.ComponentProps<'div'>) {
  return (
    <div
      data-slot="card-header"
      className={cn(
        'relative z-10 grid auto-rows-min grid-rows-[auto_auto] items-start gap-1 px-4 has-data-[slot=card-action]:grid-cols-[1fr_auto] [.border-b]:pb-3 group-data-[size=lg]/card:px-5',
        className,
      )}
      {...props}
    />
  );
}

export function CardTitle({ className, ...props }: React.ComponentProps<'div'>) {
  return <div data-slot="card-title" className={cn('text-sm font-semibold leading-snug text-fg', className)} {...props} />;
}

export function CardDescription({ className, ...props }: React.ComponentProps<'div'>) {
  return <div data-slot="card-description" className={cn('text-xs leading-relaxed text-muted', className)} {...props} />;
}

export function CardAction({ className, ...props }: React.ComponentProps<'div'>) {
  return (
    <div
      data-slot="card-action"
      className={cn('col-start-2 row-span-2 row-start-1 self-start justify-self-end', className)}
      {...props}
    />
  );
}

export function CardContent({ className, ...props }: React.ComponentProps<'div'>) {
  return <div data-slot="card-content" className={cn('relative z-10 px-4 group-data-[size=lg]/card:px-5', className)} {...props} />;
}

export function CardDivider({ className, ...props }: React.ComponentProps<'hr'>) {
  return <hr data-slot="card-divider" className={cn('relative z-10 border-0 border-t border-border', className)} {...props} />;
}

export function CardFooter({ className, ...props }: React.ComponentProps<'div'>) {
  return (
    <div
      data-slot="card-footer"
      className={cn('relative z-10 flex items-center gap-2 px-4 [.border-t]:pt-3 group-data-[size=lg]/card:px-5', className)}
      {...props}
    />
  );
}

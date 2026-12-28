import type React from 'react';
import { Avatar as AvatarPrimitive } from 'radix-ui';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from '../../../lib/cn';

const avatarVariants = cva(
  'relative inline-flex shrink-0 select-none rounded-full border border-border bg-panel-2 align-middle',
  {
    variants: {
      size: {
        xs: 'size-6 text-[10px]',
        sm: 'size-8 text-2xs',
        default: 'size-10 text-xs',
        lg: 'size-12 text-sm',
        xl: 'size-14 text-base',
      },
    },
    defaultVariants: {
      size: 'default',
    },
  },
);

export type AvatarSize = NonNullable<VariantProps<typeof avatarVariants>['size']>;
export type AvatarFallbackTone = 'accent' | 'neutral' | 'mint' | 'sky' | 'amber' | 'rose' | 'violet';
export type AvatarStatus = 'online' | 'busy' | 'away' | 'offline';

const FALLBACK_TONES: Record<AvatarFallbackTone, string> = {
  accent: 'bg-accent-soft text-accent-soft-fg',
  neutral: 'bg-panel-2 text-fg-2',
  mint: 'bg-pastel-mint-bg text-pastel-mint-fg',
  sky: 'bg-pastel-sky-bg text-pastel-sky-fg',
  amber: 'bg-pastel-amber-bg text-pastel-amber-fg',
  rose: 'bg-pastel-rose-bg text-pastel-rose-fg',
  violet: 'bg-pastel-violet-bg text-pastel-violet-fg',
};

const STATUS_DOT: Record<AvatarStatus, string> = {
  online: 'bg-ok',
  busy: 'bg-crit',
  away: 'bg-warn',
  offline: 'bg-muted',
};


export type AvatarProps = React.ComponentProps<typeof AvatarPrimitive.Root> & VariantProps<typeof avatarVariants>;

export function Avatar({ className, size, ...props }: AvatarProps) {
  return <AvatarPrimitive.Root data-slot="avatar" className={cn(avatarVariants({ size }), className)} {...props} />;
}

export function AvatarImage({ className, ...props }: React.ComponentProps<typeof AvatarPrimitive.Image>) {
  return (
    <AvatarPrimitive.Image
      data-slot="avatar-image"
      className={cn('aspect-square size-full rounded-full object-cover', className)}
      {...props}
    />
  );
}

export interface AvatarFallbackProps extends React.ComponentProps<typeof AvatarPrimitive.Fallback> {
  tone?: AvatarFallbackTone;
}

export function AvatarFallback({ className, tone = 'accent', ...props }: AvatarFallbackProps) {
  return (
    <AvatarPrimitive.Fallback
      data-slot="avatar-fallback"
      className={cn(
        'flex size-full items-center justify-center rounded-full font-semibold',
        FALLBACK_TONES[tone],
        className,
      )}
      {...props}
    />
  );
}

export interface AvatarBadgeProps extends React.ComponentProps<'span'> {
  status?: AvatarStatus;
  /** Bật vòng sáng nhịp nhẹ (dùng cho trạng thái đang hoạt động). */
  pulse?: boolean;
}

export function AvatarBadge({ className, status = 'online', pulse = false, ...props }: AvatarBadgeProps) {
  return (
    <span
      data-slot="avatar-badge"
      data-status={status}
      className={cn(
        'absolute -right-0.5 -bottom-0.5 z-10 inline-flex size-3 items-center justify-center rounded-full border-2 border-panel text-inverse',
        STATUS_DOT[status],
        className,
      )}
      {...props}
    >
      {pulse && (
        <span
          aria-hidden="true"
          className={cn('absolute inset-0 rounded-full opacity-60 animate-ping motion-reduce:animate-none', STATUS_DOT[status])}
        />
      )}
    </span>
  );
}

export function AvatarGroup({ className, ...props }: React.ComponentProps<'div'>) {
  return (
    <div
      data-slot="avatar-group"
      className={cn(
        'group/avatar-group inline-flex items-center -space-x-2.5 [&>[data-slot=avatar]]:ring-2 [&>[data-slot=avatar]]:ring-panel [&>[data-slot=avatar]]:transition-[transform,translate,scale] [&>[data-slot=avatar]]:duration-200 [&>[data-slot=avatar]]:ease-[var(--ease-spring)] [&>[data-slot=avatar]:hover]:z-10 [&>[data-slot=avatar]:hover]:-translate-y-0.5 [&>[data-slot=avatar]:hover]:scale-105',
        className,
      )}
      {...props}
    />
  );
}

export function AvatarGroupCount({ className, ...props }: React.ComponentProps<'span'>) {
  return (
    <span
      data-slot="avatar-group-count"
      className={cn(
        'inline-flex size-10 items-center justify-center rounded-full border border-border bg-panel-2 text-xs font-medium text-muted ring-2 ring-panel',
        className,
      )}
      {...props}
    />
  );
}

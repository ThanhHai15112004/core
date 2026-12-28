import React, { useContext } from 'react';
import { AlertDialog as AlertDialogPrimitive } from 'radix-ui';
import type { VariantProps } from 'class-variance-authority';
import { Check } from 'lucide-react';
import { cn } from '../../../lib/cn';
import { LocaleContext } from '../../../i18n/locale-context';
import { buttonVariants } from '../button/variants';
import { Spinner } from '../spinner';

export const AlertDialog = AlertDialogPrimitive.Root;
export const AlertDialogTrigger = AlertDialogPrimitive.Trigger;
export const AlertDialogPortal = AlertDialogPrimitive.Portal;

export function AlertDialogOverlay({
  className,
  ...props
}: React.ComponentProps<typeof AlertDialogPrimitive.Overlay>) {
  return (
    <AlertDialogPrimitive.Overlay
      data-slot="alert-dialog-overlay"
      className={cn(
        'fixed inset-0 z-50 bg-overlay backdrop-blur-[2px] data-[state=open]:animate-fade-in data-[state=closed]:animate-fade-out',
        className,
      )}
      {...props}
    />
  );
}

export interface AlertDialogContentProps extends React.ComponentProps<typeof AlertDialogPrimitive.Content> {
  size?: 'default' | 'sm';
  /** Hiển thị thanh tiến trình mảnh chạy ở mép trên modal khi đang thực thi async. */
  loading?: boolean;
  loadingTone?: 'destructive' | 'primary' | 'warn' | 'ok';
}

const LOADING_BAR_TONE = {
  destructive: 'bg-crit',
  primary: 'bg-primary',
  warn: 'bg-warn',
  ok: 'bg-ok',
} as const;

export function AlertDialogContent({
  className,
  size = 'default',
  loading = false,
  loadingTone = 'destructive',
  children,
  ...props
}: AlertDialogContentProps) {
  return (
    <AlertDialogPortal>
      <AlertDialogOverlay />
      <AlertDialogPrimitive.Content
        data-slot="alert-dialog-content"
        data-size={size}
        data-loading={loading ? 'true' : undefined}
        className={cn(
          'fixed left-1/2 top-1/2 z-50 flex w-[calc(100%-2rem)] -translate-x-1/2 -translate-y-1/2 flex-col overflow-hidden rounded-2xl border border-border bg-panel text-fg shadow-lg outline-none data-[state=open]:animate-alert-dialog-in data-[state=closed]:animate-alert-dialog-out',
          size === 'sm' ? 'max-w-md' : 'max-w-lg',
          className,
        )}
        {...props}
      >
        {loading && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 top-0 h-0.5 overflow-hidden bg-panel-3"
          >
            <div
              className={cn(
                'h-full w-1/2 rounded-full animate-progress-indeterminate',
                LOADING_BAR_TONE[loadingTone],
              )}
            />
          </div>
        )}
        {children}
      </AlertDialogPrimitive.Content>
    </AlertDialogPortal>
  );
}

/** Khối thân chuẩn: hỗ trợ xếp ngang Icon bên trái + Tiêu đề/Mô tả bên phải. */
export function AlertDialogBody({ className, ...props }: React.ComponentProps<'div'>) {
  return <div data-slot="alert-dialog-body" className={cn('flex items-start gap-4 p-6', className)} {...props} />;
}

export function AlertDialogHeader({ className, ...props }: React.ComponentProps<'div'>) {
  return <div data-slot="alert-dialog-header" className={cn('flex min-w-0 flex-1 flex-col gap-1.5', className)} {...props} />;
}

const MEDIA_TONE = {
  destructive: 'bg-crit-bg text-crit-fg',
  warn: 'bg-warn-bg text-warn-fg',
  info: 'bg-info-bg text-info-fg',
  ok: 'bg-ok-bg text-ok-fg',
  neutral: 'bg-panel-2 text-fg',
} as const;

export function AlertDialogMedia({
  className,
  tone = 'destructive',
  ...props
}: React.ComponentProps<'div'> & { tone?: keyof typeof MEDIA_TONE }) {
  return (
    <div
      data-slot="alert-dialog-media"
      className={cn(
        'inline-flex size-11 shrink-0 items-center justify-center rounded-xl animate-icon-pop [&_svg]:size-5',
        MEDIA_TONE[tone],
        className,
      )}
      {...props}
    />
  );
}

export function AlertDialogFooter({ className, ...props }: React.ComponentProps<'div'>) {
  return (
    <div
      data-slot="alert-dialog-footer"
      className={cn(
        'flex flex-col-reverse gap-2.5 border-t border-border bg-panel-2/40 px-6 py-3.5 sm:flex-row sm:justify-end',
        className,
      )}
      {...props}
    />
  );
}

export function AlertDialogTitle({
  className,
  ...props
}: React.ComponentProps<typeof AlertDialogPrimitive.Title>) {
  return (
    <AlertDialogPrimitive.Title
      data-slot="alert-dialog-title"
      className={cn('text-base font-semibold tracking-tight text-fg', className)}
      {...props}
    />
  );
}

export function AlertDialogDescription({
  className,
  ...props
}: React.ComponentProps<typeof AlertDialogPrimitive.Description>) {
  return (
    <AlertDialogPrimitive.Description
      data-slot="alert-dialog-description"
      className={cn('text-sm leading-relaxed text-muted', className)}
      {...props}
    />
  );
}

export interface AlertDialogActionProps
  extends React.ComponentProps<typeof AlertDialogPrimitive.Action>,
    VariantProps<typeof buttonVariants> {
  loading?: boolean;
  loadingLabel?: React.ReactNode;
  status?: 'idle' | 'loading' | 'success';
  successLabel?: React.ReactNode;
}

export function AlertDialogAction({
  className,
  variant = 'destructive-soft',
  size = 'default',
  loading = false,
  loadingLabel,
  status,
  successLabel,
  disabled,
  children,
  ...props
}: AlertDialogActionProps) {
  const localeCtx = useContext(LocaleContext);
  const isLoading = loading || status === 'loading';
  const isSuccess = status === 'success';

  return (
    <AlertDialogPrimitive.Action
      data-slot="alert-dialog-action"
      data-status={isSuccess ? 'success' : isLoading ? 'loading' : 'idle'}
      disabled={disabled || isLoading || isSuccess}
      aria-busy={isLoading}
      className={cn(
        buttonVariants({ variant: isSuccess ? 'ghost' : variant, size }),
        'rounded-xl px-4 font-medium',
        isSuccess && 'bg-ok-bg text-ok-fg opacity-100',
        className,
      )}
      {...props}
    >
      {isLoading && <Spinner size="xs" />}
      {isSuccess && <Check className="size-4 text-ok-fg" aria-hidden="true" />}
      <span>
        {isLoading
          ? (loadingLabel ?? children ?? localeCtx?.t('ui.alertDialog.processing'))
          : isSuccess
            ? (successLabel ?? localeCtx?.t('ui.alertDialog.completed'))
            : children}
      </span>
    </AlertDialogPrimitive.Action>
  );
}

export function AlertDialogCancel({
  className,
  variant = 'outline',
  size = 'default',
  ...props
}: React.ComponentProps<typeof AlertDialogPrimitive.Cancel> & VariantProps<typeof buttonVariants>) {
  return (
    <AlertDialogPrimitive.Cancel
      data-slot="alert-dialog-cancel"
      className={cn(buttonVariants({ variant, size }), 'rounded-xl bg-panel px-4 hover:bg-panel-2', className)}
      {...props}
    />
  );
}

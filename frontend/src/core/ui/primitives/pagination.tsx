import React from 'react';
import { ChevronLeft, ChevronRight, MoreHorizontal } from 'lucide-react';
import { cn } from '../../lib/cn';
import { useLocale } from '../../i18n/index';
import { buttonVariants } from './button';

export function Pagination({ className, ...props }: React.ComponentProps<'nav'>) {
  const { t } = useLocale();
  return (
    <nav
      role="navigation"
      aria-label={props['aria-label'] ?? t('ui.pagination.nav')}
      data-slot="pagination"
      className={cn('mx-auto flex w-full justify-center', className)}
      {...props}
    />
  );
}

export function PaginationContent({ className, ...props }: React.ComponentProps<'ul'>) {
  return <ul data-slot="pagination-content" className={cn('flex flex-row items-center gap-1', className)} {...props} />;
}

export function PaginationItem(props: React.ComponentProps<'li'>) {
  return <li data-slot="pagination-item" {...props} />;
}

export type PaginationLinkProps = {
  isActive?: boolean;
  size?: 'sm' | 'default' | 'icon' | 'icon-sm';
} & React.ComponentProps<'button'>;

export function PaginationLink({
  className,
  isActive,
  size = 'icon-sm',
  type = 'button',
  ...props
}: PaginationLinkProps) {
  return (
    <button
      type={type}
      aria-current={isActive ? 'page' : undefined}
      data-slot="pagination-link"
      data-active={isActive}
      className={cn(
        buttonVariants({
          variant: isActive ? 'outline' : 'ghost',
          size,
        }),
        'tabular-nums',
        isActive && 'border-primary bg-accent-soft text-accent-soft-fg',
        className,
      )}
      {...props}
    />
  );
}

export function PaginationPrevious({
  className,
  children,
  ...props
}: React.ComponentProps<typeof PaginationLink>) {
  const { t } = useLocale();
  return (
    <PaginationLink
      aria-label={t('ui.pagination.previous')}
      size="sm"
      className={cn('gap-1 px-2.5', className)}
      {...props}
    >
      <ChevronLeft className="size-3.5" />
      <span className="hidden sm:inline">{children ?? t('ui.pagination.previous')}</span>
    </PaginationLink>
  );
}

export function PaginationNext({
  className,
  children,
  ...props
}: React.ComponentProps<typeof PaginationLink>) {
  const { t } = useLocale();
  return (
    <PaginationLink
      aria-label={t('ui.pagination.next')}
      size="sm"
      className={cn('gap-1 px-2.5', className)}
      {...props}
    >
      <span className="hidden sm:inline">{children ?? t('ui.pagination.next')}</span>
      <ChevronRight className="size-3.5" />
    </PaginationLink>
  );
}

export function PaginationEllipsis({ className, ...props }: React.ComponentProps<'span'>) {
  const { t } = useLocale();
  return (
    <span
      aria-hidden="true"
      data-slot="pagination-ellipsis"
      className={cn('flex size-7 items-center justify-center text-muted', className)}
      {...props}
    >
      <MoreHorizontal className="size-4" />
      <span className="sr-only">{t('ui.pagination.morePages')}</span>
    </span>
  );
}

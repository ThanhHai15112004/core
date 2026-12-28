import React, { useContext } from 'react';
import { Slot } from 'radix-ui';
import { ChevronRight, MoreHorizontal } from 'lucide-react';
import { cn } from '../../lib/cn';
import { LocaleContext } from '../../i18n/locale-context';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '../primitives/dropdown-menu';

export interface Crumb {
  label: React.ReactNode;
  /** Icon tuỳ chọn đứng trước nhãn (tự căn size 16px và màu đồng bộ). */
  icon?: React.ReactNode;
  href?: string;
  onClick?: () => void;
}

export type BreadcrumbProps = React.ComponentProps<'nav'> & {
  /** Cách dùng nhanh theo danh sách mục (tương thích Monitoring/Admin, hỗ trợ icon + auto-collapse). */
  items?: Crumb[];
  /** Số mục tối đa trước khi gom các tầng giữa vào nút `•••` thả xuống. */
  maxItems?: number;
  /** Bề mặt: `'ghost'` thoáng tối giản (mặc định) hoặc `'surface'` đóng khung nhẹ. */
  variant?: 'ghost' | 'surface';
  /** Ký tự/icon phân cách tuỳ chọn (mặc định `ChevronRight`). */
  separator?: React.ReactNode;
  ariaLabel?: string;
};

/**
 * Breadcrumb chuẩn shadcn (composable với BreadcrumbList/Item/Link/Page/Separator/Ellipsis)
 * kèm shorthand `items?: Crumb[]` hỗ trợ icon, hover pill mượt và auto-collapse `maxItems`.
 */
export function Breadcrumb({
  items,
  maxItems,
  variant = 'ghost',
  separator,
  ariaLabel,
  children,
  className,
  ...props
}: BreadcrumbProps) {
  const localeCtx = useContext(LocaleContext);
  const label = ariaLabel ?? props['aria-label'] ?? localeCtx?.t('ui.breadcrumb.nav');

  const surfaceCls =
    variant === 'surface' &&
    'inline-flex max-w-full items-center rounded-xl border border-border bg-panel px-2.5 py-1 shadow-sm';

  if (items) {
    const shouldCollapse = Boolean(maxItems && maxItems >= 2 && items.length > maxItems);
    const firstItem = shouldCollapse ? items[0] : undefined;
    const hiddenItems = shouldCollapse ? items.slice(1, items.length - (maxItems! - 1)) : [];
    const tailItems = shouldCollapse ? items.slice(items.length - (maxItems! - 1)) : items;

    const renderCrumbNode = (c: Crumb, isLast: boolean) => {
      if (isLast) {
        return (
          <BreadcrumbPage key={String(c.label)} className="truncate">
            {c.icon}
            <span className="truncate">{c.label}</span>
          </BreadcrumbPage>
        );
      }
      if (c.href) {
        return (
          <BreadcrumbLink
            href={c.href}
            onClick={(e) => {
              if (c.onClick) {
                e.preventDefault();
                c.onClick();
              }
            }}
          >
            {c.icon}
            <span className="whitespace-nowrap">{c.label}</span>
          </BreadcrumbLink>
        );
      }
      if (c.onClick) {
        return (
          <button
            type="button"
            onClick={c.onClick}
            className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg px-2 py-1 text-muted outline-none transition-[color,background-color,transform] duration-[var(--duration-fast)] hover:bg-panel-2/85 hover:text-fg focus-visible:ring-2 focus-visible:ring-focus active:scale-[0.98] [&_svg]:size-4 [&_svg]:shrink-0 [&_svg]:transition-transform [&_svg]:duration-200 hover:[&_svg]:scale-105"
          >
            {c.icon}
            <span>{c.label}</span>
          </button>
        );
      }
      return (
        <span className="inline-flex items-center gap-1.5 whitespace-nowrap px-1 py-1 text-muted [&_svg]:size-4 [&_svg]:shrink-0">
          {c.icon}
          <span>{c.label}</span>
        </span>
      );
    };

    return (
      <nav data-slot="breadcrumb" aria-label={label} className={cn('min-w-0', surfaceCls, className)} {...props}>
        <BreadcrumbList className="min-w-0 flex-nowrap gap-1 text-sm">
          {shouldCollapse && firstItem && (
            <>
              <BreadcrumbItem className="hidden shrink-0 sm:inline-flex">
                {renderCrumbNode(firstItem, false)}
              </BreadcrumbItem>
              <BreadcrumbSeparator className="hidden sm:inline-flex">{separator}</BreadcrumbSeparator>
              <BreadcrumbItem className="hidden shrink-0 sm:inline-flex">
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <button
                      type="button"
                      aria-label={localeCtx?.t('ui.breadcrumb.more')}
                      className="inline-flex size-7 items-center justify-center rounded-lg text-muted outline-none transition-[color,background-color] duration-[var(--duration-fast)] hover:bg-panel-2 hover:text-fg focus-visible:ring-2 focus-visible:ring-focus"
                    >
                      <MoreHorizontal className="size-4" />
                    </button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="start">
                    {hiddenItems.map((hidden, hIdx) => (
                      <DropdownMenuItem
                        key={hIdx}
                        onSelect={() => hidden.onClick?.()}
                        className="gap-2"
                      >
                        {hidden.icon}
                        <span>{hidden.label}</span>
                      </DropdownMenuItem>
                    ))}
                  </DropdownMenuContent>
                </DropdownMenu>
              </BreadcrumbItem>
              <BreadcrumbSeparator className="hidden sm:inline-flex">{separator}</BreadcrumbSeparator>
            </>
          )}

          {tailItems.map((c, i) => {
            const last = i === tailItems.length - 1;
            const hideOnMobile = !last;
            return (
              <BreadcrumbItem
                key={i}
                className={cn(last ? 'min-w-0' : 'shrink-0', hideOnMobile && 'hidden sm:inline-flex')}
              >
                {i > 0 && <BreadcrumbSeparator className="hidden sm:inline-flex">{separator}</BreadcrumbSeparator>}
                {renderCrumbNode(c, last)}
              </BreadcrumbItem>
            );
          })}
        </BreadcrumbList>
      </nav>
    );
  }

  return (
    <nav data-slot="breadcrumb" aria-label={label} className={cn('min-w-0', surfaceCls, className)} {...props}>
      {children}
    </nav>
  );
}

export function BreadcrumbList({ className, ...props }: React.ComponentProps<'ol'>) {
  return (
    <ol
      data-slot="breadcrumb-list"
      className={cn('flex flex-wrap items-center gap-1 break-words text-sm text-muted', className)}
      {...props}
    />
  );
}

export function BreadcrumbItem({ className, ...props }: React.ComponentProps<'li'>) {
  return <li data-slot="breadcrumb-item" className={cn('inline-flex items-center gap-1', className)} {...props} />;
}

export function BreadcrumbLink({
  asChild,
  className,
  ...props
}: React.ComponentProps<'a'> & { asChild?: boolean }) {
  const Comp = asChild ? Slot.Root : 'a';
  return (
    <Comp
      data-slot="breadcrumb-link"
      className={cn(
        'inline-flex items-center gap-1.5 rounded-lg px-2 py-1 text-muted outline-none transition-[color,background-color,transform] duration-[var(--duration-fast)] hover:bg-panel-2/85 hover:text-fg focus-visible:ring-2 focus-visible:ring-focus active:scale-[0.98] [&_svg]:size-4 [&_svg]:shrink-0 [&_svg]:transition-transform [&_svg]:duration-200 hover:[&_svg]:scale-105',
        className,
      )}
      {...props}
    />
  );
}

export function BreadcrumbPage({ className, ...props }: React.ComponentProps<'span'>) {
  return (
    <span
      data-slot="breadcrumb-page"
      role="link"
      aria-disabled="true"
      aria-current="page"
      className={cn(
        'inline-flex items-center gap-1.5 rounded-lg px-2 py-1 font-medium text-fg animate-enter-up [&_svg]:size-4 [&_svg]:shrink-0 [&_svg]:text-fg',
        className,
      )}
      {...props}
    />
  );
}

export function BreadcrumbSeparator({ children, className, ...props }: React.ComponentProps<'span'>) {
  return (
    <span
      data-slot="breadcrumb-separator"
      role="presentation"
      aria-hidden="true"
      className={cn('inline-flex items-center px-0.5 text-faint [&>svg]:size-3.5', className)}
      {...props}
    >
      {children ?? <ChevronRight />}
    </span>
  );
}

export function BreadcrumbEllipsis({ className, ...props }: React.ComponentProps<'span'>) {
  const localeCtx = useContext(LocaleContext);
  return (
    <span
      data-slot="breadcrumb-ellipsis"
      role="presentation"
      aria-hidden="true"
      className={cn(
        'inline-flex size-7 items-center justify-center rounded-lg text-muted transition-colors hover:bg-panel-2 hover:text-fg',
        className,
      )}
      {...props}
    >
      <MoreHorizontal className="size-4" />
      <span className="sr-only">{localeCtx?.t('ui.breadcrumb.more')}</span>
    </span>
  );
}

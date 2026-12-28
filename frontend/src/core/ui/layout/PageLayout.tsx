import React from 'react';
import { cn } from '../../lib/cn';
import { useLocale } from '../../i18n/index';
import { formatNumber } from '../../lib/format';
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from '../primitives/card';
import {
  Pagination,
  PaginationContent,
  PaginationEllipsis,
  PaginationItem,
  PaginationLink,
  PaginationNext,
  PaginationPrevious,
} from '../primitives/pagination';

export interface PageContainerProps extends React.ComponentProps<'div'> {
  /** Độ rộng tối đa của trang (`default` = 1440px, `wide` = 1600px, `full` = không giới hạn). */
  size?: 'default' | 'wide' | 'full';
}

const CONTAINER_SIZE = {
  default: 'max-w-[1440px]',
  wide: 'max-w-[1600px]',
  full: 'max-w-none',
} as const;

/** Khung bao chuẩn cấp trang — sửa max-width / khoảng cách dọc 1 chỗ ăn toàn bộ các Hub. */
export function PageContainer({ size = 'default', className, ...props }: PageContainerProps) {
  return (
    <div
      data-slot="page-container"
      className={cn('mx-auto w-full space-y-5', CONTAINER_SIZE[size], className)}
      {...props}
    />
  );
}

export interface PageToolbarProps extends React.ComponentProps<'div'> {
  /** Cụm tìm kiếm & bộ lọc bên trái. */
  filters?: React.ReactNode;
  /** Cụm nút hành động (Tạo mới, Xuất, Làm mới…) bên phải. */
  actions?: React.ReactNode;
}

/** Thanh lọc & thao tác chuẩn đặt phía trên bảng hoặc danh sách. */
export function PageToolbar({ filters, actions, children, className, ...props }: PageToolbarProps) {
  return (
    <div
      data-slot="page-toolbar"
      className={cn('flex flex-wrap items-center justify-between gap-3', className)}
      {...props}
    >
      {filters ? <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2">{filters}</div> : null}
      {children}
      {actions ? <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div> : null}
    </div>
  );
}

export interface PageSectionProps extends Omit<React.ComponentProps<'div'>, 'title'> {
  title?: React.ReactNode;
  description?: React.ReactNode;
  actions?: React.ReactNode;
  /** Bỏ padding thân thẻ (dùng khi chứa bảng tràn sát mép). */
  flush?: boolean;
  bodyClassName?: string;
}

/** Khối nội dung chuẩn dựng trên `<Card>` — đảm bảo mọi section/bảng ăn chung bo góc, viền, nền. */
export function PageSection({
  title,
  description,
  actions,
  flush = false,
  className,
  bodyClassName,
  children,
  ...props
}: PageSectionProps) {
  const hasHeader = Boolean(title || description || actions);
  return (
    <Card data-slot="page-section" className={cn('gap-0 overflow-hidden py-0', className)} {...props}>
      {hasHeader && (
        <CardHeader className="border-b border-border px-4 py-3">
          {title && <CardTitle>{title}</CardTitle>}
          {description && <CardDescription>{description}</CardDescription>}
          {actions && <CardAction>{actions}</CardAction>}
        </CardHeader>
      )}
      <CardContent className={cn(flush ? 'p-0' : 'p-4', bodyClassName)}>{children}</CardContent>
    </Card>
  );
}

export interface PageSplitLayoutProps extends React.ComponentProps<'div'> {
  /** Cột danh mục / cây bên trái (`260px`–`280px` trên desktop). */
  master: React.ReactNode;
  /** Vùng chi tiết / form bên phải (`1fr`). */
  detail: React.ReactNode;
  masterWidth?: 'sm' | 'md';
}

/** Bố cục Master–Detail 2 cột chuẩn (Organizations, Codes, Settings, Files, Localization…). */
export function PageSplitLayout({
  master,
  detail,
  masterWidth = 'md',
  className,
  ...props
}: PageSplitLayoutProps) {
  return (
    <div
      data-slot="page-split-layout"
      className={cn(
        'grid grid-cols-1 items-start gap-4',
        masterWidth === 'sm' ? 'lg:grid-cols-[240px_minmax(0,1fr)]' : 'lg:grid-cols-[280px_minmax(0,1fr)]',
        className,
      )}
      {...props}
    >
      <div className="min-w-0">{master}</div>
      <div className="min-w-0">{detail}</div>
    </div>
  );
}

export interface PaginationBarProps {
  page: number;
  totalPages: number;
  totalItems?: number;
  onPageChange: (nextPage: number) => void;
  className?: string;
}

function buildPageNumbers(current: number, total: number): Array<number | 'ellipsis'> {
  if (total <= 5) return Array.from({ length: total }, (_, i) => i + 1);
  const pages: Array<number | 'ellipsis'> = [1];
  if (current > 3) pages.push('ellipsis');
  const start = Math.max(2, current - 1);
  const end = Math.min(total - 1, current + 1);
  for (let p = start; p <= end; p += 1) pages.push(p);
  if (current < total - 2) pages.push('ellipsis');
  pages.push(total);
  return pages;
}

/** Thanh phân trang chuẩn đặt chân bảng — hiển thị tổng bản ghi + trang hiện tại + điều hướng. */
export function PaginationBar({
  page,
  totalPages,
  totalItems,
  onPageChange,
  className,
}: PaginationBarProps) {
  const { t, locale } = useLocale();
  const safeTotal = Math.max(1, totalPages);
  const safePage = Math.min(Math.max(1, page), safeTotal);
  const items = buildPageNumbers(safePage, safeTotal);

  return (
    <div
      data-slot="pagination-bar"
      className={cn(
        'flex flex-wrap items-center justify-between gap-3 border-t border-border px-4 py-2.5 text-xs text-muted',
        className,
      )}
    >
      <div className="flex items-center gap-2 font-mono tabular-nums">
        {totalItems !== undefined && (
          <span>{t('ui.table.rows', { count: formatNumber(totalItems, locale) })}</span>
        )}
        <span>{t('ui.pagination.pageOf', { page: safePage, total: safeTotal })}</span>
      </div>

      {safeTotal > 1 && (
        <Pagination className="mx-0 w-auto justify-end">
          <PaginationContent>
            <PaginationItem>
              <PaginationPrevious
                disabled={safePage <= 1}
                onClick={() => onPageChange(Math.max(1, safePage - 1))}
              />
            </PaginationItem>
            {items.map((entry, idx) =>
              entry === 'ellipsis' ? (
                <PaginationItem key={`e-${idx}`}>
                  <PaginationEllipsis />
                </PaginationItem>
              ) : (
                <PaginationItem key={entry}>
                  <PaginationLink
                    isActive={entry === safePage}
                    onClick={() => onPageChange(entry)}
                  >
                    {entry}
                  </PaginationLink>
                </PaginationItem>
              ),
            )}
            <PaginationItem>
              <PaginationNext
                disabled={safePage >= safeTotal}
                onClick={() => onPageChange(Math.min(safeTotal, safePage + 1))}
              />
            </PaginationItem>
          </PaginationContent>
        </Pagination>
      )}
    </div>
  );
}

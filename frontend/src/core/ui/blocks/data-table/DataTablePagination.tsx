import { ChevronLeft, ChevronRight, MoreHorizontal } from 'lucide-react';
import { cn } from '../../../lib/cn';
import { useLocale } from '../../../i18n/index';
import { Spinner } from '../../primitives/spinner';
import { buildPaginationRange } from './helpers';

export interface DataTablePaginationProps {
  /** Trang hiện tại (0-indexed). */
  pageIndex: number;
  pageSize: number;
  totalItems: number;
  pageCount: number;
  loading?: boolean;
  onPageChange: (pageIndex: number) => void;
  className?: string;
}

const EN_DASH = '–';

/** Thanh phân trang sạch theo chuẩn Invoices (`1–7 of 23` + `< Previous  [1] 2 3 4  Next >`). */
export function DataTablePagination({
  pageIndex,
  pageSize,
  totalItems,
  pageCount,
  loading = false,
  onPageChange,
  className,
}: DataTablePaginationProps) {
  const { t } = useLocale();
  const safePageCount = Math.max(1, pageCount);
  const start = totalItems === 0 ? 0 : pageIndex * pageSize + 1;
  const end = totalItems === 0 ? 0 : Math.min(totalItems, (pageIndex + 1) * pageSize);
  const rangeLabel = totalItems === 0 ? '0' : `${start}${EN_DASH}${end}`;
  const pages = buildPaginationRange(pageIndex, safePageCount);

  return (
    <div
      data-slot="data-table-pagination"
      className={cn('flex flex-wrap items-center justify-between gap-3 pt-3.5 text-sm', className)}
    >
      <div className="flex items-center gap-2 text-muted tabular-nums">
        <span>
          <span className="font-medium text-fg">{rangeLabel}</span>{' '}
          <span>{t('ui.table.rangeOf', { total: totalItems })}</span>
        </span>
        {loading && <Spinner size="xs" className="text-muted" />}
      </div>

      <nav
        role="navigation"
        aria-label={t('ui.pagination.nav')}
        className="flex items-center gap-1"
      >
        <button
          type="button"
          disabled={pageIndex <= 0 || loading}
          onClick={() => onPageChange(Math.max(0, pageIndex - 1))}
          className={cn(
            'inline-flex h-8 items-center gap-1 rounded-lg px-2.5 text-sm font-medium outline-none transition-[color,background-color,scale] duration-150 focus-visible:ring-2 focus-visible:ring-focus/40',
            pageIndex <= 0 || loading
              ? 'pointer-events-none text-faint'
              : 'text-fg-2 hover:bg-panel-2 hover:text-fg active:scale-[0.97]',
          )}
        >
          <ChevronLeft className="size-4" aria-hidden="true" />
          <span>{t('ui.pagination.previous')}</span>
        </button>

        <div className="flex items-center gap-1 px-0.5">
          {pages.map((token, idx) =>
            token === 'ellipsis' ? (
              <span
                key={`ellipsis-${idx}`}
                aria-hidden="true"
                className="inline-flex size-8 items-center justify-center text-muted"
              >
                <MoreHorizontal className="size-4" />
              </span>
            ) : (
              <button
                key={token}
                type="button"
                disabled={loading}
                aria-current={token - 1 === pageIndex ? 'page' : undefined}
                onClick={() => onPageChange(token - 1)}
                className={cn(
                  'inline-flex size-8 items-center justify-center rounded-lg text-sm font-medium tabular-nums outline-none transition-[background-color,color,scale,box-shadow] duration-150 focus-visible:ring-2 focus-visible:ring-focus/40',
                  token - 1 === pageIndex
                    ? 'bg-primary text-primary-fg shadow-xs'
                    : 'text-fg-2 hover:bg-panel-2 hover:text-fg active:scale-95',
                )}
              >
                {token}
              </button>
            ),
          )}
        </div>

        <button
          type="button"
          disabled={pageIndex >= safePageCount - 1 || loading}
          onClick={() => onPageChange(Math.min(safePageCount - 1, pageIndex + 1))}
          className={cn(
            'inline-flex h-8 items-center gap-1 rounded-lg px-2.5 text-sm font-medium outline-none transition-[color,background-color,scale] duration-150 focus-visible:ring-2 focus-visible:ring-focus/40',
            pageIndex >= safePageCount - 1 || loading
              ? 'pointer-events-none text-faint'
              : 'text-fg-2 hover:bg-panel-2 hover:text-fg active:scale-[0.97]',
          )}
        >
          <span>{t('ui.pagination.next')}</span>
          <ChevronRight className="size-4" aria-hidden="true" />
        </button>
      </nav>
    </div>
  );
}

import type { Column } from '@tanstack/react-table';

export type PaginationToken = number | 'ellipsis';

/**
 * Sinh dãy trang gọn có dấu `ellipsis` khi tổng số trang lớn (1-indexed).
 * Ví dụ: totalPages=4 → `[1, 2, 3, 4]`; totalPages=12, currentPage=5 → `[1, 'ellipsis', 4, 5, 6, 'ellipsis', 12]`.
 */
export function buildPaginationRange(currentPageIndex: number, totalPages: number): PaginationToken[] {
  if (totalPages <= 1) return [1];
  const current = Math.min(Math.max(1, currentPageIndex + 1), totalPages);
  if (totalPages <= 6) {
    return Array.from({ length: totalPages }, (_, i) => i + 1);
  }

  const pages: PaginationToken[] = [1];
  const left = Math.max(2, current - 1);
  const right = Math.min(totalPages - 1, current + 1);

  if (left > 2) pages.push('ellipsis');
  for (let p = left; p <= right; p += 1) {
    pages.push(p);
  }
  if (right < totalPages - 1) pages.push('ellipsis');
  pages.push(totalPages);
  return pages;
}

/** Rút nhãn dễ đọc cho mục bật/tắt trong menu Columns. */
export function getColumnLabel<T>(column: Column<T, unknown>): string {
  const metaLabel = column.columnDef.meta?.label;
  if (metaLabel) return metaLabel;
  if (typeof column.columnDef.header === 'string') return column.columnDef.header;
  return column.id
    .replace(/[_-]+/g, ' ')
    .replace(/([a-z])([A-Z])/g, '$1 $2')
    .replace(/^./, (c) => c.toUpperCase());
}

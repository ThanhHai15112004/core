import type React from 'react';
import type {
  ColumnDef,
  OnChangeFn,
  RowData,
  SortingState,
  VisibilityState,
} from '@tanstack/react-table';
import type { Tone } from '../../../theme/tone';

declare module '@tanstack/react-table' {
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  interface ColumnMeta<TData extends RowData, TValue> {
    align?: 'left' | 'right' | 'center';
    /** Độ rộng CSS (vd. '120px', '30%'). */
    width?: string;
    /** Cắt chữ 1 dòng (kèm title đầy đủ khi giá trị là chuỗi). */
    truncate?: boolean;
    /** Font mono + tabular-nums (số, id, thời gian). */
    mono?: boolean;
    className?: string;
    /** Nhãn dễ đọc dùng trong menu bật/tắt cột (Columns) khi header là ReactNode. */
    label?: string;
    /** Cho phép ẩn/hiện cột trong menu Columns (mặc định `true`). */
    hideable?: boolean;
  }
}

export type { ColumnDef, RowSelectionState, SortingState, VisibilityState } from '@tanstack/react-table';

export type DataTableDensity = 'compact' | 'comfortable';

export interface DataTablePaginationConfig {
  /** Trang hiện tại (0-indexed). */
  pageIndex: number;
  pageSize: number;
  /** Tổng số dòng phía server (bỏ trống sẽ lấy theo `data.length`). */
  totalCount?: number;
  onPageChange: (pageIndex: number) => void;
}

export interface DataTableProps<T> {
  data: T[];
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  columns: ColumnDef<T, any>[];
  getRowId: (row: T) => string;
  onRowClick?: (row: T) => void;
  /** Hàng đang mở (drawer) — tô nền. */
  activeRowId?: string | null;
  /** Viền trái theo tông của hàng (vd. hàng lỗi). */
  rowTone?: (row: T) => Tone | undefined;
  /** Class thêm cho hàng (vd. tô nhẹ dòng mới đến). */
  rowClassName?: (row: T) => string | undefined;
  initialSorting?: SortingState;
  /** Sort phía server: truyền state + handler, bảng không tự sort. */
  sorting?: SortingState;
  onSortingChange?: OnChangeFn<SortingState>;
  /** Lọc nhanh toàn bảng (phía client hoặc đồng bộ với ô search tích hợp). */
  globalFilter?: string;
  onGlobalFilterChange?: (value: string) => void;
  emptyMessage?: React.ReactNode;
  /** Chiều cao tối đa → cuộn trong bảng, header dính. */
  maxHeight?: number | string;
  /** Ảo hoá hàng (danh sách dài) — cần `maxHeight`. */
  virtual?: boolean;
  /** "Tải thêm" theo cursor. */
  loadMore?: { hasMore: boolean; loading?: boolean; onLoadMore: () => void };
  footer?: React.ReactNode;
  className?: string;

  /* ── Nâng cấp modern DataTable (opt-in, không ảnh hưởng bảng compact sẵn có) ── */

  /** Mật độ hiển thị: `'compact'` (mặc định, hợp monitoring) hoặc `'comfortable'` (thoáng, hợp CRM/Invoices). */
  density?: DataTableDensity;
  /** Đóng khung bo góc `rounded-xl border` cho bảng (tự bật khi có `title`, `searchable`, `columnToggle` hoặc phân trang). */
  framed?: boolean;
  /** Tiêu đề & mô tả đầu thẻ bảng (bọc trong card sạch như màn Invoices). */
  title?: React.ReactNode;
  subtitle?: React.ReactNode;
  /** Nút hành động chính góc phải đầu thẻ (vd. `+ New invoice`). */
  headerAction?: React.ReactNode;
  /** Bật ô tìm kiếm trực tiếp trên thanh công cụ. */
  searchable?: boolean;
  searchPlaceholder?: string;
  /** Bật nút dropdown `Columns` ẩn/hiện cột trực tiếp. */
  columnToggle?: boolean;
  initialColumnVisibility?: VisibilityState;
  /** Khu vực nút lọc/thao tác bổ sung trên thanh công cụ. */
  toolbar?: React.ReactNode;
  /** Bật cột checkbox chọn nhiều dòng (hỗ trợ chọn tất cả / indeterminate). */
  selectable?: boolean;
  selectedRowIds?: string[];
  onSelectedRowIdsChange?: (ids: string[]) => void;
  /** Thanh thao tác hàng loạt xuất hiện mượt khi có ít nhất 1 dòng được chọn. */
  selectionActions?: (selectedRows: T[], clearSelection: () => void) => React.ReactNode;
  /** Kích hoạt phân trang phía client (vd. `pageSize={7}`). */
  pageSize?: number;
  /** Phân trang điều khiển từ ngoài (server-side hoặc controlled). */
  pagination?: DataTablePaginationConfig;
  /** Hiệu ứng thanh quét loading phía trên đầu bảng khi đang tải trang / làm mới. */
  loading?: boolean;
}

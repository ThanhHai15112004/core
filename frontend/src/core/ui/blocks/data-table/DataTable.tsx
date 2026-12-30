import { useCallback, useMemo, useRef, useState } from 'react';
import {
  flexRender,
  getCoreRowModel,
  getFilteredRowModel,
  getPaginationRowModel,
  getSortedRowModel,
  useReactTable,
  type ColumnDef,
  type PaginationState,
  type RowSelectionState,
  type SortingState,
  type VisibilityState,
} from '@tanstack/react-table';
import { useVirtualizer } from '@tanstack/react-virtual';
import { ArrowDown, ArrowUp, ChevronsUpDown } from 'lucide-react';
import { cn } from '../../../lib/cn';
import { useLocale } from '../../../i18n/index';
import { TONE_CLASS } from '../../../theme/tone';
import { TABLE_OVERSCAN_ROWS, TABLE_ROW_HEIGHT_PX } from '../../../constants/ui.constants';
import { Button } from '../../primitives/button';
import { Checkbox, type CheckedState } from '../../primitives/checkbox';
import { PanelState } from '../PanelState';
import { DataTablePagination } from './DataTablePagination';
import { DataTableToolbar } from './DataTableToolbar';
import type { DataTableProps } from './types';

const ALIGN = { left: 'text-left', right: 'text-right', center: 'text-center' } as const;
const COMFORTABLE_ROW_HEIGHT_PX = 54;

/**
 * Bảng dữ liệu chuẩn toàn hệ thống (TanStack Table v8 + `@tanstack/react-virtual`):
 * - Hỗ trợ 2 mật độ: `compact` (mặc định cho màn giám sát dày đặc) và `comfortable` (thoáng theo chuẩn CRM/Invoices).
 * - Tích hợp sẵn tìm kiếm (`searchable`), menu bật/tắt cột (`columnToggle`), checkbox chọn dòng (`selectable` + bulk bar),
 *   phân trang client/server (`pageSize` / `pagination`), sort header, ảo hoá (`virtual`), và thanh loading sweep (`loading`).
 */
export function DataTable<T>({
  data,
  columns,
  getRowId,
  onRowClick,
  activeRowId,
  rowTone,
  rowClassName,
  initialSorting = [],
  sorting: controlledSorting,
  onSortingChange,
  globalFilter: controlledGlobalFilter,
  onGlobalFilterChange,
  emptyMessage,
  maxHeight,
  virtual,
  loadMore,
  footer,
  className,
  density = 'compact',
  framed,
  title,
  subtitle,
  headerAction,
  searchable = false,
  searchPlaceholder,
  columnToggle = false,
  initialColumnVisibility = {},
  toolbar,
  selectable = false,
  selectedRowIds,
  onSelectedRowIdsChange,
  selectionActions,
  pageSize,
  pagination: controlledPagination,
  loading = false,
}: DataTableProps<T>) {
  const { t } = useLocale();
  const [localSorting, setLocalSorting] = useState<SortingState>(initialSorting);
  const [localFilter, setLocalFilter] = useState('');
  const [columnVisibility, setColumnVisibility] = useState<VisibilityState>(initialColumnVisibility);
  const [localSelection, setLocalSelection] = useState<RowSelectionState>({});
  const [localPageIndex, setLocalPageIndex] = useState(0);

  const manualSort = controlledSorting !== undefined;
  const globalFilterValue = controlledGlobalFilter !== undefined ? controlledGlobalFilter : localFilter;

  const isClientPaginated = controlledPagination === undefined && pageSize !== undefined && pageSize > 0;
  const isServerPaginated = controlledPagination !== undefined;
  const isPaginated = isClientPaginated || isServerPaginated;

  const effectivePageSize = controlledPagination?.pageSize ?? pageSize ?? Math.max(data.length, 10);
  const effectivePageIndex = controlledPagination?.pageIndex ?? localPageIndex;

  const rowSelectionState = useMemo<RowSelectionState>(() => {
    if (selectedRowIds === undefined) return localSelection;
    const next: RowSelectionState = {};
    for (const id of selectedRowIds) next[id] = true;
    return next;
  }, [selectedRowIds, localSelection]);

  const handleRowSelectionChange = useCallback(
    (updater: RowSelectionState | ((prev: RowSelectionState) => RowSelectionState)) => {
      const next = typeof updater === 'function' ? updater(rowSelectionState) : updater;
      if (selectedRowIds === undefined) setLocalSelection(next);
      if (onSelectedRowIdsChange) {
        onSelectedRowIdsChange(Object.keys(next).filter((k) => next[k]));
      }
    },
    [rowSelectionState, selectedRowIds, onSelectedRowIdsChange],
  );

  const handleSearchChange = useCallback(
    (value: string) => {
      if (controlledGlobalFilter === undefined) setLocalFilter(value);
      onGlobalFilterChange?.(value);
      if (isClientPaginated) setLocalPageIndex(0);
    },
    [controlledGlobalFilter, onGlobalFilterChange, isClientPaginated],
  );

  const handlePageChange = useCallback(
    (nextIndex: number) => {
      if (controlledPagination) {
        controlledPagination.onPageChange(nextIndex);
      } else {
        setLocalPageIndex(nextIndex);
      }
    },
    [controlledPagination],
  );

  const selectAllLabel = t('ui.table.selectAll');
  const selectRowLabel = t('ui.table.selectRow');

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const tableColumns = useMemo<ColumnDef<T, any>[]>(() => {
    if (!selectable) return columns;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const selectionCol: ColumnDef<T, any> = {
      id: '__select__',
      enableSorting: false,
      enableHiding: false,
      meta: { width: '44px', align: 'center', hideable: false },
      header: ({ table: tbl }) => {
        const allSelected = tbl.getIsAllPageRowsSelected();
        const someSelected = tbl.getIsSomePageRowsSelected();
        const checked: CheckedState = allSelected ? true : someSelected ? 'indeterminate' : false;
        return (
          <div className="flex items-center justify-center" onClick={(e) => e.stopPropagation()}>
            <Checkbox
              aria-label={selectAllLabel}
              checked={checked}
              onCheckedChange={(val) => tbl.toggleAllPageRowsSelected(Boolean(val))}
            />
          </div>
        );
      },
      cell: ({ row }) => (
        <div className="flex items-center justify-center" onClick={(e) => e.stopPropagation()}>
          <Checkbox
            aria-label={selectRowLabel}
            checked={row.getIsSelected()}
            disabled={!row.getCanSelect()}
            onCheckedChange={(val) => row.toggleSelected(Boolean(val))}
          />
        </div>
      ),
    };
    return [selectionCol, ...columns];
  }, [selectable, columns, selectAllLabel, selectRowLabel]);

  const paginationState = useMemo<PaginationState>(
    () => ({ pageIndex: effectivePageIndex, pageSize: effectivePageSize }),
    [effectivePageIndex, effectivePageSize],
  );

  const serverPageCount =
    controlledPagination !== undefined
      ? Math.max(1, Math.ceil((controlledPagination.totalCount ?? data.length) / Math.max(1, controlledPagination.pageSize)))
      : undefined;

  const table = useReactTable({
    data,
    columns: tableColumns,
    getRowId,
    state: {
      sorting: manualSort ? controlledSorting : localSorting,
      globalFilter: globalFilterValue,
      columnVisibility,
      rowSelection: rowSelectionState,
      ...(isPaginated ? { pagination: paginationState } : {}),
    },
    onSortingChange: manualSort ? onSortingChange : setLocalSorting,
    onColumnVisibilityChange: setColumnVisibility,
    onRowSelectionChange: handleRowSelectionChange,
    ...(isClientPaginated
      ? {
          onPaginationChange: (updater) => {
            const next = typeof updater === 'function' ? updater(paginationState) : updater;
            setLocalPageIndex(next.pageIndex);
          },
        }
      : {}),
    manualSorting: manualSort,
    manualPagination: isServerPaginated,
    pageCount: serverPageCount,
    enableRowSelection: selectable,
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: getSortedRowModel(),
    getFilteredRowModel: getFilteredRowModel(),
    ...(isClientPaginated ? { getPaginationRowModel: getPaginationRowModel() } : {}),
    enableSortingRemoval: false,
  });

  const rows = table.getRowModel().rows;
  const filteredTotal = table.getFilteredRowModel().rows.length;
  const totalItems = controlledPagination?.totalCount ?? filteredTotal;
  const pageCount = isServerPaginated
    ? (serverPageCount ?? 1)
    : isClientPaginated
      ? Math.max(1, table.getPageCount())
      : 1;
  const safePageIndex = Math.min(effectivePageIndex, Math.max(0, pageCount - 1));

  const selectedRows = useMemo(
    () => (selectable ? table.getSelectedRowModel().rows.map((r) => r.original) : []),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [selectable, rowSelectionState, data],
  );

  const hasHiddenColumns = useMemo(
    () => Object.values(columnVisibility).some((v) => v === false),
    [columnVisibility],
  );

  const isComfortable = density === 'comfortable';
  const hasCardShell = Boolean(title || subtitle || headerAction);
  const useFrame =
    framed ?? Boolean(hasCardShell || searchable || columnToggle || selectable || isPaginated);
  const rowHeight = isComfortable ? COMFORTABLE_ROW_HEIGHT_PX : TABLE_ROW_HEIGHT_PX;

  const scrollRef = useRef<HTMLDivElement>(null);
  const virtualizer = useVirtualizer({
    count: rows.length,
    getScrollElement: () => scrollRef.current,
    estimateSize: () => rowHeight,
    overscan: TABLE_OVERSCAN_ROWS,
    enabled: Boolean(virtual),
  });
  const virtualRows = virtual ? virtualizer.getVirtualItems() : null;
  const padTop = virtualRows && virtualRows.length ? virtualRows[0].start : 0;
  const padBottom =
    virtualRows && virtualRows.length
      ? virtualizer.getTotalSize() - virtualRows[virtualRows.length - 1].end
      : 0;
  const visible = useMemo(
    () =>
      virtualRows
        ? virtualRows.map((v) => ({ row: rows[v.index], index: v.index }))
        : rows.map((row, index) => ({ row, index })),
    [virtualRows, rows],
  );
  const colCount = table.getVisibleLeafColumns().length;

  return (
    <div
      data-slot="data-table"
      data-density={density}
      className={cn(
        'min-w-0',
        hasCardShell && 'space-y-4 rounded-2xl border border-border bg-panel p-5 shadow-xs sm:p-6',
        !hasCardShell && (searchable || columnToggle || toolbar || selectedRows.length > 0) && 'space-y-3',
        className,
      )}
    >
      <DataTableToolbar
        table={table}
        title={title}
        subtitle={subtitle}
        headerAction={headerAction}
        searchable={searchable}
        searchPlaceholder={searchPlaceholder}
        searchValue={globalFilterValue}
        onSearchChange={handleSearchChange}
        columnToggle={columnToggle}
        toolbar={toolbar}
        selectedRows={selectedRows}
        onClearSelection={() => handleRowSelectionChange({})}
        selectionActions={selectionActions}
        hasHiddenColumns={hasHiddenColumns}
        onResetColumns={() => setColumnVisibility(initialColumnVisibility)}
      />

      <div
        className={cn(
          'relative min-w-0',
          useFrame && 'overflow-hidden rounded-xl border border-border bg-panel',
        )}
      >
        {loading && (
          <span
            aria-hidden="true"
            data-slot="data-table-loading-bar"
            className="pointer-events-none absolute inset-x-0 top-0 z-20 h-0.5 overflow-hidden bg-panel-2"
          >
            <span className="block h-full w-1/2 rounded-full bg-primary animate-progress-indeterminate" />
          </span>
        )}

        <div
          ref={scrollRef}
          className="overflow-auto"
          style={maxHeight !== undefined ? { maxHeight } : undefined}
        >
          <table className="w-full border-collapse text-sm">
            <thead className={cn(maxHeight !== undefined && 'sticky top-0 z-10')}>
              {table.getHeaderGroups().map((hg) => (
                <tr key={hg.id}>
                  {hg.headers.map((header) => {
                    const meta = header.column.columnDef.meta;
                    const canSort = header.column.getCanSort();
                    const sorted = header.column.getIsSorted();
                    const label = header.isPlaceholder
                      ? null
                      : flexRender(header.column.columnDef.header, header.getContext());
                    return (
                      <th
                        key={header.id}
                        scope="col"
                        aria-sort={sorted === 'asc' ? 'ascending' : sorted === 'desc' ? 'descending' : undefined}
                        style={meta?.width ? { width: meta.width } : undefined}
                        className={cn(
                          'whitespace-nowrap border-b border-border text-xs font-medium text-muted',
                          isComfortable ? 'h-11 bg-panel px-4' : 'h-8 bg-panel-2 px-3',
                          ALIGN[meta?.align ?? 'left'],
                        )}
                      >
                        {canSort ? (
                          <button
                            type="button"
                            onClick={header.column.getToggleSortingHandler()}
                            className={cn(
                              'group/sort inline-flex items-center gap-1.5 transition-colors hover:text-fg',
                              meta?.align === 'right' && 'flex-row-reverse',
                            )}
                            title={sorted === 'asc' ? t('ui.table.sortDesc') : t('ui.table.sortAsc')}
                          >
                            <span>{label}</span>
                            {sorted === 'asc' ? (
                              <ArrowUp className="size-3.5 text-fg" />
                            ) : sorted === 'desc' ? (
                              <ArrowDown className="size-3.5 text-fg" />
                            ) : (
                              <ChevronsUpDown className="size-3.5 opacity-45 transition-opacity group-hover/sort:opacity-85" />
                            )}
                          </button>
                        ) : (
                          label
                        )}
                      </th>
                    );
                  })}
                </tr>
              ))}
            </thead>
            <tbody className={cn('transition-opacity duration-150', loading && 'opacity-60')}>
              {padTop > 0 && (
                <tr aria-hidden="true">
                  <td colSpan={colCount} style={{ height: padTop }} />
                </tr>
              )}
              {visible.map(({ row, index }) => {
                const tone = rowTone?.(row.original);
                const active = activeRowId !== undefined && activeRowId === row.id;
                const selected = selectable && row.getIsSelected();
                return (
                  <tr
                    key={row.id}
                    ref={virtual ? virtualizer.measureElement : undefined}
                    data-index={index}
                    data-selected={selected ? 'true' : undefined}
                    onClick={onRowClick ? () => onRowClick(row.original) : undefined}
                    className={cn(
                      'border-b border-border/80 transition-colors duration-150 last:border-b-0',
                      onRowClick && 'cursor-pointer hover:bg-panel-2/60',
                      !onRowClick && isComfortable && 'hover:bg-panel-2/45',
                      selected && 'bg-panel-2/70 hover:bg-panel-2/90',
                      active && 'bg-primary-subtle hover:bg-primary-subtle',
                      rowClassName?.(row.original),
                    )}
                    style={{ height: rowHeight }}
                  >
                    {row.getVisibleCells().map((cell, ci) => {
                      const meta = cell.column.columnDef.meta;
                      const raw = cell.getValue();
                      return (
                        <td
                          key={cell.id}
                          title={meta?.truncate && typeof raw === 'string' ? raw : undefined}
                          className={cn(
                            'align-middle text-fg-2',
                            isComfortable ? 'px-4 py-3' : 'px-3 py-1.5',
                            ALIGN[meta?.align ?? 'left'],
                            meta?.mono && 'font-mono text-xs tabular-nums',
                            meta?.truncate && 'max-w-0 truncate',
                            ci === 0 && tone && tone !== 'unknown' && cn('border-l-2', TONE_CLASS[tone].border),
                            meta?.className,
                          )}
                        >
                          {flexRender(cell.column.columnDef.cell, cell.getContext())}
                        </td>
                      );
                    })}
                  </tr>
                );
              })}
              {padBottom > 0 && (
                <tr aria-hidden="true">
                  <td colSpan={colCount} style={{ height: padBottom }} />
                </tr>
              )}
            </tbody>
          </table>
          {rows.length === 0 && (
            <PanelState
              status="empty"
              compact
              message={data.length > 0 ? t('ui.table.noMatch') : emptyMessage}
            />
          )}
        </div>

        {(loadMore?.hasMore || footer) && (
          <div className="flex items-center justify-between gap-2 border-t border-border px-3 py-2 text-xs text-muted">
            <div>{footer}</div>
            {loadMore?.hasMore && (
              <Button size="xs" variant="secondary" onClick={loadMore.onLoadMore} disabled={loadMore.loading}>
                {t('ui.action.loadMore')}
              </Button>
            )}
          </div>
        )}
      </div>

      {isPaginated && (
        <DataTablePagination
          pageIndex={safePageIndex}
          pageSize={effectivePageSize}
          totalItems={totalItems}
          pageCount={pageCount}
          loading={loading}
          onPageChange={handlePageChange}
        />
      )}
    </div>
  );
}

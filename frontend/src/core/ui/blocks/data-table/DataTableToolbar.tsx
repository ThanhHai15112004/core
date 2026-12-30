import type React from 'react';
import type { Table as TanStackTable } from '@tanstack/react-table';
import { Columns3, RotateCcw, Search, X } from 'lucide-react';
import { cn } from '../../../lib/cn';
import { useLocale } from '../../../i18n/index';
import { Badge } from '../../primitives/badge';
import { Button } from '../../primitives/button';
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '../../primitives/dropdown-menu';
import { Input } from '../../primitives/input';
import { getColumnLabel } from './helpers';

export interface DataTableToolbarProps<T> {
  table: TanStackTable<T>;
  title?: React.ReactNode;
  subtitle?: React.ReactNode;
  headerAction?: React.ReactNode;
  searchable?: boolean;
  searchPlaceholder?: string;
  searchValue: string;
  onSearchChange: (value: string) => void;
  columnToggle?: boolean;
  toolbar?: React.ReactNode;
  selectedRows: T[];
  onClearSelection: () => void;
  selectionActions?: (selectedRows: T[], clearSelection: () => void) => React.ReactNode;
  hasHiddenColumns: boolean;
  onResetColumns: () => void;
}

/** Thanh tiêu đề, ô tìm kiếm, menu bật/tắt cột `Columns` và thanh hành động hàng loạt cho DataTable. */
export function DataTableToolbar<T>({
  table,
  title,
  subtitle,
  headerAction,
  searchable,
  searchPlaceholder,
  searchValue,
  onSearchChange,
  columnToggle,
  toolbar,
  selectedRows,
  onClearSelection,
  selectionActions,
  hasHiddenColumns,
  onResetColumns,
}: DataTableToolbarProps<T>) {
  const { t } = useLocale();
  const hasHeader = Boolean(title || subtitle || headerAction);
  const hasToolbarRow = Boolean(searchable || columnToggle || toolbar);
  const hideableColumns = table
    .getAllLeafColumns()
    .filter((col) => col.id !== '__select__' && col.getCanHide() && col.columnDef.meta?.hideable !== false);

  if (!hasHeader && !hasToolbarRow && selectedRows.length === 0) return null;

  return (
    <div data-slot="data-table-chrome" className="space-y-4">
      {hasHeader && (
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0 space-y-0.5">
            {title && <h3 className="text-lg font-semibold tracking-tight text-fg">{title}</h3>}
            {subtitle && <p className="text-sm text-muted">{subtitle}</p>}
          </div>
          {headerAction && <div className="flex shrink-0 items-center gap-2">{headerAction}</div>}
        </div>
      )}

      {hasToolbarRow && (
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2">
            {searchable && (
              <div className="relative w-full sm:max-w-72">
                <Search
                  className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted"
                  aria-hidden="true"
                />
                <Input
                  value={searchValue}
                  onChange={(e) => onSearchChange(e.target.value)}
                  placeholder={searchPlaceholder ?? t('ui.table.searchPlaceholder')}
                  aria-label={searchPlaceholder ?? t('ui.table.searchPlaceholder')}
                  className="h-9 rounded-xl border-border-strong/90 bg-panel pl-9 pr-8 text-sm shadow-2xs transition-[border-color,box-shadow] focus-visible:border-fg/40"
                />
                {searchValue && (
                  <button
                    type="button"
                    aria-label={t('ui.action.clear')}
                    onClick={() => onSearchChange('')}
                    className="absolute right-2 top-1/2 inline-flex size-5 -translate-y-1/2 items-center justify-center rounded-md text-muted transition-colors hover:bg-panel-2 hover:text-fg"
                  >
                    <X className="size-3.5" />
                  </button>
                )}
              </div>
            )}
            {toolbar}
          </div>

          {columnToggle && hideableColumns.length > 0 && (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button
                  variant="outline"
                  size="sm"
                  data-slot="data-table-columns-trigger"
                  className="h-9 gap-2 rounded-xl border-border-strong/90 bg-panel px-3 text-sm font-medium shadow-2xs hover:bg-panel-2"
                >
                  <Columns3 className="size-4 text-fg-2" />
                  <span>{t('ui.table.columns')}</span>
                  {hasHiddenColumns && (
                    <Badge variant="secondary" size="xs" className="ml-0.5 rounded-full font-mono">
                      {hideableColumns.filter((c) => c.getIsVisible()).length}
                    </Badge>
                  )}
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="min-w-48">
                <DropdownMenuLabel>{t('ui.table.toggleColumns')}</DropdownMenuLabel>
                <DropdownMenuSeparator />
                {hideableColumns.map((col) => (
                  <DropdownMenuCheckboxItem
                    key={col.id}
                    checked={col.getIsVisible()}
                    onCheckedChange={(checked) => col.toggleVisibility(Boolean(checked))}
                    onSelect={(e) => e.preventDefault()}
                  >
                    {getColumnLabel(col)}
                  </DropdownMenuCheckboxItem>
                ))}
                {hasHiddenColumns && (
                  <>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem onSelect={onResetColumns}>
                      <RotateCcw className="size-3.5" />
                      {t('ui.table.resetColumns')}
                    </DropdownMenuItem>
                  </>
                )}
              </DropdownMenuContent>
            </DropdownMenu>
          )}
        </div>
      )}

      {selectedRows.length > 0 && (
        <div
          data-slot="data-table-selection-bar"
          className={cn(
            'flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border-strong bg-panel-2/80 px-3.5 py-2 text-xs animate-enter-up',
          )}
        >
          <div className="flex items-center gap-2">
            <Badge variant="default" size="sm" className="rounded-md font-mono tabular-nums">
              {t('ui.table.selectedCount', { count: selectedRows.length })}
            </Badge>
            <Button size="xs" variant="ghost" onClick={onClearSelection}>
              {t('ui.action.clear')}
            </Button>
          </div>
          {selectionActions && (
            <div className="flex flex-wrap items-center gap-1.5">
              {selectionActions(selectedRows, onClearSelection)}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

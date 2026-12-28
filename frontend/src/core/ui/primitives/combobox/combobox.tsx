import { useContext, useMemo, useState } from 'react';
import { Check, ChevronsUpDown, X } from 'lucide-react';
import { cn } from '../../../lib/cn';
import { LocaleContext } from '../../../i18n/locale-context';
import { Button } from '../button';
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from '../command';
import { Popover, PopoverContent, PopoverTrigger } from '../popover';
import { Spinner } from '../spinner';
import { groupComboboxOptions, type ComboboxOption } from './helpers';

export interface ComboboxProps {
  id?: string;
  options: readonly ComboboxOption[];
  value?: string;
  onValueChange?: (value: string) => void;
  placeholder?: string;
  searchPlaceholder?: string;
  emptyText?: string;
  clearable?: boolean;
  loading?: boolean;
  disabled?: boolean;
  className?: string;
  contentClassName?: string;
}

/**
 * Combobox chọn 1 mục có tìm kiếm trực tiếp theo tên, mô tả (email/phụ đề) và từ khoá:
 * - Trigger bo góc `rounded-xl` sạch sẽ, danh sách 2 dòng thoáng có dấu tích bung bên phải.
 * - Hỗ trợ gom nhóm (`group`), phần tử đầu dòng (`leading`), `clearable` và trạng thái `loading`.
 */
export function Combobox({
  id,
  options,
  value,
  onValueChange,
  placeholder,
  searchPlaceholder,
  emptyText,
  clearable = false,
  loading = false,
  disabled = false,
  className,
  contentClassName,
}: ComboboxProps) {
  const localeCtx = useContext(LocaleContext);
  const [open, setOpen] = useState(false);

  const selected = useMemo(() => options.find((o) => o.value === value), [options, value]);
  const grouped = useMemo(() => groupComboboxOptions(options), [options]);

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          id={id}
          data-slot="combobox-trigger"
          variant="outline"
          role="combobox"
          aria-expanded={open}
          disabled={disabled}
          className={cn(
            'h-10 w-full justify-between rounded-xl border-border-strong bg-panel px-3.5 text-sm font-normal shadow-xs transition-[border-color,background-color,box-shadow] hover:border-fg/35 hover:bg-panel',
            open && 'border-fg/40 ring-2 ring-focus/20',
            !selected && 'text-faint',
            className,
          )}
        >
          <span className="flex min-w-0 items-center gap-2.5 truncate">
            {selected?.leading && <span className="shrink-0">{selected.leading}</span>}
            <span className="truncate">
              {selected?.label ?? placeholder ?? localeCtx?.t('ui.combobox.placeholder')}
            </span>
          </span>
          <span className="flex shrink-0 items-center gap-1">
            {loading && <Spinner size="sm" className="text-muted" />}
            {clearable && value && !disabled && (
              <span
                role="button"
                tabIndex={-1}
                aria-label={localeCtx?.t('ui.action.clear')}
                onClick={(e) => {
                  e.stopPropagation();
                  onValueChange?.('');
                }}
                className="rounded-md p-0.5 text-muted transition-colors hover:bg-panel-2 hover:text-fg"
              >
                <X className="size-3.5" />
              </span>
            )}
            <ChevronsUpDown className="size-4 text-muted" />
          </span>
        </Button>
      </PopoverTrigger>
      <PopoverContent
        align="start"
        sideOffset={6}
        className={cn(
          'w-[var(--radix-popover-trigger-width)] overflow-hidden rounded-2xl border-border bg-panel p-0 shadow-lg',
          contentClassName,
        )}
      >
        <Command className="rounded-none bg-transparent">
          <CommandInput
            placeholder={searchPlaceholder ?? localeCtx?.t('ui.combobox.searchPlaceholder')}
            className="h-11 text-sm"
          />
          <CommandList className="max-h-72 p-1.5">
            <CommandEmpty>{emptyText ?? localeCtx?.t('ui.combobox.empty')}</CommandEmpty>
            {grouped.map((g, gIdx) => (
              <CommandGroup key={g.heading ?? gIdx} heading={g.heading} className="p-0">
                {g.items.map((opt) => {
                  const isSelected = opt.value === value;
                  return (
                    <CommandItem
                      key={opt.value}
                      value={`${opt.label} ${opt.description ?? ''} ${opt.value} ${(opt.keywords ?? []).join(' ')}`}
                      disabled={opt.disabled}
                      onSelect={() => {
                        onValueChange?.(isSelected && clearable ? '' : opt.value);
                        setOpen(false);
                      }}
                      className="gap-3 rounded-xl px-3 py-2.5"
                    >
                      {opt.leading && <span className="shrink-0">{opt.leading}</span>}
                      <div className="min-w-0 flex-1">
                        <div className="truncate text-sm font-medium leading-snug text-fg">{opt.label}</div>
                        {opt.description && (
                          <div className="mt-0.5 truncate text-xs leading-snug text-muted">{opt.description}</div>
                        )}
                      </div>
                      <Check
                        className={cn(
                          'size-4 shrink-0 text-fg transition-opacity duration-150',
                          isSelected ? 'opacity-100 animate-icon-pop' : 'opacity-0',
                        )}
                        strokeWidth={2}
                      />
                    </CommandItem>
                  );
                })}
              </CommandGroup>
            ))}
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
}

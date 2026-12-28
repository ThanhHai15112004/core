import { useContext, useMemo, useState } from 'react';
import { Check, ChevronsUpDown, X } from 'lucide-react';
import { cn } from '../../../lib/cn';
import { LocaleContext } from '../../../i18n/locale-context';
import { Badge } from '../badge';
import { Button } from '../button';
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from '../command';
import { Popover, PopoverContent, PopoverTrigger } from '../popover';
import { groupComboboxOptions, type ComboboxOption } from './helpers';

export interface MultiComboboxProps {
  id?: string;
  options: readonly ComboboxOption[];
  values: string[];
  onValuesChange?: (values: string[]) => void;
  placeholder?: string;
  searchPlaceholder?: string;
  emptyText?: string;
  maxVisibleBadges?: number;
  clearable?: boolean;
  disabled?: boolean;
  className?: string;
}

/** Combobox chọn nhiều mục kèm badge gỡ trực tiếp trên trigger và dấu tích bên phải. */
export function MultiCombobox({
  id,
  options,
  values,
  onValuesChange,
  placeholder,
  searchPlaceholder,
  emptyText,
  maxVisibleBadges = 3,
  clearable = true,
  disabled = false,
  className,
}: MultiComboboxProps) {
  const localeCtx = useContext(LocaleContext);
  const [open, setOpen] = useState(false);

  const selectedSet = useMemo(() => new Set(values), [values]);
  const selectedOptions = useMemo(() => options.filter((o) => selectedSet.has(o.value)), [options, selectedSet]);
  const grouped = useMemo(() => groupComboboxOptions(options), [options]);

  const toggle = (val: string) => {
    if (selectedSet.has(val)) {
      onValuesChange?.(values.filter((v) => v !== val));
    } else {
      onValuesChange?.([...values, val]);
    }
  };

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          id={id}
          data-slot="multi-combobox-trigger"
          variant="outline"
          role="combobox"
          aria-expanded={open}
          disabled={disabled}
          className={cn(
            'min-h-10 h-auto w-full justify-between rounded-xl border-border-strong bg-panel px-3 py-1.5 font-normal shadow-xs transition-[border-color,background-color,box-shadow] hover:border-fg/35 hover:bg-panel',
            open && 'border-fg/40 ring-2 ring-focus/20',
            className,
          )}
        >
          <span className="flex min-w-0 flex-1 flex-wrap items-center gap-1.5">
            {selectedOptions.length === 0 ? (
              <span className="truncate text-sm text-faint">
                {placeholder ?? localeCtx?.t('ui.combobox.placeholder')}
              </span>
            ) : (
              <>
                {selectedOptions.slice(0, maxVisibleBadges).map((opt) => (
                  <Badge key={opt.value} variant="secondary" size="sm" className="gap-1 rounded-lg pr-1">
                    <span className="max-w-28 truncate">{opt.label}</span>
                    {!disabled && (
                      <span
                        role="button"
                        tabIndex={-1}
                        aria-label={localeCtx?.t('ui.action.clear')}
                        onClick={(e) => {
                          e.stopPropagation();
                          toggle(opt.value);
                        }}
                        className="rounded p-0.5 text-muted transition-colors hover:bg-panel-3 hover:text-fg"
                      >
                        <X className="size-3" />
                      </span>
                    )}
                  </Badge>
                ))}
                {selectedOptions.length > maxVisibleBadges && (
                  <Badge variant="outline" size="xs" className="font-mono tabular-nums">
                    {`+${selectedOptions.length - maxVisibleBadges}`}
                  </Badge>
                )}
              </>
            )}
          </span>
          <span className="ml-2 flex shrink-0 items-center gap-1">
            {clearable && values.length > 0 && !disabled && (
              <span
                role="button"
                tabIndex={-1}
                aria-label={localeCtx?.t('ui.action.clear')}
                onClick={(e) => {
                  e.stopPropagation();
                  onValuesChange?.([]);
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
        className="w-[var(--radix-popover-trigger-width)] overflow-hidden rounded-2xl border-border bg-panel p-0 shadow-lg"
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
                  const isSelected = selectedSet.has(opt.value);
                  return (
                    <CommandItem
                      key={opt.value}
                      value={`${opt.label} ${opt.description ?? ''} ${opt.value} ${(opt.keywords ?? []).join(' ')}`}
                      disabled={opt.disabled}
                      onSelect={() => toggle(opt.value)}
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

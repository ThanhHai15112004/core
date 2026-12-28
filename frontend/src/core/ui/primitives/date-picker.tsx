import { useMemo, useState } from 'react';
import { Calendar as CalendarIcon, X } from 'lucide-react';
import { cn } from '../../lib/cn';
import { useLocale } from '../../i18n/index';
import { Button } from './button';
import { Calendar, type DateRange } from './calendar';
import { Popover, PopoverContent, PopoverTrigger } from './popover';

function formatDateValue(date: Date, locale: string): string {
  return new Intl.DateTimeFormat(locale === 'vi' ? 'vi-VN' : 'en-US', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  }).format(date);
}

export interface DatePickerProps {
  value?: Date;
  onChange?: (date: Date | undefined) => void;
  placeholder?: string;
  clearable?: boolean;
  disabled?: boolean;
  className?: string;
}

export function DatePicker({
  value,
  onChange,
  placeholder,
  clearable = true,
  disabled = false,
  className,
}: DatePickerProps) {
  const { t, locale } = useLocale();
  const [open, setOpen] = useState(false);

  const label = useMemo(
    () => (value ? formatDateValue(value, locale) : (placeholder ?? t('ui.datePicker.placeholder'))),
    [value, locale, placeholder, t],
  );

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          data-slot="date-picker-trigger"
          variant="outline"
          disabled={disabled}
          className={cn(
            'h-9 w-full justify-between bg-panel-2 px-3 font-normal tabular-nums hover:bg-panel-3',
            !value && 'text-faint',
            className,
          )}
        >
          <span className="inline-flex min-w-0 items-center gap-2">
            <CalendarIcon className="size-4 shrink-0 text-muted" />
            <span className="truncate">{label}</span>
          </span>
          {clearable && value && !disabled && (
            <span
              role="button"
              tabIndex={-1}
              aria-label={t('ui.datePicker.clear')}
              onClick={(e) => {
                e.stopPropagation();
                onChange?.(undefined);
              }}
              className="rounded p-0.5 text-muted hover:bg-panel-3 hover:text-fg"
            >
              <X className="size-3.5" />
            </span>
          )}
        </Button>
      </PopoverTrigger>
      <PopoverContent align="start" className="w-auto p-0">
        <Calendar
          mode="single"
          selected={value}
          onSelect={(next) => {
            onChange?.(next);
            if (next) setOpen(false);
          }}
        />
      </PopoverContent>
    </Popover>
  );
}

export interface DateRangePickerProps {
  value?: DateRange;
  onChange?: (range: DateRange | undefined) => void;
  placeholder?: string;
  numberOfMonths?: number;
  clearable?: boolean;
  disabled?: boolean;
  className?: string;
}

export function DateRangePicker({
  value,
  onChange,
  placeholder,
  numberOfMonths = 2,
  clearable = true,
  disabled = false,
  className,
}: DateRangePickerProps) {
  const { t, locale } = useLocale();
  const [open, setOpen] = useState(false);

  const label = useMemo(() => {
    if (value?.from && value.to) {
      return `${formatDateValue(value.from, locale)} – ${formatDateValue(value.to, locale)}`;
    }
    if (value?.from) {
      return formatDateValue(value.from, locale);
    }
    return placeholder ?? t('ui.datePicker.rangePlaceholder');
  }, [value, locale, placeholder, t]);

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          data-slot="date-range-picker-trigger"
          variant="outline"
          disabled={disabled}
          className={cn(
            'h-9 w-full justify-between bg-panel-2 px-3 font-normal tabular-nums hover:bg-panel-3',
            !value?.from && 'text-faint',
            className,
          )}
        >
          <span className="inline-flex min-w-0 items-center gap-2">
            <CalendarIcon className="size-4 shrink-0 text-muted" />
            <span className="truncate">{label}</span>
          </span>
          {clearable && value?.from && !disabled && (
            <span
              role="button"
              tabIndex={-1}
              aria-label={t('ui.datePicker.clear')}
              onClick={(e) => {
                e.stopPropagation();
                onChange?.(undefined);
              }}
              className="rounded p-0.5 text-muted hover:bg-panel-3 hover:text-fg"
            >
              <X className="size-3.5" />
            </span>
          )}
        </Button>
      </PopoverTrigger>
      <PopoverContent align="start" className="w-auto p-0">
        <Calendar
          mode="range"
          numberOfMonths={numberOfMonths}
          selected={value}
          onSelect={(next) => {
            onChange?.(next);
            if (next?.from && next.to) setOpen(false);
          }}
        />
      </PopoverContent>
    </Popover>
  );
}

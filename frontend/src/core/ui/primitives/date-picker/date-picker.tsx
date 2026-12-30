import { useEffect, useMemo, useRef, useState } from 'react';
import { Check, X } from 'lucide-react';
import { cn } from '../../../lib/cn';
import { useLocale } from '../../../i18n/index';
import { Button } from '../button';
import { Calendar } from '../calendar';
import { Popover, PopoverContent, PopoverTrigger } from '../popover';
import { Spinner } from '../spinner';
import { CalendarDayIcon } from './calendar-day-icon';
import { formatDateTrigger, type DatePickerFormatStyle, type DatePickerVariant } from './helpers';

export interface DatePickerProps {
  value?: Date;
  onChange?: (date: Date | undefined) => void;
  /** Xử lý bất đồng bộ khi chọn ngày (hiện Spinner → dấu tích xanh trên nút kích hoạt). */
  onAsyncChange?: (date: Date | undefined) => void | Promise<void>;
  placeholder?: string;
  /** Kiểu nút kích hoạt: `'pill'` (nổi bo tròn viên thuốc) hoặc `'field'` (ô form đầy đủ chiều rộng). */
  variant?: DatePickerVariant;
  /** Kiểu lịch bên trong Popover: `'floating'` (tiêu đề trái, nút tròn nhấn) hoặc `'default'` (`Month | Year` từ #12 Calendar). */
  calendarVariant?: 'floating' | 'default';
  /** Kiểu định dạng ngày hiển thị (`'long'` = `Tue, Dec 29, 2026`, `'short'` = `29/12/2026`). */
  formatStyle?: DatePickerFormatStyle;
  /** Vô hiệu hoá các ngày trước hôm nay. */
  disablePast?: boolean;
  /** Hiển thị nút nhảy nhanh về hôm nay ở chân popover. */
  showTodayAction?: boolean;
  clearable?: boolean;
  loading?: boolean;
  disabled?: boolean;
  className?: string;
}

/**
 * DatePicker kết hợp trực tiếp với `#12 Calendar`:
 * - Nút viên thuốc nổi (`variant="pill"`) kèm biểu tượng lịch hiển thị số ngày sống (`29` → `23`).
 * - Hỗ trợ chuyển mượt giữa `calendarVariant="floating"` và `calendarVariant="default"` (`Month | Year`).
 * - Tích hợp phản hồi bất đồng bộ (`onAsyncChange` → Spinner → dấu tích xanh).
 */
export function DatePicker({
  value,
  onChange,
  onAsyncChange,
  placeholder,
  variant = 'pill',
  calendarVariant = 'floating',
  formatStyle = 'long',
  disablePast = false,
  showTodayAction = false,
  clearable = true,
  loading = false,
  disabled = false,
  className,
}: DatePickerProps) {
  const { t, locale } = useLocale();
  const [open, setOpen] = useState(false);
  const [phase, setPhase] = useState<'idle' | 'loading' | 'done'>('idle');
  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    };
  }, []);

  const todayStart = useMemo(() => {
    const now = new Date();
    return new Date(now.getFullYear(), now.getMonth(), now.getDate());
  }, []);

  const label = useMemo(
    () => (value ? formatDateTrigger(value, locale, formatStyle) : (placeholder ?? t('ui.datePicker.placeholder'))),
    [value, locale, formatStyle, placeholder, t],
  );

  const commitDate = (next: Date | undefined, closeAfter: boolean) => {
    onChange?.(next);
    if (closeAfter) setOpen(false);
    if (!onAsyncChange) return;
    setPhase('loading');
    Promise.resolve(onAsyncChange(next))
      .then(() => {
        setPhase('done');
        timerRef.current = window.setTimeout(() => setPhase('idle'), 900);
      })
      .catch(() => setPhase('idle'));
  };

  const isPill = variant === 'pill';
  const isBusy = loading || phase === 'loading';

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          data-slot="date-picker-trigger"
          data-variant={variant}
          variant="outline"
          disabled={disabled || isBusy}
          className={cn(
            'justify-between font-normal tabular-nums transition-[box-shadow,border-color,background-color,scale] duration-150 active:scale-[0.985]',
            isPill
              ? 'h-11 w-fit min-w-48 rounded-full border-border/90 bg-panel px-4 text-base text-fg shadow-md hover:border-border-strong hover:bg-panel hover:shadow-lg'
              : 'h-10 w-full rounded-xl border-border-strong bg-panel px-3.5 text-sm shadow-xs hover:border-fg/35 hover:bg-panel',
            open && (isPill ? 'border-border-strong shadow-lg ring-2 ring-focus/20' : 'border-fg/40 ring-2 ring-focus/20'),
            !value && 'text-faint',
            className,
          )}
        >
          <span className="inline-flex min-w-0 items-center gap-2.5">
            <CalendarDayIcon
              day={value ? value.getDate() : undefined}
              className={cn('transition-colors', value ? 'text-fg-2' : 'text-muted')}
            />
            <span key={label} className="truncate animate-fade-in">
              {label}
            </span>
          </span>
          <span className="ml-2 inline-flex shrink-0 items-center gap-1">
            {isBusy && <Spinner size="xs" className="text-muted" />}
            {phase === 'done' && !isBusy && <Check className="size-3.5 animate-icon-pop text-ok-fg" />}
            {clearable && value && !disabled && !isBusy && (
              <span
                role="button"
                tabIndex={-1}
                aria-label={t('ui.datePicker.clear')}
                onClick={(e) => {
                  e.stopPropagation();
                  commitDate(undefined, false);
                }}
                className="rounded-full p-0.5 text-muted transition-colors hover:bg-panel-2 hover:text-fg"
              >
                <X className="size-3.5" />
              </span>
            )}
          </span>
        </Button>
      </PopoverTrigger>
      <PopoverContent
        align="start"
        sideOffset={10}
        className={cn(
          'w-auto overflow-hidden border-border/85 bg-panel p-0 shadow-xl',
          calendarVariant === 'floating' ? 'rounded-3xl' : 'rounded-2xl',
        )}
      >
        <Calendar
          mode="single"
          variant={calendarVariant}
          defaultMonth={value ?? todayStart}
          selected={value}
          disabled={disablePast ? { before: todayStart } : undefined}
          onSelect={(next) => commitDate(next, Boolean(next))}
          className="rounded-none"
        />
        {showTodayAction && (
          <div className="flex items-center justify-between gap-2 border-t border-border/80 bg-panel-2/35 px-4 py-2.5">
            <Button
              size="xs"
              variant="ghost"
              onClick={() => commitDate(todayStart, true)}
              className="rounded-full text-xs"
            >
              {t('ui.datePicker.today')}
            </Button>
            {clearable && value && (
              <Button
                size="xs"
                variant="ghost"
                onClick={() => commitDate(undefined, true)}
                className="rounded-full text-xs text-muted hover:text-fg"
              >
                {t('ui.datePicker.clear')}
              </Button>
            )}
          </div>
        )}
      </PopoverContent>
    </Popover>
  );
}

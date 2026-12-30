import { useEffect, useMemo, useRef, useState } from 'react';
import { Check, X } from 'lucide-react';
import { cn } from '../../../lib/cn';
import { useLocale } from '../../../i18n/index';
import { Button } from '../button';
import { RangeCalendar, type DateRange } from '../calendar';
import { Popover, PopoverContent, PopoverTrigger } from '../popover';
import { Spinner } from '../spinner';
import { CalendarDayIcon } from './calendar-day-icon';
import {
  buildDateRangePresets,
  formatRangeTrigger,
  type DatePickerVariant,
  type DateRangePreset,
} from './helpers';

export interface DateRangePickerProps {
  value?: DateRange;
  onChange?: (range: DateRange | undefined) => void;
  /** Xử lý bất đồng bộ khi chọn xong hoặc bấm Áp dụng (hiện Spinner → dấu tích xanh). */
  onAsyncChange?: (range: DateRange | undefined) => void | Promise<void>;
  placeholder?: string;
  /** Kiểu nút kích hoạt: `'pill'` (nổi bo tròn viên thuốc) hoặc `'field'` (ô form). */
  variant?: DatePickerVariant;
  numberOfMonths?: number;
  /** Vô hiệu hoá ngày quá khứ trên RangeCalendar. */
  disablePast?: boolean;
  /** Hiện thanh tóm tắt `Start · End · Duration` của `#12 RangeCalendar` (mặc định `true`). */
  showSummary?: boolean;
  /** Hiện thanh preset chọn nhanh (`Hôm nay`, `7 ngày qua`, `30 ngày qua`, `Tháng này`). */
  showPresets?: boolean;
  /** Danh sách preset tuỳ biến thay thế bộ mặc định. */
  presets?: readonly DateRangePreset[];
  /** Yêu cầu bấm nút Áp dụng thay vì tự đóng ngay sau khi chọn ngày kết thúc. */
  requireApply?: boolean;
  clearable?: boolean;
  loading?: boolean;
  disabled?: boolean;
  className?: string;
}

/**
 * DateRangePicker kết hợp trực tiếp với `#12 RangeCalendar`:
 * - Hiển thị 2 tháng song song + thanh tóm tắt 3 cột `Start · End · Duration`.
 * - Tích hợp thanh preset chọn nhanh và hỗ trợ trạng thái loading bất đồng bộ (`onAsyncChange`).
 */
export function DateRangePicker({
  value,
  onChange,
  onAsyncChange,
  placeholder,
  variant = 'pill',
  numberOfMonths = 2,
  disablePast = false,
  showSummary = true,
  showPresets = true,
  presets: customPresets,
  requireApply = false,
  clearable = true,
  loading = false,
  disabled = false,
  className,
}: DateRangePickerProps) {
  const { t, locale } = useLocale();
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState<DateRange | undefined>(value);
  const [phase, setPhase] = useState<'idle' | 'loading' | 'done'>('idle');
  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    };
  }, []);

  const handleOpenChange = (nextOpen: boolean) => {
    if (nextOpen) setDraft(value);
    setOpen(nextOpen);
  };

  const presets = useMemo(
    () =>
      customPresets ??
      buildDateRangePresets({
        today: t('ui.datePicker.today'),
        last7Days: t('ui.datePicker.last7Days'),
        next7Days: t('ui.datePicker.next7Days'),
        last30Days: t('ui.datePicker.last30Days'),
        thisMonth: t('ui.datePicker.thisMonth'),
      }),
    [customPresets, t],
  );

  const label = useMemo(() => {
    if (value?.from) return formatRangeTrigger(value, locale);
    return placeholder ?? t('ui.datePicker.rangePlaceholder');
  }, [value, locale, placeholder, t]);

  const commitRange = (next: DateRange | undefined, closeAfter: boolean) => {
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

  const handleSelectRange = (next: DateRange | undefined) => {
    if (requireApply) {
      setDraft(next);
      return;
    }
    const isComplete = Boolean(next?.from && next.to && next.from.getTime() !== next.to.getTime());
    commitRange(next, isComplete);
  };

  const handlePresetClick = (preset: DateRangePreset) => {
    if (requireApply) {
      setDraft(preset.range);
    } else {
      commitRange(preset.range, true);
    }
  };

  const activeRange = requireApply ? draft : value;
  const isPill = variant === 'pill';
  const isBusy = loading || phase === 'loading';

  return (
    <Popover open={open} onOpenChange={handleOpenChange}>
      <PopoverTrigger asChild>
        <Button
          data-slot="date-range-picker-trigger"
          data-variant={variant}
          variant="outline"
          disabled={disabled || isBusy}
          className={cn(
            'justify-between font-normal tabular-nums transition-[box-shadow,border-color,background-color,scale] duration-150 active:scale-[0.985]',
            isPill
              ? 'h-11 w-fit min-w-56 rounded-full border-border/90 bg-panel px-4 text-sm text-fg shadow-md hover:border-border-strong hover:bg-panel hover:shadow-lg'
              : 'h-10 w-full rounded-xl border-border-strong bg-panel px-3.5 text-sm shadow-xs hover:border-fg/35 hover:bg-panel',
            open && (isPill ? 'border-border-strong shadow-lg ring-2 ring-focus/20' : 'border-fg/40 ring-2 ring-focus/20'),
            !value?.from && 'text-faint',
            className,
          )}
        >
          <span className="inline-flex min-w-0 items-center gap-2.5">
            <CalendarDayIcon
              day={value?.from ? value.from.getDate() : undefined}
              className={cn('transition-colors', value?.from ? 'text-fg-2' : 'text-muted')}
            />
            <span key={label} className="truncate animate-fade-in">
              {label}
            </span>
          </span>
          <span className="ml-2 inline-flex shrink-0 items-center gap-1">
            {isBusy && <Spinner size="xs" className="text-muted" />}
            {phase === 'done' && !isBusy && <Check className="size-3.5 animate-icon-pop text-ok-fg" />}
            {clearable && value?.from && !disabled && !isBusy && (
              <span
                role="button"
                tabIndex={-1}
                aria-label={t('ui.datePicker.clear')}
                onClick={(e) => {
                  e.stopPropagation();
                  commitRange(undefined, false);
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
        className="w-auto max-w-[calc(100vw-2rem)] overflow-hidden rounded-3xl border-border/85 bg-panel-2/40 p-3 shadow-xl backdrop-blur-md"
      >
        <div className="flex flex-col gap-3">
          {showPresets && presets.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5 px-0.5">
              {presets.map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => handlePresetClick(preset)}
                  className="rounded-full border border-border bg-panel px-3 py-1 text-xs font-medium text-fg-2 shadow-xs transition-[background-color,color,border-color,scale] duration-150 hover:border-border-strong hover:bg-panel-2 hover:text-fg active:scale-95"
                >
                  {preset.label}
                </button>
              ))}
            </div>
          )}

          <RangeCalendar
            value={activeRange}
            onChange={handleSelectRange}
            numberOfMonths={numberOfMonths}
            disablePast={disablePast}
            showSummary={showSummary}
          />

          {requireApply && (
            <div className="flex items-center justify-end gap-2 px-0.5">
              {clearable && (
                <Button
                  size="xs"
                  variant="ghost"
                  onClick={() => {
                    setDraft(undefined);
                    commitRange(undefined, true);
                  }}
                >
                  {t('ui.datePicker.clear')}
                </Button>
              )}
              <Button size="xs" variant="outline" onClick={() => setOpen(false)}>
                {t('ui.action.cancel')}
              </Button>
              <Button
                size="xs"
                loading={isBusy}
                onClick={() => commitRange(draft, true)}
                className="rounded-lg"
              >
                {t('ui.datePicker.apply')}
              </Button>
            </div>
          )}
        </div>
      </PopoverContent>
    </Popover>
  );
}

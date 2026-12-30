import { useContext } from 'react';
import { DayPicker, type DateRange, type DayPickerProps, type MonthCaptionProps } from 'react-day-picker';
import { ChevronDown, ChevronLeft, ChevronRight, ChevronUp } from 'lucide-react';
import { cn } from '../../../lib/cn';
import { LocaleContext } from '../../../i18n/locale-context';
import { buttonVariants } from '../button/variants';

export type { DateRange, DayPickerProps };

export type CalendarProps = DayPickerProps & {
  /** Hiện vạch ngăn giữa tháng và năm (`December | 2026`) khi chỉ hiển thị 1 tháng. */
  splitCaption?: boolean;
  /**
   * Phong cách hiển thị:
   * - `'default'`: tiêu đề căn giữa `Month | Year`, mũi tên 2 bên, chấm tròn Today (mặc định).
   * - `'floating'`: tiêu đề căn trái `Month Year`, mũi tên gom phải, thứ gọn `S M T W T F S`, ngày chọn tròn màu nhấn, Today nổi bật đỏ.
   */
  variant?: 'default' | 'floating';
};

function SplitMonthCaption({
  calendarMonth,
  split,
  floating,
  locale,
}: MonthCaptionProps & { split: boolean; floating: boolean; locale: string }) {
  const date = calendarMonth.date;
  const intlLocale = locale === 'vi' ? 'vi-VN' : 'en-US';
  const monthLabel = new Intl.DateTimeFormat(intlLocale, { month: 'long' }).format(date);
  const yearLabel = String(date.getFullYear());
  const formattedMonth = monthLabel.charAt(0).toUpperCase() + monthLabel.slice(1);

  if (floating) {
    return (
      <div className="relative flex h-10 items-center justify-start pl-1.5 pr-16">
        <div className="inline-flex items-baseline gap-1.5 text-base font-semibold tracking-tight text-fg">
          <span>{formattedMonth}</span>
          <span className="tabular-nums">{yearLabel}</span>
        </div>
      </div>
    );
  }

  return (
    <div className="relative flex h-9 items-center justify-center px-9">
      <div className="inline-flex items-center text-sm font-semibold tracking-tight text-fg">
        <span>{formattedMonth}</span>
        {split ? (
          <span aria-hidden="true" className="mx-2.5 h-3.5 w-px bg-border-strong/80" />
        ) : (
          <span className="w-1.5" />
        )}
        <span className="tabular-nums">{yearLabel}</span>
      </div>
    </div>
  );
}

/**
 * Bộ chọn lịch chuẩn (`react-day-picker` v10) theo phong cách tối giản:
 * - Hỗ trợ 2 kiểu hiển thị: `'default'` (`Month | Year` cân đối) và `'floating'` (tiêu đề trái, mũi tên gom phải, ngày chọn màu nhấn tròn mềm).
 * - Hỗ trợ chọn 1 ngày hoặc khoảng ngày 2 tháng song song có vạch ngăn.
 */
export function Calendar({
  className,
  classNames,
  showOutsideDays = true,
  splitCaption,
  variant = 'default',
  components,
  formatters,
  ...props
}: CalendarProps) {
  const localeCtx = useContext(LocaleContext);
  const locale = localeCtx?.locale ?? 'en';
  const isRange = props.mode === 'range';
  const multiMonth = (props.numberOfMonths ?? 1) > 1;
  const isFloating = variant === 'floating' && !multiMonth;
  const shouldSplit = splitCaption ?? (!multiMonth && !isFloating);

  return (
    <DayPicker
      showOutsideDays={showOutsideDays}
      formatters={{
        ...(isFloating
          ? {
              formatWeekdayName: (date) => {
                if (locale === 'vi') {
                  const day = date.getDay();
                  return day === 0 ? 'CN' : `T${day + 1}`;
                }
                return new Intl.DateTimeFormat('en-US', { weekday: 'narrow' }).format(date);
              },
            }
          : {}),
        ...formatters,
      }}
      className={cn(
        'w-fit select-none bg-panel text-fg',
        isFloating ? 'rounded-3xl p-5' : 'rounded-2xl p-4',
        className,
      )}
      classNames={{
        root: 'w-fit',
        months: cn(
          'relative flex flex-col gap-5 sm:flex-row sm:gap-0',
          multiMonth && 'sm:divide-x sm:divide-border',
        ),
        month: cn('flex flex-col', isFloating ? 'gap-2.5' : 'gap-3', multiMonth && 'sm:px-5 sm:first:pl-1 sm:last:pr-1'),
        month_caption: isFloating
          ? 'relative flex h-10 items-center justify-start pl-1.5 pr-16'
          : 'relative flex h-9 items-center justify-center px-9',
        caption_label: isFloating ? 'text-base font-semibold text-fg' : 'text-sm font-semibold text-fg',
        nav: isFloating
          ? 'absolute right-0 top-0 flex h-10 items-center justify-end gap-0.5'
          : 'absolute inset-x-0 top-0 flex h-9 items-center justify-between px-1',
        button_previous: cn(
          buttonVariants({ variant: 'ghost', size: 'icon-sm' }),
          'z-10 rounded-full text-fg-2 hover:bg-panel-2 hover:text-fg',
        ),
        button_next: cn(
          buttonVariants({ variant: 'ghost', size: 'icon-sm' }),
          'z-10 rounded-full text-fg-2 hover:bg-panel-2 hover:text-fg',
        ),
        month_grid: 'w-full border-collapse',
        weekdays: 'flex',
        weekday: cn(
          'text-center font-medium text-muted',
          isFloating ? 'w-10 pb-1 text-xs' : 'w-9 text-2xs',
        ),
        weeks: cn('flex flex-col', isFloating ? 'mt-1 gap-1.5' : 'mt-1.5 gap-1'),
        week: 'flex w-full',
        day: cn(
          'relative flex items-center justify-center p-0 text-center',
          isFloating ? 'size-10 text-sm' : 'size-9 text-xs',
        ),
        day_button: cn(
          'relative inline-flex items-center justify-center font-normal tabular-nums text-fg transition-[background-color,color,scale,box-shadow] duration-[var(--duration-fast)] hover:bg-panel-2 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus',
          isFloating ? 'size-10 text-sm' : 'size-9 text-xs',
          isRange ? 'rounded-lg' : 'rounded-full',
        ),
        selected: isRange
          ? '[&>button]:bg-primary [&>button]:font-semibold [&>button]:text-primary-fg [&>button]:hover:bg-primary-hover'
          : isFloating
            ? '[&>button]:rounded-full [&>button]:bg-info [&>button]:font-semibold [&>button]:text-inverse [&>button]:shadow-md [&>button]:hover:opacity-95'
            : '[&>button]:rounded-full [&>button]:bg-primary [&>button]:font-semibold [&>button]:text-primary-fg [&>button]:shadow-sm [&>button]:hover:bg-primary-hover',
        range_start:
          'rounded-l-lg bg-panel-2 [&>button]:rounded-lg [&>button]:bg-primary [&>button]:font-semibold [&>button]:text-primary-fg [&>button]:shadow-sm',
        range_middle:
          'bg-panel-2 [&>button]:rounded-none [&>button]:bg-transparent [&>button]:font-normal [&>button]:text-fg [&>button]:hover:bg-panel-3',
        range_end:
          'rounded-r-lg bg-panel-2 [&>button]:rounded-lg [&>button]:bg-primary [&>button]:font-semibold [&>button]:text-primary-fg [&>button]:shadow-sm',
        today: isFloating
          ? '[&:not([data-selected=true])>button]:font-semibold [&:not([data-selected=true])>button]:text-crit-fg'
          : "[&>button]:font-semibold [&>button]:after:pointer-events-none [&>button]:after:absolute [&>button]:after:bottom-1 [&>button]:after:left-1/2 [&>button]:after:size-1 [&>button]:after:-translate-x-1/2 [&>button]:after:rounded-full [&>button]:after:bg-current [&>button]:after:content-['']",
        outside: '[&>button]:text-faint [&>button]:opacity-50',
        disabled: '[&>button]:pointer-events-none [&>button]:text-faint [&>button]:line-through [&>button]:opacity-45',
        hidden: 'invisible',
        ...classNames,
      }}
      components={{
        MonthCaption: (captionProps) => (
          <SplitMonthCaption {...captionProps} split={shouldSplit} floating={isFloating} locale={locale} />
        ),
        Chevron: ({ orientation, className: iconClass }) => {
          if (orientation === 'left') return <ChevronLeft className={cn('size-4', iconClass)} />;
          if (orientation === 'right') return <ChevronRight className={cn('size-4', iconClass)} />;
          if (orientation === 'up') return <ChevronUp className={cn('size-4', iconClass)} />;
          return <ChevronDown className={cn('size-4', iconClass)} />;
        },
        ...components,
      }}
      {...props}
    />
  );
}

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
};

function SplitMonthCaption({ calendarMonth, split, locale }: MonthCaptionProps & { split: boolean; locale: string }) {
  const date = calendarMonth.date;
  const intlLocale = locale === 'vi' ? 'vi-VN' : 'en-US';
  const monthLabel = new Intl.DateTimeFormat(intlLocale, { month: 'long' }).format(date);
  const yearLabel = String(date.getFullYear());
  const formattedMonth = monthLabel.charAt(0).toUpperCase() + monthLabel.slice(1);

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
 * - Tiêu đề `Month | Year` thoáng, chấm nhận diện Today dưới số ngày, gạch ngang ngày bị vô hiệu.
 * - Hỗ trợ chọn 1 ngày (vòng tròn sắc nét) hoặc khoảng ngày 2 tháng song song có vạch ngăn.
 */
export function Calendar({
  className,
  classNames,
  showOutsideDays = true,
  splitCaption,
  components,
  ...props
}: CalendarProps) {
  const localeCtx = useContext(LocaleContext);
  const locale = localeCtx?.locale ?? 'en';
  const isRange = props.mode === 'range';
  const multiMonth = (props.numberOfMonths ?? 1) > 1;
  const shouldSplit = splitCaption ?? !multiMonth;

  return (
    <DayPicker
      showOutsideDays={showOutsideDays}
      className={cn('w-fit select-none rounded-2xl bg-panel p-4 text-fg', className)}
      classNames={{
        root: 'w-fit',
        months: cn(
          'relative flex flex-col gap-5 sm:flex-row sm:gap-0',
          multiMonth && 'sm:divide-x sm:divide-border',
        ),
        month: cn('flex flex-col gap-3', multiMonth && 'sm:px-5 sm:first:pl-1 sm:last:pr-1'),
        month_caption: 'relative flex h-9 items-center justify-center px-9',
        caption_label: 'text-sm font-semibold text-fg',
        nav: 'absolute inset-x-0 top-0 flex h-9 items-center justify-between px-1',
        button_previous: cn(
          buttonVariants({ variant: 'ghost', size: 'icon-sm' }),
          'z-10 rounded-lg text-muted hover:bg-panel-2 hover:text-fg',
        ),
        button_next: cn(
          buttonVariants({ variant: 'ghost', size: 'icon-sm' }),
          'z-10 rounded-lg text-muted hover:bg-panel-2 hover:text-fg',
        ),
        month_grid: 'w-full border-collapse',
        weekdays: 'flex',
        weekday: 'w-9 text-center text-2xs font-medium text-muted',
        weeks: 'mt-1.5 flex flex-col gap-1',
        week: 'flex w-full',
        day: 'relative flex size-9 items-center justify-center p-0 text-center text-xs',
        day_button: cn(
          'relative inline-flex size-9 items-center justify-center text-xs font-normal tabular-nums text-fg transition-[background-color,color,scale] duration-[var(--duration-fast)] hover:bg-panel-2 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus',
          isRange ? 'rounded-lg' : 'rounded-full',
        ),
        selected: isRange
          ? '[&>button]:bg-primary [&>button]:font-semibold [&>button]:text-primary-fg [&>button]:hover:bg-primary-hover'
          : '[&>button]:rounded-full [&>button]:bg-primary [&>button]:font-semibold [&>button]:text-primary-fg [&>button]:shadow-sm [&>button]:hover:bg-primary-hover',
        range_start:
          'rounded-l-lg bg-panel-2 [&>button]:rounded-lg [&>button]:bg-primary [&>button]:font-semibold [&>button]:text-primary-fg [&>button]:shadow-sm',
        range_middle:
          'bg-panel-2 [&>button]:rounded-none [&>button]:bg-transparent [&>button]:font-normal [&>button]:text-fg [&>button]:hover:bg-panel-3',
        range_end:
          'rounded-r-lg bg-panel-2 [&>button]:rounded-lg [&>button]:bg-primary [&>button]:font-semibold [&>button]:text-primary-fg [&>button]:shadow-sm',
        today:
          "[&>button]:font-semibold [&>button]:after:pointer-events-none [&>button]:after:absolute [&>button]:after:bottom-1 [&>button]:after:left-1/2 [&>button]:after:size-1 [&>button]:after:-translate-x-1/2 [&>button]:after:rounded-full [&>button]:after:bg-current [&>button]:after:content-['']",
        outside: '[&>button]:text-faint [&>button]:opacity-55',
        disabled: '[&>button]:pointer-events-none [&>button]:text-faint [&>button]:line-through [&>button]:opacity-45',
        hidden: 'invisible',
        ...classNames,
      }}
      components={{
        MonthCaption: (captionProps) => (
          <SplitMonthCaption {...captionProps} split={shouldSplit} locale={locale} />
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

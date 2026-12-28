import { useContext, useMemo } from 'react';
import type { DateRange } from 'react-day-picker';
import { cn } from '../../../lib/cn';
import { LocaleContext } from '../../../i18n/locale-context';
import { Badge } from '../badge';
import { Calendar } from './calendar';
import { countInclusiveDays } from './helpers';

export interface RangeCalendarProps {
  value?: DateRange;
  onChange?: (range: DateRange | undefined) => void;
  defaultMonth?: Date;
  numberOfMonths?: number;
  /** Vô hiệu hóa và gạch ngang các ngày trước hôm nay. */
  disablePast?: boolean;
  /** Hiển thị thanh tóm tắt `Start · End · Duration` bên dưới lịch (mặc định `true`). */
  showSummary?: boolean;
  className?: string;
}

function formatShortDate(date: Date, locale: string): string {
  return new Intl.DateTimeFormat(locale === 'vi' ? 'vi-VN' : 'en-US', {
    month: 'short',
    day: 'numeric',
  }).format(date);
}

/**
 * Lịch chọn khoảng ngày 2 tháng song song có thanh tóm tắt `Start · End · Duration`
 * và hỗ trợ gạch ngang ngày quá khứ (`disablePast`).
 */
export function RangeCalendar({
  value,
  onChange,
  defaultMonth,
  numberOfMonths = 2,
  disablePast = false,
  showSummary = true,
  className,
}: RangeCalendarProps) {
  const localeCtx = useContext(LocaleContext);
  const locale = localeCtx?.locale ?? 'en';

  const todayStart = useMemo(() => {
    const now = new Date();
    return new Date(now.getFullYear(), now.getMonth(), now.getDate());
  }, []);

  const durationDays = useMemo(() => {
    if (!value?.from) return null;
    return countInclusiveDays(value.from, value.to ?? value.from);
  }, [value]);

  const weeksBadge = durationDays && durationDays >= 7 ? Math.round(durationDays / 7) : null;

  return (
    <div data-slot="range-calendar" className={cn('inline-flex w-fit max-w-full flex-col gap-3', className)}>
      <div className="overflow-x-auto rounded-2xl border border-border bg-panel shadow-sm">
        <Calendar
          mode="range"
          numberOfMonths={numberOfMonths}
          defaultMonth={defaultMonth ?? value?.from}
          selected={value}
          onSelect={onChange}
          disabled={disablePast ? { before: todayStart } : undefined}
        />
      </div>

      {showSummary && (
        <div className="grid grid-cols-3 gap-4 rounded-2xl border border-border bg-panel px-5 py-3.5 shadow-sm">
          <div>
            <div className="text-2xs font-medium text-muted">{localeCtx?.t('ui.calendar.start')}</div>
            <div className="mt-0.5 text-sm font-semibold tabular-nums text-fg">
              {value?.from ? formatShortDate(value.from, locale) : '—'}
            </div>
          </div>
          <div>
            <div className="text-2xs font-medium text-muted">{localeCtx?.t('ui.calendar.end')}</div>
            <div className="mt-0.5 text-sm font-semibold tabular-nums text-fg">
              {value?.to ? formatShortDate(value.to, locale) : value?.from ? formatShortDate(value.from, locale) : '—'}
            </div>
          </div>
          <div>
            <div className="text-2xs font-medium text-muted">{localeCtx?.t('ui.calendar.duration')}</div>
            <div className="mt-0.5 flex items-center gap-1.5 text-sm font-semibold tabular-nums text-fg">
              <span>
                {durationDays !== null
                  ? localeCtx?.t('ui.calendar.daysShort', { count: durationDays })
                  : '—'}
              </span>
              {weeksBadge !== null && (
                <Badge variant="secondary" size="xs" className="font-mono tabular-nums">
                  {localeCtx?.t('ui.calendar.weeksShort', { count: weeksBadge })}
                </Badge>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

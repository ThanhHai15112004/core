import type { DateRange } from '../calendar';

export type DatePickerFormatStyle = 'long' | 'short';
export type DatePickerVariant = 'pill' | 'field';

export interface DateRangePreset {
  id: string;
  label: string;
  range: DateRange;
}

const EN_DASH = '–';

function startOfDay(date: Date): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate());
}

function addDays(date: Date, days: number): Date {
  const next = new Date(date);
  next.setDate(next.getDate() + days);
  return startOfDay(next);
}

/**
 * Định dạng hiển thị ngày trên nút kích hoạt DatePicker:
 * - `'long'`: `Tue, Dec 29, 2026` (EN) hoặc `T3, 29 thg 12, 2026` (VI).
 * - `'short'`: `29/12/2026` (VI) hoặc `12/29/2026` (EN).
 */
export function formatDateTrigger(date: Date, locale: string, style: DatePickerFormatStyle = 'long'): string {
  const intlLocale = locale === 'vi' ? 'vi-VN' : 'en-US';
  if (style === 'short') {
    return new Intl.DateTimeFormat(intlLocale, {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
    }).format(date);
  }
  return new Intl.DateTimeFormat(intlLocale, {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  }).format(date);
}

/** Định dạng gọn khoảng ngày cho DateRangePicker (`Dec 23 – Dec 29, 2026`). */
export function formatRangeTrigger(range: DateRange, locale: string): string {
  if (!range.from) return '';
  const intlLocale = locale === 'vi' ? 'vi-VN' : 'en-US';
  const shortWithYear = new Intl.DateTimeFormat(intlLocale, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
  if (!range.to) return shortWithYear.format(range.from);

  const sameYear = range.from.getFullYear() === range.to.getFullYear();
  if (sameYear) {
    const startFmt = new Intl.DateTimeFormat(intlLocale, { month: 'short', day: 'numeric' });
    return `${startFmt.format(range.from)} ${EN_DASH} ${shortWithYear.format(range.to)}`;
  }
  return `${shortWithYear.format(range.from)} ${EN_DASH} ${shortWithYear.format(range.to)}`;
}

/** Tạo bộ chọn khoảng ngày nhanh tương đối so với hôm nay. */
export function buildDateRangePresets(
  labels: {
    today: string;
    last7Days: string;
    next7Days: string;
    last30Days: string;
    thisMonth: string;
  },
  anchor: Date = new Date(),
): DateRangePreset[] {
  const today = startOfDay(anchor);
  const monthStart = new Date(today.getFullYear(), today.getMonth(), 1);
  const monthEnd = new Date(today.getFullYear(), today.getMonth() + 1, 0);

  return [
    { id: 'today', label: labels.today, range: { from: today, to: today } },
    { id: 'last-7d', label: labels.last7Days, range: { from: addDays(today, -6), to: today } },
    { id: 'next-7d', label: labels.next7Days, range: { from: today, to: addDays(today, 6) } },
    { id: 'last-30d', label: labels.last30Days, range: { from: addDays(today, -29), to: today } },
    { id: 'this-month', label: labels.thisMonth, range: { from: monthStart, to: monthEnd } },
  ];
}

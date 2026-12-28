export type CalendarEventTone = 'sky' | 'violet' | 'mint' | 'rose' | 'amber' | 'orange' | 'neutral';
export type CalendarViewMode = 'month' | 'week' | 'day' | 'list';

export interface CalendarEventAssignee {
  initials: string;
  tone?: 'sky' | 'violet' | 'mint' | 'rose' | 'amber';
}

export interface CalendarEventItem {
  id: string;
  title: string;
  description?: string;
  /** Ngày bắt đầu chuẩn `YYYY-MM-DD`. */
  date: string;
  /** Ngày kết thúc (tuỳ chọn cho sự kiện nhiều ngày, `YYYY-MM-DD`). */
  endDate?: string;
  /** Giờ bắt đầu `HH:mm` (24h), bỏ trống cho sự kiện cả ngày. */
  startTime?: string;
  /** Giờ kết thúc `HH:mm` (24h). */
  endTime?: string;
  /** Nhãn thời lượng gọn (ví dụ `30m`). */
  durationLabel?: string;
  tone?: CalendarEventTone;
  category?: string;
  tags?: readonly string[];
  assignees?: readonly CalendarEventAssignee[];
}

export const CALENDAR_EVENT_TONES: Record<
  CalendarEventTone,
  { chip: string; dot: string; border: string; swatch: string }
> = {
  sky: {
    chip: 'bg-pastel-sky-bg text-pastel-sky-fg',
    dot: 'bg-info',
    border: 'border-info-border/60',
    swatch: 'bg-info',
  },
  violet: {
    chip: 'bg-pastel-violet-bg text-pastel-violet-fg',
    dot: 'bg-swatch-violet',
    border: 'border-border-strong/50',
    swatch: 'bg-swatch-violet',
  },
  mint: {
    chip: 'bg-pastel-mint-bg text-pastel-mint-fg',
    dot: 'bg-ok',
    border: 'border-ok-border/60',
    swatch: 'bg-ok',
  },
  rose: {
    chip: 'bg-pastel-rose-bg text-pastel-rose-fg',
    dot: 'bg-crit',
    border: 'border-crit-border/60',
    swatch: 'bg-crit',
  },
  amber: {
    chip: 'bg-pastel-amber-bg text-pastel-amber-fg',
    dot: 'bg-warn',
    border: 'border-warn-border/60',
    swatch: 'bg-warn',
  },
  orange: {
    chip: 'bg-pastel-orange-bg text-pastel-orange-fg',
    dot: 'bg-warn',
    border: 'border-warn-border/60',
    swatch: 'bg-pastel-orange-fg',
  },
  neutral: {
    chip: 'bg-panel-2 text-fg',
    dot: 'bg-fg',
    border: 'border-border-strong/60',
    swatch: 'bg-muted',
  },
};

export const CALENDAR_TONE_LIST: readonly CalendarEventTone[] = [
  'sky',
  'violet',
  'mint',
  'rose',
  'amber',
  'orange',
  'neutral',
];

export function toDateKey(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function parseDateKey(key: string): Date {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y || 2026, (m || 1) - 1, d || 1);
}

export function isSameCalendarDay(a: Date, b: Date): boolean {
  return a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
}

export function addDays(date: Date, delta: number): Date {
  const next = new Date(date);
  next.setDate(next.getDate() + delta);
  return next;
}

export function countInclusiveDays(from: Date, to: Date): number {
  const a = Date.UTC(from.getFullYear(), from.getMonth(), from.getDate());
  const b = Date.UTC(to.getFullYear(), to.getMonth(), to.getDate());
  return Math.max(1, Math.round(Math.abs(b - a) / 86_400_000) + 1);
}

/** Tạo lưới 42 ngày (6 tuần, bắt đầu Chủ nhật) cho Month view. */
export function getMonthGridDays(anchor: Date): Date[] {
  const first = new Date(anchor.getFullYear(), anchor.getMonth(), 1);
  const start = addDays(first, -first.getDay());
  return Array.from({ length: 42 }, (_, idx) => addDays(start, idx));
}

/** Tạo 7 ngày trong tuần (Chủ nhật → Thứ bảy) chứa `anchor`. */
export function getWeekDays(anchor: Date): Date[] {
  const start = addDays(anchor, -anchor.getDay());
  return Array.from({ length: 7 }, (_, idx) => addDays(start, idx));
}

export function eventOccursOnDay(event: CalendarEventItem, dayKey: string): boolean {
  const end = event.endDate && event.endDate >= event.date ? event.endDate : event.date;
  return dayKey >= event.date && dayKey <= end;
}

export function formatClock12h(hhmm?: string): string {
  if (!hhmm) return '';
  const [hRaw, mRaw] = hhmm.split(':').map(Number);
  if (hRaw === undefined || Number.isNaN(hRaw)) return hhmm;
  const period = hRaw >= 12 ? 'PM' : 'AM';
  const h12 = hRaw % 12 || 12;
  const m = String(mRaw ?? 0).padStart(2, '0');
  return `${h12}:${m} ${period}`;
}

export function parseHourIndex(hhmm?: string): number {
  if (!hhmm) return 9;
  const h = Number(hhmm.split(':')[0]);
  return Number.isFinite(h) ? Math.min(23, Math.max(0, h)) : 9;
}

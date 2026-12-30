import { cn } from '../../../lib/cn';

const DEFAULT_CALENDAR_DAY = 17;

export interface CalendarDayIconProps {
  /** Số ngày hiển thị bên trong khung lịch (mặc định `17` giống biểu tượng lịch chuẩn). */
  day?: number;
  className?: string;
}

/** Biểu tượng khung lịch vẽ nét tinh gọn kèm số ngày sống cập nhật theo ngày đang chọn. */
export function CalendarDayIcon({ day = DEFAULT_CALENDAR_DAY, className }: CalendarDayIconProps) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
      className={cn('size-[18px] shrink-0 text-muted', className)}
    >
      <rect x="3" y="4.5" width="18" height="16.5" rx="3.2" stroke="currentColor" strokeWidth="1.7" />
      <path d="M8 2.8V6.2M16 2.8V6.2M3.5 9.2H20.5" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />
      <text
        x="12"
        y="17.2"
        textAnchor="middle"
        fill="currentColor"
        fontSize="8.2"
        fontWeight="650"
        fontFamily="var(--font-sans)"
      >
        {day}
      </text>
    </svg>
  );
}

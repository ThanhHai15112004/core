import { Clock } from 'lucide-react';
import { cn } from '../../lib/cn';
import { useLocale } from '../../i18n/index';
import { useLive } from '../../data/live-context';
import { TIME_RANGES, type TimeRange } from '../../constants/ui.constants';
import { Button } from '../primitives/button';
import { DropdownMenu, DropdownMenuContent, DropdownMenuLabel, DropdownMenuRadioGroup, DropdownMenuRadioItem, DropdownMenuTrigger } from '../primitives/dropdown-menu';

interface TimeRangePickerProps {
  /** Các range trang hỗ trợ (mặc định tất cả). */
  options?: readonly TimeRange[];
  /** Range đang có hiệu lực (sau khi giới hạn theo `options`) — xem `useTimeRange`. */
  value?: TimeRange;
  /** `segmented`: chọn 1 click ngay trên header; `dropdown`: gom vào menu thả xuống. */
  variant?: 'dropdown' | 'segmented';
}

/** Chọn khoảng thời gian toàn cục (lưu ở DataProvider). */
export function TimeRangePicker({ options = TIME_RANGES, value, variant = 'dropdown' }: TimeRangePickerProps) {
  const { t } = useLocale();
  const { range, setRange } = useLive();
  const current = value ?? range;

  const dropdown = (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="secondary" size="sm" aria-label={t('ui.time.range')}>
          <Clock />
          <span className="hidden sm:inline">{t('ui.time.last', { range: t(`ui.time.ranges.${current}`) })}</span>
          <span className="font-mono sm:hidden">{current}</span>
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuLabel>{t('ui.time.range')}</DropdownMenuLabel>
        <DropdownMenuRadioGroup value={current} onValueChange={(v) => setRange(v as TimeRange)}>
          {options.map((r) => (
            <DropdownMenuRadioItem key={r} value={r}>
              {t('ui.time.last', { range: t(`ui.time.ranges.${r}`) })}
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );

  if (variant === 'dropdown') return dropdown;

  return (
    <>
      <div
        role="group"
        aria-label={t('ui.time.range')}
        className="hidden h-8 items-center rounded-md border border-border-strong bg-bg p-0.5 sm:inline-flex"
      >
        {options.map((r) => {
          const active = r === current;
          return (
            <button
              key={r}
              type="button"
              aria-pressed={active}
              onClick={() => setRange(r)}
              className={cn(
                'h-full rounded-sm px-2.5 font-mono text-xs transition-colors',
                active
                  ? 'bg-primary text-primary-fg font-semibold'
                  : 'text-muted hover:bg-panel-2 hover:text-fg',
              )}
            >
              {r}
            </button>
          );
        })}
      </div>
      <div className="sm:hidden">{dropdown}</div>
    </>
  );
}

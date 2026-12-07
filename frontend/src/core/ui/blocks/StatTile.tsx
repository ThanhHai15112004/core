import React from 'react';
import { ArrowDownRight, ArrowUpRight, Info } from 'lucide-react';
import { cn } from '../../lib/cn';
import { TONE_CLASS, type Tone } from '../../theme/tone';
import { Hint } from '../primitives/tooltip';
import { Skeleton } from '../primitives/skeleton';
import { Sparkline } from '../charts/Sparkline';

export interface StatDelta {
  /** Đã định dạng, vd. "+12.3%". */
  text: string;
  direction: 'up' | 'down' | 'flat';
  /** Thay đổi này tốt hay xấu (quyết định màu). */
  good: boolean | null;
}

export interface StatTileProps {
  label: string;
  /** Giá trị đã định dạng (null-safe: truyền `NO_VALUE` khi không có). */
  value: React.ReactNode;
  unit?: string;
  /** Ghi chú ngắn hiển thị cùng dòng với giá trị chính (vd. "100%", "Hệ thống ổn định"). */
  inlineNote?: React.ReactNode;
  /** Màu chữ cho inlineNote. */
  inlineNoteTone?: Tone;
  /** Dòng phụ dưới giá trị. */
  sub?: React.ReactNode;
  tone?: Tone;
  /** Icon nổi bật bên trái (kích hoạt layout thẻ KPI kèm ô icon bo góc). */
  icon?: React.ReactNode;
  /** Tone riêng cho ô icon (mặc định dùng `tone` hoặc `'info'`). */
  iconTone?: Tone;
  delta?: StatDelta | null;
  /** Chuỗi giá trị gần đây — vẽ sparkline. */
  trend?: (number | null)[] | null;
  /** Tone riêng cho sparkline (mặc định dùng `tone`). */
  trendTone?: Tone;
  /** Hiển thị sparkline diện tích mượt tràn đáy thẻ thay vì sparkline nhỏ bên phải. */
  trendArea?: boolean;
  /** Nguồn / công thức / cửa sổ thời gian — hiện ở tooltip ⓘ. */
  hint?: React.ReactNode;
  onClick?: () => void;
  loading?: boolean;
  /** Ô hẹp: cho đơn vị / thay đổi xuống dòng thay vì cắt số (mặc định: một dòng, cắt số). */
  wrap?: boolean;
  className?: string;
}

const DELTA_CLASS = (good: boolean | null) => (good === null ? 'text-muted' : good ? 'text-ok-fg' : 'text-crit-fg');

/** Ô số liệu dùng chung: nhãn, icon (tùy chọn), giá trị lớn, đơn vị, delta và sparkline. */
export function StatTile({
  label,
  value,
  unit,
  inlineNote,
  inlineNoteTone,
  sub,
  tone,
  icon,
  iconTone,
  delta,
  trend,
  trendTone,
  trendArea = false,
  hint,
  onClick,
  loading,
  wrap,
  className,
}: StatTileProps) {
  const interactive = Boolean(onClick);
  const Comp = interactive ? 'button' : 'div';
  const heroLayout = Boolean(icon) || trendArea;
  const resolvedIconTone = iconTone ?? (tone && tone !== 'unknown' ? tone : 'info');
  const resolvedTrendTone = trendTone ?? tone;

  const headerAndValue = (
    <div className="min-w-0 flex-1">
      <div className="flex items-center gap-1.5 text-xs font-medium text-muted">
        <span className="truncate">{label}</span>
        {hint && (
          <Hint content={hint}>
            <span className="inline-flex text-faint hover:text-muted" onClick={(e) => e.stopPropagation()}>
              <Info className="size-3.5" />
            </span>
          </Hint>
        )}
      </div>
      {loading ? (
        <div className="mt-0.5">
          <Skeleton className="h-8 w-24" />
        </div>
      ) : (
        <div className={cn('mt-0.5 flex items-baseline gap-2', wrap && 'flex-wrap gap-y-0.5')}>
          <span
            className={cn(
              'text-xl tabular-nums',
              heroLayout ? 'font-bold' : 'font-semibold',
              wrap ? 'shrink-0' : 'truncate',
              !heroLayout && (tone === 'warn' || tone === 'crit') ? TONE_CLASS[tone].fg : 'text-fg',
            )}
          >
            {value}
          </span>
          {unit && <span className="text-sm text-muted">{unit}</span>}
          {inlineNote && (
            <span
              className={cn(
                'truncate text-xs font-medium tabular-nums',
                inlineNoteTone && inlineNoteTone !== 'unknown'
                  ? TONE_CLASS[inlineNoteTone].fg
                  : 'text-faint',
              )}
            >
              {inlineNote}
            </span>
          )}
          {delta && (
            <span
              className={cn(
                'inline-flex items-center gap-0.5 text-xs font-semibold tabular-nums',
                !heroLayout && 'ml-auto',
                wrap && 'whitespace-nowrap',
                DELTA_CLASS(delta.good),
              )}
            >
              {delta.direction === 'up' ? (
                <ArrowUpRight className="size-3.5" />
              ) : delta.direction === 'down' ? (
                <ArrowDownRight className="size-3.5" />
              ) : null}
              {delta.text}
            </span>
          )}
        </div>
      )}
    </div>
  );

  return (
    <Comp
      type={interactive ? 'button' : undefined}
      onClick={onClick}
      className={cn(
        'relative flex min-w-0 flex-col justify-between overflow-hidden rounded-xl border border-border bg-panel text-left shadow-sm',
        heroLayout ? cn('gap-2 p-4', !trendArea && 'min-h-[122px]') : 'gap-1 p-3',
        interactive &&
          (heroLayout
            ? 'transition-all hover:border-border-strong hover:shadow-md'
            : 'transition-colors hover:border-border-strong hover:bg-panel-2'),
        className,
      )}
    >
      {!heroLayout && tone && tone !== 'unknown' && tone !== 'ok' && (
        <span className={cn('absolute inset-y-0 left-0 w-0.5', TONE_CLASS[tone].bg)} aria-hidden="true" />
      )}
      {icon ? (
        <div className="flex items-center gap-3">
          <span
            className={cn(
              'flex size-10 shrink-0 items-center justify-center rounded-xl',
              TONE_CLASS[resolvedIconTone].soft,
            )}
          >
            {icon}
          </span>
          {headerAndValue}
        </div>
      ) : (
        headerAndValue
      )}
      {loading ? (
        (heroLayout || sub !== undefined || Boolean(trend && trend.length > 1)) && (
          trendArea ? (
            <>
              <Skeleton className="h-3.5 w-32" />
              <Skeleton className="h-7 w-full" />
            </>
          ) : (
            <div className="flex min-h-4 items-end justify-between gap-2">
              <Skeleton className="h-4 w-32" />
            </div>
          )
        )
      ) : (
        trendArea ? (
          <>
            {sub && <div className="min-w-0 truncate text-xs text-faint">{sub}</div>}
            {trend && trend.length > 1 && (
              <Sparkline values={trend} tone={resolvedTrendTone} height={28} area smooth />
            )}
          </>
        ) : (
          (sub || (trend && trend.length > 1)) && (
            <div className="flex min-h-4 items-end justify-between gap-2">
              {sub ? <div className="min-w-0 truncate text-xs text-faint">{sub}</div> : <span />}
              {trend && trend.length > 1 && (
                <Sparkline values={trend} tone={resolvedTrendTone} className="w-20 shrink-0" />
              )}
            </div>
          )
        )
      )}
    </Comp>
  );
}

const COLS = {
  2: 'grid-cols-2',
  3: 'grid-cols-2 md:grid-cols-3',
  4: 'grid-cols-2 lg:grid-cols-4',
  5: 'grid-cols-2 md:grid-cols-3 xl:grid-cols-5',
  6: 'grid-cols-2 md:grid-cols-3 xl:grid-cols-6',
} as const;

export function StatGrid({ columns = 4, className, children }: { columns?: keyof typeof COLS; className?: string; children: React.ReactNode }) {
  return <div className={cn('mb-4 grid gap-3', COLS[columns], className)}>{children}</div>;
}

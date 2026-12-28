import { useContext, useEffect, useMemo, useState } from 'react';
import { Pause, Play, RotateCcw, SkipBack, SkipForward } from 'lucide-react';
import { cn } from '../../../lib/cn';
import { getInitials } from '../../../lib/format';
import { LocaleContext } from '../../../i18n/locale-context';
import { Avatar, AvatarFallback, AvatarImage } from '../../primitives/avatar';
import { Badge } from '../../primitives/badge';
import { Slider } from '../../primitives/slider';
import {
  CHART_TONE_BG,
  pickSeriesTone,
  type ChartSeriesTone,
} from './helpers';

export interface BarRaceEntity {
  id: string;
  name: string;
  avatarSrc?: string;
  tone?: ChartSeriesTone;
}

export interface BarRaceFrame {
  label: string;
  values: Record<string, number>;
}

export interface BarRaceChartProps {
  title?: string;
  entities: readonly BarRaceEntity[];
  frames: readonly BarRaceFrame[];
  /** Số dòng hiển thị rõ trước vùng mờ dần phía dưới (mặc định `6`). */
  visibleCount?: number;
  /** Khoảng thời gian (ms) giữa mỗi kỳ khi tự động phát (mặc định `1200ms`). */
  intervalMs?: number;
  formatValue?: (v: number) => string;
  caption?: string;
  className?: string;
}

const ROW_HEIGHT = 44;

/**
 * Biểu đồ Đua Xếp Hạng động (`BarRaceChart` — Bars that overtake each other):
 * - Các thanh tự hoán đổi thứ hạng mượt bằng GPU `translate3d(0, y, 0)` khi qua từng kỳ thời gian.
 * - Tự gắn nhãn `new` khi nhân tố mới lọt vào bảng xếp hạng, kèm đầy đủ nút điều khiển Prev / Play-Pause / Next / Scrubber / Replay.
 */
export function BarRaceChart({
  title,
  entities,
  frames,
  visibleCount = 6,
  intervalMs = 1200,
  formatValue = (v) => v.toLocaleString(),
  caption,
  className,
}: BarRaceChartProps) {
  const localeCtx = useContext(LocaleContext);
  const [frameIdx, setFrameIdx] = useState(Math.min(3, Math.max(0, frames.length - 1)));
  const [playing, setPlaying] = useState(false);

  const safeIdx = Math.min(Math.max(0, frameIdx), Math.max(0, frames.length - 1));
  const currentFrame = frames[safeIdx] ?? frames[0];
  const prevFrame = safeIdx > 0 ? frames[safeIdx - 1] : undefined;

  useEffect(() => {
    if (!playing || frames.length <= 1) return;
    const id = window.setInterval(() => {
      setFrameIdx((prev) => {
        if (prev + 1 >= frames.length) {
          setPlaying(false);
          return prev;
        }
        return prev + 1;
      });
    }, intervalMs);
    return () => window.clearInterval(id);
  }, [playing, frames.length, intervalMs]);

  const prevRankMap = useMemo(() => {
    const map = new Map<string, number>();
    if (!prevFrame) return map;
    const sorted = [...entities].sort(
      (a, b) => (prevFrame.values[b.id] ?? 0) - (prevFrame.values[a.id] ?? 0),
    );
    sorted.forEach((e, idx) => map.set(e.id, idx));
    return map;
  }, [entities, prevFrame]);

  const ranked = useMemo(() => {
    if (!currentFrame) return [];
    return [...entities]
      .map((entity, origIdx) => ({
        entity,
        tone: pickSeriesTone(entity.tone, origIdx),
        value: currentFrame.values[entity.id] ?? 0,
      }))
      .sort((a, b) => b.value - a.value);
  }, [entities, currentFrame]);

  const rankById = useMemo(() => {
    const map = new Map<string, number>();
    ranked.forEach((item, idx) => map.set(item.entity.id, idx));
    return map;
  }, [ranked]);

  const maxValue = useMemo(
    () => Math.max(1, ...ranked.map((r) => r.value)),
    [ranked],
  );

  const stageRows = Math.min(entities.length, visibleCount + 1);
  const stageHeight = stageRows * ROW_HEIGHT;

  const handleTogglePlay = () => {
    if (!playing && safeIdx >= frames.length - 1) {
      setFrameIdx(0);
    }
    setPlaying((p) => !p);
  };

  const handleReplay = () => {
    setFrameIdx(0);
    setPlaying(true);
  };

  return (
    <div data-slot="bar-race-chart" className={cn('space-y-3', className)}>
      <div className="rounded-2xl border border-border bg-panel p-5 shadow-sm">
        {/* Header */}
        <div className="mb-5 flex items-center justify-between gap-3">
          {title && <h4 className="text-sm font-semibold tracking-tight text-fg">{title}</h4>}
          <span className="font-mono text-xs font-medium tabular-nums text-muted">
            {currentFrame?.label ?? ''}
          </span>
        </div>

        {/* GPU Animated Overtaking Rows */}
        <div style={{ height: stageHeight }} className="relative overflow-hidden">
          {entities.map((entity, origIdx) => {
            const rank = rankById.get(entity.id) ?? origIdx;
            const val = currentFrame?.values[entity.id] ?? 0;
            const pct = Math.max(4, (val / maxValue) * 100);
            const tone = pickSeriesTone(entity.tone, origIdx);
            const isFadedOut = rank >= visibleCount;
            const prevRank = prevRankMap.get(entity.id);
            const isNewEntrant = prevRank !== undefined && prevRank >= visibleCount && rank < visibleCount;

            return (
              <div
                key={entity.id}
                style={{
                  height: ROW_HEIGHT,
                  transform: `translate3d(0, ${rank * ROW_HEIGHT}px, 0)`,
                }}
                className={cn(
                  'absolute inset-x-0 top-0 flex items-center gap-3 will-change-transform transition-[transform,opacity] duration-500 ease-[var(--ease-spring-smooth)] motion-reduce:transition-none',
                  isFadedOut ? 'opacity-25' : 'opacity-100',
                )}
              >
                {/* Rank # */}
                <span className="w-4 shrink-0 text-right font-mono text-xs tabular-nums text-muted">
                  {rank + 1}
                </span>

                {/* Avatar + Name */}
                <div className="flex w-36 shrink-0 items-center gap-2.5 sm:w-44">
                  <Avatar size="xs" className="border-border/60">
                    {entity.avatarSrc && <AvatarImage src={entity.avatarSrc} alt={entity.name} />}
                    <AvatarFallback tone="neutral" className="text-[9px]">
                      {getInitials(entity.name)}
                    </AvatarFallback>
                  </Avatar>
                  <span className="truncate text-xs font-medium text-fg sm:text-sm">{entity.name}</span>
                </div>

                {/* Animated Bar + Live Value */}
                <div className="flex min-w-0 flex-1 items-center gap-2.5">
                  <div className="relative h-7 min-w-0 flex-1">
                    <div
                      style={{ width: `${pct}%` }}
                      className={cn(
                        'h-full rounded-lg transition-[width] duration-500 ease-[var(--ease-spring-smooth)] motion-reduce:transition-none',
                        CHART_TONE_BG[tone],
                      )}
                    />
                  </div>
                  <span className="w-16 shrink-0 font-mono text-xs font-medium tabular-nums text-fg">
                    {formatValue(val)}
                  </span>
                </div>

                {/* New entrant badge */}
                <div className="hidden w-12 shrink-0 justify-end sm:flex">
                  {isNewEntrant && (
                    <Badge pastel="mint" size="xs" className="animate-zoom-in">
                      {localeCtx?.t('ui.chart.newEntry')}
                    </Badge>
                  )}
                </div>
              </div>
            );
          })}

          {/* Subtle bottom fade over rank N+1 */}
          {entities.length > visibleCount && (
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-0 bottom-0 h-8 bg-gradient-to-t from-panel to-transparent"
            />
          )}
        </div>

        {/* Transport Controls + Scrubber */}
        <div className="mt-4 flex flex-wrap items-center gap-3 border-t border-border pt-4">
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              disabled={safeIdx <= 0}
              onClick={() => {
                setPlaying(false);
                setFrameIdx((i) => Math.max(0, i - 1));
              }}
              aria-label={localeCtx?.t('ui.chart.previous')}
              className="inline-flex size-8 items-center justify-center rounded-full border border-border bg-panel text-muted transition-colors hover:bg-panel-2 hover:text-fg disabled:opacity-35"
            >
              <SkipBack className="size-3.5" />
            </button>
            <button
              type="button"
              onClick={handleTogglePlay}
              aria-label={playing ? localeCtx?.t('ui.chart.pause') : localeCtx?.t('ui.chart.play')}
              className="inline-flex size-9 items-center justify-center rounded-full bg-fg text-inverse shadow-sm transition-[scale,opacity] duration-150 hover:opacity-90 active:scale-95"
            >
              {playing ? <Pause className="size-3.5 fill-current" /> : <Play className="ml-0.5 size-3.5 fill-current" />}
            </button>
            <button
              type="button"
              disabled={safeIdx >= frames.length - 1}
              onClick={() => {
                setPlaying(false);
                setFrameIdx((i) => Math.min(frames.length - 1, i + 1));
              }}
              aria-label={localeCtx?.t('ui.chart.next')}
              className="inline-flex size-8 items-center justify-center rounded-full border border-border bg-panel text-muted transition-colors hover:bg-panel-2 hover:text-fg disabled:opacity-35"
            >
              <SkipForward className="size-3.5" />
            </button>
          </div>

          <div className="min-w-36 flex-1 px-1">
            <Slider
              min={0}
              max={Math.max(0, frames.length - 1)}
              step={1}
              value={[safeIdx]}
              onValueChange={([v]) => {
                setPlaying(false);
                if (v !== undefined) setFrameIdx(v);
              }}
              aria-label={title ?? currentFrame?.label}
            />
          </div>

          <span className="shrink-0 font-mono text-xs tabular-nums text-muted">
            {`${safeIdx + 1} / ${frames.length}`}
          </span>
        </div>
      </div>

      {/* Optional Footer Caption + Replay */}
      <div className="flex items-center justify-between gap-2 px-1 text-xs text-muted">
        <span>{caption ?? ''}</span>
        <button
          type="button"
          onClick={handleReplay}
          className="inline-flex items-center gap-1.5 text-xs font-medium text-muted underline-offset-4 transition-colors hover:text-fg hover:underline"
        >
          <RotateCcw className="size-3.5" />
          <span>{localeCtx?.t('ui.chart.replay')}</span>
        </button>
      </div>
    </div>
  );
}

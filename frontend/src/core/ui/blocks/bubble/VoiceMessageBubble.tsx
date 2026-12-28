import type React from 'react';
import { useContext, useEffect, useRef, useState } from 'react';
import { Pause, Play } from 'lucide-react';
import { cn } from '../../../lib/cn';
import { LocaleContext } from '../../../i18n/locale-context';
import {
  formatVoiceDuration,
  VOICE_SPEEDS,
  VOICE_WAVEFORM_PRESETS,
  voiceBubbleVariants,
  type VoiceBubbleTone,
} from './variants';

export type { VoiceBubbleTone };

export interface VoiceMessageBubbleProps extends Omit<React.ComponentProps<'div'>, 'children'> {
  /** Thời lượng tin nhắn thoại (giây). */
  durationSeconds: number;
  /** URL tệp âm thanh thật (bỏ trống sẽ chạy trình phát mô phỏng mượt cho UI/preview). */
  audioSrc?: string;
  /** Tông bong bóng: `'light'` (nền sáng nổi), `'dark'` (tương phản đảo) hoặc `'primary'` (accent hệ thống). */
  tone?: VoiceBubbleTone;
  /** Mảng biên độ sóng âm (0.15..1); bỏ trống dùng preset mặc định theo `waveformIndex`. */
  waveform?: readonly number[];
  /** Chọn mẫu sóng âm dựng sẵn (0..3). */
  waveformIndex?: number;
  /** Hiện nút đổi tốc độ `1× / 1.5× / 2×` khi đang phát (mặc định `true`). */
  showSpeedToggle?: boolean;
  onPlayStateChange?: (playing: boolean) => void;
}

/**
 * Bong bóng tin nhắn thoại tương tác (Voice Message Bubble) hỗ trợ:
 * - Phát / tạm dừng thật (nếu truyền `audioSrc`) hoặc mô phỏng mượt.
 * - Sóng âm tua nhanh bằng chuột / bàn phím (`ArrowLeft` / `ArrowRight`) với animation GPU `scaleY`.
 * - Đổi tốc độ phát (`1×`, `1.5×`, `2×`) và tự đồng bộ Light/Dark + 4 Accent Presets.
 */
export function VoiceMessageBubble({
  durationSeconds,
  audioSrc,
  tone = 'light',
  waveform,
  waveformIndex = 0,
  showSpeedToggle = true,
  onPlayStateChange,
  className,
  ...props
}: VoiceMessageBubbleProps) {
  const localeCtx = useContext(LocaleContext);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [playing, setPlaying] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const [speedIdx, setSpeedIdx] = useState(0);

  const speed = VOICE_SPEEDS[speedIdx] ?? 1;
  const bars = waveform ?? VOICE_WAVEFORM_PRESETS[Math.abs(waveformIndex) % VOICE_WAVEFORM_PRESETS.length]!;
  const safeDuration = Math.max(1, durationSeconds);

  useEffect(() => {
    if (audioRef.current) {
      audioRef.current.playbackRate = speed;
    }
  }, [speed]);

  useEffect(() => {
    if (!playing || audioSrc) return;
    const tickMs = 100;
    const id = window.setInterval(() => {
      setElapsed((prev) => {
        const next = prev + (tickMs / 1000) * speed;
        if (next >= safeDuration) {
          setPlaying(false);
          onPlayStateChange?.(false);
          return 0;
        }
        return next;
      });
    }, tickMs);
    return () => window.clearInterval(id);
  }, [playing, audioSrc, speed, safeDuration, onPlayStateChange]);

  const togglePlay = () => {
    const next = !playing;
    if (audioRef.current && audioSrc) {
      if (next) {
        void audioRef.current.play().catch(() => setPlaying(false));
      } else {
        audioRef.current.pause();
      }
    }
    setPlaying(next);
    onPlayStateChange?.(next);
  };

  const seekTo = (nextSeconds: number) => {
    const clamped = Math.min(safeDuration, Math.max(0, nextSeconds));
    setElapsed(clamped);
    if (audioRef.current && audioSrc) {
      audioRef.current.currentTime = clamped;
    }
  };

  const ratio = elapsed / safeDuration;
  const hasProgress = playing || elapsed > 0;
  const activeIdx = Math.min(bars.length - 1, Math.floor(ratio * bars.length));
  const remaining = Math.max(0, safeDuration - elapsed);

  const playButtonCls = cn(
    'relative flex size-10 shrink-0 items-center justify-center rounded-full outline-none transition-[scale,transform,box-shadow,background-color] duration-[var(--duration-fast)] ease-[var(--ease-spring)] hover:scale-105 active:scale-95 focus-visible:ring-2 focus-visible:ring-focus',
    tone === 'light' && 'border border-border bg-panel text-fg shadow-sm hover:bg-panel-2',
    tone === 'dark' && 'bg-inverse text-fg shadow-sm',
    tone === 'primary' && 'bg-primary-fg text-primary shadow-sm',
    playing && (tone === 'light' ? 'ring-4 ring-primary/15' : 'ring-4 ring-current/20'),
  );

  return (
    <div
      data-slot="voice-message-bubble"
      data-tone={tone}
      data-playing={playing ? 'true' : undefined}
      className={cn(voiceBubbleVariants({ tone }), className)}
      {...props}
    >
      {audioSrc && (
        <audio
          ref={audioRef}
          src={audioSrc}
          preload="metadata"
          onTimeUpdate={(e) => setElapsed(e.currentTarget.currentTime)}
          onEnded={() => {
            setPlaying(false);
            setElapsed(0);
            onPlayStateChange?.(false);
          }}
        />
      )}

      <button
        type="button"
        onClick={togglePlay}
        aria-label={playing ? localeCtx?.t('ui.bubble.pause') : localeCtx?.t('ui.bubble.play')}
        className={playButtonCls}
      >
        <span key={playing ? 'pause' : 'play'} className="inline-flex animate-icon-pop">
          {playing ? (
            <Pause className="size-4" strokeWidth={2.2} />
          ) : (
            <Play className="ml-0.5 size-4" strokeWidth={2} />
          )}
        </span>
      </button>

      {/* Interactive GPU Waveform Scrubber */}
      <div
        role="slider"
        tabIndex={0}
        aria-label={localeCtx?.t('ui.bubble.voiceMessage')}
        aria-valuemin={0}
        aria-valuemax={safeDuration}
        aria-valuenow={Math.round(elapsed)}
        onClick={(e) => {
          const rect = e.currentTarget.getBoundingClientRect();
          const pct = Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width));
          seekTo(pct * safeDuration);
        }}
        onKeyDown={(e) => {
          if (e.key === 'ArrowRight') seekTo(elapsed + 2);
          if (e.key === 'ArrowLeft') seekTo(elapsed - 2);
        }}
        className="flex h-7 min-w-0 flex-1 cursor-pointer items-center justify-between gap-[3px] rounded-md outline-none focus-visible:ring-2 focus-visible:ring-focus"
      >
        {bars.map((amp, idx) => {
          const filled = idx / bars.length <= ratio;
          const isNearHead = playing && Math.abs(idx - activeIdx) <= 1;
          return (
            <span
              key={idx}
              style={{ height: `${Math.max(18, Math.round(amp * 100))}%` }}
              className={cn(
                'w-[2.5px] shrink-0 rounded-full bg-current transition-[opacity,scale,transform] duration-150 motion-reduce:transition-none',
                !hasProgress ? 'opacity-90' : filled ? 'opacity-100' : 'opacity-30',
                isNearHead && 'scale-y-115',
              )}
            />
          );
        })}
      </div>

      {/* Duration & Optional Speed Control */}
      <div className="flex shrink-0 items-center gap-1.5">
        {showSpeedToggle && hasProgress && (
          <button
            type="button"
            onClick={() => setSpeedIdx((i) => (i + 1) % VOICE_SPEEDS.length)}
            aria-label={localeCtx?.t('ui.bubble.speed')}
            className={cn(
              'rounded-md px-1.5 py-0.5 font-mono text-[10px] font-semibold tabular-nums animate-zoom-in transition-colors',
              tone === 'light'
                ? 'bg-panel-2 text-fg hover:bg-panel-3'
                : 'bg-current/15 text-current hover:bg-current/25',
            )}
          >
            {`${speed}×`}
          </button>
        )}
        <span className="min-w-8 text-right font-mono text-xs font-medium tabular-nums">
          {formatVoiceDuration(hasProgress ? remaining : safeDuration)}
        </span>
      </div>
    </div>
  );
}

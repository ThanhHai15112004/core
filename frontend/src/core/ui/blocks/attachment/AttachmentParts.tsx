import { useContext, useEffect, useState } from 'react';
import { Pause, Play, Trash2, X } from 'lucide-react';
import { cn } from '../../../lib/cn';
import { LocaleContext } from '../../../i18n/locale-context';
import { Button } from '../../primitives/button';
import { Hint } from '../../primitives/tooltip';
import { DEFAULT_WAVEFORM, formatAudioClock, type AttachmentItem } from './helpers';

export function ProgressRing({ percent }: { percent: number }) {
  const clamped = Math.min(100, Math.max(0, percent));
  const r = 9;
  const c = 2 * Math.PI * r;
  const offset = c - (clamped / 100) * c;

  return (
    <svg viewBox="0 0 24 24" className="size-5 -rotate-90" aria-hidden="true">
      <circle cx="12" cy="12" r={r} fill="none" stroke="currentColor" strokeWidth="2.4" className="text-border-strong/70" />
      <circle
        cx="12"
        cy="12"
        r={r}
        fill="none"
        stroke="currentColor"
        strokeWidth="2.4"
        strokeLinecap="round"
        strokeDasharray={c}
        strokeDashoffset={offset}
        className="text-primary transition-[stroke-dashoffset] duration-300 ease-[var(--ease-spring-smooth)]"
      />
    </svg>
  );
}

export function AudioWaveformRow({
  item,
  onRemove,
  confirmDelete,
}: {
  item: AttachmentItem;
  onRemove?: (item: AttachmentItem) => void;
  confirmDelete?: boolean;
}) {
  const localeCtx = useContext(LocaleContext);
  const bars = item.waveform ?? DEFAULT_WAVEFORM;
  const duration = item.durationSeconds ?? 48;
  const [playing, setPlaying] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const [armingDelete, setArmingDelete] = useState(false);

  useEffect(() => {
    if (!playing) return;
    const id = window.setInterval(() => {
      setElapsed((prev) => {
        if (prev + 0.25 >= duration) {
          setPlaying(false);
          return 0;
        }
        return prev + 0.25;
      });
    }, 250);
    return () => window.clearInterval(id);
  }, [playing, duration]);

  const ratio = duration > 0 ? elapsed / duration : 0;
  const activeBarIdx = Math.min(bars.length - 1, Math.floor(ratio * bars.length));

  return (
    <div data-slot="attachment-audio" className="flex items-center gap-3 px-3.5 py-2.5 transition-colors hover:bg-panel-2/40">
      <button
        type="button"
        onClick={() => setPlaying((p) => !p)}
        aria-label={playing ? localeCtx?.t('ui.attachment.pause') : localeCtx?.t('ui.attachment.play')}
        className={cn(
          'flex size-9 shrink-0 items-center justify-center rounded-full bg-primary text-primary-fg shadow-sm transition-[transform,background-color,box-shadow] duration-[var(--duration-fast)] hover:scale-105 hover:bg-primary-hover active:scale-95',
          playing && 'ring-4 ring-primary/20',
        )}
      >
        {playing ? <Pause className="size-3.5 fill-current" /> : <Play className="ml-0.5 size-3.5 fill-current" />}
      </button>

      <div
        role="slider"
        tabIndex={0}
        aria-label={item.name}
        aria-valuemin={0}
        aria-valuemax={duration}
        aria-valuenow={Math.round(elapsed)}
        onClick={(e) => {
          const rect = e.currentTarget.getBoundingClientRect();
          const pct = Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width));
          setElapsed(pct * duration);
        }}
        onKeyDown={(e) => {
          if (e.key === 'ArrowRight') setElapsed((v) => Math.min(duration, v + 3));
          if (e.key === 'ArrowLeft') setElapsed((v) => Math.max(0, v - 3));
        }}
        className="group/wave flex h-8 min-w-0 flex-1 cursor-pointer items-center gap-[3px]"
      >
        {bars.map((amp, idx) => {
          const filled = idx / bars.length <= ratio;
          const isHead = playing && idx === activeBarIdx;
          return (
            <span
              key={idx}
              className={cn(
                'min-w-[2px] flex-1 rounded-full transition-[background-color,transform] duration-150',
                filled ? 'bg-primary' : 'bg-border-strong/75 group-hover/wave:bg-muted/60',
                isHead && 'scale-y-115 bg-primary-hover',
              )}
              style={{ height: `${Math.max(16, Math.round(amp * 100))}%` }}
            />
          );
        })}
      </div>

      <span className="shrink-0 font-mono text-2xs tabular-nums text-muted">
        {`${formatAudioClock(elapsed)} / ${formatAudioClock(duration)}`}
      </span>

      {onRemove && (
        <SafeRemoveButton
          armed={armingDelete}
          confirmDelete={Boolean(confirmDelete)}
          onArm={() => setArmingDelete(true)}
          onCancel={() => setArmingDelete(false)}
          onConfirm={() => onRemove(item)}
        />
      )}
    </div>
  );
}

export function SafeRemoveButton({
  armed,
  confirmDelete,
  useTrashIcon = true,
  onArm,
  onCancel,
  onConfirm,
}: {
  armed: boolean;
  confirmDelete: boolean;
  useTrashIcon?: boolean;
  onArm: () => void;
  onCancel: () => void;
  onConfirm: () => void;
}) {
  const localeCtx = useContext(LocaleContext);

  useEffect(() => {
    if (!armed) return;
    const timer = window.setTimeout(onCancel, 3000);
    return () => window.clearTimeout(timer);
  }, [armed, onCancel]);

  if (confirmDelete && armed) {
    return (
      <Button
        type="button"
        variant="destructive-soft"
        size="xs"
        onClick={(e) => {
          e.stopPropagation();
          onConfirm();
        }}
        className="h-7 rounded-lg px-2.5 animate-zoom-in"
      >
        <Trash2 className="size-3.5" />
        <span>{localeCtx?.t('ui.attachment.confirmRemove')}</span>
      </Button>
    );
  }

  return (
    <Hint content={localeCtx?.t('ui.attachment.remove')}>
      <Button
        type="button"
        variant="ghost"
        size="icon-xs"
        onClick={(e) => {
          e.stopPropagation();
          if (confirmDelete) onArm();
          else onConfirm();
        }}
        aria-label={localeCtx?.t('ui.attachment.remove')}
        className="text-muted hover:text-crit-fg"
      >
        {useTrashIcon ? <Trash2 /> : <X />}
      </Button>
    </Hint>
  );
}

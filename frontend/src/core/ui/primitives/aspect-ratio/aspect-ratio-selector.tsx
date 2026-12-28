import type React from 'react';
import { useContext, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { cn } from '../../../lib/cn';
import { LocaleContext } from '../../../i18n/locale-context';
import { Input } from '../input';
import {
  ASPECT_RATIO_PRESETS,
  type AspectRatioPreset,
  type AspectRatioSelection,
  type AspectRatioValue,
} from './presets';

export interface AspectRatioSelectorProps {
  presets?: readonly AspectRatioPreset[];
  value?: AspectRatioValue;
  defaultValue?: AspectRatioValue;
  onValueChange?: (selection: AspectRatioSelection) => void;
  allowCustom?: boolean;
  initialCustomSize?: { width: number; height: number };
  /** Hiện khung preview tự biến hình mượt theo tỉ lệ đã chọn. */
  showPreview?: boolean;
  /** Tuỳ biến nội dung bên trong khung preview đang biến hình. */
  renderPreview?: (selection: AspectRatioSelection) => React.ReactNode;
  /** Chú thích nhỏ phía dưới khung preview. */
  caption?: React.ReactNode;
  className?: string;
}

const PREVIEW_MAX_W = 340;
const PREVIEW_MAX_H = 220;

function fitPreviewBox(ratio: number): { width: number; height: number } {
  const safeRatio = Number.isFinite(ratio) && ratio > 0.15 && ratio < 6 ? ratio : 1;
  let width = PREVIEW_MAX_W;
  let height = width / safeRatio;
  if (height > PREVIEW_MAX_H) {
    height = PREVIEW_MAX_H;
    width = height * safeRatio;
  }
  return { width: Math.round(width), height: Math.round(height) };
}

/**
 * Bộ chọn tỉ lệ khung hình tương tác (1:1, 4:5, 3:2, 4:3, 16:9, 9:16, 21:9, Custom)
 * kèm indicator trượt mượt GPU và khung preview biến hình trực quan.
 */
export function AspectRatioSelector({
  presets = ASPECT_RATIO_PRESETS,
  value: controlledValue,
  defaultValue = '1:1',
  onValueChange,
  allowCustom = true,
  initialCustomSize = { width: 1440, height: 900 },
  showPreview = true,
  renderPreview,
  caption,
  className,
}: AspectRatioSelectorProps) {
  const localeCtx = useContext(LocaleContext);
  const [uncontrolledValue, setUncontrolledValue] = useState<AspectRatioValue>(defaultValue);
  const [customWidth, setCustomWidth] = useState(initialCustomSize.width);
  const [customHeight, setCustomHeight] = useState(initialCustomSize.height);
  const [pillStyle, setPillStyle] = useState<{ left: number; width: number; ready: boolean }>({
    left: 0,
    width: 0,
    ready: false,
  });

  const barRef = useRef<HTMLDivElement | null>(null);
  const btnRefs = useRef<Record<string, HTMLButtonElement | null>>({});

  const activeId = controlledValue ?? uncontrolledValue;

  const selection = useMemo<AspectRatioSelection>(() => {
    if (activeId === 'custom') {
      const w = Math.max(64, Math.min(4096, customWidth || 1024));
      const h = Math.max(64, Math.min(4096, customHeight || 1024));
      return { id: 'custom', width: w, height: h, ratio: w / h };
    }
    const found = presets.find((p) => p.id === activeId) ?? presets[0]!;
    return { id: found.id, width: found.width, height: found.height, ratio: found.ratio };
  }, [activeId, customWidth, customHeight, presets]);

  const previewBox = useMemo(() => fitPreviewBox(selection.ratio), [selection.ratio]);

  useLayoutEffect(() => {
    const updatePill = () => {
      const bar = barRef.current;
      const btn = btnRefs.current[activeId];
      if (!bar || !btn) return;
      const barRect = bar.getBoundingClientRect();
      const btnRect = btn.getBoundingClientRect();
      if (btnRect.width === 0) return;
      setPillStyle({
        left: btnRect.left - barRect.left + bar.scrollLeft,
        width: btnRect.width,
        ready: true,
      });
    };

    updatePill();
    if (typeof ResizeObserver === 'undefined' || !barRef.current) return;
    const observer = new ResizeObserver(updatePill);
    observer.observe(barRef.current);
    return () => observer.disconnect();
  }, [activeId, presets, allowCustom]);

  const selectRatio = (nextId: AspectRatioValue) => {
    if (controlledValue === undefined) setUncontrolledValue(nextId);
    if (nextId === 'custom') {
      const w = Math.max(64, Math.min(4096, customWidth || 1024));
      const h = Math.max(64, Math.min(4096, customHeight || 1024));
      onValueChange?.({ id: 'custom', width: w, height: h, ratio: w / h });
      return;
    }
    const preset = presets.find((p) => p.id === nextId) ?? presets[0]!;
    onValueChange?.({ id: preset.id, width: preset.width, height: preset.height, ratio: preset.ratio });
  };

  const handleCustomChange = (nextW: number, nextH: number) => {
    setCustomWidth(nextW);
    setCustomHeight(nextH);
    const w = Math.max(64, Math.min(4096, nextW || 1024));
    const h = Math.max(64, Math.min(4096, nextH || 1024));
    onValueChange?.({ id: 'custom', width: w, height: h, ratio: w / h });
  };

  return (
    <div data-slot="aspect-ratio-selector" className={cn('flex flex-col items-center gap-5', className)}>
      {/* Segmented Ratio Bar */}
      <div
        ref={barRef}
        role="radiogroup"
        aria-label={localeCtx?.t('ui.aspectRatio.selectRatio')}
        className="relative inline-flex max-w-full items-center gap-0.5 overflow-x-auto rounded-xl border border-border/80 bg-panel-2 p-1"
      >
        {pillStyle.ready && (
          <span
            aria-hidden="true"
            className="pointer-events-none absolute inset-y-1 left-0 rounded-lg border border-border bg-panel shadow-sm transition-[transform,width] duration-300 ease-[var(--ease-spring-smooth)]"
            style={{
              width: `${pillStyle.width}px`,
              transform: `translate3d(${pillStyle.left}px, 0, 0)`,
            }}
          />
        )}

        {presets.map((preset) => {
          const isActive = activeId === preset.id;
          return (
            <button
              key={preset.id}
              ref={(el) => {
                btnRefs.current[preset.id] = el;
              }}
              type="button"
              role="radio"
              aria-checked={isActive}
              onClick={() => selectRatio(preset.id)}
              className={cn(
                'relative z-10 inline-flex h-8 shrink-0 items-center gap-2 whitespace-nowrap rounded-lg px-2.5 text-xs font-medium tabular-nums transition-colors duration-[var(--duration-fast)]',
                isActive ? 'text-fg' : 'text-muted hover:text-fg',
                !pillStyle.ready && isActive && 'border border-border bg-panel shadow-sm',
              )}
            >
              <span
                aria-hidden="true"
                className={cn(
                  'inline-block shrink-0 rounded-[3px] border-[1.5px] transition-colors',
                  isActive ? 'border-fg' : 'border-muted',
                )}
                style={{ width: `${preset.iconWidth}px`, height: `${preset.iconHeight}px` }}
              />
              <span>{preset.label}</span>
            </button>
          );
        })}

        {allowCustom && (
          <button
            ref={(el) => {
              btnRefs.current.custom = el;
            }}
            type="button"
            role="radio"
            aria-checked={activeId === 'custom'}
            onClick={() => selectRatio('custom')}
            className={cn(
              'relative z-10 inline-flex h-8 shrink-0 items-center gap-2 whitespace-nowrap rounded-lg px-2.5 text-xs font-medium transition-colors duration-[var(--duration-fast)]',
              activeId === 'custom' ? 'text-fg' : 'text-muted hover:text-fg',
              !pillStyle.ready && activeId === 'custom' && 'border border-border bg-panel shadow-sm',
            )}
          >
            <span
              aria-hidden="true"
              className={cn(
                'inline-block size-3.5 shrink-0 rounded-[3px] border-[1.5px] border-dashed transition-colors',
                activeId === 'custom' ? 'border-fg' : 'border-muted',
              )}
            />
            <span>{localeCtx?.t('ui.aspectRatio.custom')}</span>
          </button>
        )}
      </div>

      {/* Custom Width × Height Inputs */}
      {allowCustom && activeId === 'custom' && (
        <div className="flex flex-wrap items-center justify-center gap-2 animate-enter-up">
          <div className="flex items-center gap-1.5">
            <span className="text-2xs font-medium text-muted">{localeCtx?.t('ui.aspectRatio.width')}</span>
            <Input
              type="number"
              min={64}
              max={4096}
              step={16}
              value={customWidth}
              onChange={(e) => handleCustomChange(Number(e.target.value), customHeight)}
              className="h-8 w-24 font-mono text-xs tabular-nums"
            />
          </div>
          <span aria-hidden="true" className="font-mono text-xs text-faint">×</span>
          <div className="flex items-center gap-1.5">
            <span className="text-2xs font-medium text-muted">{localeCtx?.t('ui.aspectRatio.height')}</span>
            <Input
              type="number"
              min={64}
              max={4096}
              step={16}
              value={customHeight}
              onChange={(e) => handleCustomChange(customWidth, Number(e.target.value))}
              className="h-8 w-24 font-mono text-xs tabular-nums"
            />
          </div>
        </div>
      )}

      {/* Live Morphing Preview Stage */}
      {showPreview && (
        <div className="flex min-h-[244px] w-full items-center justify-center px-2">
          <div
            data-slot="aspect-ratio-preview"
            className="flex items-center justify-center overflow-hidden rounded-xl border border-border-strong/80 bg-panel-2/80 shadow-sm transition-[width,height] duration-300 ease-[var(--ease-spring-smooth)]"
            style={{ width: `${previewBox.width}px`, height: `${previewBox.height}px` }}
          >
            {renderPreview ? (
              renderPreview(selection)
            ) : (
              <span
                key={`${selection.width}x${selection.height}`}
                className="select-none font-mono text-sm font-medium tabular-nums text-muted animate-fade-in"
              >
                {`${selection.width} × ${selection.height}`}
              </span>
            )}
          </div>
        </div>
      )}

      {caption !== false && (
        <p className="text-center text-xs text-muted">
          {caption ?? localeCtx?.t('ui.aspectRatio.hint')}
        </p>
      )}
    </div>
  );
}

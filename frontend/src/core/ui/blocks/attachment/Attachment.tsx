import type React from 'react';
import { useContext, useEffect, useMemo, useRef, useState } from 'react';
import { Check, Clock, Download, ExternalLink, Eye, FileWarning, RefreshCw, Upload, X } from 'lucide-react';
import { cn } from '../../../lib/cn';
import { formatBytes } from '../../../lib/format';
import { LocaleContext } from '../../../i18n/locale-context';
import { Badge } from '../../primitives/badge';
import { Button } from '../../primitives/button';
import { Hint } from '../../primitives/tooltip';
import { AudioWaveformRow, ProgressRing, SafeRemoveButton } from './AttachmentParts';
import { AttachmentPreviewDialog } from './AttachmentPreviewDialog';
import {
  getAttachmentIcon,
  getAttachmentIconTone,
  resolveAttachmentKind,
  type AttachmentItem,
  type AttachmentKind,
  type AttachmentStatus,
} from './helpers';

export type { AttachmentItem, AttachmentKind, AttachmentStatus };

export interface AttachmentProps {
  item: AttachmentItem;
  variant?: 'card' | 'chip' | 'row';
  /** Bật nút xoá 2 bước (`Trash` → pill `Remove` màu hồng dịu). */
  confirmDelete?: boolean;
  onPreview?: (item: AttachmentItem) => void;
  onUpload?: (item: AttachmentItem) => void;
  onDownload?: (item: AttachmentItem) => void;
  onRetry?: (item: AttachmentItem) => void;
  onRemove?: (item: AttachmentItem) => void;
  className?: string;
}

/**
 * Thẻ tệp đính kèm đa trạng thái (`queued`, `uploading`, `processing`, `uploaded`, `ready`, `error`)
 * với màu sắc phân loại pastel theo định dạng, vòng tiến trình SVG, sweep fill GPU,
 * âm thanh waveform, xem trước tích hợp và xoá an toàn 2 bước.
 */
export function Attachment({
  item,
  variant = 'card',
  confirmDelete = false,
  onPreview,
  onUpload,
  onDownload,
  onRetry,
  onRemove,
  className,
}: AttachmentProps) {
  const localeCtx = useContext(LocaleContext);
  const [armingDelete, setArmingDelete] = useState(false);
  const rootRef = useRef<HTMLDivElement | null>(null);
  const prevStatusRef = useRef<AttachmentStatus>(item.status ?? 'ready');

  const status: AttachmentStatus = item.status ?? 'ready';
  const kind = resolveAttachmentKind(item);
  const Icon = getAttachmentIcon(item);
  const fileTone = getAttachmentIconTone(item);

  // Subtle horizontal shake when transitioning into error state (GPU transform, reduced-motion safe)
  useEffect(() => {
    const prev = prevStatusRef.current;
    prevStatusRef.current = status;
    const node = rootRef.current;
    if (!node || prev === status || status !== 'error' || typeof node.animate !== 'function') return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    node.animate(
      [
        { transform: 'translateX(0)' },
        { transform: 'translateX(-4px)' },
        { transform: 'translateX(4px)' },
        { transform: 'translateX(-3px)' },
        { transform: 'translateX(2px)' },
        { transform: 'translateX(0)' },
      ],
      { duration: 360, easing: 'ease-out' },
    );
  }, [status]);

  if (variant === 'row' && kind === 'audio') {
    return <AudioWaveformRow item={item} onRemove={onRemove} confirmDelete={confirmDelete} />;
  }

  if (variant === 'chip') {
    return (
      <div
        ref={rootRef}
        data-slot="attachment"
        data-variant="chip"
        data-status={status}
        className={cn(
          'inline-flex max-w-64 items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs transition-[border-color,background-color,transform] duration-[var(--duration-fast)]',
          status === 'error'
            ? 'border-crit-border bg-crit-bg text-crit-fg'
            : status === 'uploaded'
              ? 'border-ok-border bg-ok-bg/40 text-fg'
              : 'border-border bg-panel-2 text-fg hover:border-border-strong',
          className,
        )}
      >
        {status === 'uploaded' ? (
          <Check className="size-3.5 shrink-0 text-ok-fg" />
        ) : (
          <Icon className="size-3.5 shrink-0 text-muted" />
        )}
        <button
          type="button"
          onClick={() => onPreview?.(item)}
          className={cn('min-w-0 flex-1 truncate text-left font-medium', !onPreview && 'cursor-default')}
        >
          {item.name}
        </button>
        {item.sizeBytes !== undefined && (
          <span className="shrink-0 font-mono text-2xs tabular-nums text-muted">{formatBytes(item.sizeBytes)}</span>
        )}
        {onRemove && (
          <button
            type="button"
            onClick={() => onRemove(item)}
            aria-label={localeCtx?.t('ui.attachment.remove')}
            className="rounded-full p-0.5 text-muted transition-colors hover:bg-panel-3 hover:text-fg"
          >
            <X className="size-3" />
          </button>
        )}
      </div>
    );
  }

  const pct = Math.min(100, Math.max(0, item.progress ?? 0));
  const subtitle = (() => {
    if (item.statusText) return item.statusText;
    if (status === 'queued') return localeCtx?.t('ui.attachment.readyToUpload');
    if (status === 'uploading') return localeCtx?.t('ui.attachment.uploading', { percent: Math.round(pct) });
    if (status === 'processing') return localeCtx?.t('ui.attachment.processing');
    if (status === 'error') return item.errorMessage ?? localeCtx?.t('ui.attachment.uploadFailed');
    if (status === 'uploaded') {
      const base = localeCtx?.t('ui.attachment.uploaded') ?? '';
      return item.sizeBytes !== undefined ? `${base} · ${formatBytes(item.sizeBytes)}` : base;
    }
    if (kind === 'link') return localeCtx?.t('ui.attachment.webLink');
    return item.sizeBytes !== undefined ? formatBytes(item.sizeBytes) : undefined;
  })();

  const isRow = variant === 'row';
  const canPreview = Boolean(onPreview && status !== 'uploading' && status !== 'error');

  const cardClasses = isRow
    ? 'group relative flex items-center gap-3 px-3.5 py-2.5 transition-colors hover:bg-panel-2/50'
    : cn(
        'group relative flex items-center gap-3 overflow-hidden rounded-2xl border px-3.5 py-3 animate-enter-up transition-[border-color,background-color,box-shadow,transform] duration-[var(--duration-normal)] ease-[var(--ease-spring-smooth)]',
        status === 'queued' && 'border-dashed border-border-strong bg-panel hover:border-primary/45',
        status === 'uploading' && 'border-primary/35 bg-panel shadow-sm',
        status === 'processing' && 'border-pastel-violet-fg/30 bg-pastel-violet-bg/20',
        status === 'uploaded' && 'border-ok-border bg-ok-bg/20 hover:bg-ok-bg/30',
        status === 'error' && 'border-crit-border bg-crit-bg/25',
        status === 'ready' && 'border-border bg-panel hover:-translate-y-[1px] hover:border-border-strong hover:shadow-sm',
      );

  const iconBoxClasses = cn(
    'relative z-10 flex size-10 shrink-0 items-center justify-center rounded-xl border transition-[background-color,border-color,color,transform] duration-[var(--duration-normal)]',
    status === 'uploaded' && 'border-ok-border/60 bg-ok-bg text-ok-fg',
    status === 'error' && 'border-crit-border/60 bg-crit-bg text-crit-fg',
    status === 'uploading' && 'border-primary/20 bg-accent-soft/60 text-primary',
    status === 'processing' && 'border-pastel-violet-fg/20 bg-pastel-violet-bg text-pastel-violet-fg',
    status === 'queued' && 'border-border/70 bg-panel-2 text-muted',
    status === 'ready' && cn(fileTone, 'group-hover:scale-[1.03]'),
  );

  return (
    <div
      ref={rootRef}
      data-slot="attachment"
      data-variant={variant}
      data-status={status}
      className={cn(cardClasses, className)}
    >
      {/* Subtle GPU background fill sweep + bottom progress bar while uploading */}
      {!isRow && status === 'uploading' && (
        <>
          <span
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 origin-left bg-primary/[0.06] transition-transform duration-300 ease-[var(--ease-spring-smooth)]"
            style={{ transform: `scaleX(${pct / 100})` }}
          />
          <span
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 bottom-0 h-0.5 bg-panel-2"
          >
            <span
              className="block h-full w-full origin-left bg-primary transition-transform duration-300 ease-[var(--ease-spring-smooth)]"
              style={{ transform: `scaleX(${pct / 100})` }}
            />
          </span>
        </>
      )}

      {/* Subtle shimmer bar along bottom edge while processing */}
      {!isRow && status === 'processing' && (
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 bottom-0 h-0.5 overflow-hidden bg-pastel-violet-bg"
        >
          <span className="block h-full w-1/2 rounded-full bg-pastel-violet-fg/75 animate-progress-indeterminate" />
        </span>
      )}

      {/* Leading Icon / Thumbnail / Ring */}
      {item.thumbnailUrl && status !== 'uploading' && status !== 'error' && status !== 'uploaded' ? (
        <button
          type="button"
          onClick={() => canPreview && onPreview?.(item)}
          className={cn(
            'relative z-10 size-10 shrink-0 overflow-hidden rounded-xl border border-border bg-panel-2',
            canPreview ? 'cursor-pointer' : 'cursor-default',
          )}
          tabIndex={canPreview ? 0 : -1}
          aria-label={item.name}
        >
          <img
            src={item.thumbnailUrl}
            alt={item.name}
            className="size-full object-cover transition-transform duration-300 ease-[var(--ease-spring-smooth)] group-hover:scale-105"
          />
        </button>
      ) : (
        <span className={iconBoxClasses}>
          {status === 'queued' && <Clock className="size-4" />}
          {status === 'uploading' && <ProgressRing percent={pct} />}
          {status === 'processing' && <Icon className="size-4 animate-pulse" />}
          {status === 'uploaded' && <Check className="size-4.5 animate-icon-pop" strokeWidth={2.3} />}
          {status === 'error' && <FileWarning className="size-4.5 animate-icon-pop" />}
          {status === 'ready' && <Icon className="size-4" />}
        </span>
      )}

      {/* Name (clickable for preview) + Status Subtitle */}
      <div className="relative z-10 min-w-0 flex-1">
        {canPreview ? (
          <button
            type="button"
            onClick={() => onPreview?.(item)}
            className="block max-w-full truncate text-left text-sm font-medium leading-snug text-fg transition-colors hover:text-primary"
          >
            {item.name}
          </button>
        ) : (
          <div
            className={cn(
              'truncate text-sm font-medium leading-snug',
              status === 'uploading' ? 'text-fg-2' : 'text-fg',
            )}
          >
            {item.name}
          </div>
        )}
        {subtitle && (
          <div
            className={cn(
              'mt-0.5 truncate text-xs tabular-nums',
              status === 'error'
                ? 'font-medium text-crit-fg'
                : status === 'uploaded'
                  ? 'text-ok-fg'
                  : status === 'processing'
                    ? 'text-pastel-violet-fg'
                    : status === 'uploading'
                      ? 'text-primary'
                      : 'text-muted',
            )}
          >
            {subtitle}
          </div>
        )}
      </div>

      {/* Trailing Actions */}
      <div className="relative z-10 flex shrink-0 items-center gap-1">
        {status === 'queued' && onUpload && (
          <Hint content={localeCtx?.t('ui.attachment.startUpload')}>
            <Button
              type="button"
              variant="ghost"
              size="icon-xs"
              onClick={() => onUpload(item)}
              aria-label={localeCtx?.t('ui.attachment.startUpload')}
              className="text-primary hover:bg-accent-soft"
            >
              <Upload />
            </Button>
          </Hint>
        )}

        {status === 'error' && onRetry && (
          <Hint content={localeCtx?.t('ui.attachment.retry')}>
            <Button
              type="button"
              variant="ghost"
              size="icon-xs"
              onClick={() => onRetry(item)}
              aria-label={localeCtx?.t('ui.attachment.retry')}
              className="group/retry text-crit-fg hover:bg-crit-bg"
            >
              <RefreshCw className="transition-transform duration-300 ease-[var(--ease-spring-smooth)] group-hover/retry:rotate-180" />
            </Button>
          </Hint>
        )}

        {canPreview && (
          <Hint content={localeCtx?.t('ui.attachment.preview')}>
            <Button
              type="button"
              variant="ghost"
              size="icon-xs"
              onClick={() => onPreview?.(item)}
              aria-label={localeCtx?.t('ui.attachment.preview')}
              className="text-muted hover:bg-panel-2 hover:text-fg"
            >
              <Eye />
            </Button>
          </Hint>
        )}

        {kind === 'link' && item.url && (
          <Hint content={localeCtx?.t('ui.attachment.openLink')}>
            <Button variant="ghost" size="icon-xs" asChild aria-label={localeCtx?.t('ui.attachment.openLink')}>
              <a href={item.url} target="_blank" rel="noreferrer">
                <ExternalLink />
              </a>
            </Button>
          </Hint>
        )}

        {kind !== 'link' && (onDownload || item.url) && status !== 'uploading' && status !== 'error' && (
          <Hint content={localeCtx?.t('ui.attachment.download')}>
            {onDownload ? (
              <Button
                type="button"
                variant="ghost"
                size="icon-xs"
                onClick={() => onDownload(item)}
                aria-label={localeCtx?.t('ui.attachment.download')}
                className="text-muted hover:bg-panel-2 hover:text-fg"
              >
                <Download />
              </Button>
            ) : (
              <Button variant="ghost" size="icon-xs" asChild aria-label={localeCtx?.t('ui.attachment.download')}>
                <a href={item.url} download={item.name}>
                  <Download />
                </a>
              </Button>
            )}
          </Hint>
        )}

        {onRemove && (
          <SafeRemoveButton
            armed={armingDelete}
            confirmDelete={confirmDelete}
            useTrashIcon={isRow}
            onArm={() => setArmingDelete(true)}
            onCancel={() => setArmingDelete(false)}
            onConfirm={() => onRemove(item)}
          />
        )}
      </div>
    </div>
  );
}


export interface AttachmentListProps {
  items: readonly AttachmentItem[];
  variant?: 'card' | 'chip' | 'panel';
  title?: React.ReactNode;
  confirmDelete?: boolean;
  /** Bật modal xem trước tích hợp sẵn khi bấm vào tên tệp hoặc nút Xem trước (mặc định `true`). */
  enableBuiltInPreview?: boolean;
  onPreview?: (item: AttachmentItem) => void;
  onUpload?: (item: AttachmentItem) => void;
  onDownload?: (item: AttachmentItem) => void;
  onRetry?: (item: AttachmentItem) => void;
  onRemove?: (item: AttachmentItem) => void;
  className?: string;
}

export function AttachmentList({
  items,
  variant = 'card',
  title,
  confirmDelete = false,
  enableBuiltInPreview = true,
  onPreview,
  onUpload,
  onDownload,
  onRetry,
  onRemove,
  className,
}: AttachmentListProps) {
  const localeCtx = useContext(LocaleContext);
  const [previewItem, setPreviewItem] = useState<AttachmentItem | null>(null);

  const totalBytes = useMemo(
    () => items.reduce((sum, it) => sum + (it.sizeBytes ?? 0), 0),
    [items],
  );

  if (items.length === 0) return null;

  const handlePreview = onPreview ?? (enableBuiltInPreview ? (it: AttachmentItem) => setPreviewItem(it) : undefined);

  if (variant === 'panel') {
    return (
      <>
        <div
          data-slot="attachment-panel"
          aria-label={localeCtx?.t('ui.attachment.attachments')}
          className={cn('rounded-2xl border border-border bg-panel-2/50 p-1.5', className)}
        >
          <div className="flex items-center justify-between px-3 py-2">
            <div className="flex items-center gap-2">
              <span className="text-xs font-semibold text-fg">
                {title ?? localeCtx?.t('ui.attachment.attachments')}
              </span>
              <Badge variant="outline" size="xs" className="bg-panel font-mono tabular-nums">
                {items.length}
              </Badge>
            </div>
            {totalBytes > 0 && (
              <span className="font-mono text-2xs tabular-nums text-muted">{formatBytes(totalBytes)}</span>
            )}
          </div>

          <div className="divide-y divide-border overflow-hidden rounded-xl border border-border bg-panel shadow-sm">
            {items.map((item) => (
              <Attachment
                key={item.id}
                item={item}
                variant="row"
                confirmDelete={confirmDelete}
                onPreview={handlePreview}
                onUpload={onUpload}
                onDownload={onDownload}
                onRetry={onRetry}
                onRemove={onRemove}
              />
            ))}
          </div>
        </div>

        {enableBuiltInPreview && !onPreview && (
          <AttachmentPreviewDialog
            item={previewItem}
            onOpenChange={(open) => {
              if (!open) setPreviewItem(null);
            }}
            onDownload={onDownload}
          />
        )}
      </>
    );
  }

  return (
    <>
      <div
        data-slot="attachment-list"
        aria-label={localeCtx?.t('ui.attachment.attachments')}
        className={cn(
          variant === 'chip' ? 'flex flex-wrap items-center gap-1.5' : 'flex flex-col gap-2.5',
          className,
        )}
      >
        {items.map((item) => (
          <Attachment
            key={item.id}
            item={item}
            variant={variant}
            confirmDelete={confirmDelete}
            onPreview={handlePreview}
            onUpload={onUpload}
            onDownload={onDownload}
            onRetry={onRetry}
            onRemove={onRemove}
          />
        ))}
      </div>

      {enableBuiltInPreview && !onPreview && (
        <AttachmentPreviewDialog
          item={previewItem}
          onOpenChange={(open) => {
            if (!open) setPreviewItem(null);
          }}
          onDownload={onDownload}
        />
      )}
    </>
  );
}

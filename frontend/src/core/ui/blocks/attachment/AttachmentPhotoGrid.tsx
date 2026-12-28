import type React from 'react';
import { useContext, useState } from 'react';
import { FileImage, Plus } from 'lucide-react';
import { cn } from '../../../lib/cn';
import { LocaleContext } from '../../../i18n/locale-context';
import { AttachmentPreviewDialog } from './AttachmentPreviewDialog';
import type { AttachmentItem } from './helpers';

export interface AttachmentPhotoGridProps {
  photos: readonly AttachmentItem[];
  title?: React.ReactNode;
  onAdd?: () => void;
  onSelect?: (photo: AttachmentItem) => void;
  className?: string;
}

/** Lưới hình ảnh đính kèm bo tròn kèm ô dấu `+` thêm ảnh và xem phóng to tích hợp. */
export function AttachmentPhotoGrid({ photos, title, onAdd, onSelect, className }: AttachmentPhotoGridProps) {
  const localeCtx = useContext(LocaleContext);
  const [previewPhoto, setPreviewPhoto] = useState<AttachmentItem | null>(null);

  return (
    <>
      <div data-slot="attachment-photo-grid" className={cn('space-y-2', className)}>
        <div className="text-xs font-medium text-muted">
          {title ?? localeCtx?.t('ui.attachment.photos')}
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          {photos.map((photo) => (
            <button
              key={photo.id}
              type="button"
              onClick={() => (onSelect ? onSelect(photo) : setPreviewPhoto(photo))}
              aria-label={photo.name}
              className="group/photo relative size-20 overflow-hidden rounded-2xl border border-border bg-panel-2 shadow-sm animate-enter-up transition-[border-color,box-shadow,transform] duration-200 ease-[var(--ease-spring-smooth)] hover:-translate-y-0.5 hover:border-primary/45 hover:shadow-md"
            >
              {photo.thumbnailUrl || photo.url ? (
                <img
                  src={photo.thumbnailUrl ?? photo.url}
                  alt={photo.name}
                  className="size-full object-cover transition-transform duration-300 ease-[var(--ease-spring-smooth)] group-hover/photo:scale-105"
                />
              ) : (
                <span className="flex size-full items-center justify-center bg-gradient-to-br from-pastel-sky-bg via-panel-2 to-pastel-mint-bg text-pastel-sky-fg">
                  <FileImage className="size-5" />
                </span>
              )}
              <span
                aria-hidden="true"
                className="pointer-events-none absolute inset-x-0 bottom-0 truncate bg-overlay/75 px-1.5 py-0.5 text-center text-[10px] font-medium text-inverse opacity-0 transition-opacity duration-200 group-hover/photo:opacity-100"
              >
                {photo.name}
              </span>
            </button>
          ))}

          {onAdd && (
            <button
              type="button"
              onClick={onAdd}
              aria-label={localeCtx?.t('ui.attachment.addPhoto')}
              className="flex size-20 items-center justify-center rounded-2xl border border-dashed border-border-strong bg-panel text-muted transition-[border-color,background-color,color,transform] duration-200 hover:-translate-y-0.5 hover:border-primary/60 hover:bg-accent-soft/30 hover:text-primary active:scale-95"
            >
              <Plus className="size-5" />
            </button>
          )}
        </div>
      </div>

      {!onSelect && (
        <AttachmentPreviewDialog
          item={previewPhoto}
          onOpenChange={(open) => {
            if (!open) setPreviewPhoto(null);
          }}
        />
      )}
    </>
  );
}

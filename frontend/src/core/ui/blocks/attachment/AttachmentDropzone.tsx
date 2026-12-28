import { useContext, useRef, useState } from 'react';
import { Upload } from 'lucide-react';
import { cn } from '../../../lib/cn';
import { LocaleContext } from '../../../i18n/locale-context';

export interface AttachmentDropzoneProps {
  onFilesAdded: (files: File[]) => void;
  accept?: string;
  multiple?: boolean;
  maxSizeLabel?: string;
  disabled?: boolean;
  className?: string;
}

/** Khung kéo-thả tệp 2 lớp (Drop files here or browse) có hiệu ứng drag-over mượt. */
export function AttachmentDropzone({
  onFilesAdded,
  accept,
  multiple = true,
  maxSizeLabel = '500 MB',
  disabled = false,
  className,
}: AttachmentDropzoneProps) {
  const localeCtx = useContext(LocaleContext);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [dragging, setDragging] = useState(false);

  const emitFiles = (list: FileList | null) => {
    if (!list || list.length === 0) return;
    onFilesAdded(Array.from(list));
  };

  return (
    <div
      data-slot="attachment-dropzone"
      data-dragging={dragging ? 'true' : undefined}
      onDragOver={(e) => {
        e.preventDefault();
        if (!disabled) setDragging(true);
      }}
      onDragLeave={() => setDragging(false)}
      onDrop={(e) => {
        e.preventDefault();
        setDragging(false);
        if (!disabled) emitFiles(e.dataTransfer.files);
      }}
      onClick={() => {
        if (!disabled) inputRef.current?.click();
      }}
      className={cn(
        'group/drop cursor-pointer rounded-2xl border border-border bg-panel-2/40 p-1.5 transition-colors hover:border-border-strong',
        disabled && 'pointer-events-none opacity-50',
        className,
      )}
    >
      <input
        ref={inputRef}
        type="file"
        accept={accept}
        multiple={multiple}
        className="hidden"
        onChange={(e) => {
          emitFiles(e.target.files);
          e.target.value = '';
        }}
      />
      <div
        className={cn(
          'flex flex-col items-center justify-center gap-2 rounded-xl border border-dashed px-6 py-7 text-center transition-[border-color,background-color,transform] duration-[var(--duration-normal)] ease-[var(--ease-spring-smooth)]',
          dragging
            ? 'scale-[1.005] border-primary bg-accent-soft/45'
            : 'border-border-strong bg-panel group-hover/drop:border-primary/50 group-hover/drop:bg-panel-2/30',
        )}
      >
        <span
          className={cn(
            'flex size-10 items-center justify-center rounded-xl border border-border bg-panel-2 text-fg shadow-sm transition-[transform,color,border-color,background-color] duration-200 ease-[var(--ease-spring)] group-hover/drop:-translate-y-0.5 group-hover/drop:border-primary/40 group-hover/drop:bg-accent-soft/60 group-hover/drop:text-primary',
            dragging && '-translate-y-1 scale-105 border-primary/50 bg-accent-soft text-primary',
          )}
        >
          <Upload className="size-4" />
        </span>
        <div className="text-sm font-medium text-fg">
          <span>{localeCtx?.t('ui.attachment.dropHere')} </span>
          <span className="underline decoration-border-strong underline-offset-4 transition-colors group-hover/drop:text-primary group-hover/drop:decoration-primary">
            {localeCtx?.t('ui.attachment.browse')}
          </span>
        </div>
        <p className="text-xs text-muted">
          {localeCtx?.t('ui.attachment.maxSize', { size: maxSizeLabel })}
        </p>
      </div>
    </div>
  );
}

import { useContext, useEffect, useMemo, useState } from 'react';
import { Download, ExternalLink, FileImage, Globe, ZoomIn, ZoomOut } from 'lucide-react';
import { cn } from '../../../lib/cn';
import { formatBytes } from '../../../lib/format';
import { LocaleContext } from '../../../i18n/locale-context';
import { AspectRatio } from '../../primitives/aspect-ratio';
import { Badge } from '../../primitives/badge';
import { Button } from '../../primitives/button';
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '../../primitives/dialog';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '../../primitives/table';
import { CodeBlock } from '../CodeBlock';
import { AudioWaveformRow } from './AttachmentParts';
import {
  getAttachmentIcon,
  getAttachmentIconTone,
  isCsvAttachment,
  parseCsvPreview,
  resolveAttachmentKind,
  type AttachmentItem,
} from './helpers';

export interface AttachmentPreviewDialogProps {
  item: AttachmentItem | null;
  onOpenChange: (open: boolean) => void;
  onDownload?: (item: AttachmentItem) => void;
}

/**
 * Cửa sổ xem trước tệp đính kèm đa định dạng:
 * - Hình ảnh (hỗ trợ phóng to/thu nhỏ mượt)
 * - Bảng CSV (`<Table>` chuẩn)
 * - Trình phát âm thanh sóng âm (`AudioWaveformRow`)
 * - Liên kết web (thẻ xem trước + mở tab mới)
 * - Tài liệu / mã nguồn (`<CodeBlock>` kèm số dòng)
 */
export function AttachmentPreviewDialog({ item, onOpenChange, onDownload }: AttachmentPreviewDialogProps) {
  const localeCtx = useContext(LocaleContext);
  const [zoomed, setZoomed] = useState(false);

  useEffect(() => {
    setZoomed(false);
  }, [item?.id]);

  const kind = item ? resolveAttachmentKind(item) : 'file';
  const Icon = item ? getAttachmentIcon(item) : FileImage;
  const iconTone = item ? getAttachmentIconTone(item) : '';
  const csvData = useMemo(
    () => (item?.previewText && isCsvAttachment(item) ? parseCsvPreview(item.previewText) : null),
    [item],
  );

  return (
    <Dialog open={Boolean(item)} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <div className="flex items-center gap-3 pr-6">
            {item && (
              <span className={cn('flex size-9 shrink-0 items-center justify-center rounded-xl border', iconTone)}>
                <Icon className="size-4" />
              </span>
            )}
            <div className="min-w-0 flex-1">
              <DialogTitle className="truncate">{item?.name}</DialogTitle>
              <DialogDescription className="mt-1 flex flex-wrap items-center gap-1.5 font-mono text-2xs tabular-nums">
                {item?.mimeType && (
                  <Badge variant="outline" size="xs" className="font-mono">
                    {item.mimeType}
                  </Badge>
                )}
                {item?.sizeBytes !== undefined && (
                  <Badge variant="secondary" size="xs" className="font-mono tabular-nums">
                    {formatBytes(item.sizeBytes)}
                  </Badge>
                )}
                {item?.status === 'uploaded' && (
                  <Badge tone="ok" size="xs">
                    {localeCtx?.t('ui.attachment.uploaded')}
                  </Badge>
                )}
              </DialogDescription>
            </div>
          </div>
        </DialogHeader>

        <DialogBody className="space-y-3">
          {item && kind === 'image' && (item.thumbnailUrl || item.url) ? (
            <div className="relative">
              <AspectRatio ratio={16 / 10} className="overflow-hidden rounded-xl border border-border bg-panel-2">
                <img
                  src={item.url ?? item.thumbnailUrl}
                  alt={item.name}
                  onClick={() => setZoomed((z) => !z)}
                  className={cn(
                    'size-full cursor-zoom-in object-cover transition-transform duration-300 ease-[var(--ease-spring-smooth)]',
                    zoomed && 'scale-150 cursor-zoom-out',
                  )}
                />
              </AspectRatio>
              <Button
                type="button"
                variant="outline"
                size="icon-xs"
                onClick={() => setZoomed((z) => !z)}
                aria-label={zoomed ? localeCtx?.t('ui.attachment.zoomOut') : localeCtx?.t('ui.attachment.zoomIn')}
                className="absolute right-2.5 bottom-2.5 bg-panel/90 shadow-sm backdrop-blur-sm"
              >
                {zoomed ? <ZoomOut /> : <ZoomIn />}
              </Button>
            </div>
          ) : item && kind === 'audio' ? (
            <div className="rounded-xl border border-border bg-panel-2/40">
              <AudioWaveformRow item={item} />
            </div>
          ) : item && kind === 'link' && item.url ? (
            <div className="flex items-center justify-between gap-4 rounded-xl border border-info-border/50 bg-info-bg/30 px-4 py-4">
              <div className="flex min-w-0 items-center gap-3">
                <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-info-bg text-info-fg">
                  <Globe className="size-5" />
                </span>
                <div className="min-w-0">
                  <div className="truncate text-sm font-medium text-fg">{item.name}</div>
                  <div className="truncate font-mono text-2xs text-muted">{item.url}</div>
                </div>
              </div>
              <Button size="sm" asChild>
                <a href={item.url} target="_blank" rel="noreferrer">
                  <ExternalLink />
                  <span>{localeCtx?.t('ui.attachment.openLink')}</span>
                </a>
              </Button>
            </div>
          ) : csvData ? (
            <div className="max-h-72 overflow-auto rounded-xl border border-border bg-panel">
              <Table>
                <TableHeader>
                  <TableRow>
                    {csvData.headers.map((header, idx) => (
                      <TableHead key={idx} className="font-mono text-2xs">
                        {header}
                      </TableHead>
                    ))}
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {csvData.rows.map((row, rIdx) => (
                    <TableRow key={rIdx}>
                      {row.map((cell, cIdx) => (
                        <TableCell key={cIdx} className="font-mono text-xs tabular-nums">
                          {cell}
                        </TableCell>
                      ))}
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          ) : item?.previewText ? (
            <CodeBlock
              code={item.previewText}
              filename={item.name}
              showLineNumbers
              maxHeight={280}
            />
          ) : (
            <div className="rounded-xl border border-dashed border-border-strong bg-panel-2/40 px-5 py-8 text-center text-xs text-muted">
              {localeCtx?.t('ui.attachment.noPreview')}
            </div>
          )}
        </DialogBody>

        {item && (
          <DialogFooter>
            <Button variant="outline" size="sm" onClick={() => onOpenChange(false)}>
              {localeCtx?.t('ui.action.close')}
            </Button>
            {kind === 'link' && item.url ? (
              <Button size="sm" asChild>
                <a href={item.url} target="_blank" rel="noreferrer">
                  <ExternalLink />
                  <span>{localeCtx?.t('ui.attachment.openLink')}</span>
                </a>
              </Button>
            ) : (onDownload || item.url) && (
              onDownload ? (
                <Button size="sm" onClick={() => onDownload(item)}>
                  <Download />
                  <span>{localeCtx?.t('ui.attachment.download')}</span>
                </Button>
              ) : (
                <Button size="sm" asChild>
                  <a href={item.url} download={item.name}>
                    <Download />
                    <span>{localeCtx?.t('ui.attachment.download')}</span>
                  </a>
                </Button>
              )
            )}
          </DialogFooter>
        )}
      </DialogContent>
    </Dialog>
  );
}

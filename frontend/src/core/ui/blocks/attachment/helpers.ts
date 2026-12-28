import {
  Archive,
  File,
  FileAudio,
  FileCode2,
  FileImage,
  FileSpreadsheet,
  FileText,
  FileVideo,
  Link2,
  Paperclip,
} from 'lucide-react';

export type AttachmentStatus = 'queued' | 'uploading' | 'processing' | 'uploaded' | 'ready' | 'error';
export type AttachmentKind = 'file' | 'image' | 'audio' | 'link';

export interface AttachmentItem {
  id: string;
  name: string;
  kind?: AttachmentKind;
  sizeBytes?: number;
  mimeType?: string;
  url?: string;
  thumbnailUrl?: string;
  /** Nội dung text/code/csv mẫu để hiển thị trực tiếp trong modal xem trước. */
  previewText?: string;
  /** Thời lượng (giây) cho tệp âm thanh (`kind="audio"`). */
  durationSeconds?: number;
  /** Mảng biên độ sóng âm (0.15..1) cho `kind="audio"`. */
  waveform?: readonly number[];
  status?: AttachmentStatus;
  progress?: number;
  statusText?: string;
  errorMessage?: string;
}

export function resolveAttachmentKind(item: AttachmentItem): AttachmentKind {
  if (item.kind) return item.kind;
  const mime = (item.mimeType ?? '').toLowerCase();
  const ext = item.name.split('.').pop()?.toLowerCase() ?? '';
  if (mime.startsWith('image/') || ['png', 'jpg', 'jpeg', 'webp', 'gif', 'svg'].includes(ext)) return 'image';
  if (mime.startsWith('audio/') || ['mp3', 'wav', 'ogg', 'm4a', 'aac'].includes(ext)) return 'audio';
  return 'file';
}

export function getAttachmentIcon(item: AttachmentItem) {
  const kind = resolveAttachmentKind(item);
  if (kind === 'link') return Link2;
  if (kind === 'image') return FileImage;
  if (kind === 'audio') return FileAudio;

  const mime = (item.mimeType ?? '').toLowerCase();
  const ext = item.name.split('.').pop()?.toLowerCase() ?? '';
  if (mime.startsWith('video/') || ['mp4', 'webm', 'mov'].includes(ext)) return FileVideo;
  if (['csv', 'xls', 'xlsx'].includes(ext) || mime.includes('spreadsheet')) return FileSpreadsheet;
  if (['zip', 'tar', 'gz', '7z', 'rar'].includes(ext) || mime.includes('zip')) return Archive;
  if (['ts', 'tsx', 'js', 'json', 'sql', 'yml', 'yaml', 'md', 'html', 'css'].includes(ext)) return FileCode2;
  if (mime.includes('pdf') || mime.startsWith('text/') || ['pdf', 'doc', 'docx', 'txt'].includes(ext)) return FileText;
  if (item.sizeBytes !== undefined) return Paperclip;
  return File;
}

/** Trả về bộ token màu pastel theo loại tệp (tự thích ứng Light/Dark & Accent Presets). */
export function getAttachmentIconTone(item: AttachmentItem): string {
  const kind = resolveAttachmentKind(item);
  if (kind === 'link') return 'border-info-border/50 bg-info-bg/80 text-info-fg';
  if (kind === 'image') return 'border-border/40 bg-pastel-sky-bg/80 text-pastel-sky-fg';
  if (kind === 'audio') return 'border-border/40 bg-pastel-violet-bg/80 text-pastel-violet-fg';

  const mime = (item.mimeType ?? '').toLowerCase();
  const ext = item.name.split('.').pop()?.toLowerCase() ?? '';
  if (['csv', 'xls', 'xlsx'].includes(ext) || mime.includes('spreadsheet')) {
    return 'border-border/40 bg-pastel-mint-bg/80 text-pastel-mint-fg';
  }
  if (mime.includes('pdf') || ['pdf'].includes(ext)) {
    return 'border-border/40 bg-pastel-rose-bg/80 text-pastel-rose-fg';
  }
  if (['zip', 'tar', 'gz', '7z', 'rar'].includes(ext) || mime.includes('zip')) {
    return 'border-border/40 bg-pastel-amber-bg/80 text-pastel-amber-fg';
  }
  if (['ts', 'tsx', 'js', 'json', 'sql', 'yml', 'yaml', 'md', 'html', 'css'].includes(ext)) {
    return 'border-border/40 bg-pastel-violet-bg/80 text-pastel-violet-fg';
  }
  if (mime.startsWith('video/') || ['mp4', 'webm', 'mov'].includes(ext)) {
    return 'border-border/40 bg-accent-soft text-accent-soft-fg';
  }
  return 'border-border/60 bg-panel-2 text-fg-2';
}

export function isCsvAttachment(item: AttachmentItem): boolean {
  const ext = item.name.split('.').pop()?.toLowerCase() ?? '';
  return ext === 'csv' || (item.mimeType ?? '').toLowerCase().includes('csv');
}

export function parseCsvPreview(text: string, maxRows = 12): { headers: string[]; rows: string[][] } | null {
  const lines = text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  if (lines.length < 2) return null;
  const parsed = lines.slice(0, maxRows + 1).map((line) => line.split(',').map((cell) => cell.trim()));
  const [headers, ...rows] = parsed;
  if (!headers || headers.length === 0) return null;
  return { headers, rows };
}

export function formatAudioClock(seconds: number): string {
  const safe = Math.max(0, Math.floor(seconds));
  const m = Math.floor(safe / 60);
  const s = safe % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

export const DEFAULT_WAVEFORM: readonly number[] = [
  0.32, 0.55, 0.25, 0.78, 0.44, 0.92, 0.62, 0.35, 0.48, 0.85,
  0.3, 0.64, 0.52, 0.28, 0.72, 0.95, 0.6, 0.38, 0.45, 0.82,
  0.54, 0.26, 0.68, 0.4, 0.22, 0.75, 0.58, 0.32, 0.62, 0.88,
  0.46, 0.3, 0.74, 0.5, 0.36, 0.8, 0.42, 0.28, 0.64, 0.48,
];

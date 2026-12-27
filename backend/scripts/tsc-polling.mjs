/**
 * Chạy tsc như bình thường, chỉ giãn chu kỳ quét file từ 0,25 giây lên 3 giây.
 * Dùng khi mã nguồn nằm trên ổ đĩa Windows: ở đó tsc phải tự quét file, quét dày sẽ rất tốn máy.
 */
import fs from 'node:fs';

const SCAN_INTERVAL_MS = 3_000;
const originalWatchFile = fs.watchFile;

fs.watchFile = (file, options, onChange) =>
  originalWatchFile(file, { ...options, interval: SCAN_INTERVAL_MS }, onChange);

await import('typescript/lib/tsc.js');

import type { LogEntry } from '@packages/logging/index.js';
import { logRow } from '../services/log-rows.js';
import type { ExportFormat } from './log-options.js';

const CSV_COLUMNS = [
  'at',
  'level',
  'service',
  'runtime',
  'instance',
  'module',
  'action',
  'message',
  'correlationId',
  'requestId',
  'traceId',
  'jobId',
  'messageId',
  'executionId',
  'userId',
  'route',
  'status',
  'errorType',
  'durationMs',
  'slowRequest',
  'fingerprint',
] as const;

/** Định dạng và thoát ký tự an toàn cho ô dữ liệu CSV */
function csvCell(v: unknown): string {
  if (v === null || v === undefined) return '';
  const s = String(v);
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

/** Viết nội dung tệp xuất theo định dạng csv / ndjson / json */
export function exportBody(rows: LogEntry[], format: ExportFormat, withDetails: boolean): string {
  /** Bỏ stack và metadata nếu cấu hình không cho xem chi tiết */
  const full = (e: LogEntry) => (withDetails ? e : { ...e, stack: undefined, metadata: undefined });
  if (format === 'csv') {
    return [
      CSV_COLUMNS.join(','),
      ...rows.map((e) => {
        const r = logRow(e);
        return CSV_COLUMNS.map((col) => csvCell(r[col])).join(',');
      }),
    ].join('\n');
  }
  if (format === 'ndjson') return rows.map((e) => JSON.stringify(full(e))).join('\n');
  return JSON.stringify(rows.map(full), null, 2);
}

/** Kiểu nội dung HTTP của tệp xuất */
export function exportContentType(format: ExportFormat): string {
  return format === 'csv'
    ? 'text/csv; charset=utf-8'
    : format === 'ndjson'
      ? 'application/x-ndjson'
      : 'application/json';
}

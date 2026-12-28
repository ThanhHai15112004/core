import type { LogEntry, LogEntryLevel, LogIngestState } from '@packages/logging/index.js';
import { LogsUnavailableException } from '../exceptions/logs-ops.exceptions.js';
import type { LogSnapshot, LogsStoreService } from '../services/logs-store.service.js';
import type {
  CountShareDto,
  LogCoverageDto,
  LogsOverviewDto,
} from '../responses/logs-ops.response.js';
import { entryTime } from './log-query.helper.js';

/** Instance coi là đang chạy nếu báo tình trạng ghi log trong chừng này ms (runtime báo mỗi 5 giây). */
export const INGEST_TTL_MS = 30_000;
const STREAMING_SEC = 60;

/** Định dạng mốc thời gian sang chuỗi chuẩn ISO 8601 */
export const iso = (ms: number | null | undefined) => (ms ? new Date(ms).toISOString() : null);
/** Tính toán tỷ lệ phần trăm (0 - 100%) giữa hai giá trị */
export const pct = (part: number, total: number) =>
  total > 0 ? Math.round((part / total) * 1000) / 10 : null;
/** Kiểm tra xem đối tượng hoặc kết quả có phải là lỗi hay không */
export const isError = (e: LogEntry) => e.level === 'error' || e.level === 'fatal';

/** Đếm số lượng bản ghi phân nhóm theo thuộc tính chỉ định */
export function countBy(values: (string | undefined)[]): CountShareDto[] {
  const m = new Map<string, number>();
  for (const v of values) if (v) m.set(v, (m.get(v) ?? 0) + 1);
  return [...m].map(([name, count]) => ({ name, count })).sort((a, b) => b.count - a.count);
}

/** Tạo đối tượng khởi tạo các mức log với giá trị đếm bằng 0 */
export function emptyLevels(): Record<LogEntryLevel, number> {
  return { verbose: 0, debug: 0, info: 0, warn: 0, error: 0, fatal: 0 };
}

/** Kiểm tra và xác nhận kho log đang sẵn sàng, không thì ném ngoại lệ */
export function assertLogsAvailable(store: LogsStoreService): void {
  if (!store.isAvailable()) throw new LogsUnavailableException();
}

/** Lấy các log nằm trong khoảng thời gian cho phép */
export function entriesBetween(snap: LogSnapshot, from: number, to = Infinity): LogEntry[] {
  return snap.entries.filter((e) => {
    const t = entryTime(e);
    return t >= from && t <= to;
  });
}

/** Tính toán phạm vi thời gian lưu trữ log khả dụng */
export function coverageOf(snap: LogSnapshot, capacity: number): LogCoverageDto[] {
  return [...snap.byRuntime].map(([runtime, list]) => ({
    runtime,
    entries: list.length,
    capacity,
    oldestAt: list.length ? list[list.length - 1]!.t : null,
  }));
}

/** Tình trạng ghi log: instance đang sống, số log bị rơi, instance đang ghi lỗi và trạng thái chung */
export function ingestHealth(ingest: LogIngestState[], newest: LogEntry | undefined, now: number) {
  const live = ingest.filter((s) => s.updatedAt >= now - INGEST_TTL_MS);
  const dropped = live.reduce((a, s) => a + s.dropped, 0);
  const failing = live.filter(
    (s) => s.lastErrorAt && (!s.lastSuccessAt || s.lastErrorAt > s.lastSuccessAt),
  );
  const lastEventAt = newest ? entryTime(newest) : null;
  const status: LogsOverviewDto['status'] =
    failing.length || dropped > 0
      ? 'degraded'
      : lastEventAt && lastEventAt >= now - STREAMING_SEC * 1000
        ? 'streaming'
        : 'idle';
  return { live, dropped, failing, status };
}

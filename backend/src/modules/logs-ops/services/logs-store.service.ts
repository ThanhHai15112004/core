import { Injectable } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { safeJsonParse as parse } from '@packages/kernel/index.js';
import { RedisService } from '@packages/redis/index.js';
import {
  LOGS_OPERATION_LOG_SIZE,
  LogStreamReader,
  logsKeys,
  type LogEntry,
  type LogIngestState,
  type LogLevelOverrideRecord,
  type LogsOperationRecord,
} from '@packages/logging/index.js';
import { compareNewestFirst } from '../helpers/log-query.helper.js';

/** Số log gần nhất đọc từ stream cho mỗi lần tìm / tổng hợp (cửa sổ phân tích của trang Logs). */
export const LOG_SCAN_LIMIT = 10_000;
/** Đọc lại stream tối đa mỗi chừng này ms (nhiều request cùng lúc dùng chung một lần đọc). */
const SNAPSHOT_TTL_MS = 4_000;

export interface LogSnapshot {
  at: number;
  /** Mới nhất trước, mọi runtime. */
  entries: LogEntry[];
  byRuntime: Map<string, LogEntry[]>;
}

/** Đọc / ghi dữ liệu Logs trong Redis: stream log, level tạm thời, tình trạng ghi, audit thao tác. */
@Injectable()
export class LogsStoreService {
  private snapshot: LogSnapshot | null = null;
  private lastStreamId: string | null = null;
  private loading: Promise<LogSnapshot> | null = null;
  private loadingIncludesFresh = false;

  constructor(
    private readonly redis: RedisService,
    private readonly stream: LogStreamReader,
  ) {}

  /** Lấy bộ tên khóa Redis dùng cho phần quản lý log */
  public get keys() {
    return logsKeys(this.redis);
  }

  /** Kiểm tra dịch vụ hoặc kết nối có đang sẵn sàng hoạt động hay không */
  public isAvailable(): boolean {
    return this.redis.isReady();
  }

  /** Trả về số log gần nhất tối đa được đọc để phân tích (10.000 dòng) */
  public get capacity(): number {
    return LOG_SCAN_LIMIT;
  }

  /** Lấy độ dài dòng dữ liệu log trong Redis stream */
  public streamLength(): Promise<number> {
    return this.stream.length();
  }

  /** `LOG_SCAN_LIMIT` log gần nhất (mọi runtime). `fresh = true` bỏ qua TTL nhưng vẫn đọc tăng dần từ `lastStreamId`. */
  public async logs(fresh = false): Promise<LogSnapshot> {
    const now = Date.now();
    if (!fresh && this.snapshot && now - this.snapshot.at < SNAPSHOT_TTL_MS) return this.snapshot;
    if (fresh && this.loading && !this.loadingIncludesFresh) {
      await this.loading;
      return this.logs(true);
    }
    if (!this.loading) {
      this.loadingIncludesFresh = fresh;
      this.loading = this.load().finally(() => {
        this.loading = null;
        this.loadingIncludesFresh = false;
      });
    }
    return this.loading;
  }

  /** Tải dữ liệu log từ bộ lưu trữ (ưu tiên đọc phần chênh lệch từ `lastStreamId` nếu có snapshot). */
  private async load(): Promise<LogSnapshot> {
    if (this.snapshot && this.lastStreamId) {
      const delta = await this.stream.recentAfter(this.lastStreamId, LOG_SCAN_LIMIT);
      if (delta.contiguous) {
        if (delta.entries.length === 0) {
          this.snapshot.at = Date.now();
          return this.snapshot;
        }
        // `recentAfter` trả theo thứ tự Redis Stream ID mới nhất trước nên phần tử [0] luôn có Stream ID lớn nhất.
        this.lastStreamId = delta.entries[0]?.id ?? this.lastStreamId;
        const sortedDelta =
          delta.entries.length > 1 ? [...delta.entries].sort(compareNewestFirst) : delta.entries;
        const existing = this.snapshot.entries;
        const canPrependDirectly =
          existing.length === 0 ||
          compareNewestFirst(sortedDelta[sortedDelta.length - 1]!, existing[0]!) <= 0;
        const merged = canPrependDirectly
          ? [...sortedDelta, ...existing].slice(0, LOG_SCAN_LIMIT)
          : [...sortedDelta, ...existing].sort(compareNewestFirst).slice(0, LOG_SCAN_LIMIT);
        return this.buildSnapshot(merged);
      }
    }
    const recent = await this.stream.recent(LOG_SCAN_LIMIT);
    this.lastStreamId = recent[0]?.id ?? null;
    return this.buildSnapshot(recent.sort(compareNewestFirst));
  }

  /** Đóng gói danh sách log đã sắp xếp thành snapshot kèm chỉ mục theo runtime */
  private buildSnapshot(entries: LogEntry[]): LogSnapshot {
    const byRuntime = new Map<string, LogEntry[]>();
    for (const e of entries) {
      const r = e.runtime ?? 'unknown';
      const list = byRuntime.get(r) ?? [];
      list.push(e);
      byRuntime.set(r, list);
    }
    this.snapshot = { at: Date.now(), entries, byRuntime };
    return this.snapshot;
  }

  /** Lấy dữ liệu hoặc đối tượng theo khóa định danh */
  public get(id: string): Promise<LogEntry | null> {
    return this.stream.get(id);
  }

  // ─── Level / tình trạng ghi log ───────────────────────────────────────────

  public async ingestStates(): Promise<LogIngestState[]> {
    const raw = await this.redis.client.hvals(this.keys.ingest());
    return raw.map((r) => parse<LogIngestState>(r)).filter((s): s is LogIngestState => s !== null);
  }

  /** Lấy danh sách các cấu hình ghi đè mức log đang kích hoạt */
  public async overrides(): Promise<Map<string, LogLevelOverrideRecord>> {
    const raw = await this.redis.client.hgetall(this.keys.level());
    const out = new Map<string, LogLevelOverrideRecord>();
    for (const [runtime, v] of Object.entries(raw)) {
      const rec = parse<LogLevelOverrideRecord>(v);
      if (rec) out.set(runtime, rec);
    }
    return out;
  }

  /** Thiết lập ghi đè mức log tạm thời cho hệ thống */
  public async setOverride(rec: LogLevelOverrideRecord): Promise<void> {
    await this.redis.client.hset(this.keys.level(), rec.runtime, JSON.stringify(rec));
  }

  /** Hủy bỏ ghi đè mức log và đưa về mức mặc định */
  public async clearOverride(runtime: string): Promise<boolean> {
    return (await this.redis.client.hdel(this.keys.level(), runtime)) > 0;
  }

  /** Ghi nhận thao tác vận hành log vào lịch sử */
  public async recordOperation(op: Omit<LogsOperationRecord, 'id'>): Promise<void> {
    const rec: LogsOperationRecord = { id: randomUUID(), ...op };
    await this.redis.client
      .multi()
      .lpush(this.keys.operations(), JSON.stringify(rec))
      .ltrim(this.keys.operations(), 0, LOGS_OPERATION_LOG_SIZE - 1)
      .exec();
  }
}

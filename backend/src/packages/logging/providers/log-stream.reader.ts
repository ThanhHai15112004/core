import { Injectable } from '@nestjs/common';
import { CoreConfigService } from '@packages/config/index.js';
import { defaultModuleStateRegistry } from '@packages/kernel/index.js';
import { RedisService } from '@packages/redis/index.js';
import { logsKeys } from '../constants/logs.keys.js';
import type { LogEntry } from '../contracts/log-entry.types.js';
import { toLogEntry } from '../utils/log-entry.js';

type StreamRow = [id: string, fields: string[]];

export interface LogStreamDelta {
  /** Các bản ghi mới hơn `afterId` (mới nhất trước). */
  entries: LogEntry[];
  /** `true` nếu `afterId` vẫn còn trong stream (có thể ghép nối an toàn vào snapshot cũ). */
  contiguous: boolean;
}

/** Chuyển đổi đối tượng sang mảng các cặp [key, value] */
const toEntries = (rows: StreamRow[]): LogEntry[] =>
  rows
    .map(([id, fields]) => {
      const i = fields.indexOf('d');
      return i >= 0 ? toLogEntry(id, fields[i + 1] ?? '') : null;
    })
    .filter((e): e is LogEntry => e !== null);

/** Đọc log từ Redis Stream `logs:<env>` (XREVRANGE / XRANGE) — dùng cho trang Logs và Runtimes. */
@Injectable()
export class LogStreamReader {
  constructor(
    private readonly redis: RedisService,
    private readonly config: CoreConfigService,
  ) {}

  public get key(): string {
    return logsKeys(this.redis).stream(this.config.app.env);
  }

  /** Kiểm tra dịch vụ hoặc kết nối có đang sẵn sàng hoạt động hay không */
  public isAvailable(): boolean {
    if (!defaultModuleStateRegistry.isInfraEnabled('log-stream')) {
      return false;
    }
    if (typeof this.redis.isEnabled === 'function' && !this.redis.isEnabled()) {
      return false;
    }
    return this.redis.isReady();
  }

  /** `count` log mới nhất (mới nhất trước). */
  public async recent(count: number): Promise<LogEntry[]> {
    const rows = (await this.redis.client.xrevrange(
      this.key,
      '+',
      '-',
      'COUNT',
      count,
    )) as StreamRow[];
    return toEntries(rows);
  }

  /** Các log mới hơn `afterId` (không bao gồm `afterId`), tối đa `count` dòng (mới nhất trước). */
  public async recentAfter(afterId: string, count: number): Promise<LogStreamDelta> {
    const rows = (await this.redis.client.xrevrange(
      this.key,
      '+',
      afterId,
      'COUNT',
      count + 1,
    )) as StreamRow[];
    const contiguous = rows.length > 0 && rows[rows.length - 1]![0] === afterId;
    const freshRows = contiguous ? rows.slice(0, -1) : rows.slice(0, count);
    return {
      entries: toEntries(freshRows),
      contiguous,
    };
  }

  /** Lấy dữ liệu hoặc đối tượng theo khóa định danh */
  public async get(id: string): Promise<LogEntry | null> {
    const rows = (await this.redis.client.xrange(this.key, id, id)) as StreamRow[];
    return toEntries(rows)[0] ?? null;
  }

  /** Lấy độ dài của chuỗi hoặc số lượng phần tử trong tập hợp */
  public async length(): Promise<number> {
    return this.redis.client.xlen(this.key);
  }
}

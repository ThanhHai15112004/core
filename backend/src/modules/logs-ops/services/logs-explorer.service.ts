import { Injectable } from '@nestjs/common';
import { CoreConfigService } from '@packages/config/index.js';
import type { LogEntry } from '@packages/logging/index.js';
import { LogsStoreService } from './logs-store.service.js';
import { logRow } from './log-rows.js';
import { LOGS_RANGES } from '../helpers/log-options.js';
import {
  decodeLogCursor,
  encodeLogCursor,
  entryTime,
  matchesLog,
  newerThan,
  olderThan,
  type LogFilter,
} from '../helpers/log-query.helper.js';
import { assertLogsAvailable, coverageOf } from '../helpers/log-stats.helper.js';
import { resolveLogId } from '../helpers/log-resolve.helper.js';
import {
  errorGroupOf,
  logLinks,
  neighbourLogs,
  slowRequestRow,
} from '../helpers/log-detail.helper.js';
import { LogNotFoundException } from '../exceptions/logs-ops.exceptions.js';
import type {
  LogDetailDto,
  LogSearchDto,
  LogTailDto,
  LogsRange,
  ResolvedIdDto,
  SlowRequestsDto,
} from '../responses/logs-ops.response.js';

/** Màn tìm kiếm log, xem trực tiếp, request chậm và chi tiết một log. */
@Injectable()
export class LogsExplorerService {
  constructor(
    private readonly config: CoreConfigService,
    private readonly store: LogsStoreService,
  ) {}

  /** Tìm log theo bộ lọc, trả từng trang, mới nhất trước */
  public async search(
    filter: LogFilter,
    cursor: string | null,
    limit: number,
  ): Promise<LogSearchDto> {
    assertLogsAvailable(this.store);
    const snap = await this.store.logs(cursor === null);
    const c = decodeLogCursor(cursor);
    const matched = snap.entries.filter((e) => matchesLog(e, filter));
    const page = (c ? matched.filter((e) => olderThan(e, c)) : matched).slice(0, limit + 1);
    const items = page.slice(0, limit);
    return {
      items: items.map(logRow),
      nextCursor: page.length > limit ? encodeLogCursor(items[items.length - 1]!) : null,
      scanned: snap.entries.length,
      matched: matched.length,
      coverage: coverageOf(snap, this.store.capacity),
      resolved: filter.anyId ? this.resolvedId(filter.anyId, snap.entries) : null,
    };
  }

  /** Log mới hơn cursor (live mode) — tối đa `limit`, mới nhất trước. */
  public async tail(filter: LogFilter, after: string | null, limit: number): Promise<LogTailDto> {
    assertLogsAvailable(this.store);
    const snap = await this.store.logs();
    const c = decodeLogCursor(after);
    const fresh: LogEntry[] = [];
    for (const e of snap.entries) {
      if (c && !newerThan(e, c)) break;
      if (matchesLog(e, filter)) fresh.push(e);
    }
    const items = c ? fresh.slice(-limit) : fresh.slice(0, limit);
    return {
      items: items.map(logRow),
      more: fresh.length > items.length,
      latestCursor: fresh[0] ? encodeLogCursor(fresh[0]) : after,
    };
  }

  /** Danh sách HTTP request chậm (vượt `LOG_SLOW_REQUEST_MS`) kèm `requestId` và `traceId`. */
  public async getSlowRequests(range: LogsRange, limit: number): Promise<SlowRequestsDto> {
    const thresholdMs = this.config.logs.slowRequestMs;
    if (!this.store.isAvailable()) {
      return { available: false, thresholdMs, items: [] };
    }
    const from = Date.now() - LOGS_RANGES[range] * 60_000;
    const snap = await this.store.logs();
    const items = snap.entries
      .filter((e) => e.slowRequest === true && entryTime(e) >= from)
      .slice(0, limit)
      .map(slowRequestRow);
    return { available: true, thresholdMs, items };
  }

  /** Chi tiết một log kèm các log xung quanh, nhóm lỗi và liên kết */
  public async getEntry(id: string): Promise<LogDetailDto> {
    assertLogsAvailable(this.store);
    const snap = await this.store.logs();
    const entry = snap.entries.find((e) => e.id === id) ?? (await this.store.get(id));
    if (!entry) throw new LogNotFoundException('LOG_NOT_FOUND', { id });

    const sameInstance = (snap.byRuntime.get(entry.runtime ?? 'unknown') ?? []).filter(
      (e) => e.instance === entry.instance,
    );
    const details = this.config.logs.details;
    return {
      ...logRow(entry),
      stack: details ? (entry.stack ?? null) : null,
      metadata: details ? (entry.metadata ?? null) : null,
      detailsHidden: !details && Boolean(entry.stack || entry.metadata),
      links: logLinks(entry),
      ...neighbourLogs(sameInstance, id),
      group: errorGroupOf(entry, snap.entries),
    };
  }

  /** Một ID dán vào ô tìm là gì (request / job / execution / correlation / trace / log). */
  private resolvedId(id: string, entries: LogEntry[]): ResolvedIdDto {
    const { kinds, queue } = resolveLogId(id, entries);
    return { id, kinds, queue };
  }
}

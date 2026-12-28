import { Injectable } from '@nestjs/common';
import { CoreConfigService } from '@packages/config/index.js';
import type { LogLevelOverrideRecord } from '@packages/logging/index.js';
import { LogsStoreService } from './logs-store.service.js';
import { LogAuditService } from './log-audit.service.js';
import { LOGS_RANGES } from '../helpers/log-options.js';
import { entryTime } from '../helpers/log-query.helper.js';
import { entriesBetween, ingestHealth, iso, pct } from '../helpers/log-stats.helper.js';
import { buildErrorGroups } from '../helpers/log-error-groups.helper.js';
import {
  lastIngestTime,
  levelRows,
  moduleRows,
  overviewIssues,
  perMinuteRate,
  sourceRows,
  tallyLogs,
  unavailableOverview,
} from '../helpers/log-overview.helper.js';
import type { LogsOverviewDto, LogsRange } from '../responses/logs-ops.response.js';

/** Màn Tổng quan log và tín hiệu gọn cho sidebar. */
@Injectable()
export class LogsOverviewService {
  constructor(
    private readonly config: CoreConfigService,
    private readonly store: LogsStoreService,
    private readonly audit: LogAuditService,
  ) {}

  /** Tín hiệu gọn cho sidebar monitoring — bỏ qua audit, nhóm lỗi và thống kê phân nhóm. */
  public async getSidebarSignal(
    range: LogsRange,
    now: number,
  ): Promise<{
    status: LogsOverviewDto['status'];
    fatal: number;
    errors: number;
    hasDebugOverride: boolean;
  }> {
    if (!this.store.isAvailable()) {
      return { status: 'unavailable', fatal: 0, errors: 0, hasDebugOverride: false };
    }

    const from = now - LOGS_RANGES[range] * 60_000;
    const [snap, ingest, overrides] = await Promise.all([
      this.store.logs(),
      this.store.ingestStates().catch(() => []),
      this.store.overrides().catch(() => new Map<string, LogLevelOverrideRecord>()),
    ]);

    let fatal = 0;
    let errors = 0;
    for (const e of snap.entries) {
      if (entryTime(e) < from) break;
      if (e.level === 'fatal') {
        fatal++;
        errors++;
      } else if (e.level === 'error') {
        errors++;
      }
    }

    const { status } = ingestHealth(ingest, snap.entries[0], now);
    const hasDebugOverride = [...overrides.values()].some(
      (o) => (o.until === null || o.until > now) && (o.level === 'DEBUG' || o.level === 'VERBOSE'),
    );

    return { status, fatal, errors, hasDebugOverride };
  }

  /** Tổng hợp tình hình log trong khoảng thời gian: số lỗi, cảnh báo, nguồn log, lỗi hay gặp nhất, vấn đề */
  public async getOverview(range: LogsRange, now: number): Promise<LogsOverviewDto> {
    if (!this.store.isAvailable()) return unavailableOverview();

    // Bước 1: đọc log, tình trạng ghi, mức đang ghi đè và nhật ký thao tác
    const from = now - LOGS_RANGES[range] * 60_000;
    const [snap, ingest, overrides, audit] = await Promise.all([
      this.store.logs(),
      this.store.ingestStates().catch(() => []),
      this.store.overrides().catch(() => new Map<string, LogLevelOverrideRecord>()),
      this.audit.all().catch(() => ({ items: [], domains: [] })),
    ]);

    // Bước 2: đếm log và gom nhóm lỗi
    const entries = entriesBetween(snap, from);
    const { counts, sources, modules } = tallyLogs(entries);
    const total = entries.length;
    const errors = counts.error + counts.fatal;
    const perMin = perMinuteRate(entries, from, now);
    const { live, dropped, failing, status } = ingestHealth(ingest, snap.entries[0], now);
    const groupRows = buildErrorGroups(entries, from, now, this.config.logs.rules);
    const rate = pct(errors, total);

    // Bước 3: ghép kết quả cho màn hình
    return {
      status,
      lastIngestAt: iso(lastIngestTime(live)),
      kpis: {
        logsPerMin: perMin(total),
        errors,
        warnings: counts.warn,
        fatal: counts.fatal,
        errorRatePercent: rate,
        uniqueErrors: groupRows.length,
        dropped: live.length ? dropped : null,
      },
      levels: levelRows(counts, total),
      sources: sourceRows(sources, perMin),
      modules: moduleRows(modules),
      issues: overviewIssues({
        failing,
        dropped,
        rate,
        errorRateWarnPercent: this.config.logs.rules.errorRateWarnPercent,
        groupRows,
      }),
      topErrors: groupRows.slice(0, 5),
      recentAudit: audit.items.slice(0, 6),
      levelsActive: [...overrides.values()]
        .filter((o) => o.until === null || o.until > now)
        .map((o) => ({ runtime: o.runtime, level: o.level, modules: o.modules })),
    };
  }
}

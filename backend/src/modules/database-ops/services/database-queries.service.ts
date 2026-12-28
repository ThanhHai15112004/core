import { Injectable } from '@nestjs/common';
import { CoreConfigService } from '@packages/config/index.js';
import {
  DatabaseConnectionService,
  DatabaseMonitoringService,
  type DbDigestStat,
  type DbSlowQueryRecord,
} from '@packages/database/index.js';
import { round } from '@packages/metrics/index.js';
import { DatabaseNotFoundException } from '../exceptions/database-ops.exceptions.js';
import { mapSection, sectionError } from '../helpers/database-section.helper.js';
import { DB_RANGES, MINUTE } from '../helpers/database-time.helper.js';
import type {
  DbExplainDto,
  DbLiveQueriesDto,
  DbQueryDetailDto,
  DbQueryStatDto,
  DbQueryStatsDto,
  DbRange,
  DbSlowQueriesDto,
} from '../responses/database-ops.response.js';
import { DatabaseStoreService } from './database-store.service.js';

const QUERY_STATS_LIMIT = 100;

/** Phần Truy vấn của trang Database: câu lệnh đang chạy, thống kê, kế hoạch chạy và truy vấn chậm */
@Injectable()
export class DatabaseQueriesService {
  constructor(
    private readonly connection: DatabaseConnectionService,
    private readonly monitoring: DatabaseMonitoringService,
    private readonly store: DatabaseStoreService,
    private readonly config: CoreConfigService,
  ) {}

  /** Các câu lệnh đang chạy, câu chạy lâu nhất đứng đầu */
  public async getLiveQueries(): Promise<DbLiveQueriesDto> {
    const sessions = await this.monitoring.section('sessions', (ctx) =>
      this.monitoring.provider.sessions(ctx),
    );
    return {
      sessions: mapSection(sessions, (list) =>
        list
          .filter((s) => !s.isSelf && s.query !== null)
          .sort((a, b) => (b.queryMs ?? 0) - (a.queryMs ?? 0)),
      ),
      slowQueryMs: this.config.database.slowQueryMs,
      actionsEnabled: this.config.database.actionsEnabled,
    };
  }

  /** Truy vấn số liệu thống kê hiệu năng thực thi truy vấn */
  public async getQueryStats(range: DbRange, minMs: number): Promise<DbQueryStatsDto> {
    const now = Date.now();
    const from = now - DB_RANGES[range] * MINUTE;
    const stats = await this.monitoring.section('digestStats', (ctx) =>
      this.monitoring.provider.digestStats(ctx, QUERY_STATS_LIMIT),
    );
    return {
      stats: mapSection(stats, (list) =>
        list
          .map((d) => this.statDto(d))
          .filter(
            (d) =>
              (d.lastSeen === null || Date.parse(d.lastSeen) >= from) &&
              (minMs <= 0 || (d.avgMs ?? 0) >= minMs || (d.maxMs ?? 0) >= minMs),
          ),
      ),
    };
  }

  /** Chuyển đổi số liệu thống kê truy vấn thành đối tượng DTO */
  private statDto(d: DbDigestStat): DbQueryStatDto {
    return {
      ...d,
      avgMs: d.avgMs === null ? null : round(d.avgMs, 2),
      totalMs: d.totalMs === null ? null : round(d.totalMs, 1),
      maxMs: d.maxMs === null ? null : round(d.maxMs, 2),
      slow: this.digestSlow(d),
    };
  }

  /** Lọc và sắp xếp danh sách các truy vấn thực thi chậm nhất */
  private digestSlow(d: { avgMs: number | null }): boolean {
    return d.avgMs !== null && d.avgMs >= this.config.database.slowQueryMs;
  }

  /** Bộ đếm cộng dồn của digest; lịch sử từng câu và slow query nằm ở Logs (TypeORM ghi qua Pino). */
  public async getQueryDetail(digest: string): Promise<DbQueryDetailDto> {
    const stats = await this.monitoring.section('digestStats', (ctx) =>
      this.monitoring.provider.digestStats(ctx, QUERY_STATS_LIMIT * 2),
    );
    if (!stats.available) throw sectionError(stats, this.connection.driver);
    const found = stats.data.find((d) => d.id === digest);
    if (!found) throw new DatabaseNotFoundException('database.error.queryNotFound', { id: digest });
    return { stat: this.statDto(found) };
  }

  /** Lấy kế hoạch thực thi chi tiết của câu truy vấn chỉ định */
  public async getExplain(digest: string): Promise<DbExplainDto> {
    const result = await this.monitoring.section('explain', (ctx) =>
      this.monitoring.provider.explain(ctx, digest),
    );
    if (!result.available)
      return {
        available: false,
        reason: result.reason === 'error' ? (result.message ?? 'error') : result.reason,
        plan: null,
      };
    if (!result.data) return { available: false, reason: 'notExplainable', plan: null };
    return { available: true, reason: null, plan: result.data };
  }

  /** Danh sách các truy vấn chậm đã ghi nhận kèm requestId / traceId để truy vết. */
  public async getSlowQueries(range: DbRange, limit = 100): Promise<DbSlowQueriesDto> {
    const thresholdMs = this.config.database.slowQueryMs ?? 500;
    if (!this.store.isAvailable()) {
      return { available: false, thresholdMs, items: [] };
    }
    const from = Date.now() - DB_RANGES[range] * MINUTE;
    const rows = await this.store.slowQueries().catch(() => [] as DbSlowQueryRecord[]);
    const items = rows
      .filter((r) => r.at >= from)
      .slice(0, limit)
      .map((r) => ({
        at: new Date(r.at).toISOString(),
        durationMs: r.durationMs,
        thresholdMs: r.thresholdMs,
        sql: r.sql,
        runtime: r.runtime,
        requestId: r.requestId,
        traceId: r.traceId,
        correlationId: r.correlationId,
      }));
    return { available: true, thresholdMs, items };
  }
}

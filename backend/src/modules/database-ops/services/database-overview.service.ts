import { Injectable } from '@nestjs/common';
import { CoreConfigService } from '@packages/config/index.js';
import {
  DatabaseConnectionService,
  DatabaseMonitoringService,
  type DbErrorRecord,
} from '@packages/database/index.js';
import { CoreI18nService } from '@packages/i18n/index.js';
import { LONG_RUNNING_RUNTIMES } from '@packages/runtime/index.js';
import { growthBetween, growthPercent } from '../helpers/database-growth.helper.js';
import { mapSection } from '../helpers/database-section.helper.js';
import { DAY, DB_RANGES, MINUTE, startOfDay } from '../helpers/database-time.helper.js';
import type {
  DbAlertDto,
  DbHealthStatus,
  DbMetric,
  DbMetricsDto,
  DbOverviewDto,
  DbPoolDto,
  DbRange,
  DbReasonDto,
  DbReportDto,
} from '../responses/database-ops.response.js';
import { DatabaseEventsService } from './database-events.service.js';
import {
  DB_PROM,
  DatabaseMetricsService,
  type DbSeriesDef,
  type DbWindowStats,
} from './database-metrics.service.js';
import { DatabaseReplicationService } from './database-replication.service.js';
import { RULE_TAB, type DbRule } from './database-rules.js';
import { DatabaseSessionsService } from './database-sessions.service.js';
import { DatabaseStoreService, type StorageSnapshot } from './database-store.service.js';

const LIVE_QUERY_LIMIT = 8;
const LARGEST_TABLES = 5;
const OVERVIEW_EVENTS = 8;

type OverviewData = Awaited<ReturnType<DatabaseOverviewService['loadOverviewData']>>;

/** Phần Tổng quan của trang Database: sức khỏe, con số chính, cảnh báo và biểu đồ */
@Injectable()
export class DatabaseOverviewService {
  constructor(
    private readonly connection: DatabaseConnectionService,
    private readonly monitoring: DatabaseMonitoringService,
    private readonly metrics: DatabaseMetricsService,
    private readonly store: DatabaseStoreService,
    private readonly config: CoreConfigService,
    private readonly i18n: CoreI18nService,
    private readonly events: DatabaseEventsService,
    private readonly sessions: DatabaseSessionsService,
    private readonly replication: DatabaseReplicationService,
  ) {}

  /** Tính số liệu trang tổng quan DB: sức khỏe, kết nối, truy vấn đang chạy, cảnh báo, so với hôm qua */
  public async getOverview(range: DbRange): Promise<DbOverviewDto> {
    const now = Date.now();
    const status = this.connection.getStatus();
    const data = await this.loadOverviewData(range, now);
    const { snapshot, alerts, storage } = data;
    const pool = this.sessions.pool(data.todayStats);
    const tx = snapshot.transactions.available ? snapshot.transactions.data : null;

    return {
      range,
      driver: this.connection.driver,
      environment: this.config.app.env,
      database: this.config.database.database,
      capabilities: [...this.monitoring.provider.capabilities],
      health: {
        status: this.healthStatus(status.state, alerts),
        reasons: this.healthReasons(status, alerts),
        lastSuccessAt: status.lastSuccessAt,
        pingMs: status.lastPingMs,
      },
      server: snapshot.server,
      runtimes: data.runtimes,
      kpis: this.keyFigures(data, pool, now),
      pool,
      alerts,
      liveQueries: mapSection(snapshot.sessions, (list) =>
        list
          .filter((s) => !s.isSelf && (s.state === 'active' || s.state === 'blocked'))
          .sort((a, b) => (b.queryMs ?? 0) - (a.queryMs ?? 0))
          .slice(0, LIVE_QUERY_LIMIT),
      ),
      transactions: {
        active: tx ? tx.length : null,
        longestSec: tx && tx.length ? Math.max(...tx.map((t) => t.ageSec)) : null,
      },
      largestTables: mapSection(snapshot.tables, (list) =>
        list
          .slice(0, LARGEST_TABLES)
          .map((t) => ({ ...t, growthPercent: growthPercent(t, storage, now) })),
      ),
      report: this.todayAndYesterday(data, now),
      replication: data.replication,
      events: data.events.slice(0, OVERVIEW_EVENTS).map((e) => this.events.eventDto(e)),
      settings: {
        slowQueryMs: this.config.database.slowQueryMs,
        longTransactionSec: this.config.database.longTransactionSec,
        actionsEnabled: this.config.database.actionsEnabled,
      },
    };
  }

  /** Đọc cùng lúc mọi số liệu mà trang tổng quan cần */
  private async loadOverviewData(range: DbRange, now: number) {
    const today = startOfDay(now);
    const sinceToday = Math.max(1, (now - today) / MINUTE);
    const [
      stats,
      todayStats,
      yesterdayStats,
      snapshot,
      events,
      alerts,
      runtimes,
      storage,
      errors,
      replication,
    ] = await Promise.all([
      this.metrics.stats(DB_RANGES[range]),
      this.metrics.stats(sinceToday),
      this.metrics.stats(24 * 60, sinceToday),
      this.snapshot(),
      this.events.eventsSince(now - DAY),
      this.alerts(),
      this.runtimeConnections(),
      this.store.storageSnapshots().catch(() => [] as StorageSnapshot[]),
      this.events.errorsSince(today - DAY),
      this.replication.getReplicationOverview(),
    ]);
    return {
      stats,
      todayStats,
      yesterdayStats,
      snapshot,
      events,
      alerts,
      runtimes,
      storage,
      errors,
      replication,
    };
  }

  /** Đọc một lần các phần dùng chung trên cùng một connection (tuần tự). */
  private snapshot() {
    const p = this.monitoring.provider;
    return this.monitoring.batch(async (part) => ({
      server: await part('serverInfo', (ctx) => p.serverInfo(ctx)),
      sessions: await part('sessions', (ctx) => p.sessions(ctx)),
      transactions: await part('transactions', (ctx) => p.transactions(ctx)),
      locks: await part('locks', (ctx) => p.lockWaits(ctx)),
      tables: await part('tables', (ctx) => p.tables(ctx)),
      storage: await part('storage', (ctx) => p.storage(ctx)),
    }));
  }

  /** Các con số chính ở đầu trang: kết nối, tốc độ truy vấn, lỗi, giao dịch, khóa và dung lượng */
  private keyFigures(data: OverviewData, pool: DbPoolDto, now: number): DbOverviewDto['kpis'] {
    const { stats, snapshot } = data;
    const { sessions, transactions, locks, storage } = snapshot;
    return {
      connections: { used: pool.used, limit: pool.limit },
      sessions: sessions.available ? sessions.data.filter((s) => !s.isSelf).length : null,
      avgMs: stats.avgMs,
      queriesPerSec: stats.queriesPerSec,
      errorRatePercent: stats.errorRatePercent,
      failedQueries: stats.failed,
      activeTransactions: transactions.available ? transactions.data.length : null,
      lockWaits: locks.available ? locks.data.length : null,
      deadlocks24h: this.countDeadlocks(data.errors, now - DAY, now),
      sizeBytes: storage.available
        ? storage.data.totalBytes
        : (data.storage[0]?.totalBytes ?? null),
    };
  }

  /** Báo cáo hôm nay đặt cạnh hôm qua để so sánh */
  private todayAndYesterday(data: OverviewData, now: number): DbOverviewDto['report'] {
    const { errors, storage } = data;
    const today = startOfDay(now);
    const yesterday = today - DAY;
    return {
      today: this.report(
        data.todayStats,
        this.countDeadlocks(errors, today, now),
        storage,
        today,
        now,
      ),
      yesterday: this.report(
        data.yesterdayStats,
        this.countDeadlocks(errors, yesterday, today),
        storage,
        yesterday,
        today,
      ),
    };
  }

  /** Đếm số lần khóa chết (deadlock) trong khoảng [from, to) */
  private countDeadlocks(errors: DbErrorRecord[], from: number, to: number): number {
    return errors.filter((e) => e.kind === 'deadlock' && e.at >= from && e.at < to).length;
  }

  /** Tạo báo cáo chi tiết về tình trạng hoạt động của dịch vụ */
  private report(
    stats: DbWindowStats,
    deadlocks: number,
    storage: StorageSnapshot[],
    from: number,
    to: number,
  ): DbReportDto {
    return {
      queries: stats.queries,
      avgMs: stats.avgMs,
      failedQueries: stats.failed,
      peakConnections: stats.poolPeak,
      deadlocks,
      growthBytes: growthBetween(storage, from, to),
    };
  }

  /** Đánh giá trạng thái sức khỏe tổng hợp của dịch vụ */
  private healthStatus(state: string, alerts: DbAlertDto[]): DbHealthStatus {
    switch (state) {
      case 'connected':
        return alerts.length ? 'degraded' : 'healthy';
      case 'reconnecting':
        return 'reconnecting';
      case 'unavailable':
        return 'unavailable';
      case 'disabled':
        return 'disabled';
      default:
        return 'unknown';
    }
  }

  /** Tổng hợp các nguyên nhân dẫn đến suy giảm sức khỏe dịch vụ */
  private healthReasons(
    status: ReturnType<DatabaseConnectionService['getStatus']>,
    alerts: DbAlertDto[],
  ) {
    if (status.state !== 'connected') {
      const reasons: DbReasonDto[] = [
        { code: status.state, message: this.i18n.t(`database.health.${status.state}`) },
      ];
      if (status.lastError)
        reasons.push({
          code: status.lastError.code ?? 'ERROR',
          message: `${status.lastError.code ?? ''} ${status.lastError.message}`.trim(),
        });
      return reasons;
    }
    return alerts.map((a) => ({ code: a.rule, message: a.message }));
  }

  /** Thu thập danh sách các cảnh báo đang hoạt động trong hệ thống */
  private async alerts(): Promise<DbAlertDto[]> {
    const active = await this.store.activeAlerts().catch(() => new Map());
    return [...active.entries()]
      .map(([rule, s]) => ({
        id: rule,
        rule,
        severity: s.severity,
        title: this.i18n.t(`database.alert.${rule}.title`),
        message: this.i18n.t(`database.alert.${rule}.message`, {
          value: s.value,
          threshold: s.threshold,
          limit: this.config.database.maxConnections,
        }),
        since: new Date(s.since).toISOString(),
        tab: RULE_TAB[rule as DbRule] ?? 'overview',
      }))
      .sort((a, b) => (a.severity === b.severity ? 0 : a.severity === 'critical' ? -1 : 1));
  }

  /** Trạng thái kết nối database mà từng runtime tự báo (key TTL — runtime đã tắt tự biến mất). */
  private async runtimeConnections() {
    const statuses = await this.store
      .connections([...LONG_RUNNING_RUNTIMES])
      .catch(() => new Map());
    return [...statuses.entries()].map(([runtime, s]) => ({
      instance: runtime,
      runtime,
      state: s.state,
      lastPingMs: s.lastPingMs,
      lastSuccessAt: s.lastSuccessAt,
      lastError: s.lastError,
    }));
  }

  /** Biểu đồ đọc từ Prometheus (counter/gauge do monitor ghi); không có dữ liệu → series rỗng. */
  public async getMetrics(range: DbRange, metric: DbMetric): Promise<DbMetricsDto> {
    const p = DB_PROM;
    const defs: Record<DbMetric, DbSeriesDef[]> = {
      queries: [{ id: 'queriesPerSec', unit: '/s', expr: `sum(rate(${p.statements}[$w]))` }],
      latency: [
        {
          id: 'avgMs',
          unit: 'ms',
          expr: `1000 * sum(rate(${p.seconds}[$w])) / sum(rate(${p.statements}[$w]))`,
        },
      ],
      connections: [
        { id: 'poolUsed', unit: '', expr: `max(${p.pool}{state="used"})` },
        { id: 'sessions', unit: '', expr: `max(${p.sessions})` },
        { id: 'poolWaiting', unit: '', expr: `max(${p.pool}{state="waiting"})` },
      ],
      errors: [{ id: 'failedPerMin', unit: '/min', expr: `sum(rate(${p.errors}[$w])) * 60` }],
    };
    const series = await this.metrics.series(DB_RANGES[range], defs[metric]);
    const list = series.map((s) => ({
      id: s.id,
      label: this.i18n.t(`database.series.${s.id}`),
      unit: s.unit,
      points: s.points,
    }));
    return { metric, unit: list[0]?.unit ?? '', series: list };
  }
}

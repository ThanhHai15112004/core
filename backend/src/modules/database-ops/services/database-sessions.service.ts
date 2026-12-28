import { Injectable } from '@nestjs/common';
import { CoreConfigService } from '@packages/config/index.js';
import {
  DatabaseConnectionService,
  DatabaseMonitoringService,
  readPoolStats,
} from '@packages/database/index.js';
import { round } from '@packages/metrics/index.js';
import { DatabaseNotFoundException } from '../exceptions/database-ops.exceptions.js';
import { buildBlockingChains } from '../helpers/database-blocking-chains.helper.js';
import { sectionError } from '../helpers/database-section.helper.js';
import { DAY, MINUTE, startOfDay } from '../helpers/database-time.helper.js';
import type {
  DbConnectionDetailDto,
  DbConnectionsDto,
  DbPoolDto,
  DbTransactionsDto,
} from '../responses/database-ops.response.js';
import { DatabaseEventsService } from './database-events.service.js';
import { DatabaseMetricsService, type DbWindowStats } from './database-metrics.service.js';

/** Phần Kết nối, Giao dịch và Khóa của trang Database */
@Injectable()
export class DatabaseSessionsService {
  constructor(
    private readonly connection: DatabaseConnectionService,
    private readonly monitoring: DatabaseMonitoringService,
    private readonly metrics: DatabaseMetricsService,
    private readonly config: CoreConfigService,
    private readonly events: DatabaseEventsService,
  ) {}

  /** Danh sách kết nối đang mở, chia theo tiến trình, kèm tình trạng pool */
  public async getConnections(): Promise<DbConnectionsDto> {
    const now = Date.now();
    const p = this.monitoring.provider;
    const [{ sessions, server }, todayStats] = await Promise.all([
      this.monitoring.batch(async (part) => ({
        sessions: await part('sessions', (ctx) => p.sessions(ctx)),
        server: await part('serverInfo', (ctx) => p.serverInfo(ctx)),
      })),
      this.metrics.stats(Math.max(1, (now - startOfDay(now)) / MINUTE)),
    ]);
    return {
      sessions,
      byRuntime: this.countByRuntime(sessions),
      pool: this.pool(todayStats),
      maxConnections: server.available ? server.data.maxConnections : null,
      actionsEnabled: this.config.database.actionsEnabled,
    };
  }

  /** Đếm số kết nối và số đang chạy của từng tiến trình (api, worker, ...), nhiều nhất đứng đầu */
  private countByRuntime(sessions: DbConnectionsDto['sessions']): DbConnectionsDto['byRuntime'] {
    const byRuntime = new Map<string, { count: number; active: number }>();
    if (sessions.available) {
      for (const s of sessions.data) {
        if (s.isSelf) continue;
        const key = s.runtime ?? 'other';
        const entry = byRuntime.get(key) ?? { count: 0, active: 0 };
        entry.count++;
        if (s.state === 'active' || s.state === 'blocked') entry.active++;
        byRuntime.set(key, entry);
      }
    }
    return [...byRuntime.entries()]
      .map(([runtime, v]) => ({ runtime, ...v }))
      .sort((a, b) => b.count - a.count);
  }

  /** Pool TypeORM của runtime API (đọc trực tiếp từ driver); `peakToday` từ lịch sử Prometheus. */
  public pool(todayStats: DbWindowStats): DbPoolDto {
    const stats = readPoolStats(this.connection.connected()?.driver);
    const limit = this.config.database.maxConnections;
    return {
      used: stats?.used ?? null,
      idle: stats?.idle ?? null,
      waiting: stats?.waiting ?? null,
      limit,
      percent: stats && limit ? round((stats.used / limit) * 100, 1) : null,
      peakToday: todayStats.poolPeak,
    };
  }

  /** Lấy thông tin chi tiết của một kết nối cơ sở dữ liệu */
  public async getConnectionDetail(id: string): Promise<DbConnectionDetailDto> {
    const p = this.monitoring.provider;
    const data = await this.monitoring.section('sessions', async (ctx) => ({
      sessions: await p.sessions(ctx),
      transactions: this.monitoring.supports('transactions')
        ? await p.transactions(ctx).catch(() => [])
        : [],
      waits: this.monitoring.supports('locks') ? await p.lockWaits(ctx).catch(() => []) : [],
    }));
    if (!data.available) throw sectionError(data, this.connection.driver);
    const session = data.data.sessions.find((s) => s.id === id);
    if (!session) throw new DatabaseNotFoundException('database.error.sessionNotFound', { id });
    return {
      session,
      transaction: data.data.transactions.find((t) => t.sessionId === id) ?? null,
      waits: data.data.waits.filter((w) => w.waitingSession === id || w.blockingSession === id),
      actionsEnabled: this.config.database.actionsEnabled,
    };
  }

  /** Giao dịch đang mở, ai đang chặn ai, và các deadlock gần đây */
  public async getTransactions(): Promise<DbTransactionsDto> {
    const now = Date.now();
    const p = this.monitoring.provider;
    const [{ transactions, lockWaits }, errors] = await Promise.all([
      this.monitoring.batch(async (part) => ({
        transactions: await part('transactions', (ctx) => p.transactions(ctx)),
        lockWaits: await part('locks', (ctx) => p.lockWaits(ctx)),
      })),
      this.events.errorsSince(now - DAY),
    ]);
    const deadlocks = errors.filter((e) => e.kind === 'deadlock');
    const tx = transactions.available ? transactions.data : null;
    return {
      transactions,
      stats: {
        active: tx ? tx.length : null,
        longestSec: tx && tx.length ? Math.max(...tx.map((t) => t.ageSec)) : null,
      },
      lockWaits,
      blockingChains: lockWaits.available ? buildBlockingChains(lockWaits.data) : [],
      deadlocks: {
        today: deadlocks.filter((e) => e.at >= startOfDay(now)).length,
        last24h: deadlocks.length,
        recent: deadlocks.slice(0, 20).map((e) => this.events.errorDto(e)),
      },
      longTransactionSec: this.config.database.longTransactionSec,
    };
  }
}

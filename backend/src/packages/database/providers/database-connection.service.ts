import { performance } from 'node:perf_hooks';
import {
  Inject,
  Injectable,
  Logger,
  Optional,
  type OnApplicationBootstrap,
  type OnApplicationShutdown,
} from '@nestjs/common';
import { ModuleRef } from '@nestjs/core';
import { DataSource } from 'typeorm';
import { CoreConfigService } from '@packages/config/index.js';
import { RedisService } from '@packages/redis/index.js';
import { RUNTIME_IDENTITY, type RuntimeIdentity } from '@packages/runtime/index.js';
import { computeResilienceBackoffMs, type BackoffOptions } from '@packages/kernel/index.js';
import { databaseKeys } from '../constants/database.keys.js';
import type { ConnectionState, ConnectionStatus } from '../contracts/database-events.types.js';
import { errorCodeOf, sanitizeDbMessage } from '../utils/error-classify.js';
import { instrumentDataSourceTracing, runWithoutDbTracing } from '../utils/db-tracing.helper.js';
import { recordDbEvent } from '../monitoring/db-events.js';

const RETRY_MIN_MS = 1000;
const RETRY_MAX_MS = 30_000;
/** Số lần ping lỗi liên tiếp trước khi chuyển từ `reconnecting` sang `unavailable`. */
const FAILURES_BEFORE_UNAVAILABLE = 3;

/** Một việc nạp lại dữ liệu cần làm mỗi khi database nối được. */
interface ReloadTask {
  readonly name: string;
  readonly reload: () => Promise<unknown>;
}

/** Backoff lũy thừa có trần: 1s, 2s, 4s … 30s. */
export function retryDelayMs(attempt: number): number {
  return Math.min(RETRY_MAX_MS, RETRY_MIN_MS * 2 ** Math.max(0, attempt - 1));
}

/** Backoff lũy thừa có trần kèm Equal Jitter chống reconnect đồng loạt. */
export function retryDelayWithJitterMs(
  attempt: number,
  options?: { jitter?: boolean; randomFn?: () => number },
): number {
  const opts: BackoffOptions = {
    baseDelayMs: RETRY_MIN_MS,
    maxDelayMs: RETRY_MAX_MS,
    jitter: options?.jitter ?? true,
    strategy: 'exponential',
    respectRetryAfter: false,
  };
  return computeResilienceBackoffMs(attempt, opts, options?.randomFn);
}

/**
 * Mở kết nối database nền (không chặn khởi động), kiểm tra sức khoẻ định kỳ bằng `SELECT 1` và tự kết nối lại.
 * Trạng thái được báo lên Redis để System Console thấy từng runtime.
 */
@Injectable()
export class DatabaseConnectionService implements OnApplicationBootstrap, OnApplicationShutdown {
  private readonly logger = new Logger('Database');
  private dataSource: DataSource | null = null;
  private status: ConnectionStatus;
  private failures = 0;
  private timer: NodeJS.Timeout | null = null;
  private stopped = false;
  private initializing: Promise<void> | null = null;
  private readonly reloadTasks: ReloadTask[] = [];

  constructor(
    private readonly moduleRef: ModuleRef,
    private readonly config: CoreConfigService,
    @Optional() private readonly redis?: RedisService,
    @Optional() @Inject(RUNTIME_IDENTITY) private readonly identity?: RuntimeIdentity,
  ) {
    this.status = {
      state: config.database.enabled ? 'connecting' : 'disabled',
      since: new Date().toISOString(),
      lastSuccessAt: null,
      lastPingMs: null,
      lastError: null,
      attempts: 0,
    };
  }

  /** Thực thi tác vụ khởi động sau khi toàn bộ ứng dụng hoàn tất bootstrap */
  public onApplicationBootstrap(): void {
    if (!this.config.database.enabled) return;
    try {
      this.dataSource = this.moduleRef.get(DataSource, { strict: false });
    } catch {
      this.dataSource = null;
    }
    if (!this.dataSource) {
      this.transition('unavailable', {
        code: 'NO_DATASOURCE',
        message: 'TypeORM DataSource is not registered',
      });
      return;
    }
    this.schedule(0);
  }

  /** Thực hiện dọn dẹp và ngắt các kết nối khi ứng dụng tắt */
  public async onApplicationShutdown(): Promise<void> {
    this.stopped = true;
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
  }

  /**
   * Đăng ký việc nạp lại dữ liệu từ database, chạy mỗi khi database nối được (lần đầu và mỗi lần nối lại).
   * Cần cái này vì `onModuleInit` của các module chạy trước lúc database nối xong nên khi đó chưa đọc được gì.
   */
  public onConnected(name: string, reload: () => Promise<unknown>): void {
    const task: ReloadTask = { name, reload };
    this.reloadTasks.push(task);
    if (this.isConnected()) void this.runReloadTask(task);
  }

  /** Lấy báo cáo tình trạng hoạt động và các chỉ số của package */
  public getStatus(): ConnectionStatus {
    return { ...this.status };
  }

  /** Kiểm tra xem kết nối hiện tại có đang hoạt động hay không */
  public isConnected(): boolean {
    return this.status.state === 'connected';
  }

  /** Kiểm tra hệ thống có cấu hình Read Replica hay không. */
  public hasReadReplica(): boolean {
    if (
      (this.config.database.readReplicas?.length ?? 0) > 0 ||
      Boolean(this.config.database.readHost)
    ) {
      return true;
    }
    const opts = this.dataSource?.options as { replication?: { slaves?: unknown[] } } | undefined;
    return Boolean(opts?.replication?.slaves && opts.replication.slaves.length > 0);
  }

  /** DataSource đã kết nối; `null` khi chưa sẵn sàng. */
  public connected(): DataSource | null {
    return this.dataSource?.isInitialized ? this.dataSource : null;
  }

  /** Loại driver TypeORM (`mysql`, `postgres`, `mssql`, `better-sqlite3`…). */
  public get driver(): string {
    if (this.dataSource) return this.dataSource.options.type;
    const configured = this.config.database.connection;
    return configured === 'pgsql'
      ? 'postgres'
      : configured === 'sqlite'
        ? 'better-sqlite3'
        : configured;
  }

  /** Kiểm tra kết nối ngay (Test Connection / health check); không tính vào số liệu query của app. */
  public async ping(): Promise<{
    ok: boolean;
    latencyMs: number | null;
    error: ConnectionStatus['lastError'];
  }> {
    const ds = this.connected();
    if (!ds) {
      return {
        ok: false,
        latencyMs: null,
        error: this.status.lastError ?? {
          code: this.status.state.toUpperCase(),
          message: this.status.state,
        },
      };
    }
    const startedAt = performance.now();
    const timeoutMs = Math.max(500, Math.min(this.config.database.connectTimeoutMs || 5000, 5000));
    let timeoutId: NodeJS.Timeout | null = null;
    try {
      await Promise.race([
        runWithoutDbTracing(() => ds.query('SELECT 1')),
        new Promise<never>((_, reject) => {
          timeoutId = setTimeout(
            () =>
              reject(
                Object.assign(new Error(`Database ping timed out after ${timeoutMs}ms`), {
                  code: 'ETIMEOUT',
                }),
              ),
            timeoutMs,
          );
          timeoutId.unref();
        }),
      ]);
      const latencyMs = Math.round((performance.now() - startedAt) * 10) / 10;
      return { ok: true, latencyMs, error: null };
    } catch (err) {
      return {
        ok: false,
        latencyMs: null,
        error: { code: errorCodeOf(err), message: sanitizeDbMessage(err) },
      };
    } finally {
      if (timeoutId) clearTimeout(timeoutId);
    }
  }

  /** Kiểm tra kết nối tới Read Replica (`SELECT 1` trên kết nối `'slave'`). */
  public async pingReplica(): Promise<{
    ok: boolean;
    latencyMs: number | null;
    error: ConnectionStatus['lastError'];
  }> {
    const ds = this.connected();
    if (!ds || !this.hasReadReplica()) {
      return { ok: false, latencyMs: null, error: null };
    }
    const startedAt = performance.now();
    const timeoutMs = Math.max(500, Math.min(this.config.database.connectTimeoutMs || 5000, 5000));
    let timeoutId: NodeJS.Timeout | null = null;
    let runner: ReturnType<DataSource['createQueryRunner']> | null = null;
    try {
      runner = ds.createQueryRunner('slave');
      const activeRunner = runner;
      await Promise.race([
        runWithoutDbTracing(async () => {
          await activeRunner.connect();
          await activeRunner.query('SELECT 1');
        }),
        new Promise<never>((_, reject) => {
          timeoutId = setTimeout(
            () =>
              reject(
                Object.assign(new Error(`Replica ping timed out after ${timeoutMs}ms`), {
                  code: 'ETIMEOUT',
                }),
              ),
            timeoutMs,
          );
          timeoutId.unref();
        }),
      ]);
      const latencyMs = Math.round((performance.now() - startedAt) * 10) / 10;
      return { ok: true, latencyMs, error: null };
    } catch (err) {
      return {
        ok: false,
        latencyMs: null,
        error: { code: errorCodeOf(err), message: sanitizeDbMessage(err) },
      };
    } finally {
      if (timeoutId) clearTimeout(timeoutId);
      await runner?.release().catch(() => undefined);
    }
  }

  /** Lên lịch kiểm tra định kỳ trạng thái kết nối cơ sở dữ liệu */
  private schedule(delayMs: number): void {
    if (this.stopped) return;
    if (this.timer) clearTimeout(this.timer);
    this.timer = setTimeout(() => void this.tick(), delayMs);
    this.timer.unref();
  }

  /** Thực hiện kiểm tra định kỳ và cập nhật trạng thái kết nối */
  private async tick(): Promise<void> {
    if (this.stopped || !this.dataSource) return;
    if (!this.dataSource.isInitialized) {
      await this.initialize();
      return;
    }
    const result = await this.ping();
    if (result.ok) {
      this.failures = 0;
      this.status.lastPingMs = result.latencyMs;
      this.status.lastSuccessAt = new Date().toISOString();
      if (this.status.state !== 'connected') {
        await this.runAllReloadTasks();
        this.transition('connected', null);
      } else void this.publish();
    } else {
      this.failures++;
      const next = this.failures >= FAILURES_BEFORE_UNAVAILABLE ? 'unavailable' : 'reconnecting';
      if (next !== this.status.state) this.transition(next, result.error);
      else {
        this.status.lastError = result.error;
        void this.publish();
      }
    }
    this.schedule(
      result.ok
        ? this.config.database.healthIntervalMs
        : retryDelayWithJitterMs(this.failures, { jitter: !this.config.isTest }),
    );
  }

  /** Khởi tạo kết nối và các thiết lập ban đầu cho dịch vụ */
  private initialize(): Promise<void> {
    this.initializing ??= (async () => {
      const ds = this.dataSource!;
      this.status.attempts++;
      try {
        await ds.initialize();
        instrumentDataSourceTracing(ds, this.driver, this.config.database.database);
        this.applyMysqlQueryTimeout(ds);
        await this.runAllReloadTasks();
        this.failures = 0;
        this.status.lastSuccessAt = new Date().toISOString();
        this.transition('connected', null);
        this.schedule(this.config.database.healthIntervalMs);
      } catch (err) {
        this.failures++;
        await this.closePool(ds);
        const error = { code: errorCodeOf(err), message: sanitizeDbMessage(err) };
        const state = this.status.lastSuccessAt
          ? 'reconnecting'
          : this.failures >= FAILURES_BEFORE_UNAVAILABLE
            ? 'unavailable'
            : 'connecting';
        if (state !== this.status.state || this.failures === 1) {
          this.logger.warn(
            `Database connection failed (${error.code ?? 'error'}): ${error.message} — retrying`,
          );
        }
        if (state !== this.status.state) this.transition(state, error);
        else {
          this.status.lastError = error;
          void this.publish();
        }
        this.schedule(retryDelayWithJitterMs(this.failures, { jitter: !this.config.isTest }));
      } finally {
        this.initializing = null;
      }
    })();
    return this.initializing;
  }

  /** Nạp lại dữ liệu cho mọi module đã đăng ký, xong hết mới báo là đã nối database */
  private async runAllReloadTasks(): Promise<void> {
    for (const task of this.reloadTasks) await this.runReloadTask(task);
  }

  /** Chạy một việc nạp lại; lỗi thì ghi cảnh báo và đi tiếp để không làm mất kết nối database */
  private async runReloadTask(task: ReloadTask): Promise<void> {
    try {
      await task.reload();
    } catch (err) {
      this.logger.warn(`Could not load "${task.name}" from database: ${sanitizeDbMessage(err)}`);
    }
  }

  /**
   * Thiết lập query timeout cho MySQL (`mysql2`) độc lập với `maxQueryExecutionTime` (vốn dùng cho log Slow Query).
   * Đặt cả `SET SESSION max_execution_time` trên server lẫn `timeout` mặc định của lệnh `mysql2`.
   */
  private applyMysqlQueryTimeout(ds: DataSource): void {
    const timeoutMs = Math.floor(this.config.database.queryTimeoutMs ?? 0);
    if (timeoutMs <= 0 || (this.driver !== 'mysql' && this.driver !== 'mariadb')) return;

    type MysqlConn = {
      __coreTimeoutConfigured?: boolean;
      query?: (sql: unknown, ...rest: unknown[]) => unknown;
    };
    const pool = (
      ds.driver as unknown as {
        pool?: {
          on?: (event: string, listener: (conn: MysqlConn) => void) => void;
          _allConnections?:
            MysqlConn[] | { length?: number; get?: (index: number) => MysqlConn | undefined };
        };
      }
    ).pool;
    if (!pool) return;

    const configure = (conn: MysqlConn | undefined): void => {
      if (!conn || conn.__coreTimeoutConfigured || typeof conn.query !== 'function') return;
      conn.__coreTimeoutConfigured = true;
      const origQuery = conn.query.bind(conn);
      origQuery(`SET SESSION max_execution_time = ${timeoutMs}`, () => undefined);
      conn.query = (sql: unknown, ...rest: unknown[]) => {
        const nextSql = typeof sql === 'string' ? { sql, timeout: timeoutMs } : sql;
        return origQuery(nextSql, ...rest);
      };
    };

    const existing = pool._allConnections;
    if (Array.isArray(existing)) {
      for (const conn of existing) configure(conn);
    } else if (
      existing &&
      typeof existing === 'object' &&
      typeof existing.length === 'number' &&
      typeof existing.get === 'function'
    ) {
      for (let i = 0; i < existing.length; i++) configure(existing.get(i));
    }
    pool.on?.('connection', configure);
  }

  /** Pool tạo ra trong lần initialize lỗi không tự đóng → đóng để không rò kết nối khi retry. */
  private async closePool(ds: DataSource): Promise<void> {
    const driver = ds.driver as unknown as {
      pool?: { end?: (cb?: () => void) => unknown };
      master?: { end?: () => Promise<void> };
    };
    try {
      if (driver.master?.end) await driver.master.end();
      else if (driver.pool?.end)
        await new Promise<void>((resolve) => driver.pool!.end!(() => resolve()));
    } catch {
      // pool chưa tạo hoặc đã đóng
    }
  }

  /** Chuyển đổi trạng thái kết nối sang trạng thái mới */
  private transition(state: ConnectionState, error: ConnectionStatus['lastError']): void {
    const previous = this.status.state;
    this.status = {
      ...this.status,
      state,
      since: new Date().toISOString(),
      lastError: error ?? this.status.lastError,
    };
    if (state === 'connected') this.status.lastError = null;
    if (state === 'connected' && previous !== 'connecting') {
      this.logger.log('Database connection recovered');
      void recordDbEvent(this.redis, {
        type: 'connection_recovered',
        severity: 'success',
        params: {},
        runtime: this.identity?.id ?? null,
      });
    } else if (state === 'connected') {
      this.logger.log(
        `Connected to ${this.driver} ${this.config.database.host}:${this.config.database.port}/${this.config.database.database}`,
      );
    }
    if ((state === 'reconnecting' || state === 'unavailable') && previous === 'connected') {
      void recordDbEvent(this.redis, {
        type: 'connection_lost',
        severity: 'critical',
        params: { code: error?.code ?? '', message: error?.message ?? '' },
        runtime: this.identity?.id ?? null,
      });
    }
    void this.publish();
  }

  /** Báo trạng thái lên Redis theo runtime (TTL = 3 chu kỳ) để Console gộp theo runtime. */
  private async publish(): Promise<void> {
    const instance = this.identity?.id ?? 'app';
    if (!this.redis?.isReady()) return;
    const ttl = Math.max(15, Math.ceil((this.config.database.healthIntervalMs * 3) / 1000));
    await this.redis.client
      .set(databaseKeys(this.redis).connection(instance), JSON.stringify(this.status), 'EX', ttl)
      .catch(() => undefined);
  }
}

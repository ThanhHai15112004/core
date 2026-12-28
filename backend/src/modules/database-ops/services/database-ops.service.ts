import { Injectable } from '@nestjs/common';
import { CoreConfigService } from '@packages/config/index.js';
import {
  DatabaseConnectionService,
  DatabaseOperationError,
  DatabaseOperationsService,
  type SessionAction,
} from '@packages/database/index.js';
import { LocaleContext } from '@packages/i18n/index.js';
import { InMemoryTtlCache } from '@packages/kernel/index.js';
import {
  DatabaseActionRejectedException,
  DatabaseNotConnectedException,
  DatabaseNotFoundException,
} from '../exceptions/database-ops.exceptions.js';
import { buildDatabaseConfigView } from '../helpers/database-config-view.helper.js';
import type {
  DbBackupSummaryDto,
  DbConfigDto,
  DbConnectionDetailDto,
  DbConnectionsDto,
  DbErrorsDto,
  DbEventDto,
  DbExplainDto,
  DbLiveQueriesDto,
  DbMetric,
  DbMetricsDto,
  DbMigrationsDto,
  DbOverviewDto,
  DbQueryDetailDto,
  DbQueryStatsDto,
  DbRange,
  DbReplicationOverviewDto,
  DbSlowQueriesDto,
  DbStorageDto,
  DbTableDetailDto,
  DbTablesDto,
  DbTransactionsDto,
} from '../responses/database-ops.response.js';
import {
  DatabaseBackupStatusService,
  type BackupReportInput,
} from './database-backup-status.service.js';
import { DatabaseEventsService } from './database-events.service.js';
import { DatabaseOverviewService } from './database-overview.service.js';
import { DatabaseQueriesService } from './database-queries.service.js';
import { DatabaseReplicationService } from './database-replication.service.js';
import { DatabaseSessionsService } from './database-sessions.service.js';
import { DatabaseTablesService } from './database-tables.service.js';

export { buildBlockingChains } from '../helpers/database-blocking-chains.helper.js';
export { DB_RANGES } from '../helpers/database-time.helper.js';
export const DB_METRICS: DbMetric[] = ['queries', 'latency', 'connections', 'errors'];

const DB_OVERVIEW_CACHE_TTL_MS = 4_000;
const DB_TABLES_STORAGE_CACHE_TTL_MS = 15_000;

/**
 * Database Monitor: health, hiệu năng query, session, transaction/lock, bảng/dung lượng, migration, lỗi & sự kiện.
 * Mỗi phần có thể không có (driver không hỗ trợ / lỗi riêng) mà không làm hỏng các phần khác.
 */
@Injectable()
export class DatabaseOpsService {
  private readonly overviewCache = new InMemoryTtlCache<DbOverviewDto>({
    defaultTtlMs: DB_OVERVIEW_CACHE_TTL_MS,
    maxEntries: 16,
  });
  private readonly tablesCache = new InMemoryTtlCache<DbTablesDto>({
    defaultTtlMs: DB_TABLES_STORAGE_CACHE_TTL_MS,
  });
  private readonly storageCache = new InMemoryTtlCache<DbStorageDto>({
    defaultTtlMs: DB_TABLES_STORAGE_CACHE_TTL_MS,
  });

  constructor(
    private readonly connection: DatabaseConnectionService,
    private readonly operations: DatabaseOperationsService,
    private readonly config: CoreConfigService,
    private readonly overview: DatabaseOverviewService,
    private readonly queries: DatabaseQueriesService,
    private readonly sessions: DatabaseSessionsService,
    private readonly tables: DatabaseTablesService,
    private readonly events: DatabaseEventsService,
    private readonly replication: DatabaseReplicationService,
    private readonly backupStatus: DatabaseBackupStatusService,
  ) {}

  /** Xóa cache của trang giám sát DB để lần xem sau lấy số liệu mới */
  public clearCache(): void {
    this.overviewCache.clear();
    this.tablesCache.clear();
    this.storageCache.clear();
  }

  // ─── Tổng quan ────────────────────────────────────────────────────────────

  /** Số liệu trang tổng quan, giữ lại vài giây riêng cho từng ngôn ngữ và khoảng thời gian */
  public getOverview(range: DbRange): Promise<DbOverviewDto> {
    const localeKey = LocaleContext.get() ?? 'default';
    return this.overviewCache.getOrLoad(`${localeKey}:${range}`, () =>
      this.overview.getOverview(range),
    );
  }

  /** Biểu đồ đọc từ Prometheus (counter/gauge do monitor ghi); không có dữ liệu → series rỗng. */
  public getMetrics(range: DbRange, metric: DbMetric): Promise<DbMetricsDto> {
    return this.overview.getMetrics(range, metric);
  }

  /** Tổng quan cấu hình, độ trễ đồng bộ và thống kê định tuyến Primary / Read Replica. */
  public getReplicationOverview(): Promise<DbReplicationOverviewDto> {
    return this.replication.getReplicationOverview();
  }

  /** Danh sách cấu hình DB đang dùng, không lộ mật khẩu */
  public getConfig(): DbConfigDto {
    return buildDatabaseConfigView(this.connection.driver, this.config.database);
  }

  // ─── Truy vấn ─────────────────────────────────────────────────────────────

  /** Các câu lệnh đang chạy, câu chạy lâu nhất đứng đầu */
  public getLiveQueries(): Promise<DbLiveQueriesDto> {
    return this.queries.getLiveQueries();
  }

  /** Truy vấn số liệu thống kê hiệu năng thực thi truy vấn */
  public getQueryStats(range: DbRange, minMs: number): Promise<DbQueryStatsDto> {
    return this.queries.getQueryStats(range, minMs);
  }

  /** Bộ đếm cộng dồn của digest; lịch sử từng câu và slow query nằm ở Logs (TypeORM ghi qua Pino). */
  public getQueryDetail(digest: string): Promise<DbQueryDetailDto> {
    return this.queries.getQueryDetail(digest);
  }

  /** Lấy kế hoạch thực thi chi tiết của câu truy vấn chỉ định */
  public getExplain(digest: string): Promise<DbExplainDto> {
    return this.queries.getExplain(digest);
  }

  /** Danh sách các truy vấn chậm đã ghi nhận kèm requestId / traceId để truy vết. */
  public getSlowQueries(range: DbRange, limit = 100): Promise<DbSlowQueriesDto> {
    return this.queries.getSlowQueries(range, limit);
  }

  // ─── Kết nối, giao dịch và khóa ───────────────────────────────────────────

  /** Danh sách kết nối đang mở, chia theo tiến trình, kèm tình trạng pool */
  public getConnections(): Promise<DbConnectionsDto> {
    return this.sessions.getConnections();
  }

  /** Lấy thông tin chi tiết của một kết nối cơ sở dữ liệu */
  public getConnectionDetail(id: string): Promise<DbConnectionDetailDto> {
    return this.sessions.getConnectionDetail(id);
  }

  /** Giao dịch đang mở, ai đang chặn ai, và các deadlock gần đây */
  public getTransactions(): Promise<DbTransactionsDto> {
    return this.sessions.getTransactions();
  }

  // ─── Bảng và dung lượng ───────────────────────────────────────────────────

  /** Danh sách bảng kèm dung lượng và mức tăng, giữ lại 15 giây */
  public getTables(): Promise<DbTablesDto> {
    return this.tablesCache.getOrLoad('tables', () => this.tables.getTables());
  }

  /** Truy vấn chi tiết thông tin bảng trong cơ sở dữ liệu */
  public getTableDetail(name: string): Promise<DbTableDetailDto> {
    return this.tables.getTableDetail(name);
  }

  /** Lấy dữ liệu tổng hợp về dung lượng lưu trữ cơ sở dữ liệu */
  public getStorage(): Promise<DbStorageDto> {
    return this.storageCache.getOrLoad('storage', () => this.tables.getStorage());
  }

  // ─── Sự kiện và lỗi ───────────────────────────────────────────────────────

  /** Lấy các sự kiện của DB trong khoảng thời gian chọn */
  public getEvents(range: DbRange): Promise<DbEventDto[]> {
    return this.events.getEvents(range);
  }

  /** Lấy số lượng lỗi từng loại và danh sách lỗi DB gần đây */
  public getErrors(range: DbRange): Promise<DbErrorsDto> {
    return this.events.getErrors(range);
  }

  // ─── Sao lưu ──────────────────────────────────────────────────────────────

  /** Đọc trạng thái backup database gần nhất và lịch sử các lần chạy đã báo cáo. */
  public getBackupStatus(): Promise<DbBackupSummaryDto> {
    return this.backupStatus.getBackupStatus();
  }

  /** Ghi nhận báo cáo kết quả backup mới từ cron / script vận hành. */
  public async reportBackup(input: BackupReportInput): Promise<DbBackupSummaryDto> {
    await this.backupStatus.saveReport(input);
    this.clearCache();
    return this.getBackupStatus();
  }

  // ─── Migration và thao tác vận hành ───────────────────────────────────────

  /** Danh sách migration đã chạy và đang chờ */
  public async getMigrations(): Promise<DbMigrationsDto> {
    try {
      const { items, lastRun } = await this.operations.migrations();
      return {
        items,
        applied: items.filter((m) => m.status === 'applied').length,
        pending: items.filter((m) => m.status === 'pending').length,
        lastRun,
        enabled: this.config.database.migrationsEnabled,
        environment: this.config.app.env,
        database: this.config.database.database,
        tableName: this.config.database.migrationsTableName,
      };
    } catch (err) {
      throw this.operationError(err);
    }
  }

  /** Thực thi các tệp migration cơ sở dữ liệu chưa được áp dụng */
  public async runMigrations() {
    try {
      return await this.operations.runMigrations();
    } catch (err) {
      throw this.operationError(err);
    } finally {
      this.clearCache();
    }
  }

  /** Thử kết nối tới DB rồi làm mới số liệu trên trang */
  public async testConnection() {
    try {
      return await this.operations.testConnection();
    } finally {
      this.clearCache();
    }
  }

  /** Thực hiện hành động vận hành trên một phiên kết nối cơ sở dữ liệu */
  public async sessionAction(action: SessionAction, id: string): Promise<{ ok: true }> {
    try {
      await this.operations.sessionAction(action, id);
      return { ok: true };
    } catch (err) {
      throw this.operationError(err);
    } finally {
      this.clearCache();
    }
  }

  /** Tạo đối tượng lỗi phản hồi cho thao tác vận hành thất bại */
  private operationError(err: unknown): Error {
    if (!(err instanceof DatabaseOperationError))
      return err instanceof Error ? err : new Error(String(err));
    switch (err.code) {
      case 'UNAVAILABLE':
        return new DatabaseNotConnectedException(err.message);
      case 'SESSION_NOT_FOUND':
        return new DatabaseNotFoundException('database.error.sessionNotFound', { id: err.message });
      case 'FAILED':
        return new DatabaseActionRejectedException(
          'ACTION_FAILED',
          'database.error.actionFailed',
          { message: err.message },
          502,
        );
      default:
        return new DatabaseActionRejectedException(err.code, `database.error.${err.code}`, {
          driver: this.connection.driver,
        });
    }
  }
}

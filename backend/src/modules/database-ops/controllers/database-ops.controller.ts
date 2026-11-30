import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Optional,
  Param,
  ParseIntPipe,
  Post,
  Query,
} from '@nestjs/common';
import { z } from 'zod';
import { DeprecatedApi, Public } from '@packages/http/index.js';
import { DATABASE_OPS_ROUTES as R } from '../routes/database-ops.routes.js';
import { BackfillOrchestratorService } from '../services/backfill-orchestrator.service.js';
import { DB_METRICS, DB_RANGES, DatabaseOpsService } from '../services/database-ops.service.js';
import { MigrationDeployService } from '../services/migration-deploy.service.js';
import { DatabaseValidationException } from '../exceptions/database-ops.exceptions.js';
import type { DbMetric, DbRange } from '../responses/database-ops.response.js';

const rangeEnum = z.enum(Object.keys(DB_RANGES) as [DbRange, ...DbRange[]]);
const rangeSchema = z.object({ range: rangeEnum.default('1h') });
const metricsSchema = rangeSchema.extend({
  metric: z.enum(DB_METRICS as [DbMetric, ...DbMetric[]]).default('queries'),
});
const statsSchema = rangeSchema.extend({ minMs: z.coerce.number().min(0).max(600_000).default(0) });
const slowQueriesSchema = rangeSchema.extend({
  limit: z.coerce.number().int().min(1).max(500).default(100),
});
const backupReportSchema = z.object({
  status: z.enum(['success', 'failed', 'running', 'unknown']),
  at: z
    .string()
    .refine((v) => !Number.isNaN(Date.parse(v)))
    .optional(),
  durationMs: z.coerce.number().min(0).nullable().optional(),
  sizeBytes: z.coerce.number().min(0).nullable().optional(),
  location: z.string().max(300).nullable().optional(),
  provider: z.string().max(100).nullable().optional(),
  retentionDays: z.coerce.number().int().min(1).max(3650).nullable().optional(),
  nextScheduledAt: z
    .string()
    .refine((v) => !Number.isNaN(Date.parse(v)))
    .nullable()
    .optional(),
  error: z.string().max(500).nullable().optional(),
  reportedBy: z.string().max(120).nullable().optional(),
});
const sessionId = z.string().regex(/^\d{1,20}$/);
const digest = z.string().regex(/^[\w-]{1,128}$/);
/** Xác nhận hành động vận hành quan trọng trước khi thực thi */
const confirm = (word: string) => z.object({ confirm: z.literal(word) });
const deployMigrationsSchema = z.object({
  confirm: z.literal('MIGRATE'),
  releaseVersion: z.string().trim().min(1).max(80).optional(),
  gitCommit: z.string().trim().min(1).max(64).optional(),
  approvedBy: z.string().trim().min(1).max(120).optional(),
  approvalTicket: z.string().trim().min(1).max(80).optional(),
  executedBy: z.string().trim().min(1).max(120).optional(),
  autoBackup: z.boolean().optional(),
  allowBreaking: z.boolean().optional(),
  lockTimeoutMs: z.coerce.number().int().min(500).max(300_000).optional(),
  dryRun: z.boolean().optional(),
});
const historyQuerySchema = z.object({
  limit: z.coerce.number().int().min(1).max(100).default(25),
  environment: z.string().trim().max(32).optional(),
});
const runBackfillSchema = z.object({
  jobName: z.string().trim().min(1).max(120),
  batchSize: z.coerce.number().int().min(1).max(10_000).optional(),
  throttleMs: z.coerce.number().int().min(0).max(60_000).optional(),
  dryRun: z.boolean().optional(),
  triggeredBy: z.string().trim().min(1).max(120).optional(),
});
const verifyMigrationsSchema = z.object({
  healthUrl: z.string().trim().url().max(300).optional(),
});

/** Xác thực và ép kiểu dữ liệu đầu vào theo schema Zod */
function parse<T>(schema: z.ZodType<T>, value: unknown): T {
  const result = schema.safeParse(value);
  if (!result.success) throw new DatabaseValidationException(result.error.issues);
  return result.data;
}

/**
 * Database Monitor — sức khoẻ, query, session, transaction/lock, bảng/dung lượng, migration, lỗi & sự kiện.
 * Thao tác (cancel/terminate/migrate) yêu cầu body xác nhận và có thể tắt bằng env.
 */
@Controller(R.PREFIX)
export class DatabaseOpsController {
  constructor(
    private readonly db: DatabaseOpsService,
    @Optional() private readonly migrationDeploy?: MigrationDeployService,
    @Optional() private readonly backfillOrchestrator?: BackfillOrchestratorService,
  ) {}

  /** Lấy dữ liệu tổng quan cho trang quản trị vận hành */
  @Public()
  @Get(R.OVERVIEW)
  public overview(@Query() q: Record<string, string>) {
    return this.db.getOverview(parse(rangeSchema, q).range);
  }

  /** Lấy các chỉ số đo lường hiệu năng và vận hành */
  @Public()
  @Get(R.METRICS)
  public metrics(@Query() q: Record<string, string>) {
    const { range, metric } = parse(metricsSchema, q);
    return this.db.getMetrics(range, metric);
  }

  /** Lấy danh sách các truy vấn đang thực thi trong cơ sở dữ liệu */
  @Public()
  @Get(R.QUERIES)
  public queries() {
    return this.db.getLiveQueries();
  }

  /** Lấy danh sách các truy vấn chậm đã ghi nhận kèm requestId / traceId */
  @Public()
  @Get(R.SLOW_QUERIES)
  public slowQueries(@Query() q: Record<string, string>) {
    const { range, limit } = parse(slowQueriesSchema, q);
    return this.db.getSlowQueries(range, limit);
  }

  /** Lấy thống kê hiệu năng thực thi của các truy vấn */
  @Public()
  @Get(R.QUERY_STATS)
  public queryStats(@Query() q: Record<string, string>) {
    const { range, minMs } = parse(statsSchema, q);
    return this.db.getQueryStats(range, minMs);
  }

  /** Lấy thông tin chi tiết về một câu truy vấn cụ thể */
  @Public()
  @Get(R.QUERY_DETAIL)
  public queryDetail(@Param('digest') id: string) {
    return this.db.getQueryDetail(parse(digest, id));
  }

  /** Phân tích kế hoạch thực thi (EXPLAIN plan) của câu truy vấn */
  @Public()
  @Get(R.QUERY_EXPLAIN)
  public explain(@Param('digest') id: string) {
    return this.db.getExplain(parse(digest, id));
  }

  /** Hủy bỏ tác vụ hoặc truy vấn đang thực thi */
  @Public()
  @Post(R.QUERY_CANCEL)
  @HttpCode(HttpStatus.OK)
  public cancel(@Param('sessionId') id: string, @Body() body?: unknown) {
    parse(confirm('CANCEL'), body ?? {});
    return this.db.sessionAction('cancel', parse(sessionId, id));
  }

  /** Lấy danh sách các kết nối hiện tại tới dịch vụ */
  @Public()
  @Get(R.CONNECTIONS)
  public connections() {
    return this.db.getConnections();
  }

  /** Lấy thông tin chi tiết một kết nối cụ thể */
  @Public()
  @Get(R.CONNECTION_DETAIL)
  public connection(@Param('sessionId') id: string) {
    return this.db.getConnectionDetail(parse(sessionId, id));
  }

  /** Ngắt cưỡng bức một kết nối hoặc tiến trình đang chạy */
  @Public()
  @Post(R.CONNECTION_TERMINATE)
  @HttpCode(HttpStatus.OK)
  public terminate(@Param('sessionId') id: string, @Body() body?: unknown) {
    parse(confirm('TERMINATE'), body ?? {});
    return this.db.sessionAction('terminate', parse(sessionId, id));
  }

  /** Lấy danh sách các giao dịch đang hoạt động */
  @Public()
  @Get(R.TRANSACTIONS)
  public transactions() {
    return this.db.getTransactions();
  }

  /** Lấy danh sách các bảng và thông tin thống kê trong cơ sở dữ liệu */
  @Public()
  @Get(R.TABLES)
  public tables() {
    return this.db.getTables();
  }

  /** Lấy thông tin chi tiết về cấu trúc và chỉ mục của bảng */
  @Public()
  @Get(R.TABLE_DETAIL)
  public table(@Param('name') name: string) {
    return this.db.getTableDetail(name);
  }

  /** Lấy thông tin dung lượng và thống kê lưu trữ */
  @Public()
  @Get(R.STORAGE)
  public storage() {
    return this.db.getStorage();
  }

  /** Lấy danh sách các tệp migration cơ sở dữ liệu */
  @Public()
  @Get(R.MIGRATIONS)
  public migrations() {
    return this.db.getMigrations();
  }

  /** Thực thi các tệp migration cơ sở dữ liệu chưa được áp dụng (Legacy — dùng POST migrations/deploy) */
  @Public()
  @DeprecatedApi({
    code: 'OPS_MIGRATION_LEGACY_RUN',
    module: 'database-ops',
    target: 'POST /api/v1/ops/database/migrations/run',
    since: '2026-11-27',
    sunsetAt: '2027-06-01T00:00:00.000Z',
    replacement: '/api/v1/ops/database/migrations/deploy',
    message:
      'Use POST /ops/database/migrations/deploy for preflight validation, backup gate, and rollout audit history.',
  })
  @Post(R.MIGRATIONS_RUN)
  @HttpCode(HttpStatus.OK)
  public runMigrations(@Body() body?: unknown) {
    parse(confirm('MIGRATE'), body ?? {});
    return this.db.runMigrations();
  }

  /** Kiểm tra an toàn trước khi triển khai migration (Syntax, Dependency, Checksum, Expand-Contract, Lock Risk). */
  @Public()
  @Get(R.MIGRATIONS_PREFLIGHT)
  public migrationPreflight(@Query('offline') offline?: string) {
    if (!this.migrationDeploy) {
      throw new DatabaseValidationException([{ message: 'MigrationDeployService is unavailable' }]);
    }
    return this.migrationDeploy.runPreflight({ offline: offline === 'true' });
  }

  /** Triển khai Migration an toàn (Preflight + Approval/Backup Gate + Dual Lock + Post-Check + History). */
  @Public()
  @Post(R.MIGRATIONS_DEPLOY)
  @HttpCode(HttpStatus.OK)
  public deployMigrations(@Body() body?: unknown) {
    if (!this.migrationDeploy) {
      throw new DatabaseValidationException([{ message: 'MigrationDeployService is unavailable' }]);
    }
    const payload = parse(deployMigrationsSchema, body ?? {});
    return this.migrationDeploy.deployMigrations(payload);
  }

  /** Chạy kiểm tra hậu kiểm sau migration (Schema, Data, Health). */
  @Public()
  @Post(R.MIGRATIONS_VERIFY)
  @HttpCode(HttpStatus.OK)
  public verifyMigrations(@Body() body?: unknown) {
    if (!this.migrationDeploy) {
      throw new DatabaseValidationException([{ message: 'MigrationDeployService is unavailable' }]);
    }
    const payload = parse(verifyMigrationsSchema, body ?? {});
    return this.migrationDeploy.verifyPostMigration(payload);
  }

  /** Lịch sử triển khai Migration trên Production/Staging. */
  @Public()
  @Get(R.MIGRATIONS_HISTORY)
  public migrationHistory(@Query() q: Record<string, string>) {
    if (!this.migrationDeploy) {
      throw new DatabaseValidationException([{ message: 'MigrationDeployService is unavailable' }]);
    }
    const { limit, environment } = parse(historyQuerySchema, q);
    return this.migrationDeploy.listRolloutHistory({ limit, environment });
  }

  /** Danh sách Backfill scripts đã đăng ký và tiến độ các job backfill trong Queue. */
  @Public()
  @Get(R.BACKFILLS)
  public listBackfills(@Query('limit') limitRaw?: string) {
    if (!this.backfillOrchestrator) {
      throw new DatabaseValidationException([
        { message: 'BackfillOrchestratorService is unavailable' },
      ]);
    }
    const limit = Math.min(100, Math.max(1, Number(limitRaw) || 30));
    return this.backfillOrchestrator.getOverview(limit);
  }

  /** Đẩy tác vụ Backfill dữ liệu lớn vào Queue (`system.heavy`) có theo dõi tiến độ. */
  @Public()
  @Post(R.BACKFILLS_RUN)
  @HttpCode(HttpStatus.OK)
  public runBackfill(@Body() body?: unknown) {
    if (!this.backfillOrchestrator) {
      throw new DatabaseValidationException([
        { message: 'BackfillOrchestratorService is unavailable' },
      ]);
    }
    const payload = parse(runBackfillSchema, body ?? {});
    return this.backfillOrchestrator.enqueueOrRunBackfill(payload);
  }

  /** Yêu cầu hủy tác vụ Backfill đang chờ hoặc đang chạy. */
  @Public()
  @Post(R.BACKFILL_CANCEL)
  @HttpCode(HttpStatus.OK)
  public cancelBackfill(@Param('id', ParseIntPipe) id: number) {
    if (!this.backfillOrchestrator) {
      throw new DatabaseValidationException([
        { message: 'BackfillOrchestratorService is unavailable' },
      ]);
    }
    return this.backfillOrchestrator.cancelJob(id);
  }

  /** Lấy trạng thái và lịch sử backup database */
  @Public()
  @Get(R.BACKUP)
  public backup() {
    return this.db.getBackupStatus();
  }

  /** Ghi nhận trạng thái sau khi chạy backup từ script/cron vận hành */
  @Public()
  @Post(R.BACKUP_REPORT)
  @HttpCode(HttpStatus.OK)
  public reportBackup(@Body() body?: unknown) {
    const payload = parse(backupReportSchema, body ?? {});
    return this.db.reportBackup(payload);
  }

  /** Truy vấn danh sách các sự kiện vận hành gần đây */
  @Public()
  @Get(R.EVENTS)
  public events(@Query() q: Record<string, string>) {
    return this.db.getEvents(parse(rangeSchema, q).range);
  }

  /** Truy vấn danh sách các lỗi và ngoại lệ ghi nhận được */
  @Public()
  @Get(R.ERRORS)
  public errors(@Query() q: Record<string, string>) {
    return this.db.getErrors(parse(rangeSchema, q).range);
  }

  /** Lấy thông tin cấu hình hiện tại của dịch vụ */
  @Public()
  @Get(R.CONFIG)
  public config() {
    return this.db.getConfig();
  }

  /** Lấy trạng thái Primary / Read Replica, độ trễ đồng bộ và thống kê định tuyến */
  @Public()
  @Get(R.REPLICATION)
  public replication() {
    return this.db.getReplicationOverview();
  }

  /** Kiểm tra trạng thái sẵn sàng và đo độ trễ kết nối */
  @Public()
  @Post(R.PING)
  @HttpCode(HttpStatus.OK)
  public ping() {
    return this.db.testConnection();
  }
}

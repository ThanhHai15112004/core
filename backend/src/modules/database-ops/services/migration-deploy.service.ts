import { randomUUID } from 'node:crypto';
import { Inject, Injectable, Logger, Optional } from '@nestjs/common';
import { CoreConfigService } from '@packages/config/index.js';
import {
  DatabaseConnectionService,
  DatabaseOperationError,
  DatabaseOperationsService,
  MigrationPreflightService,
  PostMigrationVerifierService,
  type MigrationExecutionMetric,
  type MigrationPhase,
  type MigrationPreflightReport,
  type MigrationRun,
  type PostMigrationVerificationReport,
} from '@packages/database/index.js';
import { AuditLogService } from '@packages/security/index.js';
import {
  BACKUP_OPS_PUBLIC_SERVICE,
  type IBackupOpsPublicService,
} from '@modules/backup-ops/contracts/index.js';
import { BACKUP_TARGET_TYPE, BACKUP_TRIGGER_SOURCE } from '@modules/backup-ops/index.js';
import {
  DbMigrationRolloutEntity,
  type MigrationRolloutStatus,
} from '../entities/db-migration-rollout.entity.js';
import {
  DatabaseActionRejectedException,
  DatabaseNotConnectedException,
} from '../exceptions/database-ops.exceptions.js';
import {
  rateLatestBackup,
  type MigrationBackupReadinessDto,
} from '../helpers/migration-backup-readiness.helper.js';
import {
  buildDeployResult,
  type DeployBackup,
  type DeployPlan,
  type SafeMigrationDeployResult,
} from '../helpers/migration-deploy-result.helper.js';
import {
  toRolloutHistoryDto,
  type MigrationRolloutHistoryDto,
} from '../helpers/migration-rollout-history.helper.js';
import { DbMigrationRolloutRepository } from '../repositories/db-migration-rollout.repository.js';

export type { MigrationBackupReadinessDto } from '../helpers/migration-backup-readiness.helper.js';
export type { SafeMigrationDeployResult } from '../helpers/migration-deploy-result.helper.js';
export type { MigrationRolloutHistoryDto } from '../helpers/migration-rollout-history.helper.js';

type PreflightItems = MigrationPreflightReport['items'];

/** Kết quả kiểm tra lại sau khi chạy migration; không kiểm tra được thì chỉ có lý do */
interface PostCheckOutcome {
  readonly report: PostMigrationVerificationReport | null;
  readonly error: string | null;
}

/** Thông tin triển khai đọc từ yêu cầu, trước khi kiểm tra và sao lưu */
type DeployRequest = Omit<DeployPlan, keyof DeployBackup | 'phase' | 'preflight'>;

export interface MigrationPreflightSummaryDto {
  readonly report: MigrationPreflightReport;
  readonly backupReadiness: MigrationBackupReadinessDto;
  readonly environment: string;
  readonly approvalRequiredInProd: boolean;
}

export interface SafeMigrationDeployInput {
  readonly releaseVersion?: string | undefined;
  readonly gitCommit?: string | undefined;
  readonly approvedBy?: string | undefined;
  readonly approvalTicket?: string | undefined;
  readonly executedBy?: string | undefined;
  readonly autoBackup?: boolean | undefined;
  readonly allowBreaking?: boolean | undefined;
  readonly skipBackupCheck?: boolean | undefined;
  readonly lockTimeoutMs?: number | undefined;
  readonly statementTimeoutMs?: number | undefined;
  readonly healthUrl?: string | undefined;
  readonly dryRun?: boolean | undefined;
  /** CLI `migration:deploy` được phép chạy kể cả khi `OPS_DATABASE_MIGRATIONS_ENABLED=false`. */
  readonly bypassOpsToggle?: boolean | undefined;
  readonly strictPreflight?: boolean | undefined;
}

/**
 * Bộ điều phối triển khai Migration an toàn (Section 15.4):
 * Preflight (syntax/dependency/checksum/expand-contract/lock risk)
 * -> Production Approval Gate
 * -> Conditional Backup Gate (tích hợp `backup-ops` + Restore Drill Verify)
 * -> Dual Lock + `lock_timeout` Execution
 * -> Post-Migration Verification (Schema + Data + Health)
 * -> Lưu lịch sử Rollout (`db_migration_rollouts`) & Audit Log.
 */
@Injectable()
export class MigrationDeployService {
  private readonly logger = new Logger(MigrationDeployService.name);

  constructor(
    private readonly config: CoreConfigService,
    private readonly connection: DatabaseConnectionService,
    private readonly operations: DatabaseOperationsService,
    private readonly preflightService: MigrationPreflightService,
    private readonly verifierService: PostMigrationVerifierService,
    private readonly rolloutRepo: DbMigrationRolloutRepository,
    @Optional()
    @Inject(BACKUP_OPS_PUBLIC_SERVICE)
    private readonly backupOps?: IBackupOpsPublicService,
    @Optional() private readonly auditLog?: AuditLogService,
  ) {}

  /** Kiểm tra các migration trước khi chạy: rủi ro, lỗi và bản sao lưu đã sẵn sàng chưa; không thay đổi DB */
  public async runPreflight(
    options: {
      offline?: boolean | undefined;
      backendRoot?: string | undefined;
      sinceTimestamp?: number | undefined;
    } = {},
  ): Promise<MigrationPreflightSummaryDto> {
    const recordedChecksums = options.offline ? {} : await this.rolloutRepo.findLatestChecksumMap();

    const report = await this.preflightService.analyze({
      offline: options.offline,
      backendRoot: options.backendRoot,
      sinceTimestamp: options.sinceTimestamp,
      recordedChecksums,
    });

    const backupReadiness = await this.evaluateBackupReadiness(report.requiresBackup);

    return {
      report,
      backupReadiness,
      environment: this.config.app.env,
      approvalRequiredInProd:
        this.config.isProduction && this.config.database.migrationRequireApprovalInProd,
    };
  }

  /** Chạy migration an toàn: kiểm tra trước, đòi phê duyệt và sao lưu khi cần, rồi kiểm tra lại sau khi chạy */
  public async deployMigrations(
    input: SafeMigrationDeployInput = {},
  ): Promise<SafeMigrationDeployResult> {
    const request = this.readDeployInput(input);
    this.stopIfDeployNotAllowed(input);

    const recordedChecksums = await this.rolloutRepo.findLatestChecksumMap();
    const preflight = await this.preflightService.analyze({ recordedChecksums });
    const pendingItems = preflight.items.filter((i) => i.status === 'pending');

    // Bước 1: dừng nếu migration sai cú pháp, thiếu phụ thuộc, bị sửa nội dung hoặc dễ khóa bảng
    this.stopOnPreflightErrors(preflight, input);

    // Bước 2: dừng nếu migration phá cấu trúc cũ mà chưa được cho phép rõ ràng
    this.stopOnBreakingChanges(preflight, input);

    // Bước 3: trên production phải có người phê duyệt
    this.stopIfNotApproved(pendingItems, request.approvedBy);

    // Bước 4: migration rủi ro cao phải có bản sao lưu đã kiểm chứng
    const backup = await this.ensureBackupBeforeDeploy(pendingItems, preflight, request, input);

    const plan: DeployPlan = {
      ...request,
      ...backup,
      phase: this.overallPhase(pendingItems),
      preflight,
    };
    if (input.dryRun) {
      return buildDeployResult(plan, {
        dryRun: true,
        status: 'DRY_RUN_READY',
        maxMigrationDurationMs: 0,
        durationMs: Date.now() - plan.startMs,
        executedMigrations: [],
        postCheck: null,
        errorMessage: null,
      });
    }
    const savedRollout = await this.saveRunningRollout(plan);

    // Bước 5: chạy migration, có khóa để không ai chạy cùng lúc
    const runResult = await this.executeMigrations(plan, savedRollout, recordedChecksums, input);
    if (runResult.status === 'failed') {
      return this.finishFailedDeploy(plan, savedRollout, recordedChecksums, runResult);
    }

    // Bước 6: kiểm tra lại cấu trúc, dữ liệu, sức khỏe hệ thống rồi lưu kết quả
    const postCheck = await this.runPostCheck(input.healthUrl ?? null);
    return this.finishDeploy(plan, savedRollout, recordedChecksums, runResult, postCheck);
  }

  /** Đọc thông tin người gọi gửi lên, chỗ nào bỏ trống thì lấy mặc định, và đặt mã cho lần triển khai */
  private readDeployInput(input: SafeMigrationDeployInput): DeployRequest {
    return {
      startedAt: new Date(),
      startMs: Date.now(),
      environment: this.config.app.env,
      rolloutCode: `mig-${Date.now()}-${randomUUID().slice(0, 6)}`,
      releaseVersion: input.releaseVersion?.trim() || this.config.app.version || '1.0.0',
      gitCommit: input.gitCommit?.trim() || null,
      approvedBy: input.approvedBy?.trim() || null,
      approvalTicket: input.approvalTicket?.trim() || null,
      executedBy: input.executedBy?.trim() || 'system',
      lockTimeoutMs: input.lockTimeoutMs ?? this.config.database.migrationLockTimeoutMs,
      statementTimeoutMs:
        input.statementTimeoutMs ?? this.config.database.migrationStatementTimeoutMs,
    };
  }

  /** Báo lỗi nếu chức năng chạy migration đang tắt hoặc chưa nối được DB */
  private stopIfDeployNotAllowed(input: SafeMigrationDeployInput): void {
    if (!input.bypassOpsToggle && !this.config.database.migrationsEnabled) {
      throw new DatabaseActionRejectedException(
        'MIGRATIONS_DISABLED',
        'database.error.MIGRATIONS_DISABLED',
      );
    }

    if (!this.connection.connected()) {
      throw new DatabaseNotConnectedException(this.connection.getStatus().state);
    }
  }

  /** Báo lỗi nếu kiểm tra trước thấy lỗi nặng; ở chế độ nghiêm ngặt thì cảnh báo cũng bị chặn */
  private stopOnPreflightErrors(
    preflight: MigrationPreflightReport,
    input: SafeMigrationDeployInput,
  ): void {
    const hardErrors = preflight.findings.filter(
      (f) => f.severity === 'error' && f.code !== 'EXPAND_CONTRACT_VIOLATION',
    );
    if (hardErrors.length > 0 || (input.strictPreflight && preflight.warningCount > 0)) {
      const firstMsg =
        hardErrors[0]?.message ?? preflight.findings[0]?.message ?? 'Preflight failed';
      throw new DatabaseActionRejectedException(
        'PREFLIGHT_FAILED',
        'database.error.PREFLIGHT_FAILED',
        { reason: firstMsg },
        422,
      );
    }
  }

  /** Báo lỗi nếu có migration xóa hoặc đổi cấu trúc mà bản code cũ còn dùng, trừ khi được cho phép */
  private stopOnBreakingChanges(
    preflight: MigrationPreflightReport,
    input: SafeMigrationDeployInput,
  ): void {
    const breakingFindings = preflight.findings.filter(
      (f) => f.code === 'EXPAND_CONTRACT_VIOLATION',
    );
    if (breakingFindings.length > 0 && !input.allowBreaking) {
      throw new DatabaseActionRejectedException(
        'BREAKING_DDL_BLOCKED',
        'database.error.BREAKING_DDL_BLOCKED',
        { migration: breakingFindings[0]?.migrationName ?? '' },
        422,
      );
    }
  }

  /** Báo lỗi nếu production còn migration chờ chạy mà chưa có người phê duyệt */
  private stopIfNotApproved(pendingItems: PreflightItems, approvedBy: string | null): void {
    if (
      pendingItems.length > 0 &&
      this.config.isProduction &&
      this.config.database.migrationRequireApprovalInProd &&
      !approvedBy
    ) {
      throw new DatabaseActionRejectedException(
        'APPROVAL_REQUIRED',
        'database.error.APPROVAL_REQUIRED',
        undefined,
        422,
      );
    }
  }

  /** Tìm bản sao lưu đủ tin cậy khi migration rủi ro cao; chưa có thì tự tạo nếu được phép, không thì báo lỗi */
  private async ensureBackupBeforeDeploy(
    pendingItems: PreflightItems,
    preflight: MigrationPreflightReport,
    request: DeployRequest,
    input: SafeMigrationDeployInput,
  ): Promise<DeployBackup> {
    if (pendingItems.length === 0 || !preflight.requiresBackup || input.skipBackupCheck) {
      return { backupRecordId: null, backupCode: null, backupVerified: false };
    }

    const readiness = await this.evaluateBackupReadiness(true);
    if (readiness.satisfied) {
      return {
        backupRecordId: readiness.latestBackupId,
        backupCode: readiness.latestBackupCode,
        backupVerified: readiness.latestBackupVerified,
      };
    }
    if (input.autoBackup && this.backupOps && !input.dryRun) {
      this.logger.log(
        `Risk=${preflight.overallRiskLevel}: creating and verifying pre-migration database backup...`,
      );
      return this.createVerifiedBackup(this.backupOps, request, input);
    }
    throw new DatabaseActionRejectedException(
      'BACKUP_REQUIRED',
      'database.error.BACKUP_REQUIRED',
      { reason: readiness.reason },
      422,
    );
  }

  /** Sao lưu DB ngay rồi khôi phục thử; khôi phục thử không đạt thì báo lỗi */
  private async createVerifiedBackup(
    backupOps: IBackupOpsPublicService,
    request: DeployRequest,
    input: SafeMigrationDeployInput,
  ): Promise<DeployBackup> {
    const { executedBy, releaseVersion, rolloutCode } = request;
    const record = await backupOps.runBackup({
      targetType: BACKUP_TARGET_TYPE.DATABASE,
      triggerSource: input.bypassOpsToggle
        ? BACKUP_TRIGGER_SOURCE.CLI
        : BACKUP_TRIGGER_SOURCE.MANUAL,
      actorName: executedBy,
      note: `Pre-migration backup for release ${releaseVersion} (${rolloutCode})`,
    });
    const drill = await backupOps.verifyBackupRecord(record.id, {
      actorName: executedBy,
      reason: `Pre-migration verification for ${rolloutCode}`,
    });
    if (!drill.passed) {
      throw new DatabaseActionRejectedException(
        'BACKUP_REQUIRED',
        'database.error.BACKUP_REQUIRED',
        { reason: `Pre-migration backup verification drill failed: ${drill.summary}` },
        422,
      );
    }
    return { backupRecordId: record.id, backupCode: record.backupCode, backupVerified: true };
  }

  /** Giai đoạn chung của cả đợt: có migration dọn cấu trúc cũ là contract, có migration thêm mới là expand */
  private overallPhase(pendingItems: PreflightItems): MigrationPhase {
    return pendingItems.some((i) => i.phase === 'contract')
      ? 'contract'
      : pendingItems.some((i) => i.phase === 'expand')
        ? 'expand'
        : 'standard';
  }

  /** Lưu lần triển khai với trạng thái đang chạy, trước khi đụng vào DB */
  private saveRunningRollout(plan: DeployPlan): Promise<DbMigrationRolloutEntity | null> {
    const { preflight } = plan;
    const preflightSummaryJson = JSON.stringify({
      passed: preflight.passed,
      overallRiskLevel: preflight.overallRiskLevel,
      errorCount: preflight.errorCount,
      warningCount: preflight.warningCount,
      pendingCount: preflight.pendingCount,
    });

    return this.rolloutRepo.saveSafe({
      rolloutCode: plan.rolloutCode,
      releaseVersion: plan.releaseVersion,
      gitCommit: plan.gitCommit,
      environment: plan.environment,
      phase: plan.phase,
      riskLevel: preflight.overallRiskLevel,
      status: 'RUNNING',
      approvedBy: plan.approvedBy,
      approvalTicket: plan.approvalTicket,
      executedBy: plan.executedBy,
      backupRecordId: plan.backupRecordId,
      backupCode: plan.backupCode,
      backupVerified: plan.backupVerified,
      lockTimeoutMs: plan.lockTimeoutMs,
      preflightReportJson: preflightSummaryJson,
      startedAt: plan.startedAt,
    });
  }

  /** Chạy migration có khóa và giới hạn thời gian chờ; lỗi giữa chừng thì lưu FAILED rồi báo lỗi */
  private async executeMigrations(
    plan: DeployPlan,
    savedRollout: DbMigrationRolloutEntity | null,
    recordedChecksums: Record<string, string>,
    input: SafeMigrationDeployInput,
  ): Promise<MigrationRun> {
    try {
      // Khi gọi qua CLI `migration:deploy`, bypass toggle UI console nếu migrationsEnabled=false
      return await this.runWithOpsBypassIfNeeded(Boolean(input.bypassOpsToggle), () =>
        this.operations.runMigrations({
          lockTimeoutMs: plan.lockTimeoutMs,
          statementTimeoutMs: plan.statementTimeoutMs,
          extraRecordedChecksums: recordedChecksums,
          lockOwner: `${plan.executedBy}:${plan.rolloutCode}`,
        }),
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      await this.finalizeRolloutRecord(savedRollout, {
        status: 'FAILED',
        executedMigrations: [],
        checksumSnapshot: recordedChecksums,
        maxMigrationDurationMs: 0,
        durationMs: Date.now() - plan.startMs,
        postCheck: null,
        errorMessage: msg,
      });
      if (err instanceof DatabaseOperationError && err.code === 'BUSY') {
        throw new DatabaseActionRejectedException('BUSY', 'database.error.BUSY', undefined, 409);
      }
      throw err;
    }
  }

  /** Thời gian của migration chạy lâu nhất trong đợt */
  private longestMigrationMs(runResult: MigrationRun): number {
    const metrics = runResult.metrics ?? [];
    return (
      runResult.maxMigrationDurationMs ??
      (metrics.length > 0 ? Math.max(...metrics.map((m) => m.durationMs)) : 0)
    );
  }

  /** Migration chạy không thành công: lưu FAILED, ghi nhật ký kiểm toán và trả lỗi, không hậu kiểm */
  private async finishFailedDeploy(
    plan: DeployPlan,
    savedRollout: DbMigrationRolloutEntity | null,
    recordedChecksums: Record<string, string>,
    runResult: MigrationRun,
  ): Promise<SafeMigrationDeployResult> {
    const outcome = {
      status: 'FAILED' as const,
      executedMigrations: runResult.metrics ?? [],
      maxMigrationDurationMs: this.longestMigrationMs(runResult),
      durationMs: Date.now() - plan.startMs,
      postCheck: null,
      errorMessage: runResult.error,
    };
    await this.finalizeRolloutRecord(savedRollout, {
      ...outcome,
      checksumSnapshot: runResult.checksums ?? recordedChecksums,
    });
    await this.recordAudit(
      plan.rolloutCode,
      plan.releaseVersion,
      'MIGRATION_DEPLOY_FAILED',
      false,
      {
        error: runResult.error,
        executed: runResult.executed,
        approvedBy: plan.approvedBy,
      },
    );
    return buildDeployResult(plan, { ...outcome, dryRun: false });
  }

  /** Kiểm tra lại sau khi chạy migration; đang kiểm tra mà bị lỗi thì trả lý do để vẫn lưu được kết quả triển khai */
  private async runPostCheck(healthUrl: string | null): Promise<PostCheckOutcome> {
    try {
      return { report: await this.verifierService.verify({ healthUrl }), error: null };
    } catch (err) {
      const reason = err instanceof Error ? err.message : String(err);
      return { report: null, error: `Post-migration verification could not run: ${reason}` };
    }
  }

  /** Migration đã chạy xong: lưu kết quả kèm hậu kiểm, ghi nhật ký kiểm toán và trả kết quả */
  private async finishDeploy(
    plan: DeployPlan,
    savedRollout: DbMigrationRolloutEntity | null,
    recordedChecksums: Record<string, string>,
    runResult: MigrationRun,
    postCheck: PostCheckOutcome,
  ): Promise<SafeMigrationDeployResult> {
    const executedMigrations = runResult.metrics ?? [];
    const passed = postCheck.report?.passed === true;
    const status: MigrationRolloutStatus = !passed
      ? 'POST_CHECK_FAILED'
      : executedMigrations.length === 0
        ? 'NO_OP'
        : 'SUCCESS';
    const outcome = {
      status,
      executedMigrations,
      maxMigrationDurationMs: this.longestMigrationMs(runResult),
      durationMs: Date.now() - plan.startMs,
      postCheck: postCheck.report,
    };

    await this.finalizeRolloutRecord(savedRollout, {
      ...outcome,
      checksumSnapshot: runResult.checksums ?? recordedChecksums,
      errorMessage: passed ? null : (postCheck.error ?? 'Post-migration verification failed'),
    });
    await this.recordAudit(
      plan.rolloutCode,
      plan.releaseVersion,
      status === 'POST_CHECK_FAILED' ? 'MIGRATION_POST_CHECK_FAILED' : 'MIGRATION_DEPLOYED',
      passed,
      {
        status,
        ...(postCheck.error ? { error: postCheck.error } : {}),
        executed: runResult.executed,
        approvedBy: plan.approvedBy,
        approvalTicket: plan.approvalTicket,
        backupCode: plan.backupCode,
        maxMigrationDurationMs: outcome.maxMigrationDurationMs,
      },
    );

    return buildDeployResult(plan, {
      ...outcome,
      dryRun: false,
      errorMessage: passed
        ? null
        : (postCheck.error ?? 'Post-migration verification checks failed'),
    });
  }

  /** Kiểm tra lại cấu trúc, dữ liệu và sức khỏe hệ thống sau khi chạy migration; chưa nối DB thì báo lỗi */
  public async verifyPostMigration(
    options: {
      healthUrl?: string | null | undefined;
    } = {},
  ): Promise<PostMigrationVerificationReport> {
    if (!this.connection.connected()) {
      throw new DatabaseNotConnectedException(this.connection.getStatus().state);
    }
    return this.verifierService.verify({ healthUrl: options.healthUrl ?? null });
  }

  /** Xem lịch sử các lần triển khai migration, lọc theo môi trường và trạng thái */
  public async listRolloutHistory(
    query: {
      limit?: number | undefined;
      environment?: string | undefined;
      status?: MigrationRolloutStatus | undefined;
    } = {},
  ): Promise<MigrationRolloutHistoryDto[]> {
    const rows = await this.rolloutRepo.listRecent(query);
    return rows.map((r) => toRolloutHistoryDto(r));
  }

  /** Kiểm tra có bản sao lưu DB đủ mới và đã được kiểm chứng để chạy migration chưa; không ném lỗi */
  public async evaluateBackupReadiness(required: boolean): Promise<MigrationBackupReadinessDto> {
    if (!this.backupOps) {
      return {
        required,
        satisfied: !required,
        reason: required
          ? 'BackupOpsService is unavailable'
          : 'Backup not required for low-risk migration',
        latestBackupId: null,
        latestBackupCode: null,
        latestBackupAt: null,
        latestBackupVerified: false,
      };
    }

    try {
      const overview = await this.backupOps.getOverview();
      return rateLatestBackup(
        required,
        overview.latestDatabaseBackup,
        this.config.database.migrationBackupMaxAgeHours,
      );
    } catch (err) {
      return {
        required,
        satisfied: !required,
        reason: `Unable to evaluate backup status: ${err instanceof Error ? err.message : String(err)}`,
        latestBackupId: null,
        latestBackupCode: null,
        latestBackupAt: null,
        latestBackupVerified: false,
      };
    }
  }

  /** Bật tạm công tắc cho phép chạy migration trong lúc thực hiện việc được giao, xong thì tắt lại */
  private async runWithOpsBypassIfNeeded<T>(bypass: boolean, fn: () => Promise<T>): Promise<T> {
    if (!bypass || this.config.database.migrationsEnabled) {
      return fn();
    }
    const dbCfg = this.config.database as { migrationsEnabled: boolean };
    dbCfg.migrationsEnabled = true;
    try {
      return await fn();
    } finally {
      dbCfg.migrationsEnabled = false;
    }
  }

  /** Ghi kết quả cuối của một lần triển khai migration: trạng thái, thời gian chạy, kết quả hậu kiểm, lỗi */
  private async finalizeRolloutRecord(
    existing: DbMigrationRolloutEntity | null,
    payload: {
      status: MigrationRolloutStatus;
      executedMigrations: readonly MigrationExecutionMetric[];
      checksumSnapshot: Readonly<Record<string, string>>;
      maxMigrationDurationMs: number;
      durationMs: number;
      postCheck: PostMigrationVerificationReport | null;
      errorMessage: string | null;
    },
  ): Promise<void> {
    if (!existing) return;
    await this.rolloutRepo.saveSafe({
      ...existing,
      status: payload.status,
      executedMigrationsJson: JSON.stringify(payload.executedMigrations),
      checksumSnapshotJson: JSON.stringify(payload.checksumSnapshot),
      maxMigrationDurationMs: payload.maxMigrationDurationMs,
      durationMs: payload.durationMs,
      postCheckReportJson: payload.postCheck
        ? JSON.stringify({
            passed: payload.postCheck.passed,
            schemaPassed: payload.postCheck.schema.passed,
            dataPassed: payload.postCheck.data.passed,
            healthPassed: payload.postCheck.health.passed,
            durationMs: payload.postCheck.durationMs,
          })
        : null,
      errorMessage: payload.errorMessage,
      finishedAt: new Date(),
    });
  }

  /** Ghi nhật ký kiểm toán cho một lần triển khai migration; ghi lỗi thì bỏ qua */
  private async recordAudit(
    rolloutCode: string,
    releaseVersion: string,
    action: string,
    succeeded: boolean,
    afterData: Record<string, unknown>,
  ): Promise<void> {
    await this.auditLog
      ?.record({
        module: 'database-ops',
        feature: 'migrations',
        action,
        resourceType: 'DB_MIGRATION_ROLLOUT',
        resourceId: rolloutCode,
        afterData: {
          succeeded,
          releaseVersion,
          environment: this.config.app.env,
          ...afterData,
        },
      })
      .catch(() => undefined);
  }
}

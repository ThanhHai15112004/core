import type {
  MigrationExecutionMetric,
  MigrationPhase,
  MigrationPreflightReport,
  MigrationRiskLevel,
  PostMigrationVerificationReport,
} from '@packages/database/index.js';
import type { MigrationRolloutStatus } from '../entities/db-migration-rollout.entity.js';

export interface SafeMigrationDeployResult {
  readonly rolloutCode: string;
  readonly dryRun: boolean;
  readonly status: MigrationRolloutStatus | 'DRY_RUN_READY';
  readonly releaseVersion: string;
  readonly gitCommit: string | null;
  readonly environment: string;
  readonly phase: MigrationPhase;
  readonly riskLevel: MigrationRiskLevel;
  readonly approvedBy: string | null;
  readonly approvalTicket: string | null;
  readonly executedBy: string;
  readonly backupRecordId: number | null;
  readonly backupCode: string | null;
  readonly backupVerified: boolean;
  readonly lockTimeoutMs: number;
  readonly maxMigrationDurationMs: number;
  readonly durationMs: number;
  readonly executedMigrations: readonly MigrationExecutionMetric[];
  readonly preflight: MigrationPreflightReport;
  readonly postCheck: PostMigrationVerificationReport | null;
  readonly errorMessage: string | null;
}

/** Bản sao lưu dùng làm điểm quay lại cho lần triển khai này */
export interface DeployBackup {
  readonly backupRecordId: number | null;
  readonly backupCode: string | null;
  readonly backupVerified: boolean;
}

/** Thông tin của một lần triển khai, chốt xong trước khi chạy và dùng chung cho các bước sau */
export interface DeployPlan extends DeployBackup {
  readonly startedAt: Date;
  readonly startMs: number;
  readonly rolloutCode: string;
  readonly releaseVersion: string;
  readonly gitCommit: string | null;
  readonly environment: string;
  readonly approvedBy: string | null;
  readonly approvalTicket: string | null;
  readonly executedBy: string;
  readonly lockTimeoutMs: number;
  readonly statementTimeoutMs: number;
  readonly phase: MigrationPhase;
  readonly preflight: MigrationPreflightReport;
}

/** Ghép thông tin lần triển khai với kết quả chạy thành dữ liệu trả về */
export function buildDeployResult(
  plan: DeployPlan,
  outcome: Pick<
    SafeMigrationDeployResult,
    | 'dryRun'
    | 'status'
    | 'maxMigrationDurationMs'
    | 'durationMs'
    | 'executedMigrations'
    | 'postCheck'
    | 'errorMessage'
  >,
): SafeMigrationDeployResult {
  return {
    rolloutCode: plan.rolloutCode,
    dryRun: outcome.dryRun,
    status: outcome.status,
    releaseVersion: plan.releaseVersion,
    gitCommit: plan.gitCommit,
    environment: plan.environment,
    phase: plan.phase,
    riskLevel: plan.preflight.overallRiskLevel,
    approvedBy: plan.approvedBy,
    approvalTicket: plan.approvalTicket,
    executedBy: plan.executedBy,
    backupRecordId: plan.backupRecordId,
    backupCode: plan.backupCode,
    backupVerified: plan.backupVerified,
    lockTimeoutMs: plan.lockTimeoutMs,
    maxMigrationDurationMs: outcome.maxMigrationDurationMs,
    durationMs: outcome.durationMs,
    executedMigrations: outcome.executedMigrations,
    preflight: plan.preflight,
    postCheck: outcome.postCheck,
    errorMessage: outcome.errorMessage,
  };
}

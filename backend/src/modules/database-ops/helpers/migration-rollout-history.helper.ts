import type {
  MigrationExecutionMetric,
  MigrationPhase,
  MigrationRiskLevel,
} from '@packages/database/index.js';
import { safeJsonParse, safeJsonParseObject } from '@packages/kernel/index.js';
import type {
  DbMigrationRolloutEntity,
  MigrationRolloutStatus,
} from '../entities/db-migration-rollout.entity.js';

export interface MigrationRolloutHistoryDto {
  readonly id: number;
  readonly rolloutCode: string;
  readonly releaseVersion: string;
  readonly gitCommit: string | null;
  readonly environment: string;
  readonly phase: MigrationPhase;
  readonly riskLevel: MigrationRiskLevel;
  readonly status: MigrationRolloutStatus;
  readonly executedMigrations: readonly MigrationExecutionMetric[];
  readonly approvedBy: string | null;
  readonly approvalTicket: string | null;
  readonly executedBy: string;
  readonly backupRecordId: number | null;
  readonly backupCode: string | null;
  readonly backupVerified: boolean;
  readonly lockTimeoutMs: number | null;
  readonly maxMigrationDurationMs: number | null;
  readonly durationMs: number;
  readonly preflightSummary: {
    readonly passed: boolean;
    readonly errorCount: number;
    readonly warningCount: number;
    readonly pendingCount: number;
  } | null;
  readonly postCheckSummary: {
    readonly passed: boolean;
    readonly schemaPassed: boolean;
    readonly dataPassed: boolean;
    readonly healthPassed: boolean;
  } | null;
  readonly errorMessage: string | null;
  readonly startedAt: string;
  readonly finishedAt: string | null;
}

/** Đổi dòng lịch sử triển khai migration trong DB sang dữ liệu trả về API */
export function toRolloutHistoryDto(row: DbMigrationRolloutEntity): MigrationRolloutHistoryDto {
  const executedMigrations =
    safeJsonParse<MigrationExecutionMetric[]>(row.executedMigrationsJson, []) ?? [];
  const preflightSummary = row.preflightReportJson
    ? safeJsonParseObject<MigrationRolloutHistoryDto['preflightSummary']>(
        row.preflightReportJson,
        null,
      )
    : null;
  const postCheckSummary = row.postCheckReportJson
    ? safeJsonParseObject<MigrationRolloutHistoryDto['postCheckSummary']>(
        row.postCheckReportJson,
        null,
      )
    : null;

  return {
    id: row.id,
    rolloutCode: row.rolloutCode,
    releaseVersion: row.releaseVersion,
    gitCommit: row.gitCommit,
    environment: row.environment,
    phase: row.phase,
    riskLevel: row.riskLevel,
    status: row.status,
    executedMigrations,
    approvedBy: row.approvedBy,
    approvalTicket: row.approvalTicket,
    executedBy: row.executedBy,
    backupRecordId: row.backupRecordId,
    backupCode: row.backupCode,
    backupVerified: row.backupVerified,
    lockTimeoutMs: row.lockTimeoutMs,
    maxMigrationDurationMs: row.maxMigrationDurationMs,
    durationMs: row.durationMs,
    preflightSummary,
    postCheckSummary,
    errorMessage: row.errorMessage,
    startedAt: row.startedAt instanceof Date ? row.startedAt.toISOString() : String(row.startedAt),
    finishedAt:
      row.finishedAt instanceof Date
        ? row.finishedAt.toISOString()
        : row.finishedAt
          ? String(row.finishedAt)
          : null,
  };
}

import type { IBackupOpsPublicService } from '@modules/backup-ops/contracts/index.js';

type BackupOverview = Awaited<ReturnType<IBackupOpsPublicService['getOverview']>>;

export interface MigrationBackupReadinessDto {
  readonly required: boolean;
  readonly satisfied: boolean;
  readonly reason: string;
  readonly latestBackupId: number | null;
  readonly latestBackupCode: string | null;
  readonly latestBackupAt: string | null;
  readonly latestBackupVerified: boolean;
}

/** Xét bản sao lưu DB mới nhất: phải thành công, còn mới và đã khôi phục thử thì mới đủ điều kiện */
export function rateLatestBackup(
  required: boolean,
  latest: BackupOverview['latestDatabaseBackup'],
  maxAgeHours: number,
): MigrationBackupReadinessDto {
  if (!latest || latest.status !== 'SUCCESS') {
    return {
      required,
      satisfied: !required,
      reason: 'No successful database backup found.',
      latestBackupId: latest?.id ?? null,
      latestBackupCode: latest?.backupCode ?? null,
      latestBackupAt: latest?.startedAt ?? null,
      latestBackupVerified: false,
    };
  }

  const ageHours = (Date.now() - Date.parse(latest.startedAt)) / 3_600_000;
  const verified = latest.verifyStatus === 'PASSED';
  const fresh = Number.isFinite(ageHours) && ageHours <= maxAgeHours;

  if (!fresh) {
    return {
      required,
      satisfied: !required,
      reason: `Latest database backup (${latest.backupCode}) is ${ageHours.toFixed(1)}h old (max ${maxAgeHours}h).`,
      latestBackupId: latest.id,
      latestBackupCode: latest.backupCode,
      latestBackupAt: latest.startedAt,
      latestBackupVerified: verified,
    };
  }

  if (!verified) {
    return {
      required,
      satisfied: !required,
      reason: `Latest database backup (${latest.backupCode}) has not passed restore verification drill (verifyStatus=${latest.verifyStatus}).`,
      latestBackupId: latest.id,
      latestBackupCode: latest.backupCode,
      latestBackupAt: latest.startedAt,
      latestBackupVerified: false,
    };
  }

  return {
    required,
    satisfied: true,
    reason: `Verified database backup ${latest.backupCode} is ready (${ageHours.toFixed(1)}h old).`,
    latestBackupId: latest.id,
    latestBackupCode: latest.backupCode,
    latestBackupAt: latest.startedAt,
    latestBackupVerified: true,
  };
}

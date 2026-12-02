import type { Tone } from '@core/theme';

export type TranslateFn = (
  path: string,
  params?: Record<string, string | number>,
) => string;
import type {
  BackupHealthStatus,
  BackupPolicyView,
  BackupRecordStatus,
  BackupVerifyStatus,
  RestoreStatus,
  StorageVersioningStatusView,
} from '../../types/backup-ops.types';

const HOUR_MS = 3_600_000;

export function backupHealthTone(
  status: BackupHealthStatus | undefined,
  staleCount = 0,
): Tone {
  if (status === 'critical') return 'crit';
  if (status === 'warning' || staleCount > 0) return 'warn';
  if (status === 'healthy') return 'ok';
  return 'unknown';
}

export function recordStatusTone(status: BackupRecordStatus): Tone {
  switch (status) {
    case 'SUCCESS':
      return 'ok';
    case 'RUNNING':
      return 'info';
    case 'FAILED':
      return 'crit';
    case 'EXPIRED':
      return 'warn';
    case 'PURGED':
      return 'unknown';
  }
}

export function verifyStatusTone(status: BackupVerifyStatus): Tone {
  switch (status) {
    case 'PASSED':
      return 'ok';
    case 'FAILED':
      return 'crit';
    case 'PENDING':
      return 'warn';
    case 'SKIPPED':
      return 'unknown';
  }
}

export function restoreStatusTone(status: RestoreStatus): Tone {
  switch (status) {
    case 'SUCCESS':
      return 'ok';
    case 'RUNNING':
      return 'info';
    case 'FAILED':
      return 'crit';
  }
}

export function versioningStatusTone(status: StorageVersioningStatusView['status']): Tone {
  switch (status) {
    case 'enabled':
      return 'ok';
    case 'suspended':
    case 'disabled':
      return 'warn';
    case 'unsupported':
      return 'unknown';
  }
}

export function isPolicyStale(policy: BackupPolicyView): boolean {
  if (!policy.isEnabled || !policy.lastRunAt) return false;
  const ageMs = Date.now() - Date.parse(policy.lastRunAt);
  if (!Number.isFinite(ageMs)) return false;
  return ageMs / HOUR_MS > policy.staleThresholdHours;
}

export function formatCompressionRatio(
  originalBytes: number | null,
  storedBytes: number | null,
): string | null {
  if (
    originalBytes === null ||
    storedBytes === null ||
    originalBytes <= 0 ||
    storedBytes <= 0 ||
    storedBytes >= originalBytes
  ) {
    return null;
  }
  const savedPct = Math.round(((originalBytes - storedBytes) / originalBytes) * 100);
  return savedPct > 0 ? `-${savedPct}%` : null;
}

function pad2(value: number): string {
  return String(value).padStart(2, '0');
}

export function describeCronExpression(cron: string, t: TranslateFn): string {
  const parts = cron.trim().split(/\s+/);
  if (parts.length !== 5) return cron;
  const [min, hour, dom, mon, dow] = parts as [string, string, string, string, string];

  if (dom === '*' && mon === '*' && dow === '*') {
    if (min === '0' && hour.startsWith('*/')) {
      const n = Number(hour.slice(2));
      if (Number.isInteger(n) && n > 0) {
        return t('mon.backups.policies.cronEveryHours', { hours: n });
      }
    }
    if (/^\d+$/.test(min) && /^\d+$/.test(hour)) {
      return t('mon.backups.policies.cronDailyAt', {
        time: `${pad2(Number(hour))}:${pad2(Number(min))}`,
      });
    }
  }

  if (
    dom === '*' &&
    mon === '*' &&
    /^[0-7]$/.test(dow) &&
    /^\d+$/.test(min) &&
    /^\d+$/.test(hour)
  ) {
    const normalizedDow = dow === '7' ? '0' : dow;
    return t('mon.backups.policies.cronWeeklyAt', {
      day: t(`mon.backups.policies.weekday.${normalizedDow}`),
      time: `${pad2(Number(hour))}:${pad2(Number(min))}`,
    });
  }

  if (/^\d+$/.test(dom) && mon === '*' && dow === '*' && /^\d+$/.test(min) && /^\d+$/.test(hour)) {
    return t('mon.backups.policies.cronMonthlyAt', {
      day: dom,
      time: `${pad2(Number(hour))}:${pad2(Number(min))}`,
    });
  }

  return t('mon.backups.policies.cronCustom');
}

export function isValidFiveFieldCron(cron: string): boolean {
  const parts = cron.trim().split(/\s+/);
  if (parts.length !== 5) return false;
  return parts.every((p) => /^(\*|\d+|\*\/\d+|\d+-\d+|\d+(,\d+)+)$/.test(p));
}

import { NO_VALUE, formatUptime } from '@core/lib/format';
import type { Tone } from '@core/theme';
import type {
  DrChecklistItem,
  DrChecklistStepStatus,
  DrComplianceStatus,
  DrDiscrepancyKind,
  DrDrillStatus,
  DrHealthStatus,
  DrOperationalState,
  DrReconcileStatus,
  DrSiteRole,
  DrSwitchDirection,
  DrSwitchStatus,
  DrSyncStatus,
} from '../../types/dr-ops.types';

export function drHealthTone(status?: DrHealthStatus): Tone {
  switch (status) {
    case 'healthy':
      return 'ok';
    case 'warning':
      return 'warn';
    case 'critical':
      return 'crit';
    case 'disabled':
    case 'unknown':
    default:
      return 'unknown';
  }
}

export function drComplianceTone(status: DrComplianceStatus): Tone {
  switch (status) {
    case 'MET':
      return 'ok';
    case 'BREACHED':
      return 'crit';
    case 'UNKNOWN':
      return 'unknown';
  }
}

export function drOperationalStateTone(state: DrOperationalState): Tone {
  switch (state) {
    case 'NORMAL':
      return 'ok';
    case 'FAILING_OVER':
    case 'RUNNING_ON_DR':
    case 'FAILING_BACK':
      return 'warn';
    case 'DEGRADED':
      return 'crit';
  }
}

export function drSyncStatusTone(status: DrSyncStatus): Tone {
  switch (status) {
    case 'SUCCESS':
      return 'ok';
    case 'RUNNING':
      return 'info';
    case 'DEGRADED':
      return 'warn';
    case 'FAILED':
      return 'crit';
  }
}

export function drSwitchStatusTone(status: DrSwitchStatus): Tone {
  switch (status) {
    case 'COMPLETED':
      return 'ok';
    case 'IN_PROGRESS':
      return 'info';
    case 'ABORTED':
      return 'warn';
    case 'FAILED':
      return 'crit';
  }
}

export function drReconcileStatusTone(status: DrReconcileStatus): Tone {
  switch (status) {
    case 'PASSED':
      return 'ok';
    case 'DISCREPANCIES_FOUND':
      return 'warn';
    case 'FAILED':
      return 'crit';
  }
}

export function drDrillStatusTone(status: DrDrillStatus): Tone {
  switch (status) {
    case 'PASSED':
      return 'ok';
    case 'RUNNING':
      return 'info';
    case 'FAILED':
      return 'crit';
  }
}

export function drChecklistStepTone(status: DrChecklistStepStatus): Tone {
  switch (status) {
    case 'COMPLETED':
      return 'ok';
    case 'SKIPPED':
      return 'info';
    case 'FAILED':
      return 'crit';
    case 'PENDING':
      return 'warn';
  }
}

export function drDiscrepancyKindTone(kind: DrDiscrepancyKind): Tone {
  switch (kind) {
    case 'DUPLICATE_KEY':
    case 'MISSING_ON_TARGET':
      return 'crit';
    case 'EXTRA_ON_TARGET':
    case 'ROW_COUNT_MISMATCH':
    case 'SIZE_MISMATCH':
    case 'CHECK_FAILED':
      return 'warn';
  }
}

export function formatSecondsCompact(seconds: number | null | undefined): string {
  if (seconds === null || seconds === undefined || Number.isNaN(seconds) || seconds < 0) {
    return NO_VALUE;
  }
  return formatUptime(seconds);
}

export interface DrChecklistProgress {
  requiredTotal: number;
  requiredCompleted: number;
  pendingRequiredKeys: string[];
  optionalTotal: number;
  optionalCompleted: number;
  ready: boolean;
  percent: number;
}

export function evaluateChecklistProgress(
  checklist: readonly DrChecklistItem[],
): DrChecklistProgress {
  const required = checklist.filter((item) => item.required);
  const optional = checklist.filter((item) => !item.required);
  const requiredCompleted = required.filter((item) => item.status === 'COMPLETED').length;
  const pendingRequiredKeys = required
    .filter((item) => item.status !== 'COMPLETED')
    .map((item) => item.stepKey);
  const optionalCompleted = optional.filter(
    (item) => item.status === 'COMPLETED' || item.status === 'SKIPPED',
  ).length;
  const requiredTotal = required.length;
  const percent =
    requiredTotal === 0 ? 100 : Math.round((requiredCompleted / requiredTotal) * 100);

  return {
    requiredTotal,
    requiredCompleted,
    pendingRequiredKeys,
    optionalTotal: optional.length,
    optionalCompleted,
    ready: pendingRequiredKeys.length === 0,
    percent,
  };
}

export type LiveSwitchBlockerKey =
  | 'disabled'
  | 'liveLocked'
  | 'wrongSiteFailover'
  | 'wrongSiteFailback';

export function canInitiateLiveSwitch(params: {
  direction: DrSwitchDirection;
  effectiveEnabled: boolean;
  liveSwitchEnabled: boolean;
  activeSite: DrSiteRole;
}): { allowed: boolean; reasonKey: LiveSwitchBlockerKey | null } {
  if (!params.effectiveEnabled) {
    return { allowed: false, reasonKey: 'disabled' };
  }
  if (!params.liveSwitchEnabled) {
    return { allowed: false, reasonKey: 'liveLocked' };
  }
  if (params.direction === 'FAILOVER' && params.activeSite !== 'PRIMARY') {
    return { allowed: false, reasonKey: 'wrongSiteFailover' };
  }
  if (params.direction === 'FAILBACK' && params.activeSite !== 'DR') {
    return { allowed: false, reasonKey: 'wrongSiteFailback' };
  }
  return { allowed: true, reasonKey: null };
}

export function isValidFiveFieldCron(cron: string): boolean {
  const parts = cron.trim().split(/\s+/);
  if (parts.length !== 5) return false;
  return parts.every((p) => /^(\*|\d+|\*\/\d+|\d+-\d+|\d+(,\d+)+)$/.test(p));
}

import type { DataScopeCode } from '../../../roles/enum/roles.enum';
import { DATA_SCOPE, ROLE_STATUS } from '../../../roles/enum/roles.enum';
import type { PrivilegedSensitivityLevel } from '../../../auth/types/privileged-access.types';

export interface DataScopeOptionMeta {
  readonly code: DataScopeCode;
  readonly i18nKey: 'all' | 'orgUnit' | 'subordinates' | 'self';
  readonly descKey: 'allDesc' | 'orgUnitDesc' | 'subordinatesDesc' | 'selfDesc';
  readonly pillClass: string;
}

export const DATA_SCOPE_OPTIONS: readonly DataScopeOptionMeta[] = [
  {
    code: DATA_SCOPE.ALL,
    i18nKey: 'all',
    descKey: 'allDesc',
    pillClass: 'bg-pastel-rose-bg text-pastel-rose-fg',
  },
  {
    code: DATA_SCOPE.ORG_UNIT,
    i18nKey: 'orgUnit',
    descKey: 'orgUnitDesc',
    pillClass: 'bg-pastel-sky-bg text-pastel-sky-fg',
  },
  {
    code: DATA_SCOPE.SUBORDINATES,
    i18nKey: 'subordinates',
    descKey: 'subordinatesDesc',
    pillClass: 'bg-pastel-violet-bg text-pastel-violet-fg',
  },
  {
    code: DATA_SCOPE.SELF,
    i18nKey: 'self',
    descKey: 'selfDesc',
    pillClass: 'bg-pastel-mint-bg text-pastel-mint-fg',
  },
];

export function resolveDataScopeMeta(scope: number): DataScopeOptionMeta {
  return DATA_SCOPE_OPTIONS.find((item) => item.code === scope) ?? DATA_SCOPE_OPTIONS[3];
}

export function getRoleStatusKey(status: number): 'active' | 'inactive' {
  return status === ROLE_STATUS.ACTIVE ? 'active' : 'inactive';
}

export function getRoleStatusClass(status: number): string {
  return status === ROLE_STATUS.ACTIVE
    ? 'bg-pastel-mint-bg text-pastel-mint-fg'
    : 'bg-panel-2 text-muted';
}

export function getSensitivityBadgeClass(level: PrivilegedSensitivityLevel): string {
  return level === 'CRITICAL'
    ? 'bg-pastel-rose-bg text-pastel-rose-fg'
    : 'bg-pastel-amber-bg text-pastel-amber-fg';
}

export function getPamStatusBadgeClass(statusName: string): string {
  const key = statusName.trim().toUpperCase();
  if (key === 'ACTIVE' || key === 'APPROVED' || key === 'COMPLETED' || key === 'KEEP') {
    return 'bg-pastel-mint-bg text-pastel-mint-fg';
  }
  if (key === 'PENDING' || key === 'OPEN') {
    return 'bg-pastel-amber-bg text-pastel-amber-fg';
  }
  if (key === 'SEALED' || key === 'STANDBY' || key === 'CANCELLED') {
    return 'bg-panel-2 text-muted';
  }
  return 'bg-pastel-rose-bg text-pastel-rose-fg';
}

export function getRoleInitials(name: string): string {
  const clean = name.trim();
  if (!clean) return 'RL';
  const parts = clean.split(/\s+/);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0] ?? ''}${parts[parts.length - 1][0] ?? ''}`.toUpperCase();
}

import React from 'react';
import { useLocale } from '@core/i18n/index';
import { cn } from '@core/lib/cn';
import type { PrivilegedSensitivityLevel } from '../../../auth/types/privileged-access.types';
import {
  getPamStatusBadgeClass,
  getRoleStatusClass,
  getRoleStatusKey,
  getSensitivityBadgeClass,
  resolveDataScopeMeta,
} from './role-helpers';

export const DataScopePill: React.FC<{ scope: number }> = ({ scope }) => {
  const { t } = useLocale();
  const meta = resolveDataScopeMeta(scope);
  return (
    <span
      className={cn(
        'inline-flex items-center rounded-full px-2.5 py-0.5 text-2xs font-medium whitespace-nowrap',
        meta.pillClass,
      )}
    >
      {t(`admin.roles.scope.${meta.i18nKey}`)}
    </span>
  );
};

export const RoleStatusPill: React.FC<{ status: number }> = ({ status }) => {
  const { t } = useLocale();
  const key = getRoleStatusKey(status);
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-2xs font-medium whitespace-nowrap',
        getRoleStatusClass(status),
      )}
    >
      <span className="size-1.5 rounded-full bg-current" />
      <span>{t(`admin.roles.status.${key}`)}</span>
    </span>
  );
};

export const SensitivityPill: React.FC<{ level: PrivilegedSensitivityLevel }> = ({ level }) => (
  <span
    className={cn(
      'inline-flex items-center rounded-full px-2 py-0.5 text-2xs font-semibold whitespace-nowrap',
      getSensitivityBadgeClass(level),
    )}
  >
    {level}
  </span>
);

export const PamStatusPill: React.FC<{ statusName: string }> = ({ statusName }) => (
  <span
    className={cn(
      'inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-2xs font-medium whitespace-nowrap',
      getPamStatusBadgeClass(statusName),
    )}
  >
    <span className="size-1.5 rounded-full bg-current" />
    <span>{statusName}</span>
  </span>
);

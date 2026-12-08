import React from 'react';
import { useLocale } from '@core/i18n/index';
import { cn } from '@core/lib/cn';
import { resolveOrgStatusMeta, resolveOrgTypeMeta } from './org-helpers';

export const OrgTypePill: React.FC<{ type: number }> = ({ type }) => {
  const { t } = useLocale();
  const meta = resolveOrgTypeMeta(type);
  return (
    <span
      className={cn(
        'inline-flex items-center rounded-full px-2.5 py-0.5 text-2xs font-medium whitespace-nowrap',
        meta.pillClass,
      )}
    >
      {t(`admin.organizations.types.${meta.i18nKey}`)}
    </span>
  );
};

export const OrgStatusPill: React.FC<{ status: number }> = ({ status }) => {
  const { t } = useLocale();
  const meta = resolveOrgStatusMeta(status);
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-2xs font-medium whitespace-nowrap',
        meta.pillClass,
      )}
    >
      <span className="size-1.5 rounded-full bg-current" />
      <span>{t(`admin.organizations.statuses.${meta.i18nKey}`)}</span>
    </span>
  );
};

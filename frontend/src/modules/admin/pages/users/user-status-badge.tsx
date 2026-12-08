import React from 'react';
import { useLocale } from '@core/i18n/index';
import { cn } from '@core/lib/cn';
import type { UserStatusName } from '../../../users/enum/users.enum';
import { resolveStatusName } from './user-helpers';

const STATUS_STYLE: Record<UserStatusName, string> = {
  ACTIVE: 'bg-pastel-mint-bg text-pastel-mint-fg',
  INACTIVE: 'bg-pastel-amber-bg text-pastel-amber-fg',
  LOCKED: 'bg-pastel-rose-bg text-pastel-rose-fg',
  ARCHIVED: 'bg-panel-2 text-muted',
};

export const UserStatusPill: React.FC<{ status: number; statusName?: string }> = ({
  status,
  statusName,
}) => {
  const { t } = useLocale();
  const key = resolveStatusName(status, statusName);
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-2xs font-medium',
        STATUS_STYLE[key],
      )}
    >
      <span className="size-1.5 rounded-full bg-current" />
      <span>{t(`admin.users.status.${key}`)}</span>
    </span>
  );
};

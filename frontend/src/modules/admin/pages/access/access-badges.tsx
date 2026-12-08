import React from 'react';
import { cn } from '@core/lib/cn';
import { getAccessStatusBadgeClass } from './access-helpers';

export const AccessStatusPill: React.FC<{ statusName: string }> = ({ statusName }) => (
  <span
    className={cn(
      'inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-2xs font-medium whitespace-nowrap',
      getAccessStatusBadgeClass(statusName),
    )}
  >
    <span className="size-1.5 rounded-full bg-current" />
    <span>{statusName}</span>
  </span>
);

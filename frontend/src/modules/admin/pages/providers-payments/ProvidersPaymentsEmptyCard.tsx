import React from 'react';

export const ProvidersPaymentsEmptyCard: React.FC<{
  icon: React.ReactNode;
  title: string;
  description: string;
  bordered?: boolean;
}> = ({ icon, title, description, bordered = false }) => (
  <div
    className={`flex flex-col items-center justify-center p-8 text-center ${
      bordered ? 'rounded-xl border border-border bg-surface' : ''
    }`}
  >
    <div className="mb-2 flex size-10 items-center justify-center rounded-full bg-surface-subtle">
      {icon}
    </div>
    <div className="text-sm font-medium text-fg">{title}</div>
    <p className="mt-1 max-w-sm text-xs text-muted">{description}</p>
  </div>
);

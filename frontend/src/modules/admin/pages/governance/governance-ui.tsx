import React from 'react';

export const GovernanceEmptyCard: React.FC<{
  icon: React.ReactNode;
  title: string;
  description: string;
}> = ({ icon, title, description }) => (
  <div className="flex flex-col items-center justify-center rounded-xl border border-border bg-panel p-8 text-center">
    <div className="mb-2 flex size-10 items-center justify-center rounded-full bg-surface-subtle text-muted">
      {icon}
    </div>
    <div className="text-sm font-medium text-fg">{title}</div>
    <p className="mt-1 max-w-sm text-xs text-muted">{description}</p>
  </div>
);

export const GovernanceKpiCard: React.FC<{
  label: string;
  value: React.ReactNode;
  sub?: React.ReactNode;
  icon: React.ReactNode;
  toneClass?: string;
}> = ({ label, value, sub, icon, toneClass = 'bg-accent-soft text-accent-soft-fg' }) => (
  <div className="flex items-start justify-between gap-3 rounded-bento border border-border bg-panel p-4 shadow-sm">
    <div className="min-w-0 space-y-1">
      <div className="truncate text-xs font-medium text-muted">{label}</div>
      <div className="text-2xl font-bold tracking-tight text-fg tabular-nums">{value}</div>
      {sub && <div className="truncate text-[11px] text-muted">{sub}</div>}
    </div>
    <span className={`flex size-9 shrink-0 items-center justify-center rounded-xl ${toneClass}`}>
      {icon}
    </span>
  </div>
);

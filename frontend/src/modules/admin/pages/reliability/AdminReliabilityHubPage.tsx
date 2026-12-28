import React from 'react';
import { DatabaseZap, Key, Layers, Wrench } from 'lucide-react';
import { useLocale } from '@core/i18n/index';
import { cn } from '@core/lib/cn';
import { Link, useLocation } from '@core/router';
import { ADMIN_BASE_PATH } from '../../constants/admin.constants';
import { useOpenTabs } from '../../shell/useOpenTabs';
import { DiscrepanciesRepairsTab } from './DiscrepanciesRepairsTab';
import { IdempotencyTab } from './IdempotencyTab';
import { OutboxTab } from './OutboxTab';
import { ReconciliationJobsTab } from './ReconciliationJobsTab';

export type ReliabilityHubTab = 'outbox' | 'idempotency' | 'reconciliation' | 'repairs';

function resolveSubTab(pathname: string): ReliabilityHubTab {
  const prefix = `${ADMIN_BASE_PATH}/reliability`;
  const rest = pathname.startsWith(prefix) ? pathname.slice(prefix.length).replace(/^\/+/, '') : '';
  const seg = rest.split('/')[0]?.toLowerCase() ?? '';
  if (seg === 'idempotency') return 'idempotency';
  if (seg === 'reconciliation') return 'reconciliation';
  if (seg === 'repairs') return 'repairs';
  return 'outbox';
}

export const AdminReliabilityHubPage: React.FC = () => {
  const { t } = useLocale();
  const { pathname } = useLocation();
  const activeTab = resolveSubTab(pathname);

  const tabs: ReadonlyArray<{
    id: ReliabilityHubTab;
    to: string;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
  }> = [
    {
      id: 'outbox',
      to: `${ADMIN_BASE_PATH}/reliability`,
      label: t('admin.reliability.tabs.outbox'),
      icon: Layers,
    },
    {
      id: 'idempotency',
      to: `${ADMIN_BASE_PATH}/reliability/idempotency`,
      label: t('admin.reliability.tabs.idempotency'),
      icon: Key,
    },
    {
      id: 'reconciliation',
      to: `${ADMIN_BASE_PATH}/reliability/reconciliation`,
      label: t('admin.reliability.tabs.reconciliation'),
      icon: DatabaseZap,
    },
    {
      id: 'repairs',
      to: `${ADMIN_BASE_PATH}/reliability/repairs`,
      label: t('admin.reliability.tabs.repairs'),
      icon: Wrench,
    },
  ];

  const openTabs = useOpenTabs(tabs);

  return (
    <div className="mx-auto max-w-[1440px] space-y-5">
      <nav
        aria-label={t('admin.nav.page.reliability')}
        className="flex items-center gap-5 overflow-x-auto border-b border-border pb-0 text-xs font-medium whitespace-nowrap"
      >
        {openTabs.map((tab) => {
          const active = activeTab === tab.id;
          const Icon = tab.icon;
          return (
            <Link
              key={tab.id}
              to={tab.to}
              className={cn(
                'inline-flex items-center gap-1.5 border-b-2 pb-2.5 transition-colors',
                active
                  ? 'border-primary font-semibold text-fg'
                  : 'border-transparent text-muted hover:text-fg',
              )}
            >
              <Icon className="size-3.5" />
              <span>{tab.label}</span>
            </Link>
          );
        })}
      </nav>

      {activeTab === 'outbox' && <OutboxTab />}
      {activeTab === 'idempotency' && <IdempotencyTab />}
      {activeTab === 'reconciliation' && <ReconciliationJobsTab />}
      {activeTab === 'repairs' && <DiscrepanciesRepairsTab />}
    </div>
  );
};

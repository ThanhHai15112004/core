import React from 'react';
import { CreditCard, GitBranch, Scale, Server } from 'lucide-react';
import { useLocale } from '@core/i18n/index';
import { cn } from '@core/lib/cn';
import { Link, useLocation } from '@core/router';
import { ADMIN_BASE_PATH } from '../../constants/admin.constants';
import { useOpenTabs } from '../../shell/useOpenTabs';
import { PaymentsGatewaysTransactionsTab } from './PaymentsGatewaysTransactionsTab';
import { PaymentsReconciliationTab } from './PaymentsReconciliationTab';
import { ProviderRegistryTab } from './ProviderRegistryTab';
import { ProviderRoutingHistoryTab } from './ProviderRoutingHistoryTab';

export type ProvidersPaymentsHubTab = 'registry' | 'routing' | 'payments' | 'reconciliation';

function resolveSubTab(pathname: string): ProvidersPaymentsHubTab {
  const prefix = `${ADMIN_BASE_PATH}/providers-payments`;
  const rest = pathname.startsWith(prefix) ? pathname.slice(prefix.length).replace(/^\/+/, '') : '';
  const seg = rest.split('/')[0]?.toLowerCase() ?? '';
  if (seg === 'routing') return 'routing';
  if (seg === 'payments') return 'payments';
  if (seg === 'reconciliation') return 'reconciliation';
  return 'registry';
}

export const AdminProvidersPaymentsHubPage: React.FC = () => {
  const { t } = useLocale();
  const { pathname } = useLocation();
  const activeTab = resolveSubTab(pathname);

  const tabs: ReadonlyArray<{
    id: ProvidersPaymentsHubTab;
    to: string;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
  }> = [
    {
      id: 'registry',
      to: `${ADMIN_BASE_PATH}/providers-payments`,
      label: t('admin.providersPayments.tabs.registry'),
      icon: Server,
    },
    {
      id: 'routing',
      to: `${ADMIN_BASE_PATH}/providers-payments/routing`,
      label: t('admin.providersPayments.tabs.routing'),
      icon: GitBranch,
    },
    {
      id: 'payments',
      to: `${ADMIN_BASE_PATH}/providers-payments/payments`,
      label: t('admin.providersPayments.tabs.payments'),
      icon: CreditCard,
    },
    {
      id: 'reconciliation',
      to: `${ADMIN_BASE_PATH}/providers-payments/reconciliation`,
      label: t('admin.providersPayments.tabs.reconciliation'),
      icon: Scale,
    },
  ];

  const openTabs = useOpenTabs(tabs);

  return (
    <div className="mx-auto max-w-[1440px] space-y-5">
      <nav
        aria-label={t('admin.nav.page.providers-payments')}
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

      {activeTab === 'registry' && <ProviderRegistryTab />}
      {activeTab === 'routing' && <ProviderRoutingHistoryTab />}
      {activeTab === 'payments' && <PaymentsGatewaysTransactionsTab />}
      {activeTab === 'reconciliation' && <PaymentsReconciliationTab />}
    </div>
  );
};

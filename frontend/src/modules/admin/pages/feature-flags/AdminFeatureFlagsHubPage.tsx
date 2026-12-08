import React from 'react';
import { Flag, FlaskConical, History } from 'lucide-react';
import { useLocale } from '@core/i18n/index';
import { cn } from '@core/lib/cn';
import { Link, useLocation } from '@core/router';
import { ADMIN_BASE_PATH } from '../../constants/admin.constants';
import { FeatureFlagsHistoryTab } from './FeatureFlagsHistoryTab';
import { FeatureFlagsListTab } from './FeatureFlagsListTab';
import { FeatureFlagsSimulatorTab } from './FeatureFlagsSimulatorTab';

export type FeatureFlagsHubTab = 'flags' | 'simulator' | 'history';

function resolveFeatureFlagsSubTab(pathname: string): FeatureFlagsHubTab {
  const prefix = `${ADMIN_BASE_PATH}/feature-flags`;
  const rest = pathname.startsWith(prefix) ? pathname.slice(prefix.length).replace(/^\/+/, '') : '';
  const seg = rest.split('/')[0]?.toLowerCase() ?? '';
  if (seg === 'simulator') return 'simulator';
  if (seg === 'history') return 'history';
  return 'flags';
}

export const AdminFeatureFlagsHubPage: React.FC = () => {
  const { t } = useLocale();
  const { pathname } = useLocation();
  const activeTab = resolveFeatureFlagsSubTab(pathname);

  const tabs: ReadonlyArray<{
    id: FeatureFlagsHubTab;
    to: string;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
  }> = [
    {
      id: 'flags',
      to: `${ADMIN_BASE_PATH}/feature-flags`,
      label: t('admin.featureFlags.tabs.flags'),
      icon: Flag,
    },
    {
      id: 'simulator',
      to: `${ADMIN_BASE_PATH}/feature-flags/simulator`,
      label: t('admin.featureFlags.tabs.simulator'),
      icon: FlaskConical,
    },
    {
      id: 'history',
      to: `${ADMIN_BASE_PATH}/feature-flags/history`,
      label: t('admin.featureFlags.tabs.history'),
      icon: History,
    },
  ];

  return (
    <div className="mx-auto max-w-[1440px] space-y-5">
      <nav
        aria-label={t('admin.nav.page.feature-flags')}
        className="flex items-center gap-5 overflow-x-auto border-b border-border pb-0 text-xs font-medium whitespace-nowrap"
      >
        {tabs.map((tab) => {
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

      {activeTab === 'flags' && <FeatureFlagsListTab />}
      {activeTab === 'simulator' && <FeatureFlagsSimulatorTab />}
      {activeTab === 'history' && <FeatureFlagsHistoryTab />}
    </div>
  );
};

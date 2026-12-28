import React from 'react';
import { History, Navigation, SlidersHorizontal } from 'lucide-react';
import { useLocale } from '@core/i18n/index';
import { cn } from '@core/lib/cn';
import { Link, useLocation } from '@core/router';
import { ADMIN_BASE_PATH } from '../../constants/admin.constants';
import { useOpenTabs } from '../../shell/useOpenTabs';
import { CustomFieldsHistoryTab } from './CustomFieldsHistoryTab';
import { CustomFieldsTab } from './CustomFieldsTab';
import { MenusTab } from './MenusTab';

export type NavigationFieldsHubTab = 'menus' | 'fields' | 'history';

function resolveSubTab(pathname: string): NavigationFieldsHubTab {
  const prefix = `${ADMIN_BASE_PATH}/navigation-fields`;
  const rest = pathname.startsWith(prefix) ? pathname.slice(prefix.length).replace(/^\/+/, '') : '';
  const seg = rest.split('/')[0]?.toLowerCase() ?? '';
  if (seg === 'fields') return 'fields';
  if (seg === 'history') return 'history';
  return 'menus';
}

export const AdminNavigationFieldsHubPage: React.FC = () => {
  const { t } = useLocale();
  const { pathname } = useLocation();
  const activeTab = resolveSubTab(pathname);

  const tabs: ReadonlyArray<{
    id: NavigationFieldsHubTab;
    to: string;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
  }> = [
    {
      id: 'menus',
      to: `${ADMIN_BASE_PATH}/navigation-fields`,
      label: t('admin.navigationFields.tabs.menus'),
      icon: Navigation,
    },
    {
      id: 'fields',
      to: `${ADMIN_BASE_PATH}/navigation-fields/fields`,
      label: t('admin.navigationFields.tabs.fields'),
      icon: SlidersHorizontal,
    },
    {
      id: 'history',
      to: `${ADMIN_BASE_PATH}/navigation-fields/history`,
      label: t('admin.navigationFields.tabs.history'),
      icon: History,
    },
  ];

  const openTabs = useOpenTabs(tabs);

  return (
    <div className="mx-auto max-w-[1440px] space-y-5">
      <nav
        aria-label={t('admin.nav.page.navigation-fields')}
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

      {activeTab === 'menus' && <MenusTab />}
      {activeTab === 'fields' && <CustomFieldsTab />}
      {activeTab === 'history' && <CustomFieldsHistoryTab />}
    </div>
  );
};

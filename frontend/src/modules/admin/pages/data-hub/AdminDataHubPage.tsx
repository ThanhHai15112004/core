import React from 'react';
import { BarChart3, Download, Search, Upload } from 'lucide-react';
import { useLocale } from '@core/i18n/index';
import { cn } from '@core/lib/cn';
import { Link, useLocation } from '@core/router';
import { ADMIN_BASE_PATH } from '../../constants/admin.constants';
import { useOpenTabs } from '../../shell/useOpenTabs';
import { ExportsTab } from './ExportsTab';
import { ImportsTab } from './ImportsTab';
import { ReportsTab } from './ReportsTab';
import { SearchIndexTab } from './SearchIndexTab';

export type DataHubTab = 'imports' | 'exports' | 'reports' | 'search';

function resolveSubTab(pathname: string): DataHubTab {
  const prefix = `${ADMIN_BASE_PATH}/data-hub`;
  const rest = pathname.startsWith(prefix) ? pathname.slice(prefix.length).replace(/^\/+/, '') : '';
  const seg = rest.split('/')[0]?.toLowerCase() ?? '';
  if (seg === 'exports') return 'exports';
  if (seg === 'reports') return 'reports';
  if (seg === 'search') return 'search';
  return 'imports';
}

export const AdminDataHubPage: React.FC = () => {
  const { t } = useLocale();
  const { pathname } = useLocation();
  const activeTab = resolveSubTab(pathname);

  const tabs: ReadonlyArray<{
    id: DataHubTab;
    to: string;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
  }> = [
    {
      id: 'imports',
      to: `${ADMIN_BASE_PATH}/data-hub`,
      label: t('admin.dataHub.tabs.imports'),
      icon: Upload,
    },
    {
      id: 'exports',
      to: `${ADMIN_BASE_PATH}/data-hub/exports`,
      label: t('admin.dataHub.tabs.exports'),
      icon: Download,
    },
    {
      id: 'reports',
      to: `${ADMIN_BASE_PATH}/data-hub/reports`,
      label: t('admin.dataHub.tabs.reports'),
      icon: BarChart3,
    },
    {
      id: 'search',
      to: `${ADMIN_BASE_PATH}/data-hub/search`,
      label: t('admin.dataHub.tabs.search'),
      icon: Search,
    },
  ];

  const openTabs = useOpenTabs(tabs);

  return (
    <div className="mx-auto max-w-[1440px] space-y-5">
      <nav
        aria-label={t('admin.nav.page.data-hub')}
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

      {activeTab === 'imports' && <ImportsTab />}
      {activeTab === 'exports' && <ExportsTab />}
      {activeTab === 'reports' && <ReportsTab />}
      {activeTab === 'search' && <SearchIndexTab />}
    </div>
  );
};

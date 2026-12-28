import React from 'react';
import { Globe, Grid3X3, KeyRound, ShieldAlert } from 'lucide-react';
import { useLocale } from '@core/i18n/index';
import { cn } from '@core/lib/cn';
import { Link, useLocation } from '@core/router';
import { ADMIN_BASE_PATH } from '../../constants/admin.constants';
import { useOpenTabs } from '../../shell/useOpenTabs';
import { DataScopesTab } from './DataScopesTab';
import { PermissionsMatrixTab } from './PermissionsMatrixTab';
import { PrivilegedAccessTab } from './PrivilegedAccessTab';
import { RolesDirectoryTab } from './RolesDirectoryTab';

export type RolesHubTab = 'directory' | 'matrix' | 'scopes' | 'privileged';

function resolveRolesSubTab(pathname: string): RolesHubTab {
  const prefix = `${ADMIN_BASE_PATH}/roles`;
  const rest = pathname.startsWith(prefix) ? pathname.slice(prefix.length).replace(/^\/+/, '') : '';
  const seg = rest.split('/')[0]?.toLowerCase() ?? '';
  if (seg === 'matrix') return 'matrix';
  if (seg === 'scopes') return 'scopes';
  if (seg === 'privileged') return 'privileged';
  return 'directory';
}

export const AdminRolesHubPage: React.FC = () => {
  const { t } = useLocale();
  const { pathname } = useLocation();
  const activeTab = resolveRolesSubTab(pathname);

  const tabs: ReadonlyArray<{
    id: RolesHubTab;
    to: string;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
  }> = [
    { id: 'directory', to: `${ADMIN_BASE_PATH}/roles`, label: t('admin.roles.tabs.directory'), icon: KeyRound },
    { id: 'matrix', to: `${ADMIN_BASE_PATH}/roles/matrix`, label: t('admin.roles.tabs.matrix'), icon: Grid3X3 },
    { id: 'scopes', to: `${ADMIN_BASE_PATH}/roles/scopes`, label: t('admin.roles.tabs.scopes'), icon: Globe },
    { id: 'privileged', to: `${ADMIN_BASE_PATH}/roles/privileged`, label: t('admin.roles.tabs.privileged'), icon: ShieldAlert },
  ];

  const openTabs = useOpenTabs(tabs);

  return (
    <div className="mx-auto max-w-[1440px] space-y-5">
      {/* Tier-2 Sub-Navigation Tabs */}
      <nav
        aria-label={t('admin.nav.page.roles')}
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

      {activeTab === 'directory' && <RolesDirectoryTab />}
      {activeTab === 'matrix' && <PermissionsMatrixTab />}
      {activeTab === 'scopes' && <DataScopesTab />}
      {activeTab === 'privileged' && <PrivilegedAccessTab />}
    </div>
  );
};

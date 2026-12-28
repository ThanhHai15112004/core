import React from 'react';
import { Building2, Users } from 'lucide-react';
import { useLocale } from '@core/i18n/index';
import { cn } from '@core/lib/cn';
import { Link, useLocation } from '@core/router';
import { ADMIN_BASE_PATH } from '../../constants/admin.constants';
import { useOpenTabs } from '../../shell/useOpenTabs';
import { OrgMembersDirectoryTab } from './OrgMembersDirectoryTab';
import { OrganizationsSplitTab } from './OrganizationsSplitTab';

export type OrganizationsHubTab = 'tree' | 'members';

function resolveOrgSubTab(pathname: string): OrganizationsHubTab {
  const prefix = `${ADMIN_BASE_PATH}/organizations`;
  const rest = pathname.startsWith(prefix) ? pathname.slice(prefix.length).replace(/^\/+/, '') : '';
  const seg = rest.split('/')[0]?.toLowerCase() ?? '';
  if (seg === 'members') return 'members';
  return 'tree';
}

export const AdminOrganizationsHubPage: React.FC = () => {
  const { t } = useLocale();
  const { pathname } = useLocation();
  const activeTab = resolveOrgSubTab(pathname);

  const tabs: ReadonlyArray<{
    id: OrganizationsHubTab;
    to: string;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
  }> = [
    {
      id: 'tree',
      to: `${ADMIN_BASE_PATH}/organizations`,
      label: t('admin.organizations.tabs.tree'),
      icon: Building2,
    },
    {
      id: 'members',
      to: `${ADMIN_BASE_PATH}/organizations/members`,
      label: t('admin.organizations.tabs.members'),
      icon: Users,
    },
  ];

  const openTabs = useOpenTabs(tabs);

  return (
    <div className="mx-auto max-w-[1440px] space-y-5">
      {/* Tier-2 Sub-Navigation Tabs */}
      <nav
        aria-label={t('admin.nav.page.organizations')}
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

      {activeTab === 'tree' && <OrganizationsSplitTab />}
      {activeTab === 'members' && <OrgMembersDirectoryTab />}
    </div>
  );
};

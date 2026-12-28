import React from 'react';
import { Bot, Globe, Server, ShieldCheck } from 'lucide-react';
import { useLocale } from '@core/i18n/index';
import { cn } from '@core/lib/cn';
import { Link, useLocation } from '@core/router';
import { ADMIN_BASE_PATH } from '../../constants/admin.constants';
import { useOpenTabs } from '../../shell/useOpenTabs';
import { AuthPolicyTab } from './AuthPolicyTab';
import { FederatedSsoTab } from './FederatedSsoTab';
import { MachineIdentitiesTab } from './MachineIdentitiesTab';
import { ScimProvisioningTab } from './ScimProvisioningTab';

export type AccessHubTab = 'policy' | 'machine' | 'sso' | 'scim';

function resolveAccessSubTab(pathname: string): AccessHubTab {
  const prefix = `${ADMIN_BASE_PATH}/access`;
  const rest = pathname.startsWith(prefix) ? pathname.slice(prefix.length).replace(/^\/+/, '') : '';
  const seg = rest.split('/')[0]?.toLowerCase() ?? '';
  if (seg === 'machine') return 'machine';
  if (seg === 'sso') return 'sso';
  if (seg === 'scim') return 'scim';
  return 'policy';
}

export const AdminAccessHubPage: React.FC = () => {
  const { t } = useLocale();
  const { pathname } = useLocation();
  const activeTab = resolveAccessSubTab(pathname);

  const tabs: ReadonlyArray<{
    id: AccessHubTab;
    to: string;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
  }> = [
    {
      id: 'policy',
      to: `${ADMIN_BASE_PATH}/access`,
      label: t('admin.access.tabs.policy'),
      icon: ShieldCheck,
    },
    {
      id: 'machine',
      to: `${ADMIN_BASE_PATH}/access/machine`,
      label: t('admin.access.tabs.machine'),
      icon: Bot,
    },
    {
      id: 'sso',
      to: `${ADMIN_BASE_PATH}/access/sso`,
      label: t('admin.access.tabs.sso'),
      icon: Globe,
    },
    {
      id: 'scim',
      to: `${ADMIN_BASE_PATH}/access/scim`,
      label: t('admin.access.tabs.scim'),
      icon: Server,
    },
  ];

  const openTabs = useOpenTabs(tabs);

  return (
    <div className="mx-auto max-w-[1440px] space-y-5">
      <nav
        aria-label={t('admin.nav.page.access')}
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

      {activeTab === 'policy' && <AuthPolicyTab />}
      {activeTab === 'machine' && <MachineIdentitiesTab />}
      {activeTab === 'sso' && <FederatedSsoTab />}
      {activeTab === 'scim' && <ScimProvisioningTab />}
    </div>
  );
};

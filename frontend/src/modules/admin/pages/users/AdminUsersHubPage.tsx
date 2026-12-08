import React from 'react';
import { History, KeyRound, ShieldCheck, Users } from 'lucide-react';
import { useLocale } from '@core/i18n/index';
import { cn } from '@core/lib/cn';
import { Link, useLocation } from '@core/router';
import { ADMIN_BASE_PATH } from '../../constants/admin.constants';
import { CredentialsPolicyTab } from './CredentialsPolicyTab';
import { MfaSecurityTab } from './MfaSecurityTab';
import { SessionsActivityTab } from './SessionsActivityTab';
import { UsersDirectoryTab } from './UsersDirectoryTab';

export type UsersHubTab = 'directory' | 'credentials' | 'mfa' | 'sessions';

function resolveUsersSubTab(pathname: string): UsersHubTab {
  const prefix = `${ADMIN_BASE_PATH}/users`;
  const rest = pathname.startsWith(prefix) ? pathname.slice(prefix.length).replace(/^\/+/, '') : '';
  const seg = rest.split('/')[0]?.toLowerCase() ?? '';
  if (seg === 'credentials') return 'credentials';
  if (seg === 'mfa') return 'mfa';
  if (seg === 'sessions') return 'sessions';
  return 'directory';
}

export const AdminUsersHubPage: React.FC = () => {
  const { t } = useLocale();
  const { pathname } = useLocation();
  const activeTab = resolveUsersSubTab(pathname);

  const tabs: ReadonlyArray<{ id: UsersHubTab; to: string; label: string; icon: React.ComponentType<{ className?: string }> }> = [
    { id: 'directory', to: `${ADMIN_BASE_PATH}/users`, label: t('admin.users.tabs.directory'), icon: Users },
    { id: 'credentials', to: `${ADMIN_BASE_PATH}/users/credentials`, label: t('admin.users.tabs.credentials'), icon: KeyRound },
    { id: 'mfa', to: `${ADMIN_BASE_PATH}/users/mfa`, label: t('admin.users.tabs.mfa'), icon: ShieldCheck },
    { id: 'sessions', to: `${ADMIN_BASE_PATH}/users/sessions`, label: t('admin.users.tabs.sessions'), icon: History },
  ];

  return (
    <div className="mx-auto max-w-[1440px] space-y-5">
      {/* Tier-2 Sub-Navigation Tabs */}
      <nav
        aria-label={t('admin.nav.page.users')}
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

      {activeTab === 'directory' && <UsersDirectoryTab />}
      {activeTab === 'credentials' && <CredentialsPolicyTab />}
      {activeTab === 'mfa' && <MfaSecurityTab />}
      {activeTab === 'sessions' && <SessionsActivityTab />}
    </div>
  );
};

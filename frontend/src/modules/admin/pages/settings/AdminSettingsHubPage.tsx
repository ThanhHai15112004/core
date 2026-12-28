import React from 'react';
import { Blocks, History, SlidersHorizontal } from 'lucide-react';
import { useLocale } from '@core/i18n/index';
import { cn } from '@core/lib/cn';
import { Link, useLocation } from '@core/router';
import { ADMIN_BASE_PATH, ADMIN_MODULES_PATH } from '../../constants/admin.constants';
import { useAdminAuth } from '../../context/admin-auth-context';
import { ModuleSwitchesTab } from './ModuleSwitchesTab';
import { SettingsEditorTab } from './SettingsEditorTab';
import { SettingsHistoryTab } from './SettingsHistoryTab';

export type SettingsHubTab = 'editor' | 'history' | 'modules';

function resolveSettingsSubTab(pathname: string): SettingsHubTab {
  const prefix = `${ADMIN_BASE_PATH}/settings`;
  const rest = pathname.startsWith(prefix) ? pathname.slice(prefix.length).replace(/^\/+/, '') : '';
  const seg = rest.split('/')[0]?.toLowerCase() ?? '';
  if (seg === 'history') return 'history';
  if (seg === 'modules') return 'modules';
  return 'editor';
}

export const AdminSettingsHubPage: React.FC = () => {
  const { t } = useLocale();
  const { pathname } = useLocation();
  const { isSuperAdmin, hasPermission } = useAdminAuth();
  const canSwitchModules = isSuperAdmin || hasPermission('settings.manage');
  const requestedTab = resolveSettingsSubTab(pathname);
  const activeTab = requestedTab === 'modules' && !canSwitchModules ? 'editor' : requestedTab;

  const tabs: ReadonlyArray<{
    id: SettingsHubTab;
    to: string;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
  }> = [
    {
      id: 'editor',
      to: `${ADMIN_BASE_PATH}/settings`,
      label: t('admin.settings.tabs.editor'),
      icon: SlidersHorizontal,
    },
    {
      id: 'history',
      to: `${ADMIN_BASE_PATH}/settings/history`,
      label: t('admin.settings.tabs.history'),
      icon: History,
    },
    ...(canSwitchModules
      ? [
          {
            id: 'modules' as const,
            to: ADMIN_MODULES_PATH,
            label: t('admin.settings.tabs.modules'),
            icon: Blocks,
          },
        ]
      : []),
  ];

  return (
    <div className="mx-auto max-w-[1440px] space-y-5">
      <nav
        aria-label={t('admin.nav.page.settings')}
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

      {activeTab === 'editor' && <SettingsEditorTab />}
      {activeTab === 'history' && <SettingsHistoryTab />}
      {activeTab === 'modules' && <ModuleSwitchesTab />}
    </div>
  );
};

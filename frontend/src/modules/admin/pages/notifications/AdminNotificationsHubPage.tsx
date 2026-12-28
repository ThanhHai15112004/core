import React from 'react';
import { Activity, Ban, Send, SlidersHorizontal } from 'lucide-react';
import { useLocale } from '@core/i18n/index';
import { cn } from '@core/lib/cn';
import { Link, useLocation } from '@core/router';
import { ADMIN_BASE_PATH } from '../../constants/admin.constants';
import { useOpenTabs } from '../../shell/useOpenTabs';
import { DeliveriesTab } from './DeliveriesTab';
import { DispatchesTab } from './DispatchesTab';
import { NotificationConfigTab } from './NotificationConfigTab';
import { SuppressionsTab } from './SuppressionsTab';

export type NotificationsHubTab = 'dispatches' | 'deliveries' | 'suppressions' | 'config';

function resolveSubTab(pathname: string): NotificationsHubTab {
  const prefix = `${ADMIN_BASE_PATH}/notifications`;
  const rest = pathname.startsWith(prefix) ? pathname.slice(prefix.length).replace(/^\/+/, '') : '';
  const seg = rest.split('/')[0]?.toLowerCase() ?? '';
  if (seg === 'deliveries') return 'deliveries';
  if (seg === 'suppressions') return 'suppressions';
  if (seg === 'config') return 'config';
  return 'dispatches';
}

export const AdminNotificationsHubPage: React.FC = () => {
  const { t } = useLocale();
  const { pathname } = useLocation();
  const activeTab = resolveSubTab(pathname);

  const tabs: ReadonlyArray<{
    id: NotificationsHubTab;
    to: string;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
  }> = [
    {
      id: 'dispatches',
      to: `${ADMIN_BASE_PATH}/notifications`,
      label: t('admin.notifications.tabs.dispatches'),
      icon: Send,
    },
    {
      id: 'deliveries',
      to: `${ADMIN_BASE_PATH}/notifications/deliveries`,
      label: t('admin.notifications.tabs.deliveries'),
      icon: Activity,
    },
    {
      id: 'suppressions',
      to: `${ADMIN_BASE_PATH}/notifications/suppressions`,
      label: t('admin.notifications.tabs.suppressions'),
      icon: Ban,
    },
    {
      id: 'config',
      to: `${ADMIN_BASE_PATH}/notifications/config`,
      label: t('admin.notifications.tabs.config'),
      icon: SlidersHorizontal,
    },
  ];

  const openTabs = useOpenTabs(tabs);

  return (
    <div className="mx-auto max-w-[1440px] space-y-5">
      <nav
        aria-label={t('admin.nav.page.notifications')}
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

      {activeTab === 'dispatches' && <DispatchesTab />}
      {activeTab === 'deliveries' && <DeliveriesTab />}
      {activeTab === 'suppressions' && <SuppressionsTab />}
      {activeTab === 'config' && <NotificationConfigTab />}
    </div>
  );
};

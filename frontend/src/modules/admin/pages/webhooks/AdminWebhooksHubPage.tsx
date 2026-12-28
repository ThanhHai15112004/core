import React from 'react';
import { Activity, ArrowDownToLine, Inbox, Webhook } from 'lucide-react';
import { useLocale } from '@core/i18n/index';
import { cn } from '@core/lib/cn';
import { Link, useLocation } from '@core/router';
import { ADMIN_BASE_PATH } from '../../constants/admin.constants';
import { useOpenTabs } from '../../shell/useOpenTabs';
import { InboundEventsTab } from './InboundEventsTab';
import { InboundProvidersTab } from './InboundProvidersTab';
import { OutboundDeliveriesTab } from './OutboundDeliveriesTab';
import { OutboundEndpointsTab } from './OutboundEndpointsTab';

export type WebhooksHubTab = 'endpoints' | 'deliveries' | 'inbound-providers' | 'inbound-events';

function resolveSubTab(pathname: string): WebhooksHubTab {
  const prefix = `${ADMIN_BASE_PATH}/webhooks`;
  const rest = pathname.startsWith(prefix) ? pathname.slice(prefix.length).replace(/^\/+/, '') : '';
  const seg = rest.split('/')[0]?.toLowerCase() ?? '';
  if (seg === 'deliveries') return 'deliveries';
  if (seg === 'inbound-providers') return 'inbound-providers';
  if (seg === 'inbound-events') return 'inbound-events';
  return 'endpoints';
}

export const AdminWebhooksHubPage: React.FC = () => {
  const { t } = useLocale();
  const { pathname } = useLocation();
  const activeTab = resolveSubTab(pathname);

  const tabs: ReadonlyArray<{
    id: WebhooksHubTab;
    to: string;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
  }> = [
    {
      id: 'endpoints',
      to: `${ADMIN_BASE_PATH}/webhooks`,
      label: t('admin.webhooks.tabs.endpoints'),
      icon: Webhook,
    },
    {
      id: 'deliveries',
      to: `${ADMIN_BASE_PATH}/webhooks/deliveries`,
      label: t('admin.webhooks.tabs.deliveries'),
      icon: Activity,
    },
    {
      id: 'inbound-providers',
      to: `${ADMIN_BASE_PATH}/webhooks/inbound-providers`,
      label: t('admin.webhooks.tabs.inboundProviders'),
      icon: ArrowDownToLine,
    },
    {
      id: 'inbound-events',
      to: `${ADMIN_BASE_PATH}/webhooks/inbound-events`,
      label: t('admin.webhooks.tabs.inboundEvents'),
      icon: Inbox,
    },
  ];

  const openTabs = useOpenTabs(tabs);

  return (
    <div className="mx-auto max-w-[1440px] space-y-5">
      <nav
        aria-label={t('admin.nav.page.webhooks')}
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

      {activeTab === 'endpoints' && <OutboundEndpointsTab />}
      {activeTab === 'deliveries' && <OutboundDeliveriesTab />}
      {activeTab === 'inbound-providers' && <InboundProvidersTab />}
      {activeTab === 'inbound-events' && <InboundEventsTab />}
    </div>
  );
};

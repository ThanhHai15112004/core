import React from 'react';
import { GitBranch, Layers, UserCheck } from 'lucide-react';
import { useLocale } from '@core/i18n/index';
import { cn } from '@core/lib/cn';
import { Link, useLocation } from '@core/router';
import { ADMIN_BASE_PATH } from '../../constants/admin.constants';
import { useOpenTabs } from '../../shell/useOpenTabs';
import { ApprovalDelegationsTab } from './ApprovalDelegationsTab';
import { WorkflowDefinitionsTab } from './WorkflowDefinitionsTab';
import { WorkflowInstancesTab } from './WorkflowInstancesTab';

export type WorkflowsHubTab = 'instances' | 'definitions' | 'delegations';

function resolveSubTab(pathname: string): WorkflowsHubTab {
  const prefix = `${ADMIN_BASE_PATH}/workflows`;
  const rest = pathname.startsWith(prefix) ? pathname.slice(prefix.length).replace(/^\/+/, '') : '';
  const seg = rest.split('/')[0]?.toLowerCase() ?? '';
  if (seg === 'definitions') return 'definitions';
  if (seg === 'delegations') return 'delegations';
  return 'instances';
}

export const AdminWorkflowsHubPage: React.FC = () => {
  const { t } = useLocale();
  const { pathname } = useLocation();
  const activeTab = resolveSubTab(pathname);

  const tabs: ReadonlyArray<{
    id: WorkflowsHubTab;
    to: string;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
  }> = [
    {
      id: 'instances',
      to: `${ADMIN_BASE_PATH}/workflows`,
      label: t('admin.workflows.tabs.instances'),
      icon: GitBranch,
    },
    {
      id: 'definitions',
      to: `${ADMIN_BASE_PATH}/workflows/definitions`,
      label: t('admin.workflows.tabs.definitions'),
      icon: Layers,
    },
    {
      id: 'delegations',
      to: `${ADMIN_BASE_PATH}/workflows/delegations`,
      label: t('admin.workflows.tabs.delegations'),
      icon: UserCheck,
    },
  ];

  const openTabs = useOpenTabs(tabs);

  return (
    <div className="mx-auto max-w-[1440px] space-y-5">
      <nav
        aria-label={t('admin.nav.page.workflows')}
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

      {activeTab === 'instances' && <WorkflowInstancesTab />}
      {activeTab === 'definitions' && <WorkflowDefinitionsTab />}
      {activeTab === 'delegations' && <ApprovalDelegationsTab />}
    </div>
  );
};

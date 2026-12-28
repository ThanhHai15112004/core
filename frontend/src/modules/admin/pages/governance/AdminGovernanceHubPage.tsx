import React from 'react';
import { FileCheck2, Lock, ScrollText, UserCheck } from 'lucide-react';
import { useLocale } from '@core/i18n/index';
import { cn } from '@core/lib/cn';
import { Link, useLocation } from '@core/router';
import { ADMIN_BASE_PATH } from '../../constants/admin.constants';
import { useOpenTabs } from '../../shell/useOpenTabs';
import { AuditSecurityTab } from './AuditSecurityTab';
import { ComplianceTab } from './ComplianceTab';
import { DataPrivacyTab } from './DataPrivacyTab';
import { DsarTab } from './DsarTab';

export type GovernanceHubTab = 'audit' | 'privacy' | 'dsar' | 'compliance';

function resolveSubTab(pathname: string): GovernanceHubTab {
  const prefix = `${ADMIN_BASE_PATH}/governance`;
  const rest = pathname.startsWith(prefix) ? pathname.slice(prefix.length).replace(/^\/+/, '') : '';
  const seg = rest.split('/')[0]?.toLowerCase() ?? '';
  if (seg === 'privacy') return 'privacy';
  if (seg === 'dsar') return 'dsar';
  if (seg === 'compliance') return 'compliance';
  return 'audit';
}

export const AdminGovernanceHubPage: React.FC = () => {
  const { t } = useLocale();
  const { pathname } = useLocation();
  const activeTab = resolveSubTab(pathname);

  const tabs: ReadonlyArray<{
    id: GovernanceHubTab;
    to: string;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
  }> = [
    {
      id: 'audit',
      to: `${ADMIN_BASE_PATH}/governance`,
      label: t('admin.governance.tabs.audit'),
      icon: ScrollText,
    },
    {
      id: 'privacy',
      to: `${ADMIN_BASE_PATH}/governance/privacy`,
      label: t('admin.governance.tabs.privacy'),
      icon: Lock,
    },
    {
      id: 'dsar',
      to: `${ADMIN_BASE_PATH}/governance/dsar`,
      label: t('admin.governance.tabs.dsar'),
      icon: UserCheck,
    },
    {
      id: 'compliance',
      to: `${ADMIN_BASE_PATH}/governance/compliance`,
      label: t('admin.governance.tabs.compliance'),
      icon: FileCheck2,
    },
  ];

  const openTabs = useOpenTabs(tabs);

  return (
    <div data-testid="admin-governance-hub-page" className="mx-auto max-w-[1440px] space-y-5">
      <nav
        aria-label={t('admin.nav.page.governance')}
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

      {activeTab === 'audit' && <AuditSecurityTab />}
      {activeTab === 'privacy' && <DataPrivacyTab />}
      {activeTab === 'dsar' && <DsarTab />}
      {activeTab === 'compliance' && <ComplianceTab />}
    </div>
  );
};

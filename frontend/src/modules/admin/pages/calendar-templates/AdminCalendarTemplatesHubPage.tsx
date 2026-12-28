import React from 'react';
import { CalendarDays, FileText, MessageSquareText } from 'lucide-react';
import { useLocale } from '@core/i18n/index';
import { cn } from '@core/lib/cn';
import { Link, useLocation } from '@core/router';
import { ADMIN_BASE_PATH } from '../../constants/admin.constants';
import { useOpenTabs } from '../../shell/useOpenTabs';
import { CalendarEventsTab } from './CalendarEventsTab';
import { CommentsTimelineTab } from './CommentsTimelineTab';
import { TemplatesTab } from './TemplatesTab';

export type CalendarTemplatesHubTab = 'calendar' | 'templates' | 'comments';

function resolveSubTab(pathname: string): CalendarTemplatesHubTab {
  const prefix = `${ADMIN_BASE_PATH}/calendar-templates`;
  const rest = pathname.startsWith(prefix) ? pathname.slice(prefix.length).replace(/^\/+/, '') : '';
  const seg = rest.split('/')[0]?.toLowerCase() ?? '';
  if (seg === 'templates') return 'templates';
  if (seg === 'comments') return 'comments';
  return 'calendar';
}

export const AdminCalendarTemplatesHubPage: React.FC = () => {
  const { t } = useLocale();
  const { pathname } = useLocation();
  const activeTab = resolveSubTab(pathname);

  const tabs: ReadonlyArray<{
    id: CalendarTemplatesHubTab;
    to: string;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
  }> = [
    {
      id: 'calendar',
      to: `${ADMIN_BASE_PATH}/calendar-templates`,
      label: t('admin.calendarTemplates.tabs.calendar'),
      icon: CalendarDays,
    },
    {
      id: 'templates',
      to: `${ADMIN_BASE_PATH}/calendar-templates/templates`,
      label: t('admin.calendarTemplates.tabs.templates'),
      icon: FileText,
    },
    {
      id: 'comments',
      to: `${ADMIN_BASE_PATH}/calendar-templates/comments`,
      label: t('admin.calendarTemplates.tabs.comments'),
      icon: MessageSquareText,
    },
  ];

  const openTabs = useOpenTabs(tabs);

  return (
    <div className="mx-auto max-w-[1440px] space-y-5">
      <nav
        aria-label={t('admin.nav.page.calendar-templates')}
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

      {activeTab === 'calendar' && <CalendarEventsTab />}
      {activeTab === 'templates' && <TemplatesTab />}
      {activeTab === 'comments' && <CommentsTimelineTab />}
    </div>
  );
};

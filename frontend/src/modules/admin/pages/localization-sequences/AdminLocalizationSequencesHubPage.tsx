import React from 'react';
import { Clock, Globe, Hash, Languages } from 'lucide-react';
import { useLocale } from '@core/i18n/index';
import { cn } from '@core/lib/cn';
import { Link, useLocation } from '@core/router';
import { ADMIN_BASE_PATH } from '../../constants/admin.constants';
import { useOpenTabs } from '../../shell/useOpenTabs';
import { LocalesTab } from './LocalesTab';
import { SequencesTab } from './SequencesTab';
import { TimezonesTab } from './TimezonesTab';
import { TranslationsTab } from './TranslationsTab';

export type LocalizationSequencesHubTab =
  | 'locales'
  | 'timezones'
  | 'translations'
  | 'sequences';

function resolveSubTab(pathname: string): LocalizationSequencesHubTab {
  const prefix = `${ADMIN_BASE_PATH}/localization-sequences`;
  const rest = pathname.startsWith(prefix) ? pathname.slice(prefix.length).replace(/^\/+/, '') : '';
  const seg = rest.split('/')[0]?.toLowerCase() ?? '';
  if (seg === 'timezones') return 'timezones';
  if (seg === 'translations') return 'translations';
  if (seg === 'sequences') return 'sequences';
  return 'locales';
}

export const AdminLocalizationSequencesHubPage: React.FC = () => {
  const { t } = useLocale();
  const { pathname } = useLocation();
  const activeTab = resolveSubTab(pathname);

  const tabs: ReadonlyArray<{
    id: LocalizationSequencesHubTab;
    to: string;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
  }> = [
    {
      id: 'locales',
      to: `${ADMIN_BASE_PATH}/localization-sequences`,
      label: t('admin.localizationSequences.tabs.locales'),
      icon: Globe,
    },
    {
      id: 'timezones',
      to: `${ADMIN_BASE_PATH}/localization-sequences/timezones`,
      label: t('admin.localizationSequences.tabs.timezones'),
      icon: Clock,
    },
    {
      id: 'translations',
      to: `${ADMIN_BASE_PATH}/localization-sequences/translations`,
      label: t('admin.localizationSequences.tabs.translations'),
      icon: Languages,
    },
    {
      id: 'sequences',
      to: `${ADMIN_BASE_PATH}/localization-sequences/sequences`,
      label: t('admin.localizationSequences.tabs.sequences'),
      icon: Hash,
    },
  ];

  const openTabs = useOpenTabs(tabs);

  return (
    <div className="mx-auto max-w-[1440px] space-y-5">
      <nav
        aria-label={t('admin.nav.page.localization-sequences')}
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

      {activeTab === 'locales' && <LocalesTab />}
      {activeTab === 'timezones' && <TimezonesTab />}
      {activeTab === 'translations' && <TranslationsTab />}
      {activeTab === 'sequences' && <SequencesTab />}
    </div>
  );
};

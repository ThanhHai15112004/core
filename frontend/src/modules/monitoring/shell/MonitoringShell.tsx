import React, { useMemo } from 'react';
import { Activity, Languages, LogOut, Moon, RefreshCw, ShieldAlert } from 'lucide-react';
import { useLocale } from '@core/i18n/index';
import { useTheme, type Tone } from '@core/theme';
import { useLive, useTimeRange } from '@core/data';
import { Badge, Button, Hint } from '@core/ui/primitives';
import { StatusDot } from '@core/ui/blocks';
import {
  AppShell,
  CommandPalette,
  LocaleToggle,
  RefreshControl,
  Sidebar,
  ThemeToggle,
  TimeRangePicker,
  TopBar,
  type CommandSection,
  type NavGroup,
} from '@core/ui/layout';
import { MONITORING_GROUPS, MONITORING_PAGES, getMonitoringPageDef } from '../constants/navigation';
import { useMonitoringAuth } from '../context/monitoring-auth-context';
import { useMonitoring } from '../context/monitoring-context';
import { SidebarVitals } from './SidebarVitals';

const ENV_TONE: Record<'production' | 'staging' | 'development', Tone> = {
  production: 'crit',
  staging: 'warn',
  development: 'info',
};

export const MonitoringShell: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { t, toggleLocale } = useLocale();
  const { toggleTheme } = useTheme();
  const { refreshNow } = useLive();
  const { user, logout } = useMonitoringAuth();
  const { activePage, navigate, overview, badges, openDeclareIncident } = useMonitoring();

  const pageDef = getMonitoringPageDef(activePage);
  const effectiveRange = useTimeRange(pageDef.ranges);
  const PageIcon = pageDef.icon;

  const navGroups: NavGroup[] = useMemo(
    () =>
      MONITORING_GROUPS.map((g) => ({
        id: g.id,
        label: t(`mon.nav.group.${g.id}`),
        collapsible: true,
        defaultCollapsed: g.defaultCollapsed,
        items: MONITORING_PAGES.filter((p) => p.group === g.id).map((p) => {
          const badge = badges[p.id];
          return {
            id: p.id,
            label: t(`mon.nav.page.${p.id}`),
            icon: p.icon,
            keywords: p.keywords,
            tone: badge?.tone,
            badgeText: badge?.text,
            badgeTone: badge?.tone,
            countLabel: badge?.tooltip,
          };
        }),
      })),
    [t, badges],
  );

  const commands: CommandSection[] = useMemo(
    () => [
      {
        id: 'pages',
        heading: t('ui.command.pages'),
        items: MONITORING_PAGES.map((p) => ({
          id: p.id,
          label: t(`mon.nav.page.${p.id}`),
          icon: p.icon,
          keywords: [p.id, ...p.keywords],
          hint: t(`mon.nav.group.${p.group}`),
          onSelect: () => navigate(p.id),
        })),
      },
      {
        id: 'actions',
        heading: t('ui.command.actions'),
        items: [
          { id: 'declare', label: t('mon.topbar.declareIncident'), icon: ShieldAlert, onSelect: openDeclareIncident },
          { id: 'refresh', label: t('ui.action.refresh'), icon: RefreshCw, onSelect: refreshNow },
          { id: 'theme', label: t('ui.theme.toggle'), icon: Moon, onSelect: toggleTheme },
          { id: 'locale', label: t('ui.locale.toggle'), icon: Languages, onSelect: toggleLocale },
          { id: 'logout', label: t('mon.auth.logout'), icon: LogOut, onSelect: () => void logout() },
        ],
      },
    ],
    [t, navigate, openDeclareIncident, refreshNow, toggleTheme, toggleLocale, logout],
  );

  const env = overview?.environment;
  const projectName = overview?.systemInfo?.projectName;

  const topbar = (
    <TopBar
      left={
        <div className="flex min-w-0 items-center gap-2.5">
          <span className="flex size-7 shrink-0 items-center justify-center rounded-md bg-panel-2 text-primary-hover">
            <PageIcon className="size-4" />
          </span>
          <div className="flex min-w-0 items-center gap-2">
            <h1 className="truncate text-base font-semibold text-fg">
              {t(`mon.nav.page.${activePage}`)}
            </h1>
            {activePage !== 'overview' && (
              <span className="hidden truncate text-xs text-faint xl:inline">
                {t(`mon.nav.group.${pageDef.group}`)}
              </span>
            )}
          </div>
          {env && (
            <Badge tone={ENV_TONE[env]} variant="soft" size="xs" className="hidden shrink-0 font-mono sm:inline-flex">
              <StatusDot tone={ENV_TONE[env]} size="xs" />
              {projectName ? `${projectName} · ${t(`mon.env.${env}`)}` : t(`mon.env.${env}`)}
            </Badge>
          )}
        </div>
      }
      center={<CommandPalette sections={commands} />}
      right={
        <>
          <div className="lg:hidden">
            <CommandPalette sections={commands} />
          </div>
          {pageDef.ranges && (
            <TimeRangePicker variant="segmented" options={pageDef.ranges} value={effectiveRange} />
          )}
          <RefreshControl />
          <span className="hidden h-5 w-px bg-border sm:block" aria-hidden="true" />
          <Hint content={t('mon.topbar.declareIncident')}>
            <Button variant="danger-outline" size="sm" onClick={openDeclareIncident}>
              <ShieldAlert />
              <span className="hidden xl:inline">{t('mon.topbar.declareIncident')}</span>
            </Button>
          </Hint>
        </>
      }
    />
  );

  return (
    <AppShell
      topbar={topbar}
      sidebar={({ rail, onNavigate }) => (
        <Sidebar
          brand={{ icon: Activity, title: t('mon.brand.title'), subtitle: t('mon.brand.subtitle') }}
          groups={navGroups}
          activeId={activePage}
          onSelect={(id) => navigate(id)}
          rail={rail}
          onNavigate={onNavigate}
          searchable
          searchPlaceholder={t('mon.nav.filterPlaceholder')}
          footer={(isRail) => (
            <>
              {!isRail && <SidebarVitals />}
              <div className={isRail ? 'mb-1 flex flex-col items-center gap-1' : 'flex items-center justify-between gap-1'}>
                {!isRail && user && (
                  <span className="min-w-0 flex-1 truncate px-1.5 font-mono text-xs text-muted" title={user.email}>
                    {user.username || user.email}
                  </span>
                )}
                <div className="flex shrink-0 items-center gap-0.5">
                  {!isRail && (
                    <>
                      <LocaleToggle />
                      <ThemeToggle />
                    </>
                  )}
                  <Hint content={t('mon.auth.logout')} side={isRail ? 'right' : 'top'}>
                    <button
                      type="button"
                      onClick={() => void logout()}
                      className="flex size-7 items-center justify-center rounded-md text-muted transition-colors hover:bg-panel-2 hover:text-crit-fg"
                      aria-label={t('mon.auth.logout')}
                    >
                      <LogOut className="size-3.5 shrink-0" />
                    </button>
                  </Hint>
                </div>
              </div>
            </>
          )}
        />
      )}
    >
      {children}
    </AppShell>
  );
};

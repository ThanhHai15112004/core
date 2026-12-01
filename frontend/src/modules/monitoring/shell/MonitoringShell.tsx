import React, { useMemo } from 'react';
import { Activity, ArrowLeft, Home, Languages, Moon, RefreshCw, ShieldAlert } from 'lucide-react';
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
import { navigateTo } from '@core/router';
import { ROUTES } from '../../../routes/index';
import { MONITORING_GROUPS, MONITORING_PAGES, getMonitoringPageDef } from '../constants/navigation';
import { useMonitoring } from '../context/monitoring-context';
import { SidebarVitals } from './SidebarVitals';

const ENV_TONE: Record<'production' | 'staging' | 'development', Tone> = {
  production: 'crit',
  staging: 'warn',
  development: 'info',
};

const goHome = () => navigateTo(ROUTES.HOME);

export const MonitoringShell: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { t, toggleLocale } = useLocale();
  const { toggleTheme } = useTheme();
  const { refreshNow } = useLive();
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
          { id: 'home', label: t('mon.nav.backToHome'), icon: Home, onSelect: goHome },
        ],
      },
    ],
    [t, navigate, openDeclareIncident, refreshNow, toggleTheme, toggleLocale],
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
                <Hint content={t('mon.nav.backToHome')} side={isRail ? 'right' : 'top'}>
                  <button
                    type="button"
                    onClick={goHome}
                    className={
                      isRail
                        ? 'flex size-8 items-center justify-center rounded-md text-muted transition-colors hover:bg-panel-2 hover:text-fg'
                        : 'flex h-8 min-w-0 flex-1 items-center gap-2 rounded-md px-2 text-xs text-muted transition-colors hover:bg-panel-2 hover:text-fg'
                    }
                    aria-label={t('mon.nav.backToHome')}
                  >
                    <ArrowLeft className="size-3.5 shrink-0" />
                    {!isRail && <span className="truncate">{t('mon.nav.backToHome')}</span>}
                  </button>
                </Hint>
                {!isRail && (
                  <div className="flex shrink-0 items-center gap-0.5">
                    <LocaleToggle />
                    <ThemeToggle />
                  </div>
                )}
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

import React, { useEffect, useMemo, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { Activity, Bell, Languages, LogOut, Moon, RefreshCw, Settings, ShieldAlert } from 'lucide-react';
import { toast } from 'sonner';
import { useLocale } from '@core/i18n/index';
import { formatDuration } from '@core/lib/format';
import { useTheme } from '@core/theme';
import { useAppMutation, useLive, useTimeRange } from '@core/data';
import { Badge, Button, Hint, Popover, PopoverContent, PopoverTrigger, Switch } from '@core/ui/primitives';
import { StatusDot } from '@core/ui/blocks';
import {
  AppShell,
  CommandPalette,
  RefreshControl,
  Sidebar,
  ThemeToggle,
  TimeRangePicker,
  TopBar,
  type CommandSection,
  type NavGroup,
} from '@core/ui/layout';
import {
  MONITORING_GROUPS,
  MONITORING_PAGES,
  getMonitoringPageDef,
  getMonitoringPagePath,
} from '../constants/navigation';
import {
  cancelMonitoringPagePrefetch,
  scheduleMonitoringPagePrefetch,
} from '../constants/page-prefetch';
import { useMonitoringAuth } from '../context/monitoring-auth-context';
import { useMonitoring } from '../context/monitoring-context';
import { monitoringApi } from '../services/monitoring.api';
import { SidebarVitals } from './SidebarVitals';

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'SA';
  if (parts.length === 1) return parts[0]!.slice(0, 2).toUpperCase();
  return `${parts[0]![0] ?? ''}${parts[parts.length - 1]![0] ?? ''}`.toUpperCase();
}

export const MonitoringShell: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { t, toggleLocale } = useLocale();
  const { toggleTheme } = useTheme();
  const queryClient = useQueryClient();
  const { range, refreshNow } = useLive();
  const { user, logout } = useMonitoringAuth();
  const {
    activePage,
    navigate,
    includeInternal,
    setIncludeInternal,
    overview,
    badges,
    openDeclareIncident,
  } = useMonitoring();
  const [settingsOpen, setSettingsOpen] = useState(false);

  useEffect(() => {
    document.title = `${t(`mon.nav.page.${activePage}`)} · ${t('mon.brand.title')}`;
  }, [activePage, t]);

  useEffect(() => () => cancelMonitoringPagePrefetch(), []);

  const { mutate: runProbe, isPending: isProbing } = useAppMutation({
    mutationFn: monitoringApi.pingHealth,
    success: false,
    onSuccess: ({ result, latencyMs }) => {
      if (result.status === 'down') {
        toast.error(t('mon.overview.diagnosticFail'));
      } else {
        toast.success(t('mon.overview.diagnosticOk', { ms: formatDuration(latencyMs) }));
      }
    },
    error: t('mon.overview.diagnosticFail'),
  });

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
            to: getMonitoringPagePath(p.id),
            onPrefetch: () =>
              scheduleMonitoringPagePrefetch(queryClient, p.id, { range, includeInternal }),
            onPrefetchCancel: cancelMonitoringPagePrefetch,
            keywords: p.keywords,
            tone: badge?.tone,
            badgeText: badge?.text,
            badgeTone: badge?.tone,
            countLabel: badge?.tooltip,
          };
        }),
      })),
    [t, badges, queryClient, range, includeInternal],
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
          { id: 'health-check', label: t('mon.overview.runDiagnostic'), icon: Activity, onSelect: () => runProbe() },
          { id: 'refresh', label: t('ui.action.refresh'), icon: RefreshCw, onSelect: refreshNow },
          { id: 'theme', label: t('ui.theme.toggle'), icon: Moon, onSelect: toggleTheme },
          { id: 'locale', label: t('ui.locale.toggle'), icon: Languages, onSelect: toggleLocale },
          { id: 'logout', label: t('mon.auth.logout'), icon: LogOut, onSelect: () => void logout() },
        ],
      },
    ],
    [t, navigate, openDeclareIncident, runProbe, refreshNow, toggleTheme, toggleLocale, logout],
  );

  const incidentCount = overview?.incidents.length ?? 0;
  const operatorName = user?.fullName || user?.username || user?.email || '';

  const topbar = (
    <TopBar
      left={
        <div className="flex min-w-0 flex-1 items-center gap-3">
          <div className="hidden lg:block">
            <CommandPalette sections={commands} />
          </div>
          {activePage !== 'overview' && (
            <div className="flex min-w-0 items-center gap-2">
              <span className="flex size-7 shrink-0 items-center justify-center rounded-lg bg-primary-subtle text-primary-hover">
                <PageIcon className="size-4" />
              </span>
              <h1 className="truncate text-sm font-semibold text-fg">
                {t(`mon.nav.page.${activePage}`)}
              </h1>
              {badges[activePage]?.text && (
                <Badge tone={badges[activePage]!.tone} size="xs" className="hidden shrink-0 sm:inline-flex">
                  <StatusDot tone={badges[activePage]!.tone} size="xs" />
                  <span>{badges[activePage]!.text}</span>
                </Badge>
              )}
            </div>
          )}
        </div>
      }
      right={
        <>
          <div className="lg:hidden">
            <CommandPalette sections={commands} />
          </div>
          {pageDef.ranges && (
            <TimeRangePicker variant="dropdown" options={pageDef.ranges} value={effectiveRange} />
          )}
          <RefreshControl />
          <ThemeToggle />
          <Hint content={t('mon.topbar.alertsAria')}>
            <Button
              variant="ghost"
              size="icon-sm"
              className="relative"
              onClick={() => navigate('incidents')}
              aria-label={t('mon.topbar.alertsAria')}
            >
              <Bell />
              {incidentCount > 0 && (
                <span className="absolute -right-0.5 -top-0.5 flex min-w-4 items-center justify-center rounded-full bg-crit px-1 font-mono text-2xs font-semibold leading-4 text-primary-fg tabular-nums">
                  {incidentCount}
                </span>
              )}
            </Button>
          </Hint>

          <Popover open={settingsOpen} onOpenChange={setSettingsOpen}>
            <Hint content={t('mon.settings.aria')}>
              <PopoverTrigger asChild>
                <Button variant="ghost" size="icon-sm" aria-label={t('mon.settings.aria')}>
                  <Settings />
                </Button>
              </PopoverTrigger>
            </Hint>
            <PopoverContent align="end" className="w-60 rounded-xl border-border bg-panel p-1.5 shadow-lg">
              <div className="flex flex-col gap-0.5">
                <label
                  htmlFor="mon-include-internal-switch"
                  className="flex h-9 cursor-pointer items-center justify-between gap-2 rounded-lg px-2.5 text-xs font-medium text-fg transition-colors hover:bg-panel-2"
                >
                  <span className="truncate">{t('mon.overview.includeInternal')}</span>
                  <Switch
                    id="mon-include-internal-switch"
                    checked={includeInternal}
                    onCheckedChange={setIncludeInternal}
                  />
                </label>

                <button
                  type="button"
                  onClick={toggleLocale}
                  className="flex h-9 w-full items-center justify-between gap-2 rounded-lg px-2.5 text-xs font-medium text-fg transition-colors hover:bg-panel-2"
                >
                  <span className="flex items-center gap-2">
                    <Languages className="size-3.5 text-muted" />
                    <span>{t('mon.settings.language')}</span>
                  </span>
                  <span className="rounded-md bg-panel-2 px-2 py-0.5 text-2xs font-medium text-fg-2">
                    {t('mon.settings.languageValue')}
                  </span>
                </button>

                <div className="my-1 border-t border-border" />

                <button
                  type="button"
                  disabled={isProbing}
                  onClick={() => {
                    runProbe();
                    setSettingsOpen(false);
                  }}
                  className="flex h-9 w-full items-center gap-2 rounded-lg px-2.5 text-left text-xs font-medium text-fg transition-colors hover:bg-panel-2 disabled:opacity-50"
                >
                  <Activity className="size-3.5 shrink-0 text-muted" />
                  <span>{t('mon.overview.runDiagnostic')}</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setSettingsOpen(false);
                    openDeclareIncident();
                  }}
                  className="flex h-9 w-full items-center gap-2 rounded-lg px-2.5 text-left text-xs font-medium text-crit-fg transition-colors hover:bg-crit-bg"
                >
                  <ShieldAlert className="size-3.5 shrink-0" />
                  <span>{t('mon.topbar.declareIncident')}</span>
                </button>
              </div>
            </PopoverContent>
          </Popover>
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
          footer={(isRail) => (
            <>
              {!isRail && <SidebarVitals />}
              <div className={isRail ? 'mb-1 flex flex-col items-center gap-1' : 'flex items-center justify-between gap-2 rounded-xl px-1.5 py-1'}>
                {!isRail && user && (
                  <div className="flex min-w-0 flex-1 items-center gap-2.5">
                    <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-sidebar-active/25 font-mono text-xs font-semibold text-sidebar-fg">
                      {getInitials(operatorName)}
                    </span>
                    <div className="min-w-0 flex-1 leading-tight">
                      <div className="truncate text-xs font-medium text-sidebar-fg" title={operatorName}>
                        {operatorName}
                      </div>
                      <div className="truncate text-2xs text-sidebar-muted">{t('mon.auth.roleShort')}</div>
                    </div>
                  </div>
                )}
                <Hint content={t('mon.auth.logout')} side={isRail ? 'right' : 'top'}>
                  <button
                    type="button"
                    onClick={() => void logout()}
                    className="flex size-8 shrink-0 items-center justify-center rounded-lg text-sidebar-muted transition-colors hover:bg-sidebar-hover hover:text-crit-fg"
                    aria-label={t('mon.auth.logout')}
                  >
                    <LogOut className="size-4 shrink-0" />
                  </button>
                </Hint>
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

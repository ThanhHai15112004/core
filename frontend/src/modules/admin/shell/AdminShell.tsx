import React, { useEffect, useMemo } from 'react';
import {
  Activity,
  Bell,
  CheckCheck,
  LayoutGrid,
  LogOut,
  Moon,
  Sun,
} from 'lucide-react';
import { toast } from 'sonner';
import { useAppMutation, useLiveQuery } from '@core/data';
import { MONITORING_MODULES, useActiveModules } from '@core/hooks/useActiveModules';
import { useLocale } from '@core/i18n/index';
import { Link, useNavigate } from '@core/router';
import { useTheme } from '@core/theme';
import {
  AccentPicker,
  AppShell,
  CommandPalette,
  LocaleToggle,
  Sidebar,
  ThemeToggle,
  TopBar,
  type CommandSection,
  type NavGroup,
} from '@core/ui/layout';
import { PanelState } from '@core/ui/blocks';
import { Button, Hint, Popover, PopoverContent, PopoverTrigger } from '@core/ui/primitives';
import { frontendConfig } from '../../../config/index';
import { ADMIN_MONITORING_PATH } from '../constants/admin.constants';
import {
  ADMIN_GROUPS,
  ADMIN_PAGES,
  type AdminPageId,
  canAccessAdminPage,
  getAdminPageDef,
  getAdminPagePath,
} from '../constants/navigation';
import { useAdminAuth } from '../context/admin-auth-context';
import { adminDashboardApi } from '../services/admin-dashboard.api';
import { AdminModuleGuard } from './AdminModuleGuard';

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'AD';
  if (parts.length === 1) return parts[0]!.slice(0, 2).toUpperCase();
  return `${parts[0]![0] ?? ''}${parts[parts.length - 1]![0] ?? ''}`.toUpperCase();
}

interface AdminShellProps {
  activePage: AdminPageId;
  children: React.ReactNode;
}

export const AdminShell: React.FC<AdminShellProps> = ({ activePage, children }) => {
  const { t, toggleLocale } = useLocale();
  const { theme, toggleTheme } = useTheme();
  const navigate = useNavigate();
  const { user, isSuperAdmin, hasPermission, logout } = useAdminAuth();
  const { isActive, isAnyActive } = useActiveModules();
  const hasNotifications = isActive('notifications');
  const canOpenMonitoring =
    isSuperAdmin && frontendConfig.enableMonitoring && isAnyActive(MONITORING_MODULES);

  const pageDef = getAdminPageDef(activePage);
  const PageIcon = pageDef.icon;

  useEffect(() => {
    document.title = `${t(`admin.nav.page.${activePage}`)} · ${t('admin.brand.title')}`;
  }, [activePage, t]);

  const {
    data: notifSnapshot,
    error: notifError,
    refetch: refetchNotifications,
  } = useLiveQuery(
    ['admin', 'notifications'],
    adminDashboardApi.getNotifications,
    { enabled: hasNotifications },
  );

  const { mutate: markAllRead } = useAppMutation({
    mutationFn: adminDashboardApi.markAllNotificationsRead,
    onSuccess: () => {
      void refetchNotifications();
    },
  });

  const accessiblePages = useMemo(
    () =>
      ADMIN_PAGES.filter(
        (p) => canAccessAdminPage(p, isSuperAdmin, hasPermission) && isAnyActive(p.modules),
      ),
    [hasPermission, isAnyActive, isSuperAdmin],
  );

  const navGroups: NavGroup[] = useMemo(
    () =>
      ADMIN_GROUPS.map((g) => ({
        id: g.id,
        label: t(`admin.nav.group.${g.id}`),
        collapsible: g.id !== 'overview',
        defaultCollapsed: g.defaultCollapsed,
        items: accessiblePages
          .filter((p) => p.group === g.id)
          .map((p) => ({
            id: p.id,
            label: t(`admin.nav.page.${p.id}`),
            icon: p.icon,
            to: getAdminPagePath(p.id),
            keywords: [...p.keywords, ...p.modules],
          })),
      })).filter((g) => g.items.length > 0),
    [accessiblePages, t],
  );

  const commands: CommandSection[] = useMemo(
    () => [
      {
        id: 'pages',
        heading: t('ui.command.pages'),
        items: accessiblePages.map((p) => ({
          id: p.id,
          label: t(`admin.nav.page.${p.id}`),
          icon: p.icon,
          keywords: [...p.keywords, ...p.modules],
          onSelect: () => navigate(getAdminPagePath(p.id)),
        })),
      },
      {
        id: 'actions',
        heading: t('ui.command.actions'),
        items: [
          {
            id: 'toggle-theme',
            label: t('ui.theme.toggle'),
            icon: theme === 'dark' ? Sun : Moon,
            onSelect: toggleTheme,
          },
          {
            id: 'toggle-locale',
            label: t('ui.locale.toggle'),
            icon: LayoutGrid,
            onSelect: toggleLocale,
          },
        ],
      },
    ],
    [accessiblePages, navigate, t, theme, toggleLocale, toggleTheme],
  );

  const unreadCount = notifSnapshot?.unreadCount ?? 0;
  const displayName = user?.fullName || user?.username || t('admin.shell.profile');

  const handleLogout = async () => {
    await logout();
    toast.success(t('admin.shell.loggedOut'));
  };

  return (
    <AppShell
      sidebar={({ rail, onNavigate }) => (
        <Sidebar
          brand={{
            icon: LayoutGrid,
            title: t('admin.brand.title'),
            subtitle: t('admin.brand.subtitle'),
          }}
          groups={navGroups}
          activeId={activePage}
          onSelect={(id) => navigate(getAdminPagePath(id as AdminPageId))}
          rail={rail}
          onNavigate={onNavigate}
          searchable
          searchPlaceholder={t('admin.shell.searchPlaceholder')}
          footer={(isRail) => (
            <div className="space-y-1.5">
              {canOpenMonitoring && (
                <Link
                  to={ADMIN_MONITORING_PATH}
                  onClick={onNavigate}
                  className="flex h-8 items-center gap-2.5 rounded-lg px-2.5 text-xs font-medium text-sidebar-muted transition-colors hover:bg-sidebar-hover hover:text-sidebar-fg"
                >
                  <Activity className="size-4 shrink-0 text-pastel-mint-fg" />
                  {!isRail && <span className="truncate">{t('admin.shell.monitoring')}</span>}
                </Link>
              )}

              <div className="flex items-center gap-2.5 rounded-xl border border-sidebar-border bg-sidebar-surface px-2.5 py-1.5">
                <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-accent-soft text-2xs font-semibold text-accent-soft-fg">
                  {getInitials(displayName)}
                </span>
                {!isRail && (
                  <span className="min-w-0 flex-1 truncate text-xs font-medium text-sidebar-fg">
                    {displayName}
                  </span>
                )}
                {!isRail && (
                  <Hint content={t('admin.shell.logout')}>
                    <button
                      type="button"
                      onClick={() => void handleLogout()}
                      className="flex size-6 shrink-0 items-center justify-center rounded-md text-sidebar-muted hover:bg-sidebar-hover hover:text-sidebar-fg"
                      aria-label={t('admin.shell.logout')}
                    >
                      <LogOut className="size-3.5" />
                    </button>
                  </Hint>
                )}
              </div>
            </div>
          )}
        />
      )}
      topbar={
        <TopBar
          left={
            <div className="flex min-w-0 items-center gap-2">
              <span className="hidden size-7 shrink-0 items-center justify-center rounded-lg bg-accent-soft text-accent-soft-fg sm:flex">
                <PageIcon className="size-4" />
              </span>
              <h1 className="truncate text-sm font-semibold text-fg sm:text-base">
                {t(`admin.nav.page.${activePage}`)}
              </h1>
            </div>
          }
          right={
            <div className="flex items-center gap-1 sm:gap-1.5">
              <CommandPalette sections={commands} className="h-7 w-auto px-2 sm:h-9 sm:px-3 lg:w-56 xl:w-64" />
              <AccentPicker />
              <LocaleToggle />
              <ThemeToggle />

              {/* Notifications Icon Popover, ẩn khi module thông báo đang tắt */}
              {hasNotifications && (
                <Popover>
                  <Hint content={t('admin.shell.notifications')}>
                    <PopoverTrigger asChild>
                      <Button
                        variant="ghost"
                        size="icon-sm"
                        className="relative"
                        aria-label={t('admin.shell.notifications')}
                      >
                        <Bell />
                        {unreadCount > 0 && (
                          <span className="absolute top-1 right-1 size-2 rounded-full bg-crit" />
                        )}
                      </Button>
                    </PopoverTrigger>
                  </Hint>
                  <PopoverContent align="end" className="w-72 p-3">
                    <div className="mb-2 flex items-center justify-between">
                      <span className="text-xs font-semibold text-fg">
                        {t('admin.shell.notifications')}
                      </span>
                      {unreadCount > 0 && (
                        <Button
                          variant="ghost"
                          size="xs"
                          onClick={() => markAllRead(undefined)}
                        >
                          <CheckCheck />
                          <span>{t('admin.shell.markAllRead')}</span>
                        </Button>
                      )}
                    </div>
                    {!notifSnapshot && notifError ? (
                      <PanelState
                        status="error"
                        error={notifError}
                        onRetry={() => void refetchNotifications()}
                        compact
                      />
                    ) : (notifSnapshot?.items.length ?? 0) === 0 ? (
                      <div className="py-6 text-center text-xs text-muted">
                        {t('admin.shell.noNotifications')}
                      </div>
                    ) : (
                      <div className="divide-y divide-border">
                        {notifSnapshot?.items.map((item) => (
                          <div key={String(item.id)} className="py-2">
                            <div className="truncate text-xs font-medium text-fg">{item.title}</div>
                            {item.body && (
                              <div className="mt-0.5 truncate text-2xs text-muted">{item.body}</div>
                            )}
                          </div>
                        ))}
                      </div>
                    )}
                  </PopoverContent>
                </Popover>
              )}

              {/* User Account Avatar Popover */}
              <Popover>
                <Hint content={displayName}>
                  <PopoverTrigger asChild>
                    <button
                      type="button"
                      className="flex size-7 items-center justify-center rounded-full bg-primary text-2xs font-semibold text-primary-fg transition-opacity hover:opacity-90"
                      aria-label={displayName}
                    >
                      {getInitials(displayName)}
                    </button>
                  </PopoverTrigger>
                </Hint>
                <PopoverContent align="end" className="w-60 space-y-3 p-3">
                  <div className="space-y-1">
                    <div className="truncate text-xs font-semibold text-fg">{displayName}</div>
                    {user?.email && <div className="truncate text-2xs text-muted">{user.email}</div>}
                    {user?.roles && user.roles.length > 0 && (
                      <div className="flex flex-wrap gap-1 pt-0.5">
                        {user.roles.map((role) => (
                          <span
                            key={role}
                            className="rounded border border-border bg-bg px-1.5 py-0.5 font-mono text-[10px] text-fg-2"
                          >
                            {role}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                  <div className="border-t border-border pt-2">
                    <Button
                      variant="outline"
                      size="sm"
                      className="w-full justify-start"
                      onClick={() => void handleLogout()}
                    >
                      <LogOut />
                      <span>{t('admin.shell.logout')}</span>
                    </Button>
                  </div>
                </PopoverContent>
              </Popover>
            </div>
          }
        />
      }
    >
      <AdminModuleGuard page={pageDef}>{children}</AdminModuleGuard>
    </AppShell>
  );
};

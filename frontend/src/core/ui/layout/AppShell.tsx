import React, { useCallback, useMemo, useState } from 'react';
import { cn } from '../../lib/cn';
import { useLocale } from '../../i18n/index';
import { Sheet, SheetContent, SheetTitle } from '../primitives/sheet';
import { UI_STORAGE_KEYS } from '../../constants/ui.constants';
import { ShellContext } from './shell-context';

export interface SidebarRenderOptions {
  /** `true` = chỉ hiện icon. */
  rail: boolean;
  /** Gọi sau khi chọn mục (đóng menu mobile). */
  onNavigate: () => void;
}

interface AppShellProps {
  sidebar: (opts: SidebarRenderOptions) => React.ReactNode;
  topbar: React.ReactNode;
  children: React.ReactNode;
  className?: string;
}

const NOOP = () => undefined;

function readCollapsed(): boolean {
  try {
    return localStorage.getItem(UI_STORAGE_KEYS.sidebarCollapsed) === '1';
  } catch {
    return false;
  }
}

/** Khung ứng dụng: sidebar (thu gọn được / off-canvas trên mobile) + thanh trên cùng + nội dung. */
export function AppShell({ sidebar, topbar, children, className }: AppShellProps) {
  const { t } = useLocale();
  const [collapsed, setCollapsed] = useState(readCollapsed);
  const [mobileOpen, setMobileOpen] = useState(false);

  const toggleCollapsed = useCallback(() => {
    setCollapsed((prev) => {
      try {
        localStorage.setItem(UI_STORAGE_KEYS.sidebarCollapsed, prev ? '0' : '1');
      } catch {
        /* chỉ giữ trong phiên */
      }
      return !prev;
    });
  }, []);

  const value = useMemo(() => ({ collapsed, toggleCollapsed, mobileOpen, setMobileOpen }), [collapsed, toggleCollapsed, mobileOpen]);
  const closeMobile = useCallback(() => setMobileOpen(false), []);

  return (
    <ShellContext.Provider value={value}>
      <div className={cn('flex min-h-screen bg-bg text-fg', className)}>
        <aside
          className={cn(
            'sticky top-0 hidden h-screen shrink-0 flex-col border-r border-sidebar-border bg-sidebar text-sidebar-fg transition-[width] duration-[var(--duration-normal)] ease-[var(--ease-standard)] md:flex',
            collapsed ? 'w-16' : 'w-64',
          )}
        >
          {sidebar({ rail: collapsed, onNavigate: NOOP })}
        </aside>

        <Sheet open={mobileOpen} onOpenChange={setMobileOpen}>
          <SheetContent side="left" width="sm" className="w-64 border-sidebar-border bg-sidebar text-sidebar-fg" showCloseButton={false} aria-describedby={undefined}>
            <SheetTitle className="sr-only">{t('ui.sidebar.menu')}</SheetTitle>
            {sidebar({ rail: false, onNavigate: closeMobile })}
          </SheetContent>
        </Sheet>

        <div className="flex min-w-0 flex-1 flex-col">
          {topbar}
          <main className="min-w-0 flex-1 px-4 py-5 md:px-7 md:py-6">{children}</main>
        </div>
      </div>
    </ShellContext.Provider>
  );
}

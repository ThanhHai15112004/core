import React from 'react';
import { Menu } from 'lucide-react';
import { useLocale } from '../../i18n/index';
import { Button } from '../primitives/button';
import { useShell } from './shell-context';

interface TopBarProps {
  left?: React.ReactNode;
  center?: React.ReactNode;
  right?: React.ReactNode;
}

export function TopBar({ left, center, right }: TopBarProps) {
  const { t } = useLocale();
  const { setMobileOpen } = useShell();
  return (
    <header className="sticky top-0 z-30 flex h-14 shrink-0 items-center justify-between gap-3 border-b border-border bg-elevated px-3 md:px-5">
      <div className="flex min-w-0 flex-1 items-center gap-2">
        <Button variant="ghost" size="icon-sm" className="md:hidden" onClick={() => setMobileOpen(true)} aria-label={t('ui.sidebar.menu')}>
          <Menu />
        </Button>
        <div className="flex min-w-0 items-center gap-2">{left}</div>
      </div>
      {center && <div className="hidden shrink-0 items-center justify-center lg:flex">{center}</div>}
      <div className="flex shrink-0 items-center gap-2">{right}</div>
    </header>
  );
}

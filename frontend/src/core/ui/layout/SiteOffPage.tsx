import '../../theme/theme.css';
import React from 'react';
import { PowerOff } from 'lucide-react';

interface SiteOffPageProps {
  title: string;
  description: string;
  action?: React.ReactNode;
}

/** Trang trống báo cả một khu (quản trị hoặc giám sát) đang tắt. */
export const SiteOffPage: React.FC<SiteOffPageProps> = ({ title, description, action }) => (
  <main
    data-testid="site-off"
    className="flex min-h-screen flex-col items-center justify-center gap-3 bg-bg px-6 text-center text-fg"
  >
    <PowerOff className="size-8 text-faint" />
    <h1 className="text-lg font-semibold">{title}</h1>
    <p className="max-w-md text-sm text-muted">{description}</p>
    {action}
  </main>
);

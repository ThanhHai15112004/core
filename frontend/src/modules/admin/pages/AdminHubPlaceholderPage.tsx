import React from 'react';
import { ArrowLeft, ExternalLink } from 'lucide-react';
import { useLocale } from '@core/i18n/index';
import { Link } from '@core/router';
import { ADMIN_BASE_PATH } from '../constants/admin.constants';
import type { AdminPageDef } from '../constants/navigation';

interface AdminHubPlaceholderPageProps {
  page: AdminPageDef;
}

export const AdminHubPlaceholderPage: React.FC<AdminHubPlaceholderPageProps> = ({ page }) => {
  const { t } = useLocale();
  const Icon = page.icon;

  return (
    <div className="mx-auto max-w-3xl">
      <div className="space-y-5 rounded-bento border border-border bg-panel p-6 shadow-sm">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <span className="flex size-10 items-center justify-center rounded-xl bg-accent-soft text-accent-soft-fg">
              <Icon className="size-5" />
            </span>
            <div>
              <h2 className="text-base font-semibold text-fg">{t(`admin.nav.page.${page.id}`)}</h2>
              <p className="text-xs text-muted">{t('admin.placeholder.description')}</p>
            </div>
          </div>
          <span className="rounded-full bg-pastel-sky-bg px-2.5 py-0.5 text-2xs font-medium text-pastel-sky-fg">
            {t('admin.placeholder.phaseBadge', { phase: page.phase })}
          </span>
        </div>

        <div className="space-y-2 rounded-xl border border-border bg-bg p-4">
          <div className="text-2xs font-semibold uppercase tracking-wider text-muted">
            {t('admin.placeholder.modulesLabel')}
          </div>
          <div className="flex flex-wrap gap-1.5">
            {page.modules.map((mod) => (
              <span
                key={mod}
                className="rounded-md border border-border bg-panel px-2 py-0.5 font-mono text-2xs text-fg-2"
              >
                {mod}
              </span>
            ))}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Link
            to={ADMIN_BASE_PATH}
            className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-border-strong bg-panel-2 px-3 text-xs font-medium text-fg hover:bg-panel-3"
          >
            <ArrowLeft className="size-3.5" />
            <span>{t('admin.placeholder.backOverview')}</span>
          </Link>
          {page.legacyRoute && (
            <Link
              to={page.legacyRoute}
              className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-primary px-3 text-xs font-semibold text-primary-fg hover:bg-primary-hover"
            >
              <span>{t('admin.placeholder.openExisting')}</span>
              <ExternalLink className="size-3.5" />
            </Link>
          )}
        </div>
      </div>
    </div>
  );
};

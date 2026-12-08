import React from 'react';
import { ArrowLeft, ShieldAlert } from 'lucide-react';
import { useLocale } from '@core/i18n/index';
import { Link } from '@core/router';
import { ADMIN_BASE_PATH } from '../constants/admin.constants';
import type { AdminPageDef } from '../constants/navigation';

interface AdminForbiddenPageProps {
  page: AdminPageDef;
}

export const AdminForbiddenPage: React.FC<AdminForbiddenPageProps> = ({ page }) => {
  const { t } = useLocale();

  return (
    <div data-testid="admin-forbidden-page" className="mx-auto max-w-2xl py-6">
      <div className="space-y-5 rounded-bento border border-border bg-panel p-6 shadow-sm">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-pastel-rose-bg text-pastel-rose-fg">
              <ShieldAlert className="size-5" />
            </span>
            <div>
              <h2 className="text-base font-semibold text-fg">
                {t('admin.forbidden.title', { page: t(`admin.nav.page.${page.id}`) })}
              </h2>
              <p className="mt-1 text-xs text-muted">{t('admin.forbidden.description')}</p>
            </div>
          </div>
          <span className="rounded-full bg-pastel-rose-bg px-2.5 py-0.5 text-2xs font-medium text-pastel-rose-fg">
            {t('admin.forbidden.badge')}
          </span>
        </div>

        {page.requiredAnyPermissions.length > 0 && (
          <div className="space-y-2 rounded-xl border border-border bg-bg p-4">
            <div className="text-2xs font-semibold uppercase tracking-wider text-muted">
              {t('admin.forbidden.requiredPermissions')}
            </div>
            <div className="flex flex-wrap gap-1.5">
              {page.requiredAnyPermissions.map((perm) => (
                <span
                  key={perm}
                  className="rounded-md border border-border bg-panel px-2 py-0.5 font-mono text-2xs text-fg-2"
                >
                  {perm}
                </span>
              ))}
            </div>
          </div>
        )}

        <div>
          <Link
            to={ADMIN_BASE_PATH}
            className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-primary px-3 text-xs font-semibold text-primary-fg hover:bg-primary-hover"
          >
            <ArrowLeft className="size-3.5" />
            <span>{t('admin.forbidden.backOverview')}</span>
          </Link>
        </div>
      </div>
    </div>
  );
};

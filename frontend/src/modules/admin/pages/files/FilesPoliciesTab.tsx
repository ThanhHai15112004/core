import React from 'react';
import { HardDrive, Image as ImageIcon, ShieldCheck, Tags } from 'lucide-react';
import { useLiveQuery } from '@core/data';
import { useLocale } from '@core/i18n/index';
import { formatNumber } from '@core/lib/format';
import { Badge } from '@core/ui/primitives';
import { adminFilesApi } from '../../services/admin-files.api';

export const FilesPoliciesTab: React.FC = () => {
  const { t, locale } = useLocale();
  const { data: stats } = useLiveQuery(['admin', 'files', 'stats'], () => adminFilesApi.getStats());

  const settings = stats?.settings;
  const byCategory = stats?.byCategory ?? [];
  const totalCategoryFiles = byCategory.reduce((sum, c) => sum + c.count, 0);

  const policyRow = (label: string, value: React.ReactNode) => (
    <div className="flex items-center justify-between gap-3 py-2 text-xs">
      <span className="text-muted">{label}</span>
      <span className="font-mono font-medium text-fg">{value}</span>
    </div>
  );

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
      <section className="rounded-xl border border-border bg-surface p-4 shadow-xs">
        <div className="mb-3 flex items-center gap-2 text-sm font-semibold text-fg">
          <HardDrive className="size-4 text-primary" />
          <span>{t('admin.files.policies.limitsCard')}</span>
        </div>
        <div className="divide-y divide-border">
          {policyRow(
            t('admin.files.policies.maxUploadMb'),
            t('admin.files.policies.mbUnit', {
              value: formatNumber(settings?.maxUploadSizeMb ?? 0, locale),
            }),
          )}
          {policyRow(
            t('admin.files.policies.maxBatchFiles'),
            t('admin.files.policies.filesUnit', {
              value: formatNumber(settings?.maxBatchFiles ?? 20, locale),
            }),
          )}
          {policyRow(
            t('admin.files.policies.storageQuotaMb'),
            settings?.storageQuotaMb
              ? t('admin.files.policies.mbUnit', {
                  value: formatNumber(settings.storageQuotaMb, locale),
                })
              : t('admin.files.policies.unlimited'),
          )}
          {policyRow(
            t('admin.files.policies.userQuotaMb'),
            settings?.userStorageQuotaMb
              ? t('admin.files.policies.mbUnit', {
                  value: formatNumber(settings.userStorageQuotaMb, locale),
                })
              : t('admin.files.policies.unlimited'),
          )}
          {policyRow(
            t('admin.files.policies.trashRetention'),
            t('admin.files.policies.daysUnit', {
              value: formatNumber(settings?.trashRetentionDays ?? 30, locale),
            }),
          )}
          {policyRow(
            t('admin.files.policies.unusedRetention'),
            settings?.unusedRetentionDays
              ? t('admin.files.policies.daysUnit', {
                  value: formatNumber(settings.unusedRetentionDays, locale),
                })
              : t('admin.files.policies.disabled'),
          )}
        </div>
      </section>

      <section className="rounded-xl border border-border bg-surface p-4 shadow-xs">
        <div className="mb-3 flex items-center gap-2 text-sm font-semibold text-fg">
          <ShieldCheck className="size-4 text-ok" />
          <span>{t('admin.files.policies.securityCard')}</span>
        </div>
        <div className="divide-y divide-border">
          {policyRow(
            t('admin.files.policies.verifyMagicBytes'),
            <Badge variant="soft" tone={settings?.verifyMagicBytes ? 'ok' : 'unknown'}>
              {settings?.verifyMagicBytes
                ? t('admin.files.policies.enabled')
                : t('admin.files.policies.disabled')}
            </Badge>,
          )}
          {policyRow(
            t('admin.files.policies.malwareScan'),
            <Badge variant="soft" tone={settings?.malwareScanEnabled ? 'ok' : 'unknown'}>
              {settings?.malwareScanEnabled
                ? t('admin.files.policies.enabled')
                : t('admin.files.policies.disabled')}
            </Badge>,
          )}
          {policyRow(
            t('admin.files.policies.stageBeforePublish'),
            <Badge variant="soft" tone={settings?.stageBeforePublish ? 'info' : 'unknown'}>
              {settings?.stageBeforePublish
                ? t('admin.files.policies.enabled')
                : t('admin.files.policies.disabled')}
            </Badge>,
          )}
          {policyRow(
            t('admin.files.policies.duplicatePolicy'),
            <Badge variant="outline" tone="info">
              {t(`admin.files.duplicatePolicies.${settings?.duplicatePolicy ?? 'ALLOW'}`)}
            </Badge>,
          )}
        </div>
      </section>

      <section className="rounded-xl border border-border bg-surface p-4 shadow-xs">
        <div className="mb-3 flex items-center gap-2 text-sm font-semibold text-fg">
          <ImageIcon className="size-4 text-info" />
          <span>{t('admin.files.policies.mediaCard')}</span>
        </div>
        <div className="divide-y divide-border">
          {policyRow(
            t('admin.files.policies.optimizeImage'),
            <Badge variant="soft" tone={settings?.optimizeImageEnabled ? 'ok' : 'unknown'}>
              {settings?.optimizeImageEnabled
                ? t('admin.files.policies.enabled')
                : t('admin.files.policies.disabled')}
            </Badge>,
          )}
          {policyRow(
            t('admin.files.policies.thumbnail'),
            <Badge variant="soft" tone={settings?.thumbnailEnabled ? 'ok' : 'unknown'}>
              {settings?.thumbnailEnabled
                ? t('admin.files.policies.enabled')
                : t('admin.files.policies.disabled')}
            </Badge>,
          )}
          {policyRow(
            t('admin.files.policies.maxImageDim'),
            `${settings?.imageMaxWidth ?? 1920} × ${settings?.imageMaxHeight ?? 1080}`,
          )}
          {policyRow(
            t('admin.files.policies.tempLinkTtl'),
            `${formatNumber(settings?.tempLinkDefaultTtlSec ?? 3600, locale)}s / ${formatNumber(
              settings?.tempLinkMaxTtlSec ?? 604800,
              locale,
            )}s`,
          )}
        </div>
      </section>

      <section className="rounded-xl border border-border bg-surface p-4 shadow-xs">
        <div className="mb-3 flex items-center gap-2 text-sm font-semibold text-fg">
          <Tags className="size-4 text-warn" />
          <span>{t('admin.files.policies.categoryCard')}</span>
        </div>

        {byCategory.length === 0 ? (
          <p className="text-xs text-muted">{t('admin.files.policies.noCategories')}</p>
        ) : (
          <div className="space-y-2.5">
            {byCategory.map((cat) => {
              const pct =
                totalCategoryFiles > 0 ? Math.round((cat.count / totalCategoryFiles) * 100) : 0;
              return (
                <div key={cat.category} className="space-y-1 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="font-medium text-fg">
                      {t(`admin.files.categories.${cat.categoryName}`)}
                    </span>
                    <span className="font-mono text-muted">
                      {`${formatNumber(cat.count, locale)} · ${cat.bytesFormatted}`}
                    </span>
                  </div>
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-surface-subtle">
                    <div className="h-full bg-primary" style={{ width: `${pct}%` }} />
                  </div>
                </div>
              );
            })}
          </div>
        )}

        <div className="mt-4 border-t border-border pt-3">
          <div className="mb-2 text-[11px] font-medium text-muted">
            {t('admin.files.policies.extensionsCard')}
          </div>
          {(settings?.allowedExtensions ?? []).length === 0 ? (
            <p className="text-xs text-muted">{t('admin.files.policies.noExtensions')}</p>
          ) : (
            <div className="flex flex-wrap gap-1.5">
              {(settings?.allowedExtensions ?? []).map((ext) => (
                <Badge key={ext} variant="outline" tone="unknown">
                  {`.${ext}`}
                </Badge>
              ))}
            </div>
          )}
        </div>
      </section>
    </div>
  );
};

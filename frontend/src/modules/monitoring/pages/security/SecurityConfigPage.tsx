import React, { useMemo, useState } from 'react';
import { KeyRound, ShieldCheck, SlidersHorizontal } from 'lucide-react';
import { useLocale } from '@core/i18n/index';
import { useLiveQuery } from '@core/data';
import { NO_VALUE } from '@core/lib/format';
import { cn } from '@core/lib/cn';
import { toneOf } from '@core/theme';
import { PageTabs, type PageTab } from '@core/ui/blocks';
import { SYSTEM_OPS_KEYS, systemOpsApi } from '../../services/system-ops.api';
import { SecretsTab } from './SecretsTab';
import { EnvConfigTab } from './EnvConfigTab';
import { SecurityJwtTab } from './SecurityJwtTab';

type SecurityTab = 'secrets' | 'config' | 'jwt';

/** Trang Security & Config (/monitoring/security) — 3 tab phẳng: Secrets · Env Config · Security & JWT. */
export const SecurityConfigPage: React.FC = () => {
  const { t } = useLocale();
  const [tab, setTab] = useState<SecurityTab>('secrets');

  const secretsQuery = useLiveQuery(SYSTEM_OPS_KEYS.secrets, systemOpsApi.getSecrets, { tier: 'slow' });
  const configQuery = useLiveQuery(SYSTEM_OPS_KEYS.configuration, systemOpsApi.getConfiguration, { tier: 'slow' });
  const packagesQuery = useLiveQuery(SYSTEM_OPS_KEYS.packages, systemOpsApi.getPackages, { tier: 'slow' });

  const secrets = secretsQuery.data;
  const totalSecrets = secrets?.length ?? 0;
  const presentSecrets = secrets ? secrets.filter((s) => s.present).length : 0;
  const missingSecrets = totalSecrets - presentSecrets;

  const configItems = configQuery.data;
  const envCount = configItems ? configItems.filter((c) => c.source === 'env').length : 0;
  const sensitiveCount = configItems ? configItems.filter((c) => c.sensitive).length : 0;

  const securityPkg = (packagesQuery.data ?? []).find((p) => p.packageId === 'security');
  const secTone = toneOf(securityPkg?.statusReport.status);

  const tabs: PageTab<SecurityTab>[] = useMemo(
    () => [
      {
        id: 'secrets',
        label: t('mon.security.tabs.secrets'),
        icon: KeyRound,
        count: missingSecrets > 0 ? missingSecrets : null,
        countTone: 'crit',
      },
      {
        id: 'config',
        label: t('mon.security.tabs.envConfig'),
        icon: SlidersHorizontal,
        count: configItems?.length || null,
        countTone: 'neutral',
      },
      {
        id: 'jwt',
        label: t('mon.security.tabs.securityJwt'),
        icon: ShieldCheck,
      },
    ],
    [t, missingSecrets, configItems?.length],
  );

  return (
    <div className="mx-auto w-full max-w-[1600px]">
      {/* 4 KPI Strip */}
      <div className="mb-4 grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-lg border border-border bg-panel p-3.5">
          <div className="text-xs font-medium text-muted">{t('mon.security.kpi.guard')}</div>
          <div
            className={cn(
              'mt-1 font-mono text-xl font-semibold uppercase',
              secTone === 'ok' ? 'text-ok-fg' : secTone === 'warn' ? 'text-warn-fg' : secTone === 'crit' ? 'text-crit-fg' : 'text-fg',
            )}
          >
            {securityPkg ? t(`mon.status.${securityPkg.statusReport.status === 'error' ? 'critical' : securityPkg.statusReport.status === 'idle' ? 'unknown' : securityPkg.statusReport.status}`) : NO_VALUE}
          </div>
          <div className="mt-1 truncate text-2xs text-faint">
            {securityPkg?.statusReport.summary ?? t('mon.security.kpi.guardSub')}
          </div>
        </div>

        <div className="rounded-lg border border-border bg-panel p-3.5">
          <div className="text-xs font-medium text-muted">{t('mon.security.kpi.secretsOk')}</div>
          <div className="mt-1 font-mono text-xl font-semibold tabular-nums text-ok-fg">
            {secrets ? `${presentSecrets}/${totalSecrets}` : NO_VALUE}
          </div>
          <div className="mt-1 text-2xs text-faint">
            {t('mon.security.kpi.secretsOkSub', { present: presentSecrets, total: totalSecrets })}
          </div>
        </div>

        <div className="rounded-lg border border-border bg-panel p-3.5">
          <div className="text-xs font-medium text-muted">{t('mon.security.kpi.secretsMissing')}</div>
          <div
            className={cn(
              'mt-1 font-mono text-xl font-semibold tabular-nums',
              missingSecrets > 0 ? 'text-crit-fg' : 'text-ok-fg',
            )}
          >
            {secrets ? String(missingSecrets) : NO_VALUE}
          </div>
          <div className="mt-1 text-2xs text-faint">
            {missingSecrets > 0 ? t('mon.security.kpi.secretsMissingWarn') : t('mon.security.kpi.secretsMissingAllGood')}
          </div>
        </div>

        <div className="rounded-lg border border-border bg-panel p-3.5">
          <div className="text-xs font-medium text-muted">{t('mon.security.kpi.configTotal')}</div>
          <div className="mt-1 font-mono text-xl font-semibold tabular-nums text-fg">
            {configItems ? String(configItems.length) : NO_VALUE}
          </div>
          <div className="mt-1 text-2xs text-faint">
            {t('mon.security.kpi.configSub', { envCount, sensitiveCount })}
          </div>
        </div>
      </div>

      <PageTabs tabs={tabs} value={tab} onChange={setTab} />

      {tab === 'secrets' && (
        <SecretsTab
          secrets={secretsQuery.data}
          loading={secretsQuery.isPending}
          error={secretsQuery.error}
          onRetry={() => void secretsQuery.refetch()}
        />
      )}

      {tab === 'config' && (
        <EnvConfigTab
          items={configQuery.data}
          loading={configQuery.isPending}
          error={configQuery.error}
          onRetry={() => void configQuery.refetch()}
        />
      )}

      {tab === 'jwt' && <SecurityJwtTab securityPkg={securityPkg} />}
    </div>
  );
};

import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  KeyRound,
  Settings2,
  ShieldCheck,
  SlidersHorizontal,
} from 'lucide-react';
import { useLocale } from '@core/i18n/index';
import { useAppMutation, useLiveQuery } from '@core/data';
import { NO_VALUE } from '@core/lib/format';
import { toneOf, type Tone } from '@core/theme';
import { PageTabs, StatGrid, StatTile, type PageTab } from '@core/ui/blocks';
import { SYSTEM_OPS_KEYS, systemOpsApi } from '../../services/system-ops.api';
import { SecretsTab, type SecretsFilterMode } from './SecretsTab';
import { DynamicSettingsTab } from './DynamicSettingsTab';
import { EnvConfigTab } from './EnvConfigTab';
import { SecurityJwtTab } from './SecurityJwtTab';

type SecurityTab = 'secrets' | 'dynamic' | 'config' | 'jwt';

function normalizePackageStatusKey(
  raw: string | undefined,
): 'healthy' | 'warning' | 'critical' | 'unknown' {
  if (raw === 'healthy' || raw === 'warning') return raw;
  if (raw === 'error') return 'critical';
  return 'unknown';
}

/** Trang Security & Config (/monitoring/security) — 4 thẻ KPI chuẩn + 4 tab tách rõ sửa trực tiếp / chỉ xem. */
export const SecurityConfigPage: React.FC = () => {
  const { t } = useLocale();
  const [tab, setTab] = useState<SecurityTab>('secrets');
  const [secretsFilter, setSecretsFilter] = useState<SecretsFilterMode>('all');

  const secretsQuery = useLiveQuery(SYSTEM_OPS_KEYS.secrets, systemOpsApi.getSecrets, {
    tier: 'static',
  });
  const packagesQuery = useLiveQuery(SYSTEM_OPS_KEYS.packages, systemOpsApi.getPackages, {
    tier: 'slow',
  });
  const dynamicGroupsQuery = useLiveQuery(
    SYSTEM_OPS_KEYS.dynamicSettingGroups,
    systemOpsApi.getDynamicSettingGroups,
    { tier: 'static' },
  );

  // Chỉ tải danh sách nặng khi operator mở đúng tab tương ứng
  const dynamicSettingsQuery = useLiveQuery(
    SYSTEM_OPS_KEYS.dynamicSettings,
    systemOpsApi.getDynamicSettings,
    { tier: 'static', enabled: tab === 'dynamic' },
  );
  const configQuery = useLiveQuery(SYSTEM_OPS_KEYS.configuration, systemOpsApi.getConfiguration, {
    tier: 'static',
    enabled: tab === 'config',
  });

  const bulkUpdateMutation = useAppMutation({
    mutationFn: (items: Array<{ key: string; value: unknown }>) =>
      systemOpsApi.bulkUpdateDynamicSettings(items),
    invalidate: [
      [...SYSTEM_OPS_KEYS.dynamicSettings],
      [...SYSTEM_OPS_KEYS.dynamicSettingGroups],
    ],
    success: (_data, vars) => t('mon.security.dynamic.bulkSaved', { count: vars.length }),
    error: t('mon.security.dynamic.saveError'),
  });

  const secrets = secretsQuery.data;
  const totalSecrets = secrets?.length ?? 0;
  const presentSecrets = secrets ? secrets.filter((s) => s.present).length : 0;
  const missingSecrets = totalSecrets - presentSecrets;
  const readyPercent = totalSecrets > 0 ? Math.round((presentSecrets / totalSecrets) * 100) : null;
  const secretDrivers = useMemo(
    () => [...new Set((secrets ?? []).map((s) => s.driver))].sort(),
    [secrets],
  );

  const dynamicGroups = dynamicGroupsQuery.data;
  const dynamicSettings = dynamicSettingsQuery.data;
  const groupTotalCount = useMemo(
    () => dynamicGroups?.reduce((sum, g) => sum + g.settingCount, 0) ?? 0,
    [dynamicGroups],
  );
  const editableCount = dynamicSettings?.length ?? groupTotalCount;
  const groupCount = dynamicGroups?.length ?? 0;

  const configItems = configQuery.data;
  const envCount = configItems?.length ?? 0;

  const securityPkg = (packagesQuery.data ?? []).find((p) => p.packageId === 'security');
  const secTone: Tone = toneOf(securityPkg?.statusReport.status);
  const secStatusKey = normalizePackageStatusKey(securityPkg?.statusReport.status);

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
        id: 'dynamic',
        label: t('mon.security.tabs.dynamicConfig'),
        icon: Settings2,
        count: editableCount || null,
        countTone: 'neutral',
      },
      {
        id: 'config',
        label: t('mon.security.tabs.envConfig'),
        icon: SlidersHorizontal,
        count: envCount || null,
        countTone: 'neutral',
      },
      {
        id: 'jwt',
        label: t('mon.security.tabs.securityJwt'),
        icon: ShieldCheck,
      },
    ],
    [t, missingSecrets, editableCount, envCount],
  );

  return (
    <div className="mx-auto w-full max-w-[1600px]">
      <StatGrid
        columns={4}
        className="mb-4 grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-2 xl:grid-cols-4"
      >
        <StatTile
          icon={<ShieldCheck className="size-5" />}
          iconTone={secTone === 'unknown' ? 'ok' : secTone}
          tone={secTone}
          label={t('mon.security.kpi.guard')}
          value={securityPkg ? t(`mon.status.${secStatusKey}`) : NO_VALUE}
          sub={securityPkg?.statusReport.summary ?? t('mon.security.kpi.guardSub')}
          loading={packagesQuery.isPending && !securityPkg}
          onClick={() => setTab('jwt')}
        />

        <StatTile
          icon={<KeyRound className="size-5" />}
          iconTone="ok"
          tone="ok"
          label={t('mon.security.kpi.secretsOk')}
          value={secrets ? `${presentSecrets} / ${totalSecrets}` : NO_VALUE}
          inlineNote={readyPercent !== null ? `${readyPercent}%` : undefined}
          inlineNoteTone={missingSecrets > 0 ? 'warn' : 'ok'}
          sub={
            secretDrivers.length > 0
              ? t('mon.security.kpi.secretsDrivers', { drivers: secretDrivers.join(', ') })
              : undefined
          }
          loading={secretsQuery.isPending && !secrets}
          onClick={() => {
            setTab('secrets');
            setSecretsFilter('set');
          }}
        />

        <StatTile
          icon={<AlertTriangle className="size-5" />}
          iconTone={missingSecrets > 0 ? 'crit' : 'ok'}
          tone={missingSecrets > 0 ? 'crit' : 'ok'}
          label={t('mon.security.kpi.secretsMissing')}
          value={secrets ? String(missingSecrets) : NO_VALUE}
          sub={
            missingSecrets > 0
              ? t('mon.security.kpi.secretsMissingWarn')
              : t('mon.security.kpi.secretsMissingAllGood')
          }
          loading={secretsQuery.isPending && !secrets}
          className={missingSecrets > 0 ? 'border-crit-border/60' : undefined}
          onClick={() => {
            setTab('secrets');
            setSecretsFilter(missingSecrets > 0 ? 'missing' : 'all');
          }}
        />

        <StatTile
          icon={<Settings2 className="size-5" />}
          iconTone="info"
          tone="info"
          label={t('mon.security.tabs.dynamicConfig')}
          value={dynamicGroups || dynamicSettings ? String(editableCount) : NO_VALUE}
          sub={t('mon.security.kpi.configSub', { groups: groupCount })}
          loading={dynamicGroupsQuery.isPending && !dynamicGroups && !dynamicSettings}
          onClick={() => setTab('dynamic')}
        />
      </StatGrid>

      <PageTabs tabs={tabs} value={tab} onChange={setTab} />

      {tab === 'secrets' && (
        <SecretsTab
          secrets={secretsQuery.data}
          loading={secretsQuery.isPending}
          error={secretsQuery.error}
          onRetry={() => void secretsQuery.refetch()}
          filter={secretsFilter}
          onFilterChange={setSecretsFilter}
        />
      )}

      {tab === 'dynamic' && (
        <DynamicSettingsTab
          settings={dynamicSettingsQuery.data}
          groups={dynamicGroupsQuery.data}
          loading={dynamicSettingsQuery.isPending}
          error={dynamicSettingsQuery.error}
          onRetry={() => void dynamicSettingsQuery.refetch()}
          saving={bulkUpdateMutation.isPending}
          onBulkSave={(items) => bulkUpdateMutation.mutateAsync(items)}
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

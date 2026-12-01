import React, { useMemo, useState } from 'react';
import { ArrowUpCircle, Boxes, CheckSquare } from 'lucide-react';
import { useLocale } from '@core/i18n/index';
import { useLiveQuery } from '@core/data';
import { formatUptime, NO_VALUE } from '@core/lib/format';
import { Badge } from '@core/ui/primitives';
import { PageTabs, type PageTab } from '@core/ui/blocks';
import { SYSTEM_OPS_KEYS, systemOpsApi } from '../../services/system-ops.api';
import { PackagesModulesTab } from './PackagesModulesTab';
import { UpgradesFleetTab } from './UpgradesFleetTab';
import { ReadinessPilotTab } from './ReadinessPilotTab';

type ReleasesTab = 'packages' | 'upgrades' | 'readiness';

/** Trang Modules & Releases (/monitoring/releases) — 3 tab phẳng, 0 lồng trang. */
export const ReleasesPage: React.FC = () => {
  const { t } = useLocale();
  const [tab, setTab] = useState<ReleasesTab>('packages');

  const sysInfoQuery = useLiveQuery(SYSTEM_OPS_KEYS.systemInfo, systemOpsApi.getSystemInfo, { tier: 'slow' });
  const packagesQuery = useLiveQuery(SYSTEM_OPS_KEYS.packages, systemOpsApi.getPackages);
  const modulesQuery = useLiveQuery(SYSTEM_OPS_KEYS.modules, systemOpsApi.getModules, { tier: 'slow' });
  const ownershipQuery = useLiveQuery(SYSTEM_OPS_KEYS.ownership, systemOpsApi.getOwnership, { tier: 'slow' });
  const updatesQuery = useLiveQuery(SYSTEM_OPS_KEYS.updates, systemOpsApi.getUpdates, { tier: 'slow' });
  const matrixQuery = useLiveQuery(SYSTEM_OPS_KEYS.matrix, systemOpsApi.getMatrix, { tier: 'slow' });
  const deprecationsQuery = useLiveQuery(SYSTEM_OPS_KEYS.deprecations, systemOpsApi.getDeprecations, { tier: 'slow' });
  const historyQuery = useLiveQuery(SYSTEM_OPS_KEYS.history, () => systemOpsApi.getHistory(25), { tier: 'slow' });
  const readinessQuery = useLiveQuery(SYSTEM_OPS_KEYS.readiness, systemOpsApi.getReleaseReadiness, { tier: 'slow' });

  const info = sysInfoQuery.data;
  const pkgs = packagesQuery.data ?? [];
  const healthyPkgs = pkgs.filter((p) => p.statusReport.status === 'healthy' || p.statusReport.status === 'idle').length;
  const badPkgs = pkgs.length - healthyPkgs;

  const moduleList = useMemo(
    () => modulesQuery.data?.items ?? modulesQuery.data?.modules ?? [],
    [modulesQuery.data],
  );
  const enabledMods = moduleList.filter((m) => m.status === 'enabled').length;
  const coreMods = moduleList.filter((m) => m.type === 'core').length;
  const projectMods = moduleList.length - coreMods;

  const updates = updatesQuery.data;
  const readiness = readinessQuery.data;

  const tabs: PageTab<ReleasesTab>[] = useMemo(
    () => [
      {
        id: 'packages',
        label: t('mon.releases.tabs.packagesModules'),
        icon: Boxes,
        count: badPkgs > 0 ? badPkgs : null,
        countTone: 'crit',
      },
      {
        id: 'upgrades',
        label: t('mon.releases.tabs.upgradesFleet'),
        icon: ArrowUpCircle,
        count: updates?.upgradableCount || null,
        countTone: (updates?.securityUpdateCount ?? 0) > 0 ? 'crit' : 'neutral',
      },
      {
        id: 'readiness',
        label: t('mon.releases.tabs.readinessPilot'),
        icon: CheckSquare,
        count: readiness?.blockingFailures.length || null,
        countTone: 'warn',
      },
    ],
    [t, badPkgs, updates?.upgradableCount, updates?.securityUpdateCount, readiness?.blockingFailures.length],
  );

  return (
    <div className="mx-auto w-full max-w-[1600px]">
      {/* Deployment Strip */}
      {info && (
        <section className="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border bg-panel px-3.5 py-2.5 text-xs">
          <div className="flex flex-wrap items-center gap-2 font-mono">
            <span className="font-semibold text-fg">{info.projectName}</span>
            <Badge tone="info" size="xs">
              {t('mon.releases.banner.core', { version: info.coreVersion })}
            </Badge>
            <span className="text-muted">{t('mon.releases.banner.node', { version: info.deployment.nodeVersion })}</span>
            {info.deployment.shortCommit && (
              <>
                <span className="text-faint">·</span>
                <span className="text-muted">{t('mon.releases.banner.commit', { value: info.deployment.shortCommit })}</span>
              </>
            )}
            {info.deployment.slot && (
              <>
                <span className="text-faint">·</span>
                <span className="text-muted">{t('mon.releases.banner.slot', { value: info.deployment.slot })}</span>
              </>
            )}
          </div>
          <span className="font-mono tabular-nums text-muted">
            {t('mon.releases.banner.uptime', { value: formatUptime(info.uptimeSeconds) })}
          </span>
        </section>
      )}

      {/* 4 KPI Strip */}
      <div className="mb-4 grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-lg border border-border bg-panel p-3.5">
          <div className="text-xs font-medium text-muted">{t('mon.releases.kpi.packages')}</div>
          <div className="mt-1 font-mono text-xl font-semibold tabular-nums text-fg">
            {pkgs.length > 0 ? `${healthyPkgs}/${pkgs.length}` : NO_VALUE}
          </div>
          <div className="mt-1 text-2xs text-faint">
            {t('mon.releases.kpi.packagesSub', { healthy: healthyPkgs, total: pkgs.length })}
          </div>
        </div>

        <div className="rounded-lg border border-border bg-panel p-3.5">
          <div className="text-xs font-medium text-muted">{t('mon.releases.kpi.modules')}</div>
          <div className="mt-1 font-mono text-xl font-semibold tabular-nums text-fg">
            {moduleList.length > 0 ? `${enabledMods}/${moduleList.length}` : NO_VALUE}
          </div>
          <div className="mt-1 text-2xs text-faint">
            {t('mon.releases.kpi.modulesSub', { core: coreMods, project: projectMods })}
          </div>
        </div>

        <div className="rounded-lg border border-border bg-panel p-3.5">
          <div className="text-xs font-medium text-muted">{t('mon.releases.kpi.updates')}</div>
          <div className="mt-1 font-mono text-xl font-semibold tabular-nums text-fg">
            {updates ? String(updates.upgradableCount) : NO_VALUE}
          </div>
          <div className="mt-1 text-2xs text-faint">
            {updates && updates.securityUpdateCount > 0
              ? t('mon.releases.kpi.updatesSec', { count: updates.securityUpdateCount })
              : t('mon.releases.kpi.updatesNone')}
          </div>
        </div>

        <div className="rounded-lg border border-border bg-panel p-3.5">
          <div className="text-xs font-medium text-muted">{t('mon.releases.kpi.readiness')}</div>
          <div className="mt-1 font-mono text-xl font-semibold tabular-nums text-fg">
            {readiness ? `${readiness.summary.gatesPassed}/${readiness.summary.gatesTotal}` : NO_VALUE}
          </div>
          <div className="mt-1 text-2xs text-faint">
            {readiness
              ? t('mon.releases.kpi.readinessSub', {
                  passed: readiness.summary.gatesPassed,
                  total: readiness.summary.gatesTotal,
                })
              : NO_VALUE}
          </div>
        </div>
      </div>

      <PageTabs tabs={tabs} value={tab} onChange={setTab} />

      {tab === 'packages' && (
        <PackagesModulesTab
          packages={packagesQuery.data}
          packagesLoading={packagesQuery.isPending}
          packagesError={packagesQuery.error}
          onRetryPackages={() => void packagesQuery.refetch()}
          modules={moduleList}
          modulesLoading={modulesQuery.isPending}
          ownership={ownershipQuery.data}
        />
      )}

      {tab === 'upgrades' && (
        <UpgradesFleetTab
          updates={updates}
          matrix={matrixQuery.data}
          deprecations={deprecationsQuery.data ?? []}
          history={historyQuery.data ?? []}
        />
      )}

      {tab === 'readiness' && (
        <ReadinessPilotTab readiness={readiness} readinessLoading={readinessQuery.isPending} />
      )}
    </div>
  );
};

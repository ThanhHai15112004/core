import React, { useMemo, useState } from 'react';
import { ArrowUpCircle, Boxes, CheckSquare, Layers } from 'lucide-react';
import { useLocale } from '@core/i18n/index';
import { useLiveQuery } from '@core/data';
import { NO_VALUE } from '@core/lib/format';
import { PageTabs, StatGrid, StatTile, type PageTab } from '@core/ui/blocks';
import { SYSTEM_OPS_KEYS, systemOpsApi } from '../../services/system-ops.api';
import { PackagesModulesTab } from './PackagesModulesTab';
import { UpgradesFleetTab } from './UpgradesFleetTab';
import { ReadinessPilotTab } from './ReadinessPilotTab';

type ReleasesTab = 'packages' | 'upgrades' | 'readiness';

/** Trang Modules & Releases (/monitoring/releases) — 4 thẻ KPI chuẩn + 3 tab phẳng, 0 lồng trang. */
export const ReleasesPage: React.FC = () => {
  const { t } = useLocale();
  const [tab, setTab] = useState<ReleasesTab>('packages');

  const packagesQuery = useLiveQuery(SYSTEM_OPS_KEYS.packages, systemOpsApi.getPackages, {
    tier: 'slow',
  });
  const modulesQuery = useLiveQuery(SYSTEM_OPS_KEYS.modules, systemOpsApi.getModules, {
    tier: 'static',
  });
  const moduleStatesQuery = useLiveQuery(
    SYSTEM_OPS_KEYS.moduleStates,
    systemOpsApi.getModuleStates,
    { tier: 'slow' },
  );
  const updatesQuery = useLiveQuery(SYSTEM_OPS_KEYS.updates, systemOpsApi.getUpdates, {
    tier: 'static',
  });
  const readinessQuery = useLiveQuery(SYSTEM_OPS_KEYS.readiness, systemOpsApi.getReleaseReadiness, {
    tier: 'static',
  });

  // Chỉ tải các dữ liệu phụ khi người vận hành mở đúng tab tương ứng
  const ownershipQuery = useLiveQuery(SYSTEM_OPS_KEYS.ownership, systemOpsApi.getOwnership, {
    tier: 'static',
    enabled: tab === 'packages',
  });
  const matrixQuery = useLiveQuery(SYSTEM_OPS_KEYS.matrix, systemOpsApi.getMatrix, {
    tier: 'static',
    enabled: tab === 'upgrades',
  });
  const deprecationsQuery = useLiveQuery(SYSTEM_OPS_KEYS.deprecations, systemOpsApi.getDeprecations, {
    tier: 'static',
    enabled: tab === 'upgrades',
  });
  const historyQuery = useLiveQuery(SYSTEM_OPS_KEYS.history, () => systemOpsApi.getHistory(25), {
    tier: 'slow',
    enabled: tab === 'upgrades',
  });

  const pkgs = packagesQuery.data ?? [];
  const healthyPkgs = pkgs.filter((p) => p.statusReport.status === 'healthy' || p.statusReport.status === 'idle').length;
  const badPkgs = pkgs.length - healthyPkgs;
  const pkgHealthPct = pkgs.length > 0 ? Math.round((healthyPkgs / pkgs.length) * 100) : null;

  const moduleList = useMemo(
    () => modulesQuery.data?.items ?? modulesQuery.data?.modules ?? [],
    [modulesQuery.data],
  );
  const enabledMods = moduleList.filter((m) => m.status === 'enabled').length;
  const coreMods = moduleList.filter((m) => m.type === 'core').length;
  const projectMods = moduleList.length - coreMods;

  const updates = updatesQuery.data;
  const readiness = readinessQuery.data;
  const securityUpdatesCount = updates?.securityUpdateCount ?? 0;
  const upgradableCount = updates?.upgradableCount ?? 0;
  const updateTone = securityUpdatesCount > 0 ? 'crit' : upgradableCount > 0 ? 'warn' : 'ok';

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
        count: upgradableCount || null,
        countTone: securityUpdatesCount > 0 ? 'crit' : 'neutral',
      },
      {
        id: 'readiness',
        label: t('mon.releases.tabs.readinessPilot'),
        icon: CheckSquare,
        count: readiness?.blockingFailures.length || null,
        countTone: 'warn',
      },
    ],
    [t, badPkgs, upgradableCount, securityUpdatesCount, readiness?.blockingFailures.length],
  );

  return (
    <div className="mx-auto w-full max-w-[1600px]">
      <StatGrid
        columns={4}
        className="mb-4 grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-2 xl:grid-cols-4"
      >
        <StatTile
          icon={<Boxes className="size-5" />}
          iconTone={badPkgs > 0 ? 'crit' : 'ok'}
          tone={badPkgs > 0 ? 'crit' : 'ok'}
          label={t('mon.releases.kpi.packages')}
          value={pkgs.length > 0 ? `${healthyPkgs} / ${pkgs.length}` : NO_VALUE}
          inlineNote={pkgHealthPct !== null ? `${pkgHealthPct}%` : undefined}
          inlineNoteTone={badPkgs > 0 ? 'crit' : 'ok'}
          sub={t('mon.releases.kpi.packagesSub', { healthy: healthyPkgs, total: pkgs.length })}
          loading={packagesQuery.isPending && !packagesQuery.data}
          className={badPkgs > 0 ? 'border-crit-border/60' : undefined}
          onClick={() => setTab('packages')}
        />

        <StatTile
          icon={<Layers className="size-5" />}
          iconTone="info"
          tone="info"
          label={t('mon.releases.kpi.modules')}
          value={moduleList.length > 0 ? `${enabledMods} / ${moduleList.length}` : NO_VALUE}
          sub={t('mon.releases.kpi.modulesSub', { core: coreMods, project: projectMods })}
          loading={modulesQuery.isPending && !modulesQuery.data}
          onClick={() => setTab('packages')}
        />

        <StatTile
          icon={<ArrowUpCircle className="size-5" />}
          iconTone={updateTone}
          tone={updateTone}
          label={t('mon.releases.kpi.updates')}
          value={updates ? String(updates.upgradableCount) : NO_VALUE}
          inlineNote={updates?.coreVersion ? `v${updates.coreVersion}` : undefined}
          inlineNoteTone="unknown"
          sub={
            updates && updates.securityUpdateCount > 0
              ? t('mon.releases.kpi.updatesSec', { count: updates.securityUpdateCount })
              : t('mon.releases.kpi.updatesNone')
          }
          loading={updatesQuery.isPending && !updates}
          className={securityUpdatesCount > 0 ? 'border-crit-border/60' : undefined}
          onClick={() => setTab('upgrades')}
        />

        <StatTile
          icon={<CheckSquare className="size-5" />}
          iconTone={readiness ? (readiness.readyForStable ? 'ok' : 'warn') : 'info'}
          tone={readiness ? (readiness.readyForStable ? 'ok' : 'warn') : 'unknown'}
          label={t('mon.releases.kpi.readiness')}
          value={readiness ? `${readiness.summary.gatesPassed} / ${readiness.summary.gatesTotal}` : NO_VALUE}
          inlineNote={
            readiness
              ? readiness.readyForStable
                ? t('mon.releases.readiness.readyShort')
                : t('mon.releases.readiness.blockedShort', { count: readiness.blockingFailures.length })
              : undefined
          }
          inlineNoteTone={readiness?.readyForStable ? 'ok' : 'warn'}
          sub={
            readiness
              ? t('mon.releases.kpi.readinessSub', {
                  passed: readiness.summary.gatesPassed,
                  total: readiness.summary.gatesTotal,
                })
              : NO_VALUE
          }
          loading={readinessQuery.isPending && !readiness}
          onClick={() => setTab('readiness')}
        />
      </StatGrid>

      <PageTabs tabs={tabs} value={tab} onChange={setTab} />

      {tab === 'packages' && (
        <PackagesModulesTab
          packages={packagesQuery.data}
          packagesLoading={packagesQuery.isPending}
          packagesError={packagesQuery.error}
          onRetryPackages={() => void packagesQuery.refetch()}
          modules={moduleList}
          modulesLoading={modulesQuery.isPending}
          modulesError={modulesQuery.error}
          onRetryModules={() => void modulesQuery.refetch()}
          moduleStates={moduleStatesQuery.data}
          ownership={ownershipQuery.data}
        />
      )}

      {tab === 'upgrades' && (
        <UpgradesFleetTab
          updates={updates}
          matrix={matrixQuery.data}
          matrixLoading={matrixQuery.isPending}
          deprecations={deprecationsQuery.data ?? []}
          history={historyQuery.data ?? []}
          historyLoading={historyQuery.isPending}
        />
      )}

      {tab === 'readiness' && (
        <ReadinessPilotTab
          readiness={readiness}
          readinessLoading={readinessQuery.isPending}
          readinessError={readinessQuery.error}
          onRetryReadiness={() => void readinessQuery.refetch()}
        />
      )}
    </div>
  );
};

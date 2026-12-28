import React, { useMemo, useState } from 'react';
import {
  Activity,
  ArrowLeftRight,
  BookOpen,
  GitCompare,
  RefreshCw,
} from 'lucide-react';
import { useLiveQuery } from '@core/data';
import { useLocale } from '@core/i18n/index';
import { Button } from '@core/ui/primitives';
import {
  PageHeader,
  PageTabs,
  PanelState,
  StatusBanner,
  type PageTab,
} from '@core/ui/blocks';
import { DR_OPS_KEYS, drOpsApi } from '../../services/dr-ops.api';
import { DrDrillsRunbookTab } from './DrDrillsRunbookTab';
import { DrOverviewTab } from './DrOverviewTab';
import { DrProfileFormDrawer } from './DrProfileFormDrawer';
import { DrRunDrillDialog } from './DrRunDrillDialog';
import { DrRunReconciliationDialog } from './DrRunReconciliationDialog';
import { DrRunSyncDialog } from './DrRunSyncDialog';
import { DrSwitchoverTab } from './DrSwitchoverTab';
import { DrSyncReconciliationTab } from './DrSyncReconciliationTab';
import { DrTopologyHeroStrip } from './DrTopologyHeroStrip';

type DrTabId = 'overview' | 'sync' | 'switchover' | 'drills';

export const DrPage: React.FC = () => {
  const { t } = useLocale();
  const [activeTab, setActiveTab] = useState<DrTabId>('overview');

  const [profileDrawerOpen, setProfileDrawerOpen] = useState(false);
  const [syncDialogOpen, setSyncDialogOpen] = useState(false);
  const [reconcileDialogOpen, setReconcileDialogOpen] = useState(false);
  const [reconcileSwitchId, setReconcileSwitchId] = useState<number | null>(null);
  const [drillDialogOpen, setDrillDialogOpen] = useState(false);

  const overviewQuery = useLiveQuery(DR_OPS_KEYS.overview, drOpsApi.getOverview);
  const overview = overviewQuery.data;

  const tabs = useMemo<PageTab<DrTabId>[]>(() => {
    const discrepancyCount = overview?.latestReconciliation?.totalDiscrepancies ?? 0;
    return [
      {
        id: 'overview',
        label: t('mon.dr.tabs.overview'),
        icon: Activity,
      },
      {
        id: 'sync',
        label: t('mon.dr.tabs.sync'),
        icon: GitCompare,
        count: discrepancyCount > 0 ? discrepancyCount : undefined,
        countTone: 'crit',
      },
      {
        id: 'switchover',
        label: t('mon.dr.tabs.switchover'),
        icon: ArrowLeftRight,
        count: overview?.activeSwitch ? 1 : undefined,
        countTone: overview?.activeSwitch?.mode === 'LIVE' ? 'crit' : 'warn',
      },
      {
        id: 'drills',
        label: t('mon.dr.tabs.drills'),
        icon: BookOpen,
        count: overview?.drillOverdue ? 1 : undefined,
        countTone: 'crit',
      },
    ];
  }, [t, overview]);

  if (overviewQuery.isError && !overview) {
    return (
      <div className="flex flex-col gap-4">
        <PageHeader title={t('mon.dr.title')} icon={RefreshCw} />
        <PanelState
          status="error"
          error={overviewQuery.error}
          onRetry={() => void overviewQuery.refetch()}
        />
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      {/* Opt-in Disabled Banner (never show error) */}
      {overview && !overview.effectiveEnabled && (
        <StatusBanner
          tone="info"
          className="mb-0"
          title={t('mon.dr.banners.disabledTitle')}
          description={t('mon.dr.banners.disabledDesc')}
          actions={
            <Button
              size="xs"
              variant="secondary"
              onClick={() => setProfileDrawerOpen(true)}
            >
              <span>{t('mon.dr.banners.enableProfileBtn')}</span>
            </Button>
          }
        />
      )}

      {/* Active Switchover Alert Banner when not in War-Room */}
      {overview?.activeSwitch && activeTab !== 'switchover' && (
        <StatusBanner
          tone={overview.activeSwitch.mode === 'LIVE' ? 'crit' : 'warn'}
          className="mb-0"
          title={t('mon.dr.banners.activeSwitchTitle', {
            direction: overview.activeSwitch.direction,
            mode: overview.activeSwitch.mode,
            code: overview.activeSwitch.switchCode,
          })}
          description={t('mon.dr.banners.activeSwitchDesc', {
            from: overview.activeSwitch.fromSite,
            to: overview.activeSwitch.toSite,
          })}
          actions={
            <Button
              size="xs"
              variant={overview.activeSwitch.mode === 'LIVE' ? 'destructive' : 'default'}
              onClick={() => setActiveTab('switchover')}
            >
              <ArrowLeftRight className="size-3.5" />
              <span>{t('mon.dr.banners.openSwitchoverBtn')}</span>
            </Button>
          }
        />
      )}

      {/* Always-visible 2-Site Topology + RPO/RTO Hero Strip */}
      <DrTopologyHeroStrip
        overview={overview}
        loading={overviewQuery.isPending}
        onRunSync={() => setSyncDialogOpen(true)}
        onEditProfile={() => setProfileDrawerOpen(true)}
      />

      <PageTabs tabs={tabs} value={activeTab} onChange={setActiveTab} className="mb-0" />

      {activeTab === 'overview' && (
        <DrOverviewTab
          overview={overview}
          loading={overviewQuery.isPending}
          onEditProfile={() => setProfileDrawerOpen(true)}
          onRunSync={() => setSyncDialogOpen(true)}
          onRunReconciliation={() => {
            setReconcileSwitchId(null);
            setReconcileDialogOpen(true);
          }}
          onRunDrill={() => setDrillDialogOpen(true)}
          onJumpToTab={setActiveTab}
        />
      )}

      {activeTab === 'sync' && (
        <DrSyncReconciliationTab
          onOpenRunSync={() => setSyncDialogOpen(true)}
          onOpenRunReconciliation={() => {
            setReconcileSwitchId(null);
            setReconcileDialogOpen(true);
          }}
        />
      )}

      {activeTab === 'switchover' && overview && (
        <DrSwitchoverTab
          overview={overview}
          onRunReconciliation={(switchId) => {
            setReconcileSwitchId(switchId);
            setReconcileDialogOpen(true);
          }}
        />
      )}

      {activeTab === 'drills' && (
        <DrDrillsRunbookTab
          overview={overview}
          onOpenRunDrill={() => setDrillDialogOpen(true)}
        />
      )}

      <DrProfileFormDrawer
        open={profileDrawerOpen}
        onOpenChange={setProfileDrawerOpen}
        profile={overview?.profile ?? null}
      />

      <DrRunSyncDialog open={syncDialogOpen} onOpenChange={setSyncDialogOpen} />

      <DrRunReconciliationDialog
        open={reconcileDialogOpen}
        onOpenChange={setReconcileDialogOpen}
        defaultSwitchId={reconcileSwitchId}
      />

      <DrRunDrillDialog open={drillDialogOpen} onOpenChange={setDrillDialogOpen} />
    </div>
  );
};
